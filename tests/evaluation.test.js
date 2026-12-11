import { readFileSync } from 'node:fs';
import { describe, expect, test } from '@jest/globals';
import { runEvaluation, summarise } from '../evaluation/evaluate.js';
import { createMockClient } from '../evaluation/mock-client.js';
import { evaluateReport } from '../evaluation/report.js';
import { CATEGORIES } from '../src/schemas/classify.schema.js';
import { SYSTEM_PROMPT } from '../src/services/classifier.service.js';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const dataset = readJson('../evaluation/dataset.json');
const responses = readJson('../evaluation/mock-responses.json');

describe('Hinglish support', () => {
  test('prompt covers the languages and Indian commerce terms', () => {
    for (const term of ['Hindi', 'Hinglish', 'UPI', 'COD', 'prepaid', 'delivery partner']) {
      expect(SYSTEM_PROMPT).toContain(term);
    }
  });

  test('dataset is valid and not copied into the prompt', () => {
    expect(dataset.length).toBe(20);
    for (const item of dataset) {
      expect(CATEGORIES).toContain(item.expected);
      expect(SYSTEM_PROMPT).not.toContain(item.message);
    }
  });
});

describe('evaluation lab', () => {
  test('reports the scripted mock results', async () => {
    const client = createMockClient(dataset, responses);

    const summary = await runEvaluation({ dataset, client });

    expect(summary.total).toBe(20);
    expect(summary.correct).toBe(16);
    expect(summary.failed).toBe(1);
    expect(summary.invalidOutputs).toBe(3);
    expect(summary.wrong.map((row) => row.id)).toEqual(['m03', 'm12', 'm14', 'm20']);
    expect(summary.matrix.PRODUCT_QUERY.OTHER).toBe(1);
    expect(evaluateReport(summary)).toContain('MOCK RUN');
  });

  test('handles an empty list', () => {
    const summary = summarise([]);

    expect(summary.accuracy).toBe(0);
    expect(summary.escalationRate).toBe(0);
  });
});
