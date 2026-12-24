/**
 * Platform-agnostic contact form backend.
 *
 * One core function (`submit`) plus thin adapters for each host. The adapters
 * are re-exported by `api/github-submit.js` (Vercel + Netlify) and
 * `functions/api/github-submit.js` (Cloudflare Pages).
 */

import { createAppAuth } from '@octokit/auth-app';

import { uploadAttachments } from './attachments.js';
import { sendAutoReply } from './auto-reply.js';
import { ConfigError, loadConfig } from './config.js';
import { corsHeaders, isOriginAllowed } from './cors.js';
import { verifyTurnstile } from './turnstile.js';
import { buildComment, ValidationError, validateSubmission } from './validate.js';

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const ADD_COMMENT_MUTATION = `
  mutation AddComment($discussionId: ID!, $body: String!) {
    addDiscussionComment(input: { discussionId: $discussionId, body: $body }) {
      comment { id }
    }
  }
`;

/** Extracts a hostname from an Origin header, falling back to an empty string. */
function hostFromOrigin(origin) {
  try {
    return new URL(origin).host;
  } catch {
    return '';
  }
}

/**
 * Runs the full submission pipeline.
 *
 * @param {object} payload  Parsed JSON request body.
 * @param {object} env      Raw environment bag (process.env or context.env).
 * @param {{remoteIp?: string, origin?: string}} [meta]
 * @returns {Promise<{success: true}>}
 */
export async function submit(payload, env, meta = {}) {
  const config = loadConfig(env);
  const submission = validateSubmission(payload, config);
  if (!submission.site) submission.site = hostFromOrigin(meta.origin);
  await verifyTurnstile(payload.turnstileToken, config, meta.remoteIp);

  if (submission.attachments.length) {
    if (!config.uploadToken) {
      throw new AttachmentConfigError(
        'Attachments require GH_UPLOAD_TOKEN with push access to the backend repository.',
      );
    }
    if (!config.repoId) {
      throw new AttachmentConfigError(
        'Attachments require GH_REPO_ID (the numeric GitHub repository ID).',
      );
    }
  }

  const auth = createAppAuth({
    appId: config.appId,
    privateKey: config.privateKey,
    installationId: config.installationId,
  });
  const { token } = await auth({ type: 'installation' });

  let uploadedAttachments = [];
  if (submission.attachments.length) {
    uploadedAttachments = await uploadAttachments(submission.attachments, {
      token: config.uploadToken,
      repoId: config.repoId,
      userAgent: config.userAgent,
    });
  }

  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': config.userAgent,
    },
    body: JSON.stringify({
      query: ADD_COMMENT_MUTATION,
      variables: {
        discussionId: submission.discussionId,
        body: buildComment({ ...submission, attachments: uploadedAttachments }),
      },
    }),
  });

  const result = await response.json().catch(() => null);
  if (!response.ok || !result || result.errors) {
    const detail = result?.errors?.[0]?.message || `GitHub responded with ${response.status}`;
    throw new UpstreamError(detail);
  }

  if (config.autoReply.enabled) {
    try {
      await sendAutoReply(submission, config.autoReply);
    } catch (error) {
      // The submission is already stored in GitHub; never fail the request
      // because an optional acknowledgement email could not be sent.
      console.error('[contact-form] auto-reply failed:', error?.message || error);
    }
  }

  // The comment URL is intentionally NOT returned: exposing it would let anyone
  // walk back to the discussion thread and read other people's submissions.
  return { success: true };
}

/** Raised when GitHub rejects the request. Details are logged, never returned. */
class UpstreamError extends Error {}

/** Optional attachment configuration is missing; safe to explain to the visitor. */
class AttachmentConfigError extends ConfigError {}

/**
 * Maps an internal error onto a safe `{ status, body }` pair.
 * Only `ValidationError` messages reach the client.
 */
