import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { buildAutoReply } from '../lib/auto-reply.js';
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

  it('submits normally when optional GH_REPO_ID is a repository node ID', async () => {
    const result = await submit(PAYLOAD, {
      ...ENV,
      GH_REPO_ID: 'R_kgDONkYa8g',
    });
    assert.deepEqual(result, { success: true });
    const graphql = calls.find((call) => call.url === 'https://api.github.com/graphql');
    assert.ok(graphql);
  });

  it('uploads attachments with the upload token before adding the comment', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      const target = String(url);
      if (target.startsWith('https://uploads.github.com/user-attachments/assets')) {
        calls.push({ url: target, options });
        assert.equal(options.headers.Authorization, 'Bearer github_pat_upload');
        assert.equal(options.headers['Content-Type'], 'application/octet-stream');
        return new Response(
          JSON.stringify({ url: 'https://github.com/user-attachments/assets/shot-1' }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        );
      }
      return realFetch(url, options);
    };

    try {
      const result = await submit(
        {
          ...PAYLOAD,
          attachments: [
            { name: 'shot.png', type: 'image/png', data: Buffer.from('png-bytes').toString('base64') },
          ],
        },
        {
          ...ENV,
          GH_REPO_ID: '910564082',
          GH_UPLOAD_TOKEN: 'github_pat_upload',
        },
      );
      assert.deepEqual(result, { success: true });

      const uploadIndex = calls.findIndex((call) => call.url.startsWith('https://uploads.github.com/'));
      const graphqlIndex = calls.findIndex((call) => call.url === 'https://api.github.com/graphql');
      assert.ok(uploadIndex !== -1 && uploadIndex < graphqlIndex);
      assert.match(calls[uploadIndex].url, /repository_id=910564082/);
      assert.match(calls[uploadIndex].url, /name=shot\.png/);
      assert.ok(!calls.some((call) => call.url.includes('/installation/repositories')));

      const graphql = calls[graphqlIndex];
      const body = JSON.parse(graphql.options.body);
      assert.match(body.variables.body, /\*\*Attachments:\*\*/);
      assert.match(body.variables.body, /https:\/\/github\.com\/user-attachments\/assets\/shot-1/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('resolves a repository node ID to its numeric ID before attaching files', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      const target = String(url);
      if (target === 'https://api.github.com/graphql') {
        const body = JSON.parse(options.body);
        if (body.query.includes('RepositoryDatabaseId')) {
          calls.push({ url: target, options });
          assert.equal(options.headers.Authorization, 'Bearer github_pat_upload');
          return new Response(
            JSON.stringify({ data: { node: { databaseId: 910564082 } } }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
      }
      if (target.startsWith('https://uploads.github.com/user-attachments/assets')) {
        calls.push({ url: target, options });
        return new Response(
          JSON.stringify({ url: 'https://github.com/user-attachments/assets/shot-3' }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        );
      }
      return realFetch(url, options);
    };

    try {
      const result = await submit(
        {
          ...PAYLOAD,
          attachments: [
            { name: 'shot.png', type: 'image/png', data: Buffer.from('png-bytes').toString('base64') },
          ],
        },
        {
          ...ENV,
          GH_REPO_ID: 'R_kgDONkYa8g',
          GH_UPLOAD_TOKEN: 'github_pat_upload',
        },
      );
      assert.deepEqual(result, { success: true });

      const resolverIndex = calls.findIndex((call) =>
        call.url === 'https://api.github.com/graphql' &&
        JSON.parse(call.options.body).query.includes('RepositoryDatabaseId'),
      );
      const uploadIndex = calls.findIndex((call) =>
        call.url.startsWith('https://uploads.github.com/'),
      );
      const commentIndex = calls.findIndex((call) =>
        call.url === 'https://api.github.com/graphql' &&
        JSON.parse(call.options.body).query.includes('AddComment'),
      );
      assert.ok(resolverIndex !== -1 && resolverIndex < uploadIndex && uploadIndex < commentIndex);
      assert.match(calls[uploadIndex].url, /repository_id=910564082/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('requires upload configuration before trying to upload attachments', async () => {
    const attachment = {
      name: 'shot.png',
      type: 'image/png',
      data: Buffer.from('png-bytes').toString('base64'),
    };
    await assert.rejects(
      () => submit({ ...PAYLOAD, attachments: [attachment] }, ENV),
      /GH_UPLOAD_TOKEN/,
    );
    await assert.rejects(
      () =>
        submit(
          { ...PAYLOAD, attachments: [attachment] },
          { ...ENV, GH_UPLOAD_TOKEN: 'github_pat_upload' },
        ),
      /GH_REPO_ID/,
    );
    assert.equal(calls.length, 0);
  });

  it('returns a specific attachment error instead of a generic config error', async () => {
    const { onRequestPost } = await import('../lib/handler.js');
    const attachment = {
      name: 'shot.png',
      type: 'image/png',
      data: Buffer.from('png-bytes').toString('base64'),
    };
    const request = new Request('https://forms.example.com/api/github-submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://forms.example.com',
      },
      body: JSON.stringify({ ...PAYLOAD, attachments: [attachment] }),
    });
    const response = await onRequestPost({ request, env: ENV });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /attachments are not enabled/i);
    assert.equal(calls.length, 0);
  });

  it('sends an optional auto-reply after GitHub accepts the comment', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      const target = String(url);
      if (target === 'https://api.resend.com/emails') {
        calls.push({ url: target, options });
        return new Response(JSON.stringify({ id: 'email_1' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return realFetch(url, options);
    };

    try {
      const result = await submit(PAYLOAD, {
        ...ENV,
        RESEND_API_KEY: 're_test',
        AUTO_REPLY_FROM: 'Formz4u <formz4u@example.com>',
        AUTO_REPLY_SUBJECT: 'We got your message, {{name}}',
      });
      assert.deepEqual(result, { success: true });
      const resendIndex = calls.findIndex((call) => call.url === 'https://api.resend.com/emails');
      const graphqlIndex = calls.findIndex((call) => call.url === 'https://api.github.com/graphql');
      assert.ok(resendIndex > graphqlIndex);
      const body = JSON.parse(calls[resendIndex].options.body);
      assert.equal(body.to, 'ada@example.com');
      assert.equal(body.subject, 'We got your message, Ada Lovelace');
      assert.match(body.text, /Hello from the test suite/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('does not fail the submission when the optional auto-reply provider errors', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url) === 'https://api.resend.com/emails') {
        return new Response('provider unavailable', { status: 503 });
      }
      return realFetch(url, options);
    };

    try {
      const result = await submit(PAYLOAD, {
        ...ENV,
        RESEND_API_KEY: 're_test',
        AUTO_REPLY_FROM: 'Formz4u <formz4u@example.com>',
      });
      assert.deepEqual(result, { success: true });
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('renders auto-reply templates without re-expanding user text', () => {
    const reply = buildAutoReply(
      { ...PAYLOAD, message: 'Literal {{name}} placeholder.' },
      { from: 'Formz4u <a@b.dev>', subject: 'Thanks', template: 'Hi {{name}}: {{message}}' },
    );
    assert.equal(reply.text, 'Hi Ada Lovelace: Literal {{name}} placeholder.\n');
  });
});
