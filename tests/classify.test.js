import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { APIConnectionTimeoutError } from 'openai';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createClassifier } from '../src/services/classifier.service.js';

const validOutput = {
  category: 'ORDER_STATUS',
  confidence: 0.95,
  order_id: 'GK12345',
  needs_human: false,
  reason: 'Customer asks when the order will arrive.',
};

// Shapes a value like an OpenAI chat completion.
const completion = (content) => ({ choices: [{ message: { content } }] });
const reply = (changes = {}) => completion(JSON.stringify({ ...validOutput, ...changes }));

let create; // the fake OpenAI method
let app;

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  create = jest.fn();
  const client = { chat: { completions: { create } } };
  const classify = createClassifier({ client, model: 'test-model', timeoutMs: 1000 });
  app = createApp({ classify });
});

const post = (body) => request(app).post('/classify').send(body);

describe('valid classification', () => {
  test('returns the classification and calls OpenAI correctly', async () => {
    create.mockResolvedValue(reply());

    const res = await post({ message: '  Order #GK12345 kab aayega?  ', merchant_id: 'm_001' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(validOutput);
    expect(create).toHaveBeenCalledTimes(1);

    const [params, options] = create.mock.calls[0];
    expect(params.model).toBe('test-model');
    expect(params.messages[1].content).toBe('Order #GK12345 kab aayega?');
    expect(params.response_format.type).toBe('json_schema');
    expect(options).toEqual({ timeout: 1000, maxRetries: 0 });
  });
});

describe('invalid input', () => {
  test.each([
    ['missing message', {}],
    ['blank message', { message: '   ' }],
    ['message too long', { message: 'a'.repeat(2001) }],
    ['message not a string', { message: 123 }],
    ['merchant_id not a string', { message: 'hi', merchant_id: 7 }],
  ])('%s returns 422', async (_name, body) => {
    const res = await post(body);

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_INPUT');
    expect(create).toHaveBeenCalledTimes(0);
  });

  test('broken request JSON returns 422', async () => {
    const res = await request(app)
      .post('/classify')
      .set('Content-Type', 'application/json')
      .send('{"message":');

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_INPUT');
  });
});

describe('invalid LLM response', () => {
  test.each([
    ['malformed JSON', completion('not json {')],
    ['empty content', completion(null)],
    ['unknown category', reply({ category: 'SPAM' })],
    ['confidence above 1', reply({ confidence: 1.5 })],
    ['empty reason', reply({ reason: ' ' })],
    ['extra field', reply({ extra: true })],
  ])('%s returns 502 after one retry', async (_name, response) => {
    create.mockResolvedValue(response);

    const res = await post({ message: 'where is my order' });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('LLM_ERROR');
    expect(create).toHaveBeenCalledTimes(2);
  });
});

describe('retry and failures', () => {
  test('succeeds when only the first attempt fails', async () => {
    create.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(reply());

    const res = await post({ message: 'where is my order' });

    expect(res.status).toBe(200);
    expect(create).toHaveBeenCalledTimes(2);
  });

  test('API failure returns 502 without internal details', async () => {
    create.mockRejectedValue(new Error('secret-key-123'));

    const res = await post({ message: 'where is my order' });

    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain('secret-key-123');
    expect(create).toHaveBeenCalledTimes(2);
  });

  test('timeout returns 504', async () => {
    create.mockRejectedValue(new APIConnectionTimeoutError());

    const res = await post({ message: 'where is my order' });

    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe('LLM_TIMEOUT');
    expect(create).toHaveBeenCalledTimes(2);
  });
});

describe('needs_human business rule', () => {
  test.each([
    ['low confidence', { confidence: 0.59 }, true],
    ['category OTHER', { category: 'OTHER' }, true],
    ['confidence exactly 0.6', { confidence: 0.6 }, false],
    ['model asked for a human', { needs_human: true }, true],
  ])('%s', async (_name, changes, expected) => {
    create.mockResolvedValue(reply(changes));

    const res = await post({ message: 'help' });

    expect(res.body.needs_human).toBe(expected);
  });
});
