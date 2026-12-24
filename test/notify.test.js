import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, it } from 'node:test';

import {
  buildDiscordPayload,
  buildSlackPayload,
  escapeSlack,
  neutraliseDiscord,
  notificationEntry,
  notifySubmission,
  runNotification,
} from '../scripts/notify.js';

function eventPayload(commentOverrides = {}) {
  return {
    repository: { full_name: 'acme/forms', html_url: 'https://github.com/acme/forms' },
    discussion: {
      number: 4,
      title: 'General Inquiry',
      html_url: 'https://github.com/acme/forms/discussions/4',
    },
    comment: {
      node_id: 'DC_1',
      created_at: '2026-12-22T00:00:00Z',
      user: { type: 'Bot', login: 'formz4u[bot]' },
      html_url: 'https://github.com/acme/forms/discussions/4#discussioncomment-1',
      body: [
        '**Name:** Ada Lovelace',
        '**Email:** ada@example.com',
        '**Site:** docs.example.com',
        '**Type:** general',
        '**Subject:** Hello',
        '**Submitted:** 2026-12-22T00:00:00.000Z',
        '',
        '**Message:**',
        '',
        '```',
        'Hello @everyone <!channel> <@123> from the test suite.',
        '```',
      ].join('\n'),
      ...commentOverrides,
    },
  };
}

describe('Slack and Discord notification formatting', () => {
  it('extracts bot submissions and masks emails by default', () => {
    const entry = notificationEntry(eventPayload());
    assert.equal(entry.name, 'Ada Lovelace');
    assert.equal(entry.email, 'ad***@example.com');
    assert.equal(entry.discussionUrl, 'https://github.com/acme/forms/discussions/4#discussioncomment-1');
    assert.equal(
      notificationEntry(eventPayload(), { includeEmail: true }).email,
      'ada@example.com',
    );
  });

  it('ignores human-authored comments', () => {
    assert.equal(notificationEntry(eventPayload({ user: { type: 'User' } })), null);
  });

  it('escapes Slack control characters and pings', () => {
    assert.equal(escapeSlack('<!channel> & @here'), '&lt;!channel&gt; &amp; @here');
    const payload = buildSlackPayload({
      name: 'Ada',
      type: 'general',
      site: 'docs',
      message: '<!channel> hello',
      discussionUrl: 'https://github.com/acme/forms/discussions/4',
    });
    const messageBlock = payload.blocks.find((block) => block.text?.text?.startsWith('*Message*'));
    assert.match(messageBlock.text.text, /&lt;!channel&gt;/);
    assert.equal(payload.blocks.at(-1).type, 'actions');
  });

  it('neutralises Discord mentions and disables mention parsing', () => {
    assert.doesNotMatch(neutraliseDiscord('@everyone @here <@123> <@&456>'), /@everyone|@here|<@/);
    const payload = buildDiscordPayload({
      name: 'Ada',
      type: 'general',
      message: '@everyone hello',
      discussionUrl: 'https://github.com/acme/forms/discussions/4',
    });
    assert.deepEqual(payload.allowed_mentions, { parse: [] });
    assert.doesNotMatch(payload.embeds[0].description, /@everyone/);
  });
});

describe('webhook delivery', () => {
  let originalFetch;
  let calls;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    calls = [];
    globalThis.fetch = async (url, options = {}) => {
      calls.push({ url: String(url), options });
      return new Response(null, { status: 204 });
    };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('sends to both configured webhooks', async () => {
    const result = await runNotification({
      payload: eventPayload(),
      env: {
        SLACK_WEBHOOK_URL: 'https://hooks.slack.test/abc',
        DISCORD_WEBHOOK_URL: 'https://discord.test/api/webhooks/1/abc',
      },
    });
    assert.deepEqual(result.sent.sort(), ['discord', 'slack']);
    assert.equal(calls.length, 2);
    const urls = calls.map((call) => call.url);
    assert.ok(urls.includes('https://hooks.slack.test/abc'));
    assert.ok(urls.includes('https://discord.test/api/webhooks/1/abc'));
  });

  it('skips when no webhook secret is configured', async () => {
    const result = await runNotification({ payload: eventPayload(), env: {} });
    assert.deepEqual(result, { skipped: false, sent: [] });
    assert.equal(calls.length, 0);
  });

  it('throws when a webhook rejects the notification', async () => {
    globalThis.fetch = async () => new Response('nope', { status: 500 });
    await assert.rejects(
      () =>
        notifySubmission({
          entry: notificationEntry(eventPayload()),
          env: { DISCORD_WEBHOOK_URL: 'https://discord.test/api/webhooks/1/abc' },
        }),
      /500/,
    );
  });

  it('ships a workflow that only notifies for bot-authored submissions', () => {
    const workflow = readFileSync(
      new URL('../.github/workflows/notify.yml', import.meta.url),
      'utf8',
    );
    assert.match(workflow, /discussion_comment/);
    assert.match(workflow, /github\.event\.comment\.user\.type == 'Bot'/);
    assert.match(workflow, /SLACK_WEBHOOK_URL/);
    assert.match(workflow, /DISCORD_WEBHOOK_URL/);
    assert.match(workflow, /node scripts\/notify\.js/);
  });
});
