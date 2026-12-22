import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';

import {
  CSV_HEADER,
  csvCell,
  exportCsv,
  formatRow,
  migrateCsv,
  parseComment,
} from '../scripts/export-csv.js';

const temporaryDirs = [];

function makeCwd() {
  const dir = mkdtempSync(path.join(tmpdir(), 'formz4u-csv-'));
  temporaryDirs.push(dir);
  return dir;
}

function fakeCore() {
  const outputs = {};
  const messages = [];
  return {
    outputs,
    messages,
    info: (message) => messages.push(message),
    setOutput: (key, value) => {
      outputs[key] = value;
    },
  };
}

function commentBody({
  name = 'Ada Lovelace',
  email = 'ada@example.com',
  type = 'general',
  subject = '',
  site = '',
  message = 'Hello from the test suite.',
} = {}) {
  return [
    `**Name:** ${name}`,
    `**Email:** ${email}`,
    site ? `**Site:** ${site}` : null,
    `**Type:** ${type}`,
    subject ? `**Subject:** ${subject}` : null,
    '**Submitted:** 2026-12-22T00:00:00.000Z',
  ]
    .filter(Boolean)
    .join('\n') + `\n\n**Message:**\n\n\`\`\`\n${message}\n\`\`\``;
}

function restComment(overrides = {}) {
  return {
    node_id: 'DC_1',
    created_at: '2026-12-22T00:00:00Z',
    user: { type: 'Bot' },
    body: commentBody(),
    ...overrides,
  };
}

afterEach(() => {
  while (temporaryDirs.length) {
    rmSync(temporaryDirs.pop(), { recursive: true, force: true });
  }
});

