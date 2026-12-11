// An error that is safe to show to the client.
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

export function notFoundHandler(req, res) {
  sendError(res, 404, 'NOT_FOUND', 'route not found');
}

// Express recognises an error handler by its four arguments, so keep "next".
export function errorHandler(error, req, res, next) {
  if (error instanceof AppError) {
    return sendError(res, error.status, error.code, error.message);
  }

  // Errors thrown by express.json() (bad JSON, body too large) carry a "type".
  if (error.type && error.status >= 400 && error.status < 500) {
    return sendError(res, 422, 'INVALID_INPUT', 'request body must be valid JSON');
  }

  // Unknown bug: log it on the server, show the client nothing internal.
  console.error('Unexpected error:', error.name);
  return sendError(res, 500, 'INTERNAL_ERROR', 'something went wrong');
}
