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
  assert.ok(request.init.signal, 'provider calls have an application timeout');
});

test('OpenCode Go client retries transient failures and validates provider output', async () => {
  let calls = 0;
  const client = new OpenCodeGoClient({
    apiKey: 'test-key',
    model: 'test-model',
    baseUrl: 'https://example.test/v1',
    timeoutMs: 100,
    fetchImpl: async () => {
      calls += 1;
      if (calls < 3) return new Response('', { status: 503 });
      return new Response(JSON.stringify({ model: 'test-model', choices: [{ message: { content: 'ok' } }] }), { status: 200 });
    },
  });
  assert.equal((await client.complete([{ role: 'user', content: 'retry me' }])).content, 'ok');
  assert.equal(calls, 3);
});

test('OpenCode Go client rejects unsafe provider configuration and malformed messages', async () => {
  assert.throws(() => new OpenCodeGoClient({ apiKey: 'x', model: 'm', baseUrl: 'file:///tmp' }), /absolute http\(s\) URL/);
  const client = new OpenCodeGoClient({ apiKey: 'x', model: 'm', baseUrl: 'https://example.test' });
  assert.rejects(client.complete([{ role: 'user', content: '' }]), /invalid/);
});
