import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from './server.mjs'
import {
  MAX_BODY_BYTES,
  createNetlifyHandler,
  handleChat,
  handleStep,
  handleValidateKey,
} from './lib/tutor-api.mjs'
import { config as validateKeyConfig } from './netlify/functions/validate-key.mjs'
import { config as chatConfig } from './netlify/functions/chat.mjs'
import { config as stepConfig } from './netlify/functions/step.mjs'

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
  assert.equal(stepConfig.path, '/api/step')
})

test('handles /api/step summarize and strips markdown JSON fences', async () => {
  generatedText = '```json\n{"summary":"Given numbers and a target, find two indices whose values sum to target.","inputs":"Array of numbers and a target","goal":"Return the matching indices","keyRules":["Do not use the same element twice"]}\n```'
  const response = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'summarize',
      problem: 'Given nums and target, return indices that add up to target.',
    }),
  })
  const data = await response.json()

  assert.equal(response.status, 200)
  assert.equal(data.action, 'summarize')
  assert.equal(data.result.inputs, 'Array of numbers and a target')
  assert.deepEqual(data.result.keyRules, ['Do not use the same element twice'])
})

test('handles /api/step test-cases and hand-trace normalization', async () => {
  generatedText = JSON.stringify({
    cases: [
      {
        title: 'Simple pair',
        kind: 'Happy path',
        input: 'nums=[2,7,11], target=9',
        expected: '[0, 1]',
        hint: 'Check the first two numbers.',
      },
    ],
  })
  const casesResponse = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'test-cases',
      problem: 'Find two numbers that sum to target.',
    }),
  })
  const casesData = await casesResponse.json()
  assert.equal(casesResponse.status, 200)
  assert.equal(casesData.result.cases.length, 1)

  generatedText = JSON.stringify({
    title: 'Trace pair search',
    summary: 'Track each number visited.',
    columns: ['Current', 'Needed', 'Seen'],
    rows: [
      { action: 'Visit index 0 (2)', cells: ['2', '7', '{}'], note: 'Not seen yet, record 2.' },
      { action: 'Visit index 1 (7)', cells: ['7', '2', '{2: 0}'], note: '2 is already seen.' },
    ],
  })
  const traceResponse = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'hand-trace',
      problem: 'Find two numbers that sum to target.',
      testCase: casesData.result.cases[0],
    }),
  })
  const traceData = await traceResponse.json()
  assert.equal(traceResponse.status, 200)
  assert.deepEqual(traceData.result.columns, ['Current', 'Needed', 'Seen'])
  assert.equal(traceData.result.rows.length, 2)
})

test('rejects invalid /api/step requests and malformed model JSON', async () => {
  const missingProblem = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ apiKey: 'test-secret-key', action: 'summarize', problem: '   ' }),
  })
  assert.equal(missingProblem.status, 400)

  const missingApproach = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'validate-brute-force',
      problem: 'Some problem',
      approach: '',
    }),
  })
  assert.equal(missingApproach.status, 400)

  generatedText = 'Sorry, I did not return JSON.'
  const badOutput = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'summarize',
      problem: 'Some problem',
    }),
  })
  assert.equal(badOutput.status, 502)
})

test('Netlify step handler returns structured validation feedback with complexity', async () => {
  const fetchImpl = async () => new Response(
    JSON.stringify({
      id: 'interaction-step-id',
      status: 'completed',
      steps: [{
        type: 'model_output',
        content: [{
          type: 'text',
          text: JSON.stringify({
            status: 'solid',
            feedback: 'Nested loops find the right pair.',
            bottleneck: 'Checks every pair repeatedly.',
            timeComplexity: 'O(n^2)',
            spaceComplexity: 'O(1)',
            guidingQuestion: 'What lookup are you repeating?',
          }),
        }],
      }],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )
  const handler = createNetlifyHandler(handleStep, { fetchImpl })
  const response = await handler(new Request('https://example.netlify.app/api/step', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'validate-brute-force',
      problem: 'Two sum',
      approach: 'Try every pair with two loops.',
    }),
  }))

  assert.equal(response.status, 200)
  const data = await response.json()
  assert.equal(data.result.status, 'solid')
  assert.equal(data.result.timeComplexity, 'O(n^2)')
  assert.equal(data.result.spaceComplexity, 'O(1)')
})

