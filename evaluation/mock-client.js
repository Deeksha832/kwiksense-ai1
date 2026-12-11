// A fake OpenAI client that replays hand-written answers. It does not classify anything.
// Each message has a list of answers: first attempt, then retry. The last one repeats.
export function createMockClient(dataset, responses) {
  const queues = new Map(dataset.map((item) => [item.message, [...responses[item.id]]]));

  return {
    chat: {
      completions: {
        create: async ({ messages }) => {
          const queue = queues.get(messages[1].content);
          const answer = queue.length > 1 ? queue.shift() : queue[0];
          // Strings are sent as they are, which lets us script broken output.
          const content = typeof answer === 'string' ? answer : JSON.stringify(answer);
          return { choices: [{ message: { content } }] };
        },
      },
    },
  };
}
