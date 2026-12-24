import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { loadConfig, ConfigError } from '../lib/config.js';
import { buildComment, validateSubmission, ValidationError } from '../lib/validate.js';

const BASE_ENV = {
  GH_APP_ID: '1',
  GH_PRIVATE_KEY: 'key',
  GH_INSTALLATION_ID: '2',
  DISCUSSION_IDS: '{"general":"D_1","bug":"D_2"}',
};

const config = loadConfig(BASE_ENV);

const valid = () => ({
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  type: 'general',
  message: 'Hello, I would like to know more about this project.',
  elapsedMs: 9000,
});

describe('loadConfig', () => {
  it('reads the JSON discussion map', () => {
    assert.deepEqual(config.discussionIds, { general: 'D_1', bug: 'D_2' });
  });

  it('supports per-category variables', () => {
    const c = loadConfig({ ...BASE_ENV, DISCUSSION_IDS: undefined, DISCUSSION_ID_FEATURE: 'D_9' });
    assert.equal(c.discussionIds.feature, 'D_9');
  });

  it('supports the legacy ID_* names', () => {
    const c = loadConfig({ ...BASE_ENV, DISCUSSION_IDS: undefined, ID_FEEDBACK: 'D_7' });
    assert.equal(c.discussionIds.feedback, 'D_7');
  });

  it('restores newlines in a single-line private key', () => {
    const c = loadConfig({ ...BASE_ENV, GH_PRIVATE_KEY: 'a\\nb' });
    assert.equal(c.privateKey, 'a\nb');
  });

  it('trims pasted whitespace and surrounding quotes from env values', () => {
    const c = loadConfig({
      ...BASE_ENV,
      GH_APP_ID: ' 123 ',
      GH_PRIVATE_KEY: '"-----BEGIN KEY-----\\nabc\\n-----END KEY-----"',
      GH_INSTALLATION_ID: ' 456\n',
      DISCUSSION_IDS: '\uFEFF {"general":" D_1 "} ',
      ALLOWED_ORIGINS: '"https://a.dev"',
      DEBUG: ' "TRUE" ',
    });
    assert.equal(c.appId, '123');
    assert.equal(c.privateKey, '-----BEGIN KEY-----\nabc\n-----END KEY-----');
    assert.equal(c.installationId, '456');
    assert.deepEqual(c.discussionIds, { general: 'D_1' });
    assert.deepEqual(c.allowedOrigins, ['https://a.dev']);
    assert.equal(c.debug, true);
  });

  it('rejects a missing private key', () => {
    assert.throws(() => loadConfig({ ...BASE_ENV, GH_PRIVATE_KEY: '' }), ConfigError);
  });

  it('rejects an empty discussion map', () => {
    assert.throws(() => loadConfig({ ...BASE_ENV, DISCUSSION_IDS: '{}' }), ConfigError);
  });

  it('rejects discussion category IDs with an actionable error', () => {
    assert.throws(
      () => loadConfig({ ...BASE_ENV, DISCUSSION_IDS: '{"general":"DIC_kwDOcategory"}' }),
      /category ID.*starting with D_/,
    );
  });

  it('parses ALLOWED_ORIGINS and strips trailing slashes', () => {
    const c = loadConfig({ ...BASE_ENV, ALLOWED_ORIGINS: 'https://a.dev/, https://b.dev' });
    assert.deepEqual(c.allowedOrigins, ['https://a.dev', 'https://b.dev']);
  });

  it('reads GH_REPO_ID and the optional auto-reply configuration', () => {
    const c = loadConfig({
      ...BASE_ENV,
      GH_REPO_ID: ' 910564082 ',
      GH_UPLOAD_TOKEN: 'github_pat_test',
      RESEND_API_KEY: 're_test',
      AUTO_REPLY_FROM: 'Formz4u <formz4u@example.com>',
      AUTO_REPLY_SUBJECT: 'Thanks {{name}}',
      AUTO_REPLY_TEMPLATE: 'Hello {{name}}\\nBye',
    });
    assert.equal(c.repoId, '910564082');
    assert.equal(c.uploadToken, 'github_pat_test');
    assert.equal(c.autoReply.enabled, true);
    assert.equal(c.autoReply.apiKey, 're_test');
    assert.equal(c.autoReply.from, 'Formz4u <formz4u@example.com>');
    assert.equal(c.autoReply.subject, 'Thanks {{name}}');
    assert.equal(c.autoReply.template, 'Hello {{name}}\nBye');
  });

  it('keeps auto-reply disabled until both provider key and sender are set', () => {
    assert.equal(loadConfig({ ...BASE_ENV, RESEND_API_KEY: 're_test' }).autoReply.enabled, false);
    assert.equal(loadConfig({ ...BASE_ENV, AUTO_REPLY_FROM: 'a@b.dev' }).autoReply.enabled, false);
  });

  it('does not fail config loading for a repository node ID or malformed GH_REPO_ID', () => {
    assert.equal(loadConfig({ ...BASE_ENV, GH_REPO_ID: 'R_kgDO123' }).repoId, 'R_kgDO123');
    assert.equal(loadConfig({ ...BASE_ENV, GH_REPO_ID: 'owner/repo' }).repoId, 'owner/repo');
  });
});

