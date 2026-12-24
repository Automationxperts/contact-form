/**
 * Runtime configuration resolver.
 *
 * Every deployment target exposes environment variables differently:
 *   - Vercel / Netlify  -> process.env
 *   - Cloudflare Pages  -> context.env
 *
 * This module normalises whatever object it is handed into a single,
 * validated config shape so the rest of the codebase never touches env
 * variables directly.
 */

/** Field length limits. Keep these conservative: GitHub comments cap at 65536. */
export const LIMITS = {
  name: 100,
  email: 254,
  subject: 150,
  message: 5000,
  type: 40,
  site: 80,
};

/** Minimum milliseconds a human is expected to spend filling the form. */
export const MIN_FILL_TIME_MS = 2000;

const LEGACY_ID_KEYS = {
  general: 'ID_GENERAL',
  feature: 'ID_FEATURE',
  bug: 'ID_BUG',
  feedback: 'ID_FEEDBACK',
};

/**
 * Reads an environment value as trimmed text. Dashboards and `.env` files
 * sometimes preserve surrounding quotes or trailing whitespace when values are
 * pasted, which otherwise breaks PEM parsing, JSON maps and node IDs.
 */
function envText(env, key) {
  let value = env?.[key];
  if (value === undefined || value === null) return '';
  value = String(value).trim();
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      value = value.slice(1, -1).trim();
    }
  }
  return value;
}

/**
 * Builds the `type -> discussion node id` map.
 *
 * Supported (in priority order):
 *   1. DISCUSSION_IDS       - JSON object, e.g. {"general":"D_kwDO...","bug":"D_kwDO..."}
 *   2. DISCUSSION_ID_<TYPE> - one variable per category, e.g. DISCUSSION_ID_GENERAL
 *   3. ID_<TYPE>            - legacy names kept for existing deployments
 */
function resolveDiscussionMap(env) {
  const map = {};
  const rawMap = envText(env, 'DISCUSSION_IDS');

  if (rawMap) {
    let parsed;
    try {
      parsed = JSON.parse(rawMap.replace(/^\uFEFF/, ''));
    } catch {
      throw new ConfigError('DISCUSSION_IDS is not valid JSON.');
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new ConfigError('DISCUSSION_IDS must be a JSON object.');
    }
    for (const [key, value] of Object.entries(parsed)) {
      const id = typeof value === 'string' ? value.trim() : '';
      if (id) map[normaliseType(key)] = id;
    }
  }

  for (const key of Object.keys(env || {})) {
    if (!key.startsWith('DISCUSSION_ID_')) continue;
    const value = envText(env, key);
    if (value) map[normaliseType(key.slice('DISCUSSION_ID_'.length))] = value;
  }

  for (const [type, key] of Object.entries(LEGACY_ID_KEYS)) {
    const value = envText(env, key);
    if (!map[type] && value) map[type] = value;
  }

  for (const [type, id] of Object.entries(map)) {
    if (id.startsWith('DIC_')) {
      throw new ConfigError(
        `Discussion ID for "${type}" is a category ID (${id}). Use a Discussion thread node ID starting with D_ instead.`,
      );
    }
  }

  return map;
}

/** Category keys are matched case-insensitively and are always kebab-cased. */
export function normaliseType(value) {
  return String(value).trim().toLowerCase().replace(/[\s_]+/g, '-');
}

/** Thrown when the deployment is misconfigured; never surfaced to end users. */
export class ConfigError extends Error {}

function parseOrigins(raw) {
  return String(raw || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function loadConfig(env = {}) {
  const appId = envText(env, 'GH_APP_ID');
  const privateKeyRaw = envText(env, 'GH_PRIVATE_KEY');
  const installationId = envText(env, 'GH_INSTALLATION_ID');
  const missing = [
    !appId && 'GH_APP_ID',
    !privateKeyRaw && 'GH_PRIVATE_KEY',
    !installationId && 'GH_INSTALLATION_ID',
  ].filter(Boolean);
  if (missing.length) {
    throw new ConfigError(`Missing required environment variables: ${missing.join(', ')}`);
  }

  const discussionIds = resolveDiscussionMap(env);
  if (!Object.keys(discussionIds).length) {
    throw new ConfigError('No discussion IDs configured. Set DISCUSSION_IDS or DISCUSSION_ID_<TYPE>.');
  }

  // Kept as text because GitHub repository node IDs (`R_...`) are resolved to
  // their numeric database ID only when an attachment is actually uploaded.
  // Invalid or stale values must never break ordinary submissions.
  const repoId = envText(env, 'GH_REPO_ID');

  const resendApiKey = envText(env, 'RESEND_API_KEY');
  const autoReplyFrom = envText(env, 'AUTO_REPLY_FROM');
  const autoReplyTemplate = envText(env, 'AUTO_REPLY_TEMPLATE') || envText(env, 'AUTO_REPLY_BODY');

  return {
    appId,
    // Secret managers frequently store PEM newlines as the literal characters "\n".
    privateKey: privateKeyRaw.replace(/\\n/g, '\n'),
    installationId,
    discussionIds,
    repoId,
    uploadToken: envText(env, 'GH_UPLOAD_TOKEN'),
    allowedOrigins: parseOrigins(envText(env, 'ALLOWED_ORIGINS')),
    turnstileSecret: envText(env, 'TURNSTILE_SECRET_KEY'),
    autoReply: {
      enabled: Boolean(resendApiKey && autoReplyFrom),
      apiKey: resendApiKey,
      from: autoReplyFrom,
      subject: (envText(env, 'AUTO_REPLY_SUBJECT') || 'We received your message').replace(/\\n/g, '\n'),
      template: autoReplyTemplate.replace(/\\n/g, '\n'),
    },
    userAgent: envText(env, 'USER_AGENT') || 'formz4u-contact-form',
    debug: envText(env, 'DEBUG').toLowerCase() === 'true',
  };
}
