# Stepwise — Socratic DSA Tutor

A responsive React + TypeScript learning workspace built with Vite and an
Express server. The tutor uses Gemini's Interactions API with
`gemini-3.5-flash-lite` for contextual replies while the app tracks the
learner's current stage and session progress.

The top-bar text-size controls adjust the whole app, the tutor, or the
sidebar and learning content independently. The learning sidebar can also be
collapsed and expanded.

## Run locally

```sh
npm install
npm run dev
```

On first launch, enter a Gemini API key from
[Google AI Studio](https://aistudio.google.com/app/apikey). The app checks the
key before opening the tutor. The key is kept in browser memory, sent only to
the local Express server, and forwarded to Google in a request header. It is
not written to local storage, files, or logs, and is cleared when the page is
reloaded. Do not paste the key into chat or commit it.
If Google rejects the key, the dialog displays the provider's error detail
while redacting the submitted key.

The Express endpoint sends the active stage, session progress, recent chat
history, and learner notes to Gemini on each chat request. Interactions use
`store: false`; the app supplies its in-memory chat history on every turn. The
system instruction asks Gemini to answer unrelated general questions normally
while preserving the exercise's staged hints and reveal gate.

## Build and run in production mode

```sh
npm run build
npm start
```

The server serves the production build and the `/api` endpoints on port 3001
by default. Set `PORT` and `HOST` as needed when deploying.

## Deploy on Netlify

Netlify serves static builds from `dist/` and does not run `server.mjs`.
This repo includes `netlify.toml` and Netlify Functions under
`netlify/functions/` (`validate-key.mjs` and `chat.mjs`) that reuse the shared
handlers in `lib/tutor-api.mjs` at `/api/validate-key` and `/api/chat`.

Note: Netlify's free plan limits synchronous functions to 10 seconds. If Gemini
chat replies ever time out on Netlify, deploy `server.mjs` on a Node host (such
as Render, Railway, or Fly.io) instead.

## Checks

```sh
npm test
npm run lint
```

The browser checklist for pseudocode is intentionally lightweight and does not
prove correctness. Gemini replies are also subject to model limitations; review
generated explanations and code.