describe('validateSubmission', () => {
  it('accepts a well-formed submission', () => {
    const result = validateSubmission(valid(), config);
    assert.equal(result.discussionId, 'D_1');
    assert.equal(result.email, 'ada@example.com');
  });

  it('matches the category case-insensitively', () => {
    assert.equal(validateSubmission({ ...valid(), type: 'GENERAL' }, config).discussionId, 'D_1');
  });

  it('still accepts the legacy `body` field name', () => {
    const payload = { ...valid(), message: undefined, body: 'A legacy message field value.' };
    assert.equal(validateSubmission(payload, config).message, 'A legacy message field value.');
  });

  it('rejects an unknown category', () => {
    assert.throws(() => validateSubmission({ ...valid(), type: 'nope' }, config), ValidationError);
  });

  it('rejects an invalid email', () => {
    assert.throws(() => validateSubmission({ ...valid(), email: 'ada@example' }, config), ValidationError);
  });

  it('rejects a short message', () => {
    assert.throws(() => validateSubmission({ ...valid(), message: 'hi' }, config), ValidationError);
  });

  it('rejects a filled honeypot', () => {
    assert.throws(() => validateSubmission({ ...valid(), company: 'Acme' }, config), ValidationError);
  });

  it('rejects an instant submission', () => {
    assert.throws(() => validateSubmission({ ...valid(), elapsedMs: 10 }, config), ValidationError);
  });

  it('allows a missing or empty elapsedMs', () => {
    for (const elapsedMs of [undefined, null, '']) {
      const payload = { ...valid(), elapsedMs };
      assert.equal(validateSubmission(payload, config).name, 'Ada Lovelace');
    }
  });

  it('collapses newlines so single-line fields cannot forge header lines', () => {
    const payload = {
      ...valid(),
      name: 'Ada\n**Email:** attacker@example.com',
      subject: 'Hi\r\n**Type:** bug',
      site: 'docs\n**Name:** Spoofed',
    };
    const submission = validateSubmission(payload, config);
    assert.equal(submission.name, 'Ada **Email:** attacker@example.com');
    assert.equal(submission.subject, 'Hi **Type:** bug');
    assert.equal(submission.site, 'docs **Name:** Spoofed');

    const comment = buildComment(submission);
    assert.doesNotMatch(comment, /^\*\*Email:\*\* attacker/m);
    assert.doesNotMatch(comment, /^\*\*Name:\*\* Spoofed/m);
  });

  it('keeps an optional site identifier and truncates overly long ones', () => {
    assert.equal(validateSubmission({ ...valid(), site: 'my-docs-site' }, config).site, 'my-docs-site');
    assert.equal(validateSubmission({ ...valid(), site: 'x'.repeat(200) }, config).site.length, 80);
  });

  it('truncates oversized input', () => {
    const payload = { ...valid(), message: 'x'.repeat(10_000) };
    assert.equal(validateSubmission(payload, config).message.length, 5000);
  });

  it('strips control characters', () => {
    const payload = { ...valid(), name: 'Ada\u0000\u001b[31m' };
    assert.equal(validateSubmission(payload, config).name, 'Ada[31m');
  });

  it('rejects a non-object body', () => {
    assert.throws(() => validateSubmission('nope', config), ValidationError);
    assert.throws(() => validateSubmission([], config), ValidationError);
  });

  it('accepts supported attachments and decodes their base64 data', () => {
    const bytes = Buffer.from([1, 2, 3, 4, 5]);
    const submission = validateSubmission(
      {
        ...valid(),
        attachments: [
          { name: '../screenshots/shot.png', type: 'image/png', data: bytes.toString('base64') },
        ],
      },
      config,
    );
    assert.equal(submission.attachments.length, 1);
    assert.equal(submission.attachments[0].name, 'shot.png');
    assert.equal(submission.attachments[0].type, 'image/png');
    assert.equal(submission.attachments[0].size, 5);
    assert.deepEqual(Array.from(submission.attachments[0].bytes), [1, 2, 3, 4, 5]);
  });

  it('rejects unsupported, malformed and oversized attachments', () => {
    assert.throws(
      () =>
        validateSubmission(
          { ...valid(), attachments: [{ name: 'notes.txt', type: 'text/plain', data: 'aGk=' }] },
          config,
        ),
      /unsupported file type/,
    );
    assert.throws(
      () =>
        validateSubmission(
          { ...valid(), attachments: [{ name: 'shot.png', type: 'image/png', data: 'not base64!' }] },
          config,
        ),
      /not valid base64/,
    );
    assert.throws(
      () =>
        validateSubmission(
          {
            ...valid(),
            attachments: [{ name: 'shot.exe', type: 'image/png', data: 'aGk=' }],
          },
          config,
        ),
      /unsupported file type/,
    );
    assert.throws(
      () =>
        validateSubmission(
          {
            ...valid(),
            attachments: Array.from({ length: 4 }, (_, index) => ({
              name: `shot-${index}.png`,
              type: 'image/png',
              data: 'aGk=',
            })),
          },
          config,
        ),
      /up to 3 files/,
    );
  });
});

