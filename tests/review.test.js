import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createReviewStore, getEscalationReasons } from '../src/services/review.store.js';

const result = (changes = {}) => ({
  category: 'OTHER',
  confidence: 0.4,
  order_id: null,
  needs_human: true,
  reason: 'The message is unclear.',
  ...changes,
});

let classify;
let logs;
let app;

beforeEach(() => {
  classify = jest.fn().mockResolvedValue(result());
  logs = [];
  app = createApp({ classify, log: (line) => logs.push(line) });
});

const classifyMessage = (message = 'private text 9999') =>
  request(app).post('/classify').send({ message, merchant_id: 'm_001' });

const pending = async () => (await request(app).get('/reviews/pending')).body.reviews;

const correct = (id, body) => request(app).post(`/reviews/${id}/correction`).send(body);

describe('review queue', () => {
  test('queues an escalated result without changing the response', async () => {
    const res = await classifyMessage();

    expect(res.body).toEqual(result());
    const [review] = await pending();
    expect(review.request_id).toBe(res.headers['x-request-id']);
    expect(review.predicted_category).toBe('OTHER');
    expect(review.corrected_category).toBe(null);
    expect(review.escalation_reasons).toEqual(['low_confidence', 'category_other']);
  });

  test('does not queue a result that needs no human', async () => {
    classify.mockResolvedValue(
      result({ category: 'ORDER_STATUS', confidence: 0.9, needs_human: false }),
    );

    await classifyMessage();

    expect(await pending()).toEqual([]);
  });

  test('stores the correction separately and removes it from pending', async () => {
    await classifyMessage();
    const [{ id }] = await pending();

    const res = await correct(id, { corrected_category: 'PRODUCT_QUERY' });

    expect(res.status).toBe(200);
    expect(res.body.predicted_category).toBe('OTHER');
    expect(res.body.corrected_category).toBe('PRODUCT_QUERY');
    expect(res.body.status).toBe('reviewed');
    expect(await pending()).toEqual([]);
    expect((await correct(id, { corrected_category: 'OTHER' })).status).toBe(409);
  });

  test.each([
    ['unknown category', { corrected_category: 'SPAM' }],
    ['missing field', {}],
    ['extra field', { corrected_category: 'OTHER', extra: 1 }],
  ])('rejects %s', async (_name, body) => {
    await classifyMessage();
    const [{ id }] = await pending();

    const res = await correct(id, body);

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_INPUT');
  });

  test('returns 404 for an unknown review', async () => {
    const res = await correct('nope', { corrected_category: 'OTHER' });

    expect(res.status).toBe(404);
  });

  test('drops the oldest review when full', () => {
    const store = createReviewStore({ maxReviews: 2 });
    ['a', 'b', 'c'].forEach((message) => store.add({ message, result: result() }));

    expect(store.listPending().map((review) => review.message)).toEqual(['b', 'c']);
  });

  test('records when only the model asked for a human', () => {
    const reasons = getEscalationReasons(result({ category: 'CANCELLATION', confidence: 0.9 }));

    expect(reasons).toEqual(['model_requested']);
  });
});

describe('health and logging', () => {
  test('GET /health', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('logs request details without the message', async () => {
    await classifyMessage();

    const entry = JSON.parse(logs[0]);
    expect(entry.route).toBe('/classify');
    expect(entry.category).toBe('OTHER');
    expect(entry.success).toBe(true);
    expect(typeof entry.duration_ms).toBe('number');
    expect(typeof entry.request_id).toBe('string');
    expect(logs.join()).not.toContain('private text');
  });

  test('logs failures', async () => {
    await request(app).post('/classify').send({});

    expect(JSON.parse(logs[0]).success).toBe(false);
  });
});
