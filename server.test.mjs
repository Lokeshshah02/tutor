import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from './server.mjs'
import {
  MAX_BODY_BYTES,
  createNetlifyHandler,
  handleChat,
  handleValidateKey,
} from './lib/tutor-api.mjs'
import { config as validateKeyConfig } from './netlify/functions/validate-key.mjs'
import { config as chatConfig } from './netlify/functions/chat.mjs'

let generatedText = 'What input changes first as you trace an example?'
let geminiCalls = 0
let lastGeminiUrl
let lastGeminiRequest
let lastGeminiHeaders
let lastKeyCheckRequest
let keyValidationStatus = 200
let keyValidationMessage = ''

const app = createApp({
  fetchImpl: async (url, options = {}) => {
    geminiCalls += 1
    lastGeminiUrl = url
    lastGeminiHeaders = options.headers
    const requestBody = options.body ? JSON.parse(options.body) : null
    if (requestBody?.input === 'Reply only with OK.') {
      lastKeyCheckRequest = requestBody
      const body = keyValidationStatus === 200
        ? { id: 'key-check', status: 'completed', steps: [] }
        : { error: { message: keyValidationMessage } }
      return new Response(JSON.stringify(body), {
        status: keyValidationStatus,
        headers: { 'content-type': 'application/json' },
      })
    }

    lastGeminiRequest = requestBody
    return new Response(
      JSON.stringify({
        id: 'interaction-test-id',
        status: 'completed',
        steps: [{
          type: 'model_output',
          content: [{ type: 'text', text: generatedText }],
        }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  },
})

const server = app.listen(0, '127.0.0.1')
let baseUrl

before(async () => {
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
})

test('rejects an empty key without contacting Gemini', async () => {
  const callsBeforeRequest = geminiCalls
  const response = await fetch(`${baseUrl}/api/validate-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ apiKey: '' }),
  })

  assert.equal(response.status, 400)
  assert.equal(geminiCalls, callsBeforeRequest)
})

test('validates a key server-side without returning or persisting it', async () => {
  const response = await fetch(`${baseUrl}/api/validate-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ apiKey: 'test-secret-key' }),
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { model: 'gemini-3.5-flash-lite' })
  assert.equal(
    lastGeminiUrl,
    'https://generativelanguage.googleapis.com/v1beta/interactions',
  )
  assert.equal(lastGeminiHeaders['x-goog-api-key'], 'test-secret-key')
  assert.equal(lastGeminiHeaders['Api-Revision'], '2026-05-20')
  assert.equal(lastKeyCheckRequest.model, 'gemini-3.5-flash-lite')
  assert.equal(lastKeyCheckRequest.store, false)
})

test('shows Gemini key errors and redacts the submitted key', async () => {
  keyValidationStatus = 400
  keyValidationMessage = 'API key test-secret-key is not valid'
  const response = await fetch(`${baseUrl}/api/validate-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ apiKey: 'test-secret-key' }),
  })
  const result = await response.json()
  keyValidationStatus = 200

  assert.equal(response.status, 400)
  assert.match(result.error, /API key \[redacted\] is not valid/)
  assert.equal(result.error.includes('test-secret-key'), false)
})

test('sends chat history, custom problem, and stage context without hardcoded exercises', async () => {
  generatedText = 'Which part of your scan gets repeated?'
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      context: {
        stage: 'optimize',
        stageLabel: 'Find a better way',
        revealUnlocked: false,
        planReady: false,
        language: 'Python',
        problem: 'Find two numbers in an array that add up to a target.',
        notes: 'Nested loops check every pair.',
        initialApproach: 'Use two loops.',
        pseudocode: '',
      },
      history: [{ role: 'user', text: 'I tried nested loops.' }],
      userMessage: 'What should I think about next?',
    }),
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { reply: generatedText })
  assert.equal(lastGeminiHeaders['x-goog-api-key'], 'test-secret-key')
  assert.equal(lastGeminiHeaders['Api-Revision'], '2026-05-20')
  assert.equal(lastGeminiRequest.model, 'gemini-3.5-flash-lite')
  assert.equal(lastGeminiRequest.store, false)
  assert.match(lastGeminiRequest.input, /Learner: I tried nested loops\./)
  assert.match(lastGeminiRequest.input, /Learner: What should I think about next\?$/)
  assert.match(lastGeminiRequest.system_instruction, /Current-stage guidance:/)
  assert.match(lastGeminiRequest.system_instruction, /"stage":"optimize"/)
  assert.match(lastGeminiRequest.system_instruction, /Find two numbers in an array/)
  assert.equal(/recipe|ingredient|suppl|topological|kahn/i.test(lastGeminiRequest.system_instruction), false)
})

test('omits problem context and instructs direct answers when no problem is entered', async () => {
  generatedText = '```js\nfunction debounce(fn) { return fn }\n```'
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      context: { stage: 'brute-force', revealUnlocked: false, planReady: false, problem: '' },
      history: [],
      userMessage: 'Show me a small debounce example for a search field.',
    }),
  })

  assert.equal(response.status, 200)
  assert.equal((await response.json()).reply, generatedText)
  assert.match(lastGeminiRequest.system_instruction, /No problem statement is currently entered/)
  assert.equal(lastGeminiRequest.system_instruction.includes('"problem"'), false)
  assert.equal(/recipe|ingredient|suppl/i.test(lastGeminiRequest.system_instruction), false)
})

test('Netlify functions export the expected /api routes', () => {
  assert.equal(validateKeyConfig.path, '/api/validate-key')
  assert.equal(chatConfig.path, '/api/chat')
})

test('Netlify validate-key handler validates method, JSON, size, and forwards valid requests', async () => {
  const fetchImpl = async (url, options = {}) => {
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/interactions')
    assert.equal(options.headers['x-goog-api-key'], 'test-secret-key')
    return new Response(
      JSON.stringify({ id: 'key-check', status: 'completed', steps: [] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }
  const handler = createNetlifyHandler(handleValidateKey, { fetchImpl })

  const getResponse = await handler(new Request('https://example.netlify.app/api/validate-key'))
  assert.equal(getResponse.status, 405)
  assert.equal(getResponse.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(getResponse.headers.get('referrer-policy'), 'no-referrer')

  const badJsonResponse = await handler(new Request('https://example.netlify.app/api/validate-key', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{not-json',
  }))
  assert.equal(badJsonResponse.status, 400)

  const oversizedResponse = await handler(new Request('https://example.netlify.app/api/validate-key', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: 'x'.repeat(MAX_BODY_BYTES + 1),
  }))
  assert.equal(oversizedResponse.status, 413)

  const okResponse = await handler(new Request('https://example.netlify.app/api/validate-key', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ apiKey: 'test-secret-key' }),
  }))
  assert.equal(okResponse.status, 200)
  assert.deepEqual(await okResponse.json(), { model: 'gemini-3.5-flash-lite' })
})

test('Netlify chat handler returns tutor replies via shared Gemini logic', async () => {
  const fetchImpl = async () => new Response(
    JSON.stringify({
      id: 'interaction-netlify-id',
      status: 'completed',
      steps: [{
        type: 'model_output',
        content: [{ type: 'text', text: 'What repeats in your current approach?' }],
      }],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )
  const handler = createNetlifyHandler(handleChat, { fetchImpl })
  const response = await handler(new Request('https://example.netlify.app/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      context: { stage: 'optimize', revealUnlocked: false, planReady: false },
      history: [],
      userMessage: 'Hint please',
    }),
  }))

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { reply: 'What repeats in your current approach?' })
})
