import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { submit } from '../lib/handler.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' });

const ENV = {
  GH_APP_ID: '123',
  GH_PRIVATE_KEY: PRIVATE_KEY,
  GH_INSTALLATION_ID: '456',
  DISCUSSION_IDS: '{"general":"D_1"}',
};

const PAYLOAD = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  type: 'general',
  message: 'Hello from the test suite, this is long enough.',
  elapsedMs: 9000,
};

function fakeGitHub(calls) {
  return async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith('/access_tokens')) {
      return new Response(
        JSON.stringify({ token: 'ghs_test', expires_at: '2030-01-01T00:00:00Z' }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      );
    }
    if (String(url) === 'https://api.github.com/graphql') {
      return new Response(
        JSON.stringify({ data: { addDiscussionComment: { comment: { id: 'C_1' } } } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };
}

describe('submit pipeline', () => {
  let originalFetch;
  let calls;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    calls = [];
    globalThis.fetch = fakeGitHub(calls);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('mints an installation token and adds one discussion comment', async () => {
    const result = await submit(PAYLOAD, ENV);
    assert.deepEqual(result, { success: true });

    const graphql = calls.find((call) => call.url === 'https://api.github.com/graphql');
    assert.ok(graphql);
    const body = JSON.parse(graphql.options.body);
    assert.equal(body.variables.discussionId, 'D_1');
    assert.match(body.variables.body, /^\*\*Name:\*\* Ada Lovelace$/m);
    assert.equal(graphql.options.headers.Authorization, 'Bearer ghs_test');
  });

  it('falls back to the request origin host as the site identifier', async () => {
    await submit(PAYLOAD, ENV, { origin: 'https://docs.example.com' });
    const graphql = calls.find((call) => call.url === 'https://api.github.com/graphql');
    const body = JSON.parse(graphql.options.body);
    assert.match(body.variables.body, /^\*\*Site:\*\* docs\.example\.com$/m);
  });

  it('prefers an explicit site identifier over the origin fallback', async () => {
    await submit({ ...PAYLOAD, site: 'marketing-site' }, ENV, { origin: 'https://docs.example.com' });
    const graphql = calls.find((call) => call.url === 'https://api.github.com/graphql');
    const body = JSON.parse(graphql.options.body);
    assert.match(body.variables.body, /^\*\*Site:\*\* marketing-site$/m);
  });

  it('rejects an invalid submission before calling GitHub', async () => {
    await assert.rejects(() => submit({ ...PAYLOAD, email: 'nope' }, ENV), /valid email/);
    assert.equal(calls.length, 0);
  });
});