test('handles /api/step progressive hint ladder and interview scorecard', async () => {
  generatedText = JSON.stringify({
    level: 2,
    label: 'Key idea',
    hint: 'Track values you have already scanned so you can check complements directly.',
    question: 'What information would you store for each visited number?',
  })
  const hintResponse = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'nudge-optimize',
      problem: 'Two sum',
      bruteForce: 'Nested loops',
      hintLevel: 2,
      previousHints: ['Level 1 (Direction): Avoid rescanning earlier numbers.'],
    }),
  })
  const hintData = await hintResponse.json()
  assert.equal(hintResponse.status, 200)
  assert.equal(hintData.result.level, 2)
  assert.equal(hintData.result.label, 'Key idea')

  generatedText = JSON.stringify({
    overallScore: 84,
    summary: 'Strong reasoning from brute force to an improved lookup approach.',
    categories: [
      { name: 'Problem understanding', score: 4, note: 'Clear restatement.' },
      { name: 'Edge cases', score: 4, note: 'Covered duplicates.' },
      { name: 'Complexity reasoning', score: 5, note: 'Identified O(n^2) to O(n).' },
      { name: 'Code clarity', score: 4, note: 'Readable structure.' },
    ],
    strengths: ['Good trade-off explanation'],
    nextSteps: ['Write explicit bounds checks'],
  })
  const scorecardResponse = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'interview-scorecard',
      problem: 'Two sum',
      bruteForce: 'Nested loops',
      optimization: 'Single pass lookup',
      hintsUsed: 1,
      elapsedSeconds: 420,
    }),
  })
  const scorecardData = await scorecardResponse.json()
  assert.equal(scorecardResponse.status, 200)
  assert.equal(scorecardData.result.overallScore, 84)
  assert.equal(scorecardData.result.categories.length, 4)
})

test('handles /api/step reveal-pattern and recommend-problem without requiring active problem', async () => {
  generatedText = JSON.stringify({
    patternName: 'Hash map complement lookup',
    category: 'Arrays & Hashing',
    summary: 'Store previously seen values in a constant-time lookup table.',
    connectionToReasoning: 'Your improved approach replaced the inner scan with a lookup.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    recognitionCue: 'When searching for a partner value while scanning once, store seen items.',
    realWorldExamples: [
      { title: 'Deduplication', description: 'Detect duplicate request IDs in a single pass.' },
    ],
  })
  const revealResponse = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'reveal-pattern',
      problem: 'Two sum',
      optimization: 'Use a map of seen numbers.',
    }),
  })
  const revealData = await revealResponse.json()
  assert.equal(revealResponse.status, 200)
  assert.equal(revealData.result.patternName, 'Hash map complement lookup')
  assert.equal(revealData.result.realWorldExamples.length, 1)

  generatedText = JSON.stringify({
    problems: [
      {
        title: 'Valid Anagram',
        difficulty: 'Easy',
        whyRecommended: 'Great warm-up for counting items without nested scans.',
        statement: 'Given two strings s and t, return true if t is an anagram of s.',
        tags: ['Strings'],
      },
    ],
  })
  const recommendResponse = await fetch(`${baseUrl}/api/step`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'test-secret-key',
      action: 'recommend-problem',
      difficulty: 'Easy',
      problem: '',
    }),
  })
  const recommendData = await recommendResponse.json()
  assert.equal(recommendResponse.status, 200)
  assert.equal(recommendData.result.problems.length, 1)
  assert.equal(recommendData.result.problems[0].difficulty, 'Easy')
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
