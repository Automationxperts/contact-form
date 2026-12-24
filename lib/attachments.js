/**
 * File attachment validation and GitHub asset upload support.
 *
 * The browser sends attachments as base64 inside the JSON request so the
 * serverless function can upload them without handing any GitHub credential
 * to the visitor.
 *
 * GitHub's `uploads.github.com/user-attachments/assets` endpoint is the same
 * asset store used by drag-and-drop in the GitHub UI (and by `gh --attach`).
 * It only accepts images and video, and it rejects GitHub App installation
 * tokens (`ghs_...`), so uploads use a separate optional user token stored in
 * `GH_UPLOAD_TOKEN`.
 */

export const ATTACHMENT_LIMITS = Object.freeze({
  maxFiles: 3,
  // Keep the base64 JSON payload comfortably below Vercel's 4.5 MB body cap.
  maxFileBytes: 3 * 1024 * 1024,
  maxTotalBytes: 3 * 1024 * 1024,
});

export const ALLOWED_ATTACHMENT_TYPES = Object.freeze({
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/gif': ['gif'],
  'image/webp': ['webp'],
  'video/mp4': ['mp4'],
  'video/quicktime': ['mov'],
  'video/webm': ['webm'],
});

export const ATTACHMENT_ACCEPT = Object.keys(ALLOWED_ATTACHMENT_TYPES).join(',');

function stripControlCharacters(value) {
  let result = '';
  for (const character of String(value ?? '')) {
    const code = character.charCodeAt(0);
    const isControl =
      code <= 8 ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      (code >= 127 && code <= 159);
    if (!isControl) result += character;
  }
  return result;
}

/** Keeps only the base name, strips control characters and limits the length. */
export function sanitizeFileName(value) {
  return stripControlCharacters(value)
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 120);
}

function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  return match ? match[1].toLowerCase() : '';
}

/** Validates both the MIME type and (when present) the file extension. */
export function isSupportedAttachment(name, type) {
  const allowedExtensions = ALLOWED_ATTACHMENT_TYPES[type];
  if (!allowedExtensions) return false;
  const extension = extensionOf(name);
  return !extension || allowedExtensions.includes(extension);
}

/**
 * Decodes base64 or a `data:<type>;base64,...` URL into raw bytes.
 * Throws on malformed input so callers can turn it into a ValidationError.
 */
export function decodeBase64(value) {
  let text = String(value ?? '').trim();
  const marker = text.indexOf('base64,');
  if (text.startsWith('data:') && marker !== -1) text = text.slice(marker + 'base64,'.length);
  text = text.replace(/\s+/g, '');

  if (!text || !/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 === 1) {
    throw new Error('Invalid base64 data.');
  }

  const padded = text.padEnd(text.length + ((4 - (text.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Validates the URL returned by GitHub before embedding it in Markdown. */
export function validateAttachmentUrl(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    throw new Error('GitHub returned an invalid attachment URL.');
  }
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'github.com' ||
    !url.pathname.startsWith('/user-attachments/assets/')
  ) {
    throw new Error('GitHub returned an unexpected attachment URL.');
  }
  return url.href;
}

const REPOSITORY_DATABASE_ID_QUERY = `
  query RepositoryDatabaseId($id: ID!) {
    node(id: $id) {
      ... on Repository {
        databaseId
      }
    }
  }
`;

/**
 * Resolves `GH_REPO_ID` to the numeric repository database ID expected by
 * GitHub's upload endpoint. Both numeric IDs and repository node IDs
 * (`R_...`, which is what the GitHub UI and GraphQL return) are accepted.
 */
export async function resolveRepositoryId(
  repoId,
  { token, userAgent = 'formz4u-contact-form', fetchImpl = fetch } = {},
) {
  const value = String(repoId ?? '').trim();
  if (/^\d+$/.test(value)) return value;
  if (!/^R_[A-Za-z0-9]+$/.test(value)) {
    throw new Error(
      'GH_REPO_ID must be the numeric GitHub repository ID or a repository node ID starting with R_.',
    );
  }
  if (!token) throw new Error('A GitHub token is required to resolve GH_REPO_ID.');

  const response = await fetchImpl('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': userAgent,
    },
    body: JSON.stringify({
      query: REPOSITORY_DATABASE_ID_QUERY,
      variables: { id: value },
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || result.errors) {
    const detail = result?.errors?.[0]?.message || `GitHub responded with ${response.status}`;
    throw new Error(`Could not resolve GH_REPO_ID repository node ID: ${detail}`);
  }
  const databaseId = result?.data?.node?.databaseId;
  if (!databaseId) {
    throw new Error(
      'GH_REPO_ID repository node ID could not be resolved. Use the numeric GitHub repository ID instead.',
    );
  }
  return String(databaseId);
}

/**
 * Uploads validated attachments (which include `bytes`) to GitHub's asset store.
 * Returns `{ name, url }` entries suitable for `buildComment`.
 */
export async function uploadAttachments(
  attachments,
  { token, repoId, userAgent = 'formz4u-contact-form', fetchImpl = fetch } = {},
) {
  if (!attachments?.length) return [];
  if (!token) throw new Error('A GitHub upload token is required for attachment uploads.');
  if (!repoId) throw new Error('A GitHub repository ID is required for attachment uploads.');

  const databaseId = await resolveRepositoryId(repoId, { token, userAgent, fetchImpl });
  const uploaded = [];
  for (const attachment of attachments) {
    const query = new URLSearchParams({
      repository_id: databaseId,
      name: attachment.name,
      content_type: attachment.type,
    });
    const response = await fetchImpl(`https://uploads.github.com/user-attachments/assets?${query}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        // The asset's MIME type travels in the `content_type` query parameter;
        // the raw upload body itself is sent as an opaque byte stream.
        'Content-Type': 'application/octet-stream',
        'User-Agent': userAgent,
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: attachment.bytes,
    });
    const result = await response.json().catch(() => null);

    if (!response.ok || !result?.url) {
      if (response.status === 404) {
        throw new Error(
          'GitHub rejected the attachment upload (404). Check that GH_UPLOAD_TOKEN has push access to the repository.',
        );
      }
      const detail = result?.message || `GitHub responded with ${response.status}`;
      throw new Error(`GitHub attachment upload failed: ${detail}`);
    }

    uploaded.push({ name: attachment.name, url: validateAttachmentUrl(result.url) });
  }
  return uploaded;
}
