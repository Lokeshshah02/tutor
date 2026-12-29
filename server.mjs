import express from 'express'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SECURITY_HEADERS,
  handleChat,
  handleStep,
  handleValidateKey,
} from './lib/tutor-api.mjs'

const PORT = Number(process.env.PORT) || 3001
const HOST = process.env.HOST || '127.0.0.1'
const DIST_DIRECTORY = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist')

export function createApp({ fetchImpl = fetch } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '64kb' }))
  app.use((request, response, next) => {
    for (const [header, value] of Object.entries(SECURITY_HEADERS)) {
      response.setHeader(header, value)
    }
    next()
  })

  app.post('/api/validate-key', async (request, response) => {
    const result = await handleValidateKey(request.body, { fetchImpl })
    response.status(result.status).json(result.body)
  })

  app.post('/api/chat', async (request, response) => {
    const result = await handleChat(request.body, { fetchImpl })
    response.status(result.status).json(result.body)
  })

  app.post('/api/step', async (request, response) => {
    const result = await handleStep(request.body, { fetchImpl })
    response.status(result.status).json(result.body)
  })

  app.use((error, request, response, next) => {
    if (error?.type === 'entity.too.large') {
      response.status(413).json({ error: 'That request is too large. Shorten the message and try again.' })
      return
    }
    if (error instanceof SyntaxError && 'body' in error) {
      response.status(400).json({ error: 'The request body must be valid JSON.' })
      return
    }
    next(error)
  })

  const indexFile = path.join(DIST_DIRECTORY, 'index.html')
  if (existsSync(indexFile)) {
    app.use(express.static(DIST_DIRECTORY))
    app.get(/^(?!\/api\/).*/, (request, response) => {
      response.sendFile(indexFile)
    })
  }

  return app
}

const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : ''
if (invokedFile === fileURLToPath(import.meta.url)) {
  createApp().listen(PORT, HOST, () => {
    console.log(`Stepwise API listening on http://${HOST}:${PORT}`)
  })
}
