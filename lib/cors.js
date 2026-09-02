/**
 * Origin allow-listing.
 *
 * A wide-open `Access-Control-Allow-Origin: *` lets anyone embed your endpoint
 * in their own site and burn your GitHub App rate limit, so an explicit
 * allow-list is the default. When `ALLOWED_ORIGINS` is unset we fall back to
 * same-origin only by comparing the request's `Origin` with its `Host` header.
 * Set `ALLOWED_ORIGINS=*` only for local testing.
 */

const BASE_HEADERS = {
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
};

function normaliseOrigin(origin) {
  return String(origin || '').replace(/\/+$/, '');
}

function isSameOrigin(origin, requestHost) {
  if (!origin || !requestHost) return false;
  try {
    const parsed = new URL(origin);
    const host = String(requestHost).split(',')[0].trim();
    return parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * @param {string|undefined} origin        The request's `Origin` header.
 * @param {string[]} allowedOrigins         Values from `ALLOWED_ORIGINS`.
 * @param {string} [requestHost]            The request's Host header (or URL host).
 * @returns {Record<string, string>} Headers to merge into the response.
 */
export function corsHeaders(origin, allowedOrigins = [], requestHost = '') {
  // No allow-list configured: same-origin only, which is the common case when
  // the form and the function are deployed together.
  if (!allowedOrigins.length) {
    if (isSameOrigin(origin, requestHost)) {
      return { ...BASE_HEADERS, 'Access-Control-Allow-Origin': normaliseOrigin(origin) };
    }
    return { ...BASE_HEADERS };
  }

  if (allowedOrigins.includes('*')) {
    return { ...BASE_HEADERS, 'Access-Control-Allow-Origin': '*' };
  }

  const normalised = normaliseOrigin(origin);
  if (normalised && allowedOrigins.includes(normalised)) {
    return { ...BASE_HEADERS, 'Access-Control-Allow-Origin': normalised };
  }

  return { ...BASE_HEADERS };
}

/**
 * Rejects cross-origin POSTs from origins that are not allow-listed.
 * Requests without an `Origin` header (curl, server-to-server) are allowed.
 * When no allow-list is configured, only same-origin browser requests pass.
 */
export function isOriginAllowed(origin, allowedOrigins = [], requestHost = '') {
  if (!origin) return true;
  if (allowedOrigins.includes('*')) return true;
  if (allowedOrigins.length) return allowedOrigins.includes(normaliseOrigin(origin));
  return isSameOrigin(origin, requestHost);
}
