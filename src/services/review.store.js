import { randomUUID } from 'node:crypto';
import { HUMAN_CONFIDENCE_THRESHOLD } from './classifier.service.js';

const MAX_REVIEWS = 500;

// Explains in plain codes why a result was sent to a human.
export function getEscalationReasons(result) {
  const reasons = [];
  if (result.confidence < HUMAN_CONFIDENCE_THRESHOLD) reasons.push('low_confidence');
  if (result.category === 'OTHER') reasons.push('category_other');
  if (reasons.length === 0) reasons.push('model_requested');
  return reasons;
}

// Demo only: kept in memory, so everything is lost when the process restarts.
export function createReviewStore({ maxReviews = MAX_REVIEWS } = {}) {
  const reviews = new Map(); // a Map remembers insertion order

  function add({ requestId, message, merchantId, result }) {
    const review = {
      id: randomUUID(),
      request_id: requestId,
      status: 'pending',
      message,
      merchant_id: merchantId ?? null,
      predicted_category: result.category,
      corrected_category: null,
      confidence: result.confidence,
      order_id: result.order_id,
      reason: result.reason,
      escalation_reasons: getEscalationReasons(result),
      created_at: new Date().toISOString(),
      reviewed_at: null,
    };
    reviews.set(review.id, review);

    // Limit memory use by dropping the oldest entry.
    if (reviews.size > maxReviews) {
      reviews.delete(reviews.keys().next().value);
    }
    return review;
  }

  function listPending() {
    return [...reviews.values()].filter((review) => review.status === 'pending');
  }

  function get(id) {
    return reviews.get(id);
  }

  // predicted_category is never overwritten.
  function correct(id, correctedCategory) {
    const review = reviews.get(id);
    review.corrected_category = correctedCategory;
    review.status = 'reviewed';
    review.reviewed_at = new Date().toISOString();
    return review;
  }

  return { add, listPending, get, correct };
}
