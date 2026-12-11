import { Router } from 'express';
import { AppError } from '../middleware/error.middleware.js';
import { CATEGORIES, correctionSchema } from '../schemas/classify.schema.js';

export function createReviewRouter({ reviewStore }) {
  const router = Router();

  router.get('/reviews/pending', (req, res) => {
    res.json({ reviews: reviewStore.listPending() });
  });

  // These handlers are not async, so Express catches thrown errors itself.
  router.post('/reviews/:id/correction', (req, res) => {
    const input = correctionSchema.safeParse(req.body);
    if (!input.success) {
      const message = `body must be { "corrected_category": one of ${CATEGORIES.join(', ')} }`;
      throw new AppError(422, 'INVALID_INPUT', message);
    }

    const review = reviewStore.get(req.params.id);
    if (!review) {
      throw new AppError(404, 'NOT_FOUND', 'review not found');
    }
    if (review.status === 'reviewed') {
      throw new AppError(409, 'ALREADY_REVIEWED', 'review has already been corrected');
    }

    res.json(reviewStore.correct(review.id, input.data.corrected_category));
  });

  return router;
}