describe('comment parsing and CSV escaping', () => {
  it('parses header fields and the fenced message', () => {
    const entry = parseComment(
      restComment({
        body: commentBody({ subject: 'Hello', site: 'my-site', message: 'Line one\nLine two' }),
      }),
    );
    assert.equal(entry.nodeId, 'DC_1');
    assert.equal(entry.name, 'Ada Lovelace');
    assert.equal(entry.type, 'general');
    assert.equal(entry.subject, 'Hello');
    assert.equal(entry.site, 'my-site');
    assert.equal(entry.message, 'Line one\nLine two');
  });

  it('masks emails unless INCLUDE_EMAIL is enabled', () => {
    assert.equal(parseComment(restComment()).email, 'ad***@example.com');
    assert.equal(
      parseComment(restComment(), { includeEmail: true }).email,
      'ada@example.com',
    );
  });

  it('ignores forged header fields inside the message body', () => {
    const body = commentBody({
      message: '**Subject:** Spoofed\n**Site:** evil.example',
    });
    const entry = parseComment(restComment({ body }));
    assert.equal(entry.subject, '');
    assert.equal(entry.site, '');
    assert.match(entry.message, /\*\*Subject:\*\* Spoofed/);
  });

  it('strips protective backticks around neutralised references', () => {
    const entry = parseComment(
      restComment({ body: commentBody({ name: '`@octocat` `#12`', site: '`GH-7`' }) }),
    );
    assert.equal(entry.name, '@octocat #12');
    assert.equal(entry.site, 'GH-7');
  });

  it('quotes cells, flattens newlines and guards spreadsheet formulas', () => {
    assert.equal(csvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
    assert.equal(csvCell('+1'), '"\'+1"');
    assert.equal(csvCell('@handle'), '"\'@handle"');
    assert.equal(csvCell('He said "hi"'), '"He said ""hi"""');
    assert.equal(csvCell('a\nb'), '"a b"');

    const row = formatRow({
      createdAt: '2026-12-22T00:00:00Z',
      type: 'general',
      name: '=1+1',
      email: 'ad***@example.com',
      subject: '',
      message: 'Hello',
      nodeId: 'DC_1',
      site: '',
    });
    assert.equal(
      row,
      '"2026-12-22T00:00:00Z","general","\'=1+1","ad***@example.com","","Hello","DC_1",""',
    );
  });
});

describe('CSV migration', () => {
  it('adds a Site column to pre-Site 7-column files', () => {
    const legacy = 'Date,Type,Name,Email,Subject,Message,CommentId\n'
      + '2026-01-01T00:00:00Z,general,Ada,ad***@example.com,,Hi,DC_1';
    const result = migrateCsv(legacy);
    assert.equal(result.migrated, true);
    assert.equal(
      result.content,
      `${CSV_HEADER}\n2026-01-01T00:00:00Z,general,Ada,ad***@example.com,,Hi,DC_1,""\n`,
    );
  });

  it('converts the older main-branch 5-column format', () => {
    const legacy = 'Date,Email,Name,Type,Message\n'
      + '2026-06-06T16:18:46Z,,,unknown,No message content';
    const result = migrateCsv(legacy);
    assert.equal(result.migrated, true);
    assert.equal(
      result.content,
      `${CSV_HEADER}\n"2026-06-06T16:18:46Z","unknown","","","","No message content","",""\n`,
    );
  });
});

describe('exportCsv', () => {
  it('writes a row and is idempotent for a repeated comment id', async () => {
    const cwd = makeCwd();
    const core = fakeCore();
    const context = { payload: { comment: restComment() } };

    const first = await exportCsv({ github: {}, context, core, cwd });
    assert.deepEqual(first, { changed: true, count: 1 });
    assert.equal(core.outputs.changed, 'true');

    const file = path.join(cwd, 'data', 'submissions.csv');
    const content = readFileSync(file, 'utf8');
    assert.ok(content.startsWith(`${CSV_HEADER}\n`));
    assert.match(content, /"ad\*\*\*@example\.com"/);
    assert.match(content, /"DC_1"/);

    const second = await exportCsv({ github: {}, context, core, cwd });
    assert.deepEqual(second, { changed: false, count: 0 });
    assert.equal(readFileSync(file, 'utf8'), content);
  });

  it('honours INCLUDE_EMAIL for the export', async () => {
    const cwd = makeCwd();
    const core = fakeCore();
    const result = await exportCsv({
      github: {},
      context: { payload: { comment: restComment() } },
      core,
      cwd,
      env: { INCLUDE_EMAIL: 'true' },
    });
    assert.equal(result.count, 1);
    assert.match(readFileSync(path.join(cwd, 'data', 'submissions.csv'), 'utf8'), /"ada@example\.com"/);
  });

  it('migrates an existing legacy file before appending', async () => {
    const cwd = makeCwd();
    mkdirSync(path.join(cwd, 'data'), { recursive: true });
    const file = path.join(cwd, 'data', 'submissions.csv');
    writeFileSync(file, 'Date,Type,Name,Email,Subject,Message,CommentId\n2026-01-01T00:00:00Z,general,Ada,,,,DC_OLD\n');

    const result = await exportCsv({
      github: {},
      context: { payload: { comment: restComment() } },
      core: fakeCore(),
      cwd,
    });
    assert.equal(result.changed, true);
    const lines = readFileSync(file, 'utf8').trim().split('\n');
    assert.equal(lines[0], CSV_HEADER);
    assert.match(lines[1], /DC_OLD,""$/);
    assert.match(lines[2], /"DC_1",""$/);
  });

  it('does nothing on a manual run without discussion_number', async () => {
    const cwd = makeCwd();
    const core = fakeCore();
    const result = await exportCsv({
      github: {},
      context: { payload: { inputs: {} } },
      core,
      cwd,
    });
    assert.deepEqual(result, { changed: false, count: 0 });
    assert.equal(core.outputs.changed, 'false');
  });

  it('backfills only bot comments from a discussion and skips existing rows', async () => {
    const cwd = makeCwd();
    mkdirSync(path.join(cwd, 'data'), { recursive: true });
    writeFileSync(
      path.join(cwd, 'data', 'submissions.csv'),
      `${CSV_HEADER}\n"2026-12-20T00:00:00Z","general","Old","","","Hi","DC_OLD",""\n`,
    );

    const calls = [];
    const github = {
      graphql: async (query, variables) => {
        calls.push({ query, variables });
        if (!variables.cursor) {
          return {
            repository: {
              discussion: {
                comments: {
                  pageInfo: { hasNextPage: true, endCursor: 'cursor-2' },
                  nodes: [
                    { id: 'DC_OLD', body: commentBody({ message: 'Already exported message.' }), createdAt: '2026-12-20T00:00:00Z', author: { __typename: 'Bot' } },
                    { id: 'DC_2', body: commentBody({ message: 'Second submission message.' }), createdAt: '2026-12-21T00:00:00Z', author: { __typename: 'Bot' } },
                  ],
                },
              },
            },
          };
        }
        return {
          repository: {
            discussion: {
              comments: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes: [
                  { id: 'DC_HUMAN', body: commentBody({ message: 'Human comment message.' }), createdAt: '2026-12-21T00:01:00Z', author: { __typename: 'User' } },
                ],
              },
            },
          },
        };
      },
    };

    const core = fakeCore();
    const result = await exportCsv({
      github,
      context: { repo: { owner: 'acme', repo: 'forms' }, payload: { inputs: { discussion_number: '7' } } },
      core,
      cwd,
    });

    assert.deepEqual(result, { changed: true, count: 1 });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].variables.number, 7);
    assert.equal(calls[0].variables.owner, 'acme');
    assert.equal(calls[1].variables.cursor, 'cursor-2');

    const content = readFileSync(path.join(cwd, 'data', 'submissions.csv'), 'utf8');
    assert.match(content, /DC_OLD/);
    assert.match(content, /"DC_2"/);
    assert.doesNotMatch(content, /DC_HUMAN/);
  });

  it('rejects an invalid manual discussion number', async () => {
    await assert.rejects(
      exportCsv({
        github: {},
        context: { payload: { inputs: { discussion_number: '../etc' } } },
        core: fakeCore(),
        cwd: makeCwd(),
      }),
      /positive integer/,
    );
  });
});

describe('workflow wiring', () => {
  it('runs the tested module instead of inline CSV logic', () => {
    const workflow = readFileSync(new URL('../.github/workflows/export-csv.yml', import.meta.url), 'utf8');
    assert.match(workflow, /discussion_number:/);
    assert.match(workflow, /scripts', 'export-csv\.js'/);
    assert.match(workflow, /await exportCsv\(/);
    assert.match(workflow, /data\/submissions\.csv/);
    assert.doesNotMatch(workflow, /shell:[\s\S]*\$\{\{\s*github\.event\.comment\.body/);
  });
});
