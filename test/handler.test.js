import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { netlifyHandler, onRequestOptions, onRequestPost, vercelHandler } from '../lib/handler.js';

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
