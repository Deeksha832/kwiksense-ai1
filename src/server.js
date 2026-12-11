import 'dotenv/config';
import OpenAI from 'openai';
import { createApp } from './app.js';
import { createClassifier } from './services/classifier.service.js';

const { OPENAI_API_KEY, OPENAI_MODEL, OPENAI_TIMEOUT_MS = '10000', PORT = '3000' } = process.env;

// Fail at startup, not on the first customer request.
if (!OPENAI_API_KEY || !OPENAI_MODEL) {
  console.error('Set OPENAI_API_KEY and OPENAI_MODEL (copy .env.example to .env).');
  process.exit(1);
}

const timeoutMs = Number(OPENAI_TIMEOUT_MS);
if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
  console.error('OPENAI_TIMEOUT_MS must be a positive whole number.');
  process.exit(1);
}

const client = new OpenAI({ apiKey: OPENAI_API_KEY });
const classify = createClassifier({ client, model: OPENAI_MODEL, timeoutMs });

createApp({ classify, log: console.log }).listen(Number(PORT), () => {
  console.log(`KwikSense AI listening on http://localhost:${PORT}`);
});
