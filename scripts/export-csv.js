/**
 * CSV export workflow logic.
 *
 * Loaded by `.github/workflows/export-csv.yml` via `actions/github-script`.
 * Kept as a pure-ish module so the parsing, masking, formula guarding,
 * deduplication and migration rules can be unit tested with `node --test`.
 */

import fs from 'node:fs';
import path from 'node:path';

export const CSV_HEADER = 'Date,Type,Name,Email,Subject,Message,CommentId,Site';

const LEGACY_MAIN_HEADER = 'Date,Email,Name,Type,Message';

/**
 * Parses a single CSV line (including quoted cells) for migration only.
 * The exporter writes one line per row; messages have newlines flattened.
 */
export function parseCsvLine(line) {
  const cells = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

/** Reads a header field from the comment header block only. */
function headerField(header, label) {
  const match = header.match(new RegExp(`^\\*\\*${label}:\\*\\*\\s*(.*)$`, 'm'));
  return match ? match[1].trim() : '';
}

/**
 * Undoes the protective backticks `neutraliseReferences` adds in
 * `lib/validate.js` so spreadsheets show `@user` instead of `` `@user` ``.
 */
function plainHeaderValue(header, label) {
  return headerField(header, label).replace(/`(@[\w][\w/-]*|#\d+|GH-\d+)`/gi, '$1');
}

export function maskEmail(email) {
  const [user, domain] = String(email || '').split('@');
  return user && domain ? `${user.slice(0, 2)}***@${domain}` : '';
}

/** Neutralises spreadsheet formula injection (=, +, -, @, tab, CR). */
export function guardFormula(value) {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** CSV-quotes a value, flattening newlines and guarding spreadsheet formulas. */
export function csvCell(value) {
  const text = String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .trim();
  return `"${guardFormula(text).replace(/"/g, '""')}"`;
}

/**
 * Converts a GitHub comment payload/GraphQL node into a CSV row object.
 * Only the header block before `**Message:**` is searched for header fields,
 * so message content cannot spoof an omitted Subject or Site field.
 */
export function parseComment(comment, { includeEmail = false } = {}) {
  const body = String(comment.body || '');
  const messageMarker = /^\*\*Message:\*\*\s*$/m.exec(body);
  const header = messageMarker ? body.slice(0, messageMarker.index) : body;
  const messageBlock = messageMarker ? body.slice(messageMarker.index) : '';

  const fenced = messageBlock.match(/\*\*Message:\*\*\s*\n+(`{3,})\n([\s\S]*?)\n\1/);
  const message = fenced ? fenced[2] : '';

  const rawEmail = headerField(header, 'Email');
  const email = includeEmail ? rawEmail : maskEmail(rawEmail);

  return {
    nodeId: comment.node_id || comment.id || '',
    createdAt: comment.created_at || comment.createdAt || '',
    type: plainHeaderValue(header, 'Type') || 'unknown',
    name: plainHeaderValue(header, 'Name'),
    email,
    subject: plainHeaderValue(header, 'Subject'),
    message: message || 'No message content',
    site: plainHeaderValue(header, 'Site'),
  };
}

export function formatRow(entry) {
  return [
    entry.createdAt,
    entry.type,
    entry.name,
    entry.email,
    entry.subject,
    entry.message,
    entry.nodeId,
    entry.site,
  ]
    .map(csvCell)
    .join(',');
}

/**
 * Ensures the CSV has the current 8-column header. Handles:
 *   - pre-Site 7-column Formz4u files (appends an empty Site cell)
 *   - the older `main` branch 5-column format (Date,Email,Name,Type,Message)
 */
export function migrateCsv(content) {
  const text = String(content || '');
  if (!text.trim()) {
    return { content: `${CSV_HEADER}\n`, migrated: false };
  }

  const normalised = text.replace(/^\uFEFF/, '');
  const lines = normalised.split(/\r?\n/);
  const header = lines[0].trim();
  const rows = lines.slice(1).filter((line) => line.trim());

  if (header === CSV_HEADER) {
    return { content: normalised.endsWith('\n') ? normalised : `${normalised}\n`, migrated: false };
  }

  if (header === LEGACY_MAIN_HEADER) {
    const migratedRows = rows.map((line) => {
      const cells = parseCsvLine(line);
      return formatRow({
        createdAt: cells[0] || '',
        type: cells[3] || 'unknown',
        name: cells[2] || '',
        email: cells[1] || '',
        subject: '',
        message: cells[4] || 'No message content',
        nodeId: '',
        site: '',
      });
    });
    return { content: `${[CSV_HEADER, ...migratedRows].join('\n')}\n`, migrated: true };
  }

  const headerCells = parseCsvLine(header);
  if (!headerCells.includes('Site')) {
    const migratedRows = rows.map((line) => `${line},${csvCell('')}`);
    return { content: `${[`${header},Site`, ...migratedRows].join('\n')}\n`, migrated: true };
  }

  return { content: normalised.endsWith('\n') ? normalised : `${normalised}\n`, migrated: false };
}

function isBotComment(comment) {
  return comment?.user?.type === 'Bot' || comment?.author?.__typename === 'Bot';
}

const DISCUSSION_COMMENTS_QUERY = `
  query($owner: String!, $name: String!, $number: Int!, $cursor: String) {
    repository(owner: $owner, name: $name) {
      discussion(number: $number) {
        comments(first: 100, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            body
            createdAt
            author { __typename }
          }
        }
      }
    }
  }
`;

/** Fetches every comment in a discussion, following GraphQL pagination. */
export async function fetchDiscussionComments({ github, context, number, core }) {
  const nodes = [];
  let cursor = null;

  do {
    const result = await github.graphql(DISCUSSION_COMMENTS_QUERY, {
      owner: context.repo.owner,
      name: context.repo.repo,
      number,
      cursor,
    });
    const discussion = result?.repository?.discussion;
    if (!discussion) throw new Error(`Discussion #${number} was not found.`);
    nodes.push(...discussion.comments.nodes);
    cursor = discussion.comments.pageInfo.hasNextPage ? discussion.comments.pageInfo.endCursor : null;
  } while (cursor);

  core?.info?.(`Found ${nodes.length} comment(s) in discussion #${number}.`);
  return nodes;
}

/**
 * Entry point for the workflow step.
 *
 * Normal `discussion_comment` events export the single new bot comment.
 * `workflow_dispatch` accepts `discussion_number` and backfills every
 * bot-authored comment in that discussion that is not already recorded.
 */
export async function exportCsv({ github, context, core, cwd = process.cwd(), env = process.env } = {}) {
  const file = path.join(cwd, 'data', 'submissions.csv');
  const includeEmail = String(env.INCLUDE_EMAIL || '').toLowerCase() === 'true';
  const payload = context?.payload || {};
  let comments;

  if (payload.comment) {
    comments = [payload.comment];
  } else {
    const rawNumber = String(payload.inputs?.discussion_number || '').trim();
    if (!rawNumber) {
      core?.info?.('No discussion_number provided — nothing to export.');
      core?.setOutput?.('changed', 'false');
      return { changed: false, count: 0 };
    }
    if (!/^[1-9]\d*$/.test(rawNumber)) {
      throw new Error('discussion_number must be a positive integer.');
    }
    comments = await fetchDiscussionComments({ github, context, number: Number(rawNumber), core });
  }

  const botComments = comments.filter(isBotComment);
  if (!botComments.length) {
    core?.info?.('No bot-authored submissions to export.');
    core?.setOutput?.('changed', 'false');
    return { changed: false, count: 0 };
  }

  const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const { content: baseContent, migrated } = migrateCsv(existing);
  let content = baseContent;
  let count = 0;

  for (const comment of botComments) {
    const entry = parseComment(comment, { includeEmail });
    if (!entry.nodeId || content.includes(entry.nodeId)) continue;
    content += `${formatRow(entry)}\n`;
    count += 1;
  }

  const changed = migrated || count > 0;
  if (changed) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }

  core?.info?.(`Recorded ${count} new submission(s); ${botComments.length - count} already present.`);
  core?.setOutput?.('changed', changed ? 'true' : 'false');
  return { changed, count };
}
