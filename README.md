# KwikSense AI

**Intelligent Customer Support Classification & Decision Engine.**
An Express API that classifies customer messages with OpenAI, validates the result and sends
uncertain cases to a human.
Design details: [HLD.md](HLD.md). Trade-offs and scaling: [NOTES.md](NOTES.md).

## Install and run

Needs Node.js 20 or newer.

1. `cd kwikstart-classifier`
2. `npm install`
3. `cp .env.example .env`
4. Put your values in `.env` (see below).
5. `npm start`

## Environment variables

| Name | Required | Default | Meaning |
|---|---|---|---|
| OPENAI_API_KEY | yes | | your OpenAI key |
| OPENAI_MODEL | yes | | exact model name; must support structured outputs |
| PORT | no | 3000 | server port |
| OPENAI_TIMEOUT_MS | no | 10000 | timeout per attempt |

## Sample request

```bash
curl -i http://localhost:3000/classify \
  -H 'Content-Type: application/json' \
  -d '{"message":"Mera order kab aayega? Order #GK12345 placed 5 days ago","merchant_id":"m_001"}'
```

Example response (illustrative; confidence and reason vary by model):

```json
{
  "category": "ORDER_STATUS",
  "confidence": 0.96,
  "order_id": "GK12345",
  "needs_human": false,
  "reason": "The customer is asking when their order will arrive."
}
```

Errors always look like this:

```json
{ "error": { "code": "INVALID_INPUT", "message": "message must be 1-2000 characters" } }
```

422 `INVALID_INPUT`, 502 `LLM_ERROR`, 504 `LLM_TIMEOUT`.

## Tests

```bash
npm test
```

The OpenAI client is faked, so no API key is needed and no real calls are made.

## Endpoints

| Method and path | Purpose |
|---|---|
| `POST /classify` | classify a message |
| `GET /health` | process is running (does not check OpenAI) |
| `GET /reviews/pending` | list results waiting for a human |
| `POST /reviews/:id/correction` | submit the right category |

## Hinglish and Indian D2C support

The prompt asks the model to handle English, Hindi (Devanagari or Latin script) and Hinglish,
spelling mistakes and informal wording, and explains terms such as UPI, COD, prepaid, delivery
partner and parcel. It also gives tie-break rules for messages with several intents.
The model does the classification; there is no keyword matching in the code.
How well this works has **not** been measured with a real model yet.

## Evaluation lab

```bash
npm run evaluate     # no API key needed
```

It runs the 20 messages in `evaluation/dataset.json` through the real classifier (validation,
retry and `needs_human` rule) with a fake client that replays `evaluation/mock-responses.json`.
It prints accuracy, a confusion matrix, human escalation rate, invalid output count and every
wrong example.

| | Mock evaluation (included) | Real model evaluation (not included) |
|---|---|---|
| Answers come from | a hand-written file with deliberate mistakes | the OpenAI model |
| Shows | the pipeline and metrics work | how good the prompt and model are |
| Cost and repeatability | free, identical every run | paid, can vary between runs |

**The mock numbers are not model accuracy.** For a real run, `evaluation/run.js` would pass a real
OpenAI client to `runEvaluation` and set the model name in `evaluate.js`.

## Human review workflow

1. A result is escalated if confidence is below 0.6, the category is OTHER, or the model asks.
2. Escalated results are queued. The `/classify` response does not change.
3. An agent lists them, then submits a correction:

```bash
curl http://localhost:3000/reviews/pending
curl http://localhost:3000/reviews/REVIEW_ID/correction \
  -H 'Content-Type: application/json' \
  -d '{"corrected_category":"PRODUCT_QUERY"}'
```

`predicted_category` and `corrected_category` are stored separately, with the model's reason and
`escalation_reasons`. Errors: 422 invalid category, 404 unknown id, 409 already corrected.

### Limitations of the in-memory queue
- Everything is lost on restart or redeploy.
- Each server instance has its own queue.
- Only 500 items are kept; the oldest is dropped, even if still pending.
- No authentication, and the list includes customer messages. **Local demo only.**
- Corrections are stored but do not change the model or prompt.

## Request logs

One JSON line per request with request ID, route, status, duration, success and category.
Messages and API keys are not logged. The ID is also returned in the `X-Request-Id` header.
