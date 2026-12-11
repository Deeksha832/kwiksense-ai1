# Notes

## AI-generated code: risk areas
These are **examples to verify**, not claims about what happened while writing this project.

1. **Hidden SDK retries.** Generated code often adds its own retry loop and forgets the OpenAI SDK
   already retries twice. Review: set `maxRetries: 0`. Verify: tests assert exactly two calls.
2. **Async errors in Express 4.** A thrown error in an `async` handler may never reach the error
   middleware, leaving the request hanging. Review: `try/catch` with `next(error)`.
   Verify: the 502 and 504 tests.
3. **Trusting model output.** Code may `JSON.parse` the reply and return it as is.
   Review: strict Zod schema plus the `needs_human` rule in JavaScript.
   Verify: malformed, unknown-category and low-confidence tests.

## Trade-offs
- Any failure is retried once, including ones that will not recover (such as a wrong API key).
  Simple, but wasteful. Next step: retry only timeouts, 429, 5xx and bad output.
- Retry is immediate, with no backoff. This is weak against rate limits.
- Worst-case latency is about two timeouts (20s by default).
- Chat Completions with a JSON schema: widely supported, but needs a structured-output model.
- Model confidence is self-reported and not calibrated, so 0.6 is a starting point to tune.
- `order_id` is not checked against the message or an order system, so it could be wrong.
- No auth or rate limiting (out of scope). Do not expose this publicly as is.
- `merchant_id` is not sent to the model; it is only stored on review items.
- The service detects SDK timeouts by class name, so it does not import `openai`. This keeps the
  evaluation independent, but would need updating if the SDK renamed the class.
- The evaluation dataset is small and written alongside the prompt (they share some phrases),
  so even a real run on it would be optimistic.

## Scaling to one million requests per week
That is about 1.7 requests per second on average. Plan for peaks, for example 10x (about 17 per second).

1. Run several stateless instances behind a load balancer with health checks.
2. Check OpenAI rate limits (requests and tokens per minute); add backoff with jitter,
   a concurrency limit and a circuit breaker.
3. Control cost: use the smallest model that passes evaluation, keep the prompt short,
   track tokens per merchant.
4. Add per-merchant rate limits and authentication so one merchant cannot use all capacity.
5. Add monitoring: latency percentiles, 502/504 rate, retry rate, category mix, human-escalation rate.
   For non-urgent traffic, consider a queue with workers.

## Evaluating accuracy
1. **Labelled test set**: a few hundred real, anonymised messages (English, Hindi, Hinglish).
   Measure precision, recall, F1 per category and a confusion matrix. Re-run on every prompt
   or model change.
2. **Calibration check**: group predictions by confidence and compare with actual accuracy.
   Use this to tune the 0.6 threshold.
3. **Human review sampling**: agents check a sample of live results and escalations;
   track the correction rate and add mistakes to the test set.

## Changes for production scale
- Review queue: a database or durable queue, with pagination, assignment and retention rules.
- Authentication and roles on the review endpoints; mask personal data in messages.
- Feed corrections into the evaluation set, and block prompt or model changes that lower scores.
- Structured logging library, metrics and alerts; escalation rate per merchant and language.
- Separate readiness check for dependencies, alongside `/health`.
