# HLD: KwikSense AI (GoKwik Kwikstart assignment)

This file is the handoff document. A new session can continue from this file plus the source.

## 1. Goal
`POST /classify` takes a customer message and returns a validated classification.

Stack: Node.js 20+, ES Modules, Express 4, OpenAI Node SDK 6, Zod 3, Jest + Supertest, dotenv.
Out of scope: frontend, database, auth, batch endpoint, caching.

## 2. API contract
Request: `{ "message": string (1-2000 chars after trim), "merchant_id"?: string }`

200: `{ "category", "confidence", "order_id", "needs_human", "reason" }`

Errors: `{ "error": { "code", "message" } }`

| Status | Code | When |
|---|---|---|
| 422 | INVALID_INPUT | bad fields, bad JSON, body too large |
| 502 | LLM_ERROR | API failure, refusal, malformed or invalid output |
| 504 | LLM_TIMEOUT | the last attempt timed out |
| 404 | NOT_FOUND | unknown route (extra) |
| 500 | INTERNAL_ERROR | unexpected bug (extra) |

Categories: ORDER_STATUS, CANCELLATION, RETURN_REFUND, ADDRESS_CHANGE, PAYMENT_ISSUE, PRODUCT_QUERY, OTHER.

## 3. Request flow
```
client
  -> express.json()                       app.js
  -> POST /classify                       routes/classify.routes.js
       validate input (Zod)               schemas/classify.schema.js
  -> classify(message)                    services/classifier.service.js
       call OpenAI (strict JSON schema, timeout, SDK retries off)
       JSON.parse -> Zod validate
       on any failure: retry exactly once
       apply needs_human rule
  -> 200 JSON
any thrown error -> errorHandler          middleware/error.middleware.js
```

## 4. Files
| File | Responsibility |
|---|---|
| src/server.js | load .env, check config, create OpenAI client, listen |
| src/app.js | build the Express app from a `classify` function |
| src/routes/classify.routes.js | validate input, call classify, respond |
| src/services/classifier.service.js | prompt, OpenAI call, retry, output validation, business rule |
| src/schemas/classify.schema.js | categories, Zod schemas, JSON schema for OpenAI |
| src/middleware/error.middleware.js | AppError and one error format |
| tests/classify.test.js | API tests with a fake OpenAI client |
| src/middleware/request-logger.middleware.js | request ID and one log line per request |
| src/services/review.store.js | in-memory review queue and escalation reasons |
| src/routes/review.routes.js | pending list and correction endpoints |
| evaluation/ | dataset, scripted mock answers, mock client, metrics, report, run.js |
| tests/review.test.js, tests/evaluation.test.js | tests for the new features |

## 5. Key decisions
- **Dependency injection**: `createApp({ classify })` and `createClassifier({ client, model })`.
  Tests pass a fake client, so no module mocking (awkward with ES Modules) and no API key.
- **maxRetries: 0** on the SDK. It retries twice by default, which would break "retry exactly once".
- **Retry any failure once** (API error, timeout, bad output), as the spec says.
  Worst case latency is 2 x OPENAI_TIMEOUT_MS (default 10s each).
- **Validate twice**: the JSON schema guides the model, Zod enforces in our code (including the 0-1 range).
- **needs_human**: `llm.needs_human || confidence < 0.6 || category === 'OTHER'`.
  The backend can only escalate, never cancel the model's escalation.
- **No temperature setting**: some models reject it, and the model name is configurable.
- merchant_id is validated but not sent to the model (not needed to classify).

## 6. Config
OPENAI_API_KEY (required), OPENAI_MODEL (required), PORT (3000), OPENAI_TIMEOUT_MS (10000).

## 7. Possible small changes (for the live interview)
- New category: add to `CATEGORIES` in the schema file and describe it in the prompt.
- Change the human threshold: `HUMAN_CONFIDENCE_THRESHOLD` in the service.
- Also escalate payment issues: add a condition in `applyBusinessRules`.
- Echo merchant_id: add it to the response in the route.
- Drop an order_id that does not appear in the message: check in `applyBusinessRules`
  (it would then also need the message).

## 8. KwikSense AI extension (v1.1)
Product: **KwikSense AI**, "Intelligent Customer Support Classification & Decision Engine".
Rules: keep the `POST /classify` contract and existing tests; no frontend, database, auth, caching,
new dependencies or real OpenAI calls; no fake packages or stand-ins.

### 8.1 Hinglish and Indian D2C
- Better `SYSTEM_PROMPT`: languages, spelling mistakes, commerce terms, tie-break rules.
- Dataset messages must not be copied into the prompt (that would inflate real evaluation).

### 8.2 Evaluation lab (offline, not imported by `src/`)
```
dataset.json (message, expected) --> evaluate.js --> real createClassifier --> mock client
                                                                  (mock-responses.json)
                                  report: accuracy, confusion matrix, escalation rate,
                                          invalid outputs, wrong examples
```
Mock answers are hand-written, with deliberate mistakes. Scores say nothing about a real model.

### 8.3 Human review
```
POST /classify -> result.needs_human ? reviewStore.add(...) : nothing   (response unchanged)
GET  /reviews/pending            -> { reviews: [...] }
POST /reviews/:id/correction     { corrected_category } -> updated review
```
- In memory, max 500 items (oldest dropped), lost on restart, one process only.
- Keeps `predicted_category` and `corrected_category` separately, plus `escalation_reasons`.
- Errors: 422 INVALID_INPUT, 404 NOT_FOUND, 409 ALREADY_REVIEWED.
- No auth: these endpoints expose customer messages, so local demo only.
- Failed classifications (502/504) are not queued.

### 8.4 Health and logging
- `GET /health` -> `{ "status": "ok" }` (process is up; does not call OpenAI).
- One JSON log line per request: request_id, method, route, status, duration_ms, success, category.
  Never the message, headers or key. `X-Request-Id` is returned as a response header.

### 8.5 One refactor
The classifier service no longer imports `openai`; it detects timeouts by the error class name.
Only `server.js` depends on the SDK, so the evaluation runs without it.

## 9. Status (2026-12-11)
- [x] v1.0 classifier, tests and docs.
- [x] v1.1 features in section 8, tests, README and NOTES written.
- [x] Ran here with real Zod only: `npm run evaluate`; direct checks of review store, correction
      schema, logger function and timeout mapping; syntax check of all JS files.
- [ ] **Not run: `npm test` (Jest/Supertest) and the server (Express/OpenAI).** Installs were blocked.
      (v1.0 had passed 20 tests against stand-ins only, never the real packages.)
- [ ] Next: `npm install && npm test`, fix anything that fails, then one real call with a key.
- Mock evaluation baseline: 16/20, 1 failed, 3 invalid outputs, 5/19 escalated.

To resume in a new session: attach the project zip and say
"Read HLD.md and continue from the Status section."
