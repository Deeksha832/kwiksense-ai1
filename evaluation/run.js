import { readFile } from 'node:fs/promises';
import { evaluateReport } from './report.js';
import { runEvaluation } from './evaluate.js';
import { createMockClient } from './mock-client.js';

const readJson = async (name) =>
  JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));

const dataset = await readJson('./dataset.json');
const client = createMockClient(dataset, await readJson('./mock-responses.json'));

console.log(evaluateReport(await runEvaluation({ dataset, client })));
