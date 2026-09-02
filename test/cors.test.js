import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { corsHeaders, isOriginAllowed } from '../lib/cors.js';

const ALLOWED = ['https://example.com'];
const HOST = 'forms.example.com';

describe('corsHeaders', () => {
  it('omits Allow-Origin when no allow-list is configured and origins differ', () => {
    assert.equal(corsHeaders('https://evil.test', [], HOST)['Access-Control-Allow-Origin'], undefined);
  });

  it('echoes the origin for a same-origin request when no allow-list is configured', () => {
    assert.equal(
      corsHeaders('https://forms.example.com', [], HOST)['Access-Control-Allow-Origin'],
      'https://forms.example.com',
    );
  });

  it('echoes an allow-listed origin', () => {
    assert.equal(
      corsHeaders('https://example.com', ALLOWED, HOST)['Access-Control-Allow-Origin'],
      'https://example.com',
    );
  });

  it('ignores a trailing slash on the request origin', () => {
    assert.equal(
      corsHeaders('https://example.com/', ALLOWED, HOST)['Access-Control-Allow-Origin'],
      'https://example.com',
    );
  });

  it('omits Allow-Origin for a non-allow-listed origin', () => {
    assert.equal(corsHeaders('https://evil.test', ALLOWED, HOST)['Access-Control-Allow-Origin'], undefined);
  });

  it('supports an explicit wildcard', () => {
    assert.equal(corsHeaders('https://any.test', ['*'], HOST)['Access-Control-Allow-Origin'], '*');
  });

  it('always sets Vary: Origin so responses cache correctly', () => {
    assert.equal(corsHeaders('https://example.com', ALLOWED, HOST).Vary, 'Origin');
  });
});

describe('isOriginAllowed', () => {
  it('allows requests without an Origin header', () => {
    assert.equal(isOriginAllowed(undefined, ALLOWED, HOST), true);
  });

  it('rejects a cross-origin request when no allow-list is configured', () => {
    assert.equal(isOriginAllowed('https://evil.test', [], HOST), false);
  });

  it('allows a same-origin request when no allow-list is configured', () => {
    assert.equal(isOriginAllowed('https://forms.example.com', [], HOST), true);
  });

  it('allows anything when the wildcard is configured', () => {
    assert.equal(isOriginAllowed('https://evil.test', ['*'], HOST), true);
  });

  it('blocks an origin outside the allow-list', () => {
    assert.equal(isOriginAllowed('https://evil.test', ALLOWED, HOST), false);
  });

  it('allows an origin inside the allow-list', () => {
    assert.equal(isOriginAllowed('https://example.com', ALLOWED, HOST), true);
  });
});
