import { randomUUID } from 'node:crypto';

// Writes one JSON line per request. Never logs bodies, headers or query strings.
export function createRequestLogger({ log }) {
  return function requestLogger(req, res, next) {
    const startedAt = Date.now();
    res.locals.requestId = randomUUID();
    res.set('X-Request-Id', res.locals.requestId);

    res.on('finish', () => {
      log(
        JSON.stringify({
          request_id: res.locals.requestId,
          method: req.method,
          // The route pattern, not the raw URL, which could contain anything.
          route: req.route?.path ?? 'unmatched',
          status: res.statusCode,
          duration_ms: Date.now() - startedAt,
          success: res.statusCode < 400,
          category: res.locals.category ?? null,
        }),
      );
    });

    next();
  };
}