function debugEnabled(env) {
  return String(env?.DEBUG || '').trim().replace(/^['"]|['"]$/g, '').toLowerCase() === 'true';
}

function toErrorResponse(error, config) {
  if (error instanceof ValidationError) {
    return { status: error.status || 400, body: { error: error.message } };
  }

  console.error('[contact-form]', error?.message || error);

  if (error instanceof AttachmentConfigError) {
    return {
      status: 503,
      body: {
        error:
          'File attachments are not enabled on this site yet. Please send your message without a file.',
      },
    };
  }
  if (error instanceof ConfigError) {
    return { status: 500, body: { error: 'The contact form is not configured correctly.' } };
  }
  return {
    status: 502,
    body: { error: config?.debug ? String(error?.message || error) : 'Unable to deliver your message right now. Please try again later.' },
  };
}

/** Parses a JSON request body and turns syntax errors into user-facing 400s. */
function parseJsonBody(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw new ValidationError('Invalid JSON body.');
  }
}

/** Reads `ALLOWED_ORIGINS` without throwing when the rest of the config is broken. */
function safeOrigins(env) {
  try {
    return loadConfig(env).allowedOrigins;
  } catch {
    return String(env?.ALLOWED_ORIGINS || '').trim().replace(/^['"]|['"]$/g, '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean);
  }
}

/** Returns the first host value from a possibly comma-separated header. */
function firstHost(value) {
  return String(value || '').split(',')[0].trim();
}

/* -------------------------------------------------------------------------- */
/* Vercel — Node.js serverless function (default export)                       */
/* -------------------------------------------------------------------------- */

export async function vercelHandler(req, res) {
  const env = process.env;
  const origins = safeOrigins(env);
  const origin = req.headers?.origin;
  const host = firstHost(req.headers?.host || req.headers?.['x-forwarded-host']);
  for (const [key, value] of Object.entries(corsHeaders(origin, origins, host))) {
    res.setHeader(key, value);
  }

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });
  if (!isOriginAllowed(origin, origins, host)) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }

  try {
    const payload = parseJsonBody(typeof req.body === 'string' ? req.body : req.body || {});
    return res.status(200).json(
      await submit(payload, env, {
        remoteIp: firstHost(req.headers?.['x-forwarded-for']),
        origin: req.headers?.origin,
      }),
    );
  } catch (error) {
    const { status, body } = toErrorResponse(error, { debug: debugEnabled(env) });
    return res.status(status).json(body);
  }
}

/* -------------------------------------------------------------------------- */
/* Netlify — Lambda-compatible function (named `handler` export)               */
/* -------------------------------------------------------------------------- */

export async function netlifyHandler(event) {
  const env = process.env;
  const origin = event.headers?.origin || event.headers?.Origin;
  const host = firstHost(
    event.headers?.host || event.headers?.Host || event.headers?.['x-forwarded-host'] || event.headers?.['X-Forwarded-Host'],
  );
  const origins = safeOrigins(env);
  const headers = { 'Content-Type': 'application/json', ...corsHeaders(origin, origins, host) };

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers };
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }
  if (!isOriginAllowed(origin, origins, host)) {
    return { statusCode: 403, headers, body: JSON.stringify({ error: 'Origin not allowed.' }) };
  }

  try {
    const raw = event.isBase64Encoded && event.body
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body || '{}';
    const payload = parseJsonBody(raw);
    const result = await submit(payload, env, {
      remoteIp: event.headers?.['x-nf-client-connection-ip'],
      origin,
    });
    return { statusCode: 200, headers, body: JSON.stringify(result) };
  } catch (error) {
    const { status, body } = toErrorResponse(error, { debug: debugEnabled(env) });
    return { statusCode: status, headers, body: JSON.stringify(body) };
  }
}

/* -------------------------------------------------------------------------- */
/* Cloudflare Pages Functions                                                  */
/* -------------------------------------------------------------------------- */

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin');
  const host = new URL(request.url).host;
  const origins = safeOrigins(env);
  const headers = { 'Content-Type': 'application/json', ...corsHeaders(origin, origins, host) };

  if (!isOriginAllowed(origin, origins, host)) {
    return new Response(JSON.stringify({ error: 'Origin not allowed.' }), { status: 403, headers });
  }

  try {
    let payload;
    try {
      payload = await request.json();
    } catch {
      throw new ValidationError('Invalid JSON body.');
    }
    const result = await submit(payload, env, {
      remoteIp: request.headers.get('CF-Connecting-IP'),
      origin,
    });
    return new Response(JSON.stringify(result), { status: 200, headers });
  } catch (error) {
    const { status, body } = toErrorResponse(error, { debug: debugEnabled(env) });
    return new Response(JSON.stringify(body), { status, headers });
  }
}

export async function onRequestOptions({ request, env }) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request.headers.get('Origin'), safeOrigins(env), new URL(request.url).host),
  });
}
