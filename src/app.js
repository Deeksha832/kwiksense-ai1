import express from 'express';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { createRequestLogger } from './middleware/request-logger.middleware.js';
import { createClassifyRouter } from './routes/classify.routes.js';
import { createReviewRouter } from './routes/review.routes.js';
import { createReviewStore } from './services/review.store.js';

// Builds the app without listening, so tests can use it directly.
export function createApp({ classify, reviewStore = createReviewStore(), log = () => {} }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(createRequestLogger({ log })); // first, so bad JSON is logged too
  app.use(express.json());
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.use(createClassifyRouter({ classify, reviewStore }));
  app.use(createReviewRouter({ reviewStore }));
  app.use(notFoundHandler);
  app.use(errorHandler); // must be last

  return app;
}
