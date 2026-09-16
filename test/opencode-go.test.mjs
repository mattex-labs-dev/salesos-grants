import test from 'node:test';
import assert from 'node:assert/strict';
import { OpenCodeGoClient } from '../lib/ai/opencode-go.js';

test('OpenCode Go client sends an OpenAI-compatible chat request', async () => {
  let request;
  const client = new OpenCodeGoClient({
    apiKey: 'test-key',
    model: 'test-model',
    baseUrl: 'https://example.test/v1',
    fetchImpl: async (url, init) => {
      request = { url, init };
      return new Response(JSON.stringify({
        model: 'test-model',
        choices: [{ message: { content: 'draft' } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });

  const result = await client.complete([{ role: 'user', content: 'hello' }]);
  assert.equal(result.content, 'draft');
  assert.equal(request.url, 'https://example.test/v1/chat/completions');
  assert.equal(request.init.headers.Authorization, 'Bearer test-key');
  assert.deepEqual(JSON.parse(request.init.body), {
    model: 'test-model',
    messages: [{ role: 'user', content: 'hello' }],
  });
});
