import { Router } from 'express';
import { AppError } from '../middleware/error.middleware.js';
import { requestSchema } from '../schemas/classify.schema.js';

export function createClassifyRouter({ classify, reviewStore }) {
  const router = Router();

  router.post('/classify', async (req, res, next) => {
    try {
      const input = requestSchema.safeParse(req.body);
      if (!input.success) {
        throw new AppError(422, 'INVALID_INPUT', input.error.issues[0].message);
      }

      const result = await classify(input.data.message);
      res.locals.category = result.category; // picked up by the request logger

      if (result.needs_human) {
        reviewStore.add({
          requestId: res.locals.requestId,
          message: input.data.message,
          merchantId: input.data.merchant_id,
          result,
        });
      }

      res.json(result);
    } catch (error) {
      // Express 4 does not catch errors from async handlers by itself.
      next(error);
    }
  });

  return router;
}
