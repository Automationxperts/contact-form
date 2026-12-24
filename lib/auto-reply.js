/**
 * Optional email auto-reply sent to the submitter after GitHub accepts the
 * submission. Uses Resend's HTTPS API so the project keeps a single runtime
 * dependency and works on every serverless platform.
 *
 * Auto-reply failures are logged by the handler and never fail the submission.
 */

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export const DEFAULT_AUTO_REPLY_SUBJECT = 'We received your message';

export const DEFAULT_AUTO_REPLY_TEMPLATE = `Hi {{name}},

Thanks for getting in touch. We received your message and will get back to you soon.

Your message:
{{message}}`;

function singleLine(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Replaces `{{name}}`, `{{subject}}`, etc. in one pass, without re-expanding user text. */
export function renderTemplate(template, submission) {
  const values = {
    name: submission.name,
    email: submission.email,
    type: submission.type,
    subject: submission.subject,
    message: submission.message,
    site: submission.site,
  };
  return String(template ?? '').replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/gi, (match, key) => {
    const normalised = key.toLowerCase();
    return Object.prototype.hasOwnProperty.call(values, normalised)
      ? String(values[normalised] ?? '')
      : match;
  });
}

/** Builds the Resend payload and strips CR/LF from header values. */
export function buildAutoReply(submission, autoReply) {
  const from = singleLine(autoReply?.from);
  const subject =
    singleLine(renderTemplate(autoReply?.subject || DEFAULT_AUTO_REPLY_SUBJECT, submission)).slice(0, 200) ||
    DEFAULT_AUTO_REPLY_SUBJECT;
  const template = autoReply?.template || DEFAULT_AUTO_REPLY_TEMPLATE;
  const text = `${renderTemplate(template, submission).trim()}\n`;

  return { from, to: submission.email, subject, text };
}

/** Sends the auto-reply when configured. Returns true when a request was made. */
export async function sendAutoReply(submission, autoReply, fetchImpl = fetch) {
  if (!autoReply?.enabled) return false;

  const payload = buildAutoReply(submission, autoReply);
  const response = await fetchImpl(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${autoReply.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const suffix = detail ? `: ${detail.slice(0, 200)}` : '';
    throw new Error(`Auto-reply provider responded with ${response.status}${suffix}`);
  }
  return true;
}
