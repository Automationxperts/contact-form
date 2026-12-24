/**
 * Slack / Discord notification workflow logic.
 *
 * Loaded by `.github/workflows/notify.yml` on new bot-authored discussion
 * comments. Kept as a pure-ish module so payload formatting and webhook
 * delivery can be unit tested without network access.
 */

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { parseComment } from './export-csv.js';

const MAX_MESSAGE_LENGTH = 1500;

function truncate(value, max = MAX_MESSAGE_LENGTH) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Escapes Slack mrkdwn control characters, preventing `<!channel>` pings. */
export function escapeSlack(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Neutralises Discord mentions in user-controlled text. */
export function neutraliseDiscord(value) {
  return String(value ?? '')
    .replace(/@(everyone|here)/gi, '@\u200B$1')
    .replace(/<@[!&]?\d+>/g, (mention) => `<\u200B${mention.slice(1)}`);
}

export function notificationEntry(payload, { includeEmail = false } = {}) {
  const comment = payload?.comment;
  if (!comment) return null;
  const isBot = comment.user?.type === 'Bot' || comment.author?.__typename === 'Bot';
  if (!isBot) return null;

  const entry = parseComment(comment, { includeEmail });
  return {
    ...entry,
    discussionUrl:
      comment.html_url || payload.discussion?.html_url || payload.discussion?.url || '',
    discussionNumber: payload.discussion?.number || '',
    discussionTitle: payload.discussion?.title || '',
    repoName: payload.repository?.full_name || '',
    repoUrl: payload.repository?.html_url || '',
  };
}

export function buildSlackPayload(entry) {
  const fields = [
    { type: 'mrkdwn', text: `*Name:*\n${escapeSlack(entry.name || 'Unknown')}` },
    { type: 'mrkdwn', text: `*Type:*\n${escapeSlack(entry.type || 'unknown')}` },
    { type: 'mrkdwn', text: `*Site:*\n${escapeSlack(entry.site || '—')}` },
  ];
  if (entry.subject) {
    fields.push({ type: 'mrkdwn', text: `*Subject:*\n${escapeSlack(entry.subject)}` });
  }
  if (entry.email) {
    fields.push({ type: 'mrkdwn', text: `*Email:*\n${escapeSlack(entry.email)}` });
  }

  const blocks = [
    { type: 'header', text: { type: 'plain_text', text: 'New form submission' } },
    { type: 'section', fields: fields.slice(0, 10) },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Message*\n${escapeSlack(truncate(entry.message))}`,
      },
    },
  ];
  if (entry.discussionUrl) {
    blocks.push({
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: 'Open discussion' },
          url: entry.discussionUrl,
        },
      ],
    });
  }

  return {
    text: `New ${entry.type || 'form'} submission from ${entry.name || 'website visitor'}`,
    blocks,
  };
}

export function buildDiscordPayload(entry) {
  const fields = [
    { name: 'Name', value: truncate(entry.name || 'Unknown', 200), inline: true },
    { name: 'Type', value: truncate(entry.type || 'unknown', 100), inline: true },
  ];
  if (entry.site) fields.push({ name: 'Site', value: truncate(entry.site, 200), inline: true });
  if (entry.subject) {
    fields.push({ name: 'Subject', value: truncate(entry.subject, 400), inline: false });
  }
  if (entry.email) {
    fields.push({ name: 'Email', value: truncate(entry.email, 300), inline: false });
  }

  const embed = {
    title: 'New form submission',
    description: neutraliseDiscord(truncate(entry.message, 1800)) || 'No message content',
    color: 0x0070f3,
    fields,
    timestamp: entry.createdAt || new Date().toISOString(),
    footer: { text: entry.repoName || 'Formz4u' },
  };
  if (entry.discussionUrl) embed.url = entry.discussionUrl;

  return {
    username: 'Formz4u',
    allowed_mentions: { parse: [] },
    embeds: [embed],
  };
}

async function postWebhook(url, payload, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Webhook responded with ${response.status}`);
  }
}

/**
 * Sends the submission to every configured webhook. Returns the list of
 * targets that succeeded; throws if any configured target failed.
 */
export async function notifySubmission({ entry, env = process.env, fetchImpl = fetch }) {
  const slackUrl = String(env.SLACK_WEBHOOK_URL || '').trim();
  const discordUrl = String(env.DISCORD_WEBHOOK_URL || '').trim();
  if (!slackUrl && !discordUrl) return { sent: [] };

  const jobs = [];
  if (slackUrl) {
    jobs.push(postWebhook(slackUrl, buildSlackPayload(entry), fetchImpl).then(() => 'slack'));
  }
  if (discordUrl) {
    jobs.push(postWebhook(discordUrl, buildDiscordPayload(entry), fetchImpl).then(() => 'discord'));
  }

  const results = await Promise.allSettled(jobs);
  const failures = results.filter((result) => result.status === 'rejected');
  if (failures.length) {
    throw new Error(
      failures.map((failure) => failure.reason?.message || String(failure.reason)).join('; '),
    );
  }
  return {
    sent: results.filter((result) => result.status === 'fulfilled').map((result) => result.value),
  };
}

/** Entry point used by the GitHub Actions workflow. */
export async function runNotification({ payload, env = process.env, fetchImpl = fetch }) {
  const includeEmail = String(env.NOTIFY_INCLUDE_EMAIL || '').toLowerCase() === 'true';
  const entry = notificationEntry(payload, { includeEmail });
  if (!entry) return { skipped: true, sent: [] };

  const result = await notifySubmission({ entry, env, fetchImpl });
  return { skipped: false, ...result };
}

export function loadEventPayload(env = process.env) {
  const eventPath = env.GITHUB_EVENT_PATH;
  if (!eventPath) return null;
  return JSON.parse(readFileSync(eventPath, 'utf8'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const payload = loadEventPayload();
  if (!payload) {
    console.error('[notify] GITHUB_EVENT_PATH is not set.');
    process.exitCode = 1;
  } else {
    runNotification({ payload, env: process.env })
      .then((result) => {
        if (result.skipped) {
          process.stdout.write('[notify] Skipped: comment was not authored by a bot.\n');
        } else if (!result.sent.length) {
          process.stdout.write('[notify] No Slack or Discord webhook configured.\n');
        } else {
          process.stdout.write(`[notify] Sent to ${result.sent.join(', ')}.\n`);
        }
      })
      .catch((error) => {
        console.error('[notify]', error?.message || error);
        process.exitCode = 1;
      });
  }
}
