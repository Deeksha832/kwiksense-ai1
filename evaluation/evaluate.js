import { CATEGORIES } from '../src/schemas/classify.schema.js';
import { createClassifier } from '../src/services/classifier.service.js';

export const FAILED = 'FAILED';

// JSON.parse throws SyntaxError and Zod throws ZodError for unusable model output.
const isInvalidOutput = (error) => error.name === 'SyntaxError' || error.name === 'ZodError';

// Runs every dataset message through the real classifier with the given client.
export async function runEvaluation({ dataset, client }) {
  let invalidOutputs = 0;
  const classify = createClassifier({
    client,
    model: 'mock-model',
    onAttemptError: (error) => {
      if (isInvalidOutput(error)) invalidOutputs += 1;
    },
  });

  const rows = [];
  // One at a time keeps the counting simple.
  for (const item of dataset) {
    try {
      const result = await classify(item.message);
      rows.push({ ...item, predicted: result.category, needsHuman: result.needs_human });
    } catch {
      rows.push({ ...item, predicted: FAILED, needsHuman: false });
    }
  }

  return { ...summarise(rows), invalidOutputs };
}

export function summarise(rows) {
  // matrix[expected][predicted] = count
  const columns = [...CATEGORIES, FAILED];
  const matrix = Object.fromEntries(
    CATEGORIES.map((expected) => [expected, Object.fromEntries(columns.map((c) => [c, 0]))]),
  );
  for (const row of rows) matrix[row.expected][row.predicted] += 1;

  const classified = rows.filter((row) => row.predicted !== FAILED);
  const wrong = rows.filter((row) => row.predicted !== row.expected);
  const escalated = classified.filter((row) => row.needsHuman).length;

  return {
    total: rows.length,
    correct: rows.length - wrong.length,
    // Failed messages count against accuracy.
    accuracy: rows.length ? (rows.length - wrong.length) / rows.length : 0,
    failed: rows.length - classified.length,
    escalated,
    escalationRate: classified.length ? escalated / classified.length : 0,
    matrix,
    wrong,
  };
}
