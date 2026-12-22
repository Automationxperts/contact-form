import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { netlifyHandler, onRequestOptions, onRequestPost, vercelHandler } from '../lib/handler.js';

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
  message: 'Hello from the adapter test suite.',
  elapsedMs: 9000,
};

function mockResponse() {
  const headers = {};
  return {
    statusCode: null,
    body: null,
    headers,
    setHeader(key, value) {
      headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return {
        end: () => this,
        json: (body) => {
          this.body = body;
          return this;
        },
      };
    },
  };
}

function fakeGitHub(calls, { fail = false } = {}) {
  return async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith('/access_tokens')) {
      return new Response(
        JSON.stringify({ token: 'ghs_test', expires_at: '2030-01-01T00:00:00Z' }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      );
    }
    if (String(url) === 'https://api.github.com/graphql') {
      if (fail) {
        return new Response(
          JSON.stringify({ errors: [{ message: 'internal secret detail' }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: { addDiscussionComment: { comment: { id: 'C_1' } } } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };
}

describe('adapter request guards', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.ALLOWED_ORIGINS = 'https://site.example';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('rejects a cross-origin Vercel request', async () => {
    const res = mockResponse();
    await vercelHandler(
      { method: 'POST', headers: { origin: 'https://evil.test', host: 'forms.example' }, body: {} },
      res,
    );
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.error, 'Origin not allowed.');
  });

  it('returns 405 for a non-POST Netlify request', async () => {
    const result = await netlifyHandler({ httpMethod: 'GET', headers: {} });
    assert.equal(result.statusCode, 405);
  });

  it('answers Cloudflare preflight requests', async () => {
    const request = new Request('https://forms.example/api/github-submit', {
      method: 'OPTIONS',
      headers: { Origin: 'https://site.example' },
    });
    const response = await onRequestOptions({ request, env: { ALLOWED_ORIGINS: 'https://site.example' } });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://site.example');
  });

  it('returns 400 for malformed JSON on Cloudflare', async () => {
    const request = new Request('https://forms.example/api/github-submit', {
      method: 'POST',
      headers: { Origin: 'https://forms.example', 'Content-Type': 'application/json' },
      body: '{broken',
    });
    const response = await onRequestPost({ request, env: {} });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Invalid JSON body.' });
  });

  it('returns 400 for malformed JSON on Vercel', async () => {
    const res = mockResponse();
    await vercelHandler(
      { method: 'POST', headers: { origin: 'https://site.example', host: 'forms.example' }, body: '{broken' },
      res,
    );
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { error: 'Invalid JSON body.' });
  });
});

describe('adapter submission paths', () => {
  const originalEnv = { ...process.env };
  let originalFetch;
  let calls;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    calls = [];
    globalThis.fetch = fakeGitHub(calls);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it('handles a Cloudflare Pages POST and records the origin host', async () => {
    const request = new Request('https://forms.example/api/github-submit', {
      method: 'POST',
      headers: {
        Origin: 'https://forms.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(PAYLOAD),
    });
    const response = await onRequestPost({ request, env: { ...ENV } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true });

    const graphql = calls.find((call) => call.url === 'https://api.github.com/graphql');
    const body = JSON.parse(graphql.options.body);
    assert.match(body.variables.body, /^\*\*Site:\*\* forms\.example$/m);
  });

  it('handles a Vercel POST', async () => {
    process.env = { ...originalEnv, ...ENV, ALLOWED_ORIGINS: 'https://site.example' };
    const res = mockResponse();
    await vercelHandler(
      {
        method: 'POST',
        headers: { origin: 'https://site.example', host: 'forms.example' },
        body: PAYLOAD,
      },
      res,
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { success: true });
  });

  it('handles a Netlify POST with a string body', async () => {
    process.env = { ...originalEnv, ...ENV, ALLOWED_ORIGINS: 'https://site.example' };
    const result = await netlifyHandler({
      httpMethod: 'POST',
      headers: { origin: 'https://site.example', host: 'forms.example' },
      body: JSON.stringify(PAYLOAD),
    });
    assert.equal(result.statusCode, 200);
    assert.deepEqual(JSON.parse(result.body), { success: true });
  });

  it('hides upstream error details behind a generic 502', async () => {
    globalThis.fetch = fakeGitHub(calls, { fail: true });
    const request = new Request('https://forms.example/api/github-submit', {
      method: 'POST',
      headers: { Origin: 'https://forms.example', 'Content-Type': 'application/json' },
      body: JSON.stringify(PAYLOAD),
    });
    const response = await onRequestPost({ request, env: { ...ENV } });
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.doesNotMatch(body.error, /secret detail/i);
  });

  it('accepts DEBUG in any letter case', async () => {
    globalThis.fetch = fakeGitHub(calls, { fail: true });
    const request = new Request('https://forms.example/api/github-submit', {
      method: 'POST',
      headers: { Origin: 'https://forms.example', 'Content-Type': 'application/json' },
      body: JSON.stringify(PAYLOAD),
    });
    const response = await onRequestPost({ request, env: { ...ENV, DEBUG: 'TRUE' } });
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.match(body.error, /secret detail/);
  });
});
