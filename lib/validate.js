/**
 * Input validation and sanitisation.
 *
 * Everything here runs on untrusted, publicly submitted data. The output of
 * `buildComment` is committed to a GitHub Discussion in a public repository and
 * is later parsed by a GitHub Actions workflow, so it must be safe both as
 * Markdown and as workflow input.
 */

import {
  ATTACHMENT_LIMITS,
  decodeBase64,
  isSupportedAttachment,
  sanitizeFileName,
} from './attachments.js';
import { LIMITS, MIN_FILL_TIME_MS, normaliseType } from './config.js';

/** Thrown for bad user input. The message IS shown to the end user. */
export class ValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Deliberately permissive: strict RFC 5322 matching rejects valid addresses.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

// C0/C1 control characters except tab (\x09) and newline (\x0A).
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL_CHARS = /[\x00-\x08\x0B-\x1F\x7F-\x9F]/g;

function clean(value, max) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(CONTROL_CHARS, '')
    .trim()
    .slice(0, max);
}

/**
 * Single-line fields are interpolated into the comment header that the CSV
 * workflow parses line-by-line. Newlines would let a submitter forge extra
 * `**Field:** value` lines, so collapse them to spaces.
 */
function singleLine(value, max) {
  return clean(value, max)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Neutralises GitHub's auto-linking syntax so a submitter cannot notify
 * arbitrary users/teams (`@org/team`) or cross-link issues (`#123`, `GH-1`).
 * Wrapping in backticks keeps the text readable while killing the reference.
 */
function neutraliseReferences(text) {
  return text
    .replace(/(^|[^\w`])@([\w][\w-]*(?:\/[\w][\w-]*)?)/g, '$1`@$2`')
    .replace(/(^|[^\w`])#(\d+)/g, '$1`#$2`')
    .replace(/(^|[^\w`])(GH-\d+)/gi, '$1`$2`');
}

function parseAttachments(raw) {
  if (raw === undefined || raw === null || raw === '') return [];
  if (!Array.isArray(raw)) {
    throw new ValidationError('Attachments must be an array.');
  }
  if (raw.length > ATTACHMENT_LIMITS.maxFiles) {
    throw new ValidationError(`You can attach up to ${ATTACHMENT_LIMITS.maxFiles} files.`);
  }

  const maxSizeMb = ATTACHMENT_LIMITS.maxFileBytes / (1024 * 1024);
  const maxBase64Length = Math.ceil((ATTACHMENT_LIMITS.maxFileBytes * 4) / 3) + 1024;
  let totalBytes = 0;
  const attachments = [];

  for (const item of raw) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new ValidationError('One of the attachments is malformed.');
    }

    const name = sanitizeFileName(item.name);
    if (!name) throw new ValidationError('Each attachment needs a file name.');

    const type = String(item.type || '').trim().toLowerCase();
    if (!isSupportedAttachment(name, type)) {
      throw new ValidationError(`Attachment "${name}" has an unsupported file type.`);
    }

    const encoded = item.data ?? item.content ?? item.base64;
    if (typeof encoded !== 'string' || !encoded.trim()) {
      throw new ValidationError(`Attachment "${name}" is empty.`);
    }
    if (encoded.length > maxBase64Length) {
      throw new ValidationError(`Attachment "${name}" is larger than ${maxSizeMb} MB.`);
    }

    let bytes;
    try {
      bytes = decodeBase64(encoded);
    } catch {
      throw new ValidationError(`Attachment "${name}" is not valid base64 data.`);
    }
    if (!bytes.length) throw new ValidationError(`Attachment "${name}" is empty.`);
    if (bytes.length > ATTACHMENT_LIMITS.maxFileBytes) {
      throw new ValidationError(`Attachment "${name}" is larger than ${maxSizeMb} MB.`);
    }
    totalBytes += bytes.length;
    if (totalBytes > ATTACHMENT_LIMITS.maxTotalBytes) {
      throw new ValidationError(
        `Attachments exceed the total limit of ${ATTACHMENT_LIMITS.maxTotalBytes / (1024 * 1024)} MB.`,
      );
    }

    attachments.push({ name, type, bytes, size: bytes.length });
  }

  return attachments;
}

/**
 * Validates the raw request body.
 *
 * @param {object} payload   Parsed JSON request body.
 * @param {object} config    Result of `loadConfig`.
 * @returns {{name: string, email: string, type: string, subject: string, message: string, site: string, discussionId: string, attachments: Array<{name: string, type: string, bytes: Uint8Array, size: number}>}}
 */
export function validateSubmission(payload, config) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Malformed request body.');
  }

  // Honeypot: a hidden field that only automated scripts fill in.
  if (clean(payload.company, 200)) {
    throw new ValidationError('Submission rejected.', 422);
  }

  // Timing check: bots submit instantly. Null/undefined/empty are treated as missing.
  if (payload.elapsedMs !== undefined && payload.elapsedMs !== null && payload.elapsedMs !== '') {
    const elapsed = Number(payload.elapsedMs);
    if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < MIN_FILL_TIME_MS) {
      throw new ValidationError('Submission rejected.', 422);
    }
  }

  const name = singleLine(payload.name, LIMITS.name);
  const email = clean(payload.email, LIMITS.email);
  const subject = singleLine(payload.subject, LIMITS.subject);
  const message = clean(payload.message ?? payload.body, LIMITS.message);
  const type = normaliseType(singleLine(payload.type, LIMITS.type));
  const site = singleLine(payload.site, LIMITS.site);

  if (!name) throw new ValidationError('Name is required.');
  if (!EMAIL_PATTERN.test(email)) throw new ValidationError('A valid email address is required.');
  if (message.length < 10) throw new ValidationError('Message must be at least 10 characters.');

  const discussionId = config.discussionIds[type];
  if (!discussionId) throw new ValidationError('Unknown inquiry type.');

  const attachments = parseAttachments(payload.attachments);

  return { name, email, type, subject, message, site, discussionId, attachments };
}

/**
 * Renders the Discussion comment.
 *
 * The layout is a stable contract with `.github/workflows/export-csv.yml`:
 * single-line `**Key:** value` header fields, then the message inside a fenced
 * block so that user text can never forge a header field.
 */
export function buildComment(submission) {
  const { name, email, type, subject, site, message } = submission;
  const header = [
    `**Name:** ${neutraliseReferences(name)}`,
    `**Email:** ${email}`,
    site ? `**Site:** ${neutraliseReferences(site)}` : null,
    `**Type:** ${type}`,
    subject ? `**Subject:** ${neutraliseReferences(subject)}` : null,
    `**Submitted:** ${new Date().toISOString()}`,
  ].filter(Boolean);

  // Pick a fence longer than any backtick run in the message so it cannot escape.
  const longestRun = (message.match(/`+/g) || ['']).reduce((a, b) => (b.length > a.length ? b : a), '');
  const fence = '`'.repeat(Math.max(3, longestRun.length + 1));

  let comment = `${header.join('\n')}\n\n**Message:**\n\n${fence}\n${message}\n${fence}`;

  const attachments = Array.isArray(submission.attachments) ? submission.attachments : [];
  if (attachments.length) {
    const lines = attachments
      .filter((attachment) => attachment?.url)
      .map((attachment) => {
        const label = String(attachment.name || 'Attachment').replace(/([\\[\]()<>`*_~|])/g, '\\$1');
        return `- [${label}](${attachment.url})`;
      });
    if (lines.length) comment += `\n\n**Attachments:**\n\n${lines.join('\n')}`;
  }

  return comment;
}