describe('buildComment', () => {
  it('renders parseable header fields', () => {
    const comment = buildComment(validateSubmission(valid(), config));
    assert.match(comment, /^\*\*Name:\*\* Ada Lovelace$/m);
    assert.match(comment, /^\*\*Email:\*\* ada@example\.com$/m);
    assert.match(comment, /^\*\*Type:\*\* general$/m);
  });

  it('includes the site when one was supplied', () => {
    const comment = buildComment(validateSubmission({ ...valid(), site: 'docs.example.com' }, config));
    assert.match(comment, /^\*\*Site:\*\* docs\.example\.com$/m);
  });

  it('omits the site line when no site is known', () => {
    const comment = buildComment(validateSubmission(valid(), config));
    assert.doesNotMatch(comment, /^\*\*Site:\*\*/m);
  });

  it('neutralises @mentions and issue references in the name', () => {
    const payload = { ...valid(), name: '@octocat #1' };
    const comment = buildComment(validateSubmission(payload, config));
    assert.match(comment, /`@octocat`/);
    assert.match(comment, /`#1`/);
    assert.doesNotMatch(comment, /\*\*Name:\*\* @octocat/);
  });

  it('prevents the message from escaping its code fence', () => {
    const payload = { ...valid(), message: '```\n**Name:** Attacker\n```' };
    const comment = buildComment(validateSubmission(payload, config));
    assert.match(comment, /^\*\*Name:\*\* Ada Lovelace$/m);
    assert.match(comment, /````/);
  });

  it('leaves the message body verbatim inside the fence', () => {
    const payload = { ...valid(), message: 'Please email me at ada@example.com.' };
    const comment = buildComment(validateSubmission(payload, config));
    assert.ok(comment.includes('Please email me at ada@example.com.'));
  });

  it('appends escaped attachment links after the message block', () => {
    const submission = validateSubmission(valid(), config);
    const comment = buildComment({
      ...submission,
      attachments: [
        { name: 'my [file] (1).png', url: 'https://github.com/user-attachments/assets/abc-123' },
      ],
    });
    assert.match(comment, /^\*\*Attachments:\*\*$/m);
    assert.match(
      comment,
      /- \[my \\\[file\\\] \\\(1\\\)\.png\]\(https:\/\/github\.com\/user-attachments\/assets\/abc-123\)/,
    );
    assert.ok(comment.indexOf('**Attachments:**') > comment.indexOf('```'));
  });
});
