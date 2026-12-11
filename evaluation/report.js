const SHORT_NAMES = ['ORDER', 'CANCEL', 'RETURN', 'ADDR', 'PAY', 'PRODUCT', 'OTHER', 'FAILED'];

const percent = (value) => `${(value * 100).toFixed(1)}%`;

function formatMatrix(matrix) {
  const cell = (value) => String(value).padStart(8);
  const header = ''.padEnd(16) + SHORT_NAMES.map(cell).join('');
  const lines = Object.entries(matrix).map(
    ([expected, counts]) => expected.padEnd(16) + Object.values(counts).map(cell).join(''),
  );
  return [header, ...lines].join('\n');
}

export function evaluateReport(summary) {
  const wrong = summary.wrong.map(
    (row) => `  ${row.id}  expected ${row.expected}, got ${row.predicted}: "${row.message}"`,
  );

  return `KwikSense AI evaluation
*** MOCK RUN: scripted answers, no model was called. NOT a measure of real accuracy. ***

Messages:                       ${summary.total}
Accuracy (mock):                ${percent(summary.accuracy)} (${summary.correct}/${summary.total})
Human escalation rate (mock):   ${percent(summary.escalationRate)} (${summary.escalated}/${summary.total - summary.failed})
Invalid model outputs (tries):  ${summary.invalidOutputs}
Messages failed after retry:    ${summary.failed}

Confusion matrix (rows = expected, columns = predicted)
${formatMatrix(summary.matrix)}

Incorrect examples
${wrong.join('\n') || '  none'}`;
}
