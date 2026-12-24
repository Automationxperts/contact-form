# Setup guide

This walks you from zero to a working contact form. Budget about 15 minutes.

- [1. Choose a backend repository](#1-choose-a-backend-repository)
- [2. Create the Discussions](#2-create-the-discussions)
- [3. Create a GitHub App](#3-create-a-github-app)
- [4. Collect the Discussion node IDs](#4-collect-the-discussion-node-ids)
- [5. Configure the frontend](#5-configure-the-frontend)
- [6. Deploy](#6-deploy)
- [7. Verify](#7-verify)
- [Optional features](#optional-features)
- [Troubleshooting](#troubleshooting)

---

## 1. Choose a backend repository

Submissions are stored as comments on GitHub Discussions. Pick the repository
that will hold them.

> **Make it private** if submissions will contain personal data. Anyone who can
> read the repository can read every submission. It does **not** have to be the
> same repository as your website.

Enable Discussions: **Repository → Settings → General → Features → Discussions**.

## 2. Create the Discussions

Create one discussion thread per form category. With the default
[public/config.js](../public/config.js) that means four:

| Thread title | Category value |
| --- | --- |
| General Inquiries | `general` |
| Feature Requests | `feature` |
| Bug Reports | `bug` |
| Feedback | `feedback` |

Want different categories? Edit the `categories` array in `public/config.js` and
create matching threads. The `value` is what links the two together.

## 3. Create a GitHub App

A GitHub App is used instead of a personal access token so the credential is
scoped to a single repository and can be revoked independently.

1. Go to **Settings → Developer settings → GitHub Apps → New GitHub App**.
2. **Name:** anything unique, e.g. `my-site-contact-form`.
3. **Homepage URL:** your site.
4. **Webhook:** untick *Active*. This app never receives webhooks.
5. **Repository permissions:** set **Discussions** to **Read & write**. Leave
   every other permission at *No access*. (File attachments use a separate
   server-side upload token; see [Optional features](#optional-features).)
6. **Where can this app be installed:** *Only on this account*.
7. Click **Create GitHub App**.

Then, on the app's page:

- Note the **App ID** → `GH_APP_ID`.
- Scroll to **Private keys → Generate a private key**. A `.pem` file downloads.
  Its contents become `GH_PRIVATE_KEY`. Treat it like a password.
- Click **Install App**, choose **Only select repositories** and pick your
  backend repository. After installing, the browser URL is
  `https://github.com/settings/installations/<id>` — that `<id>` is
  `GH_INSTALLATION_ID`.

### Formatting the private key

Most hosting dashboards accept multi-line values — paste the `.pem` file as-is.
If yours does not, convert the newlines to the literal two characters `\n`:

```bash
# macOS / Linux
awk 'BEGIN{ORS="\\n"} {print}' your-key.pem
```

```powershell
# Windows PowerShell
(Get-Content your-key.pem -Raw) -replace "`r`n", "\n" -replace "`n", "\n"
```

The backend accepts either form.

## 4. Collect the Discussion node IDs

Each **Discussion thread** has a GraphQL node ID starting with `D_` (usually
`D_kwDO...`). Discussion **category** IDs start with `DIC_` and cannot be used
with `addDiscussionComment` — make sure you collect the IDs from the
`discussions` connection below, not from `discussionCategories`. Query them once
with the [GitHub GraphQL Explorer](https://docs.github.com/en/graphql/overview/explorer):

```graphql
{
  repository(owner: "YOUR_USERNAME", name: "YOUR_BACKEND_REPO") {
    discussions(first: 20) {
      nodes { number title id }
    }
  }
}
```

Or from the terminal with the GitHub CLI:

```bash
gh api graphql -f query='
{
  repository(owner: "YOUR_USERNAME", name: "YOUR_BACKEND_REPO") {
    discussions(first: 20) { nodes { number title id } }
  }
}'
```

Build the `DISCUSSION_IDS` value by pairing each category with its node ID:

```json
{"general":"D_kwDO...","feature":"D_kwDO...","bug":"D_kwDO...","feedback":"D_kwDO..."}
```

Node IDs are not secrets — they are useless without the App's private key — but
keeping them in environment variables lets you reuse one codebase across sites.

## 5. Configure the frontend

Edit [public/config.js](../public/config.js). It contains no secrets and is the
only file most people need to touch:

```js
window.FORMZ4U_CONFIG = {
  brand: {
    name: 'Acme Support',
    tagline: 'Talk to a human.',
    description: 'We usually reply within one business day.',
    owner: 'Acme Inc.',
    repoUrl: 'https://github.com/acme/website',
  },
  endpoint: '/api/github-submit',
  site: '', // optional label when one backend serves several sites
  categories: [
    {
      value: 'general',
      label: 'General Inquiry',
      labels: { es: 'Consulta general', fr: 'Demande générale' },
    },
    { value: 'bug', label: 'Report a Problem' },
  ],
  showSubjectField: true,
  locale: 'en', // en, es, fr, de, hi, or 'auto'
  attachments: {
    enabled: false, // requires a user PAT (GH_UPLOAD_TOKEN) + GH_REPO_ID
    maxFiles: 3,
    maxSizeMb: 3,
    maxTotalMb: 3,
    accept: 'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/quicktime,video/webm',
  },
  showcase: {
    title: 'Projects using Formz4u',
    description: 'Real static sites collecting messages with GitHub Discussions.',
    contactEmail: 'you@example.com',
    contactNote: 'If you wish to have your site here, get in touch:',
    sites: [
      // { name: 'My Docs', url: 'https://docs.example.com', description: 'Documentation site.' },
    ],
  },
  turnstileSiteKey: '',
};
```

File attachments ship disabled (`attachments.enabled: false`) because GitHub's
upload endpoint requires a separate user PAT that you must rotate and protect.
Leave it off unless you configure the upload token described below. Set `locale`
to `'auto'` to follow the visitor's browser language. Optional category `labels`
drive the translated category names on the contact form.

To add a project to the **Projects** page later, append an entry to
`showcase.sites`. The `contactEmail` powers the "If you wish to have your site
here, contact…" note on that page, the footer contact link and the Embed page
help link.

Once deployed, open the **Embed** page on your site to see the auto-detected URL
and copy the widget snippet. If you only want to use the form on an existing
site without deploying this landing page, follow [EMBED.md](EMBED.md) instead.

## 6. Deploy

See [DEPLOY.md](DEPLOY.md) for platform-specific steps. In all cases you set
these environment variables:

| Variable | Required | Purpose |
| --- | --- | --- |
| `GH_APP_ID` | Yes | GitHub App ID |
| `GH_PRIVATE_KEY` | Yes | Contents of the `.pem` file — store as a **secret** |
| `GH_INSTALLATION_ID` | Yes | Installation ID from the install URL |
| `DISCUSSION_IDS` | Yes* | JSON map of category → discussion node ID |
| `DISCUSSION_ID_<TYPE>` | Yes* | Alternative: one variable per category |
| `ALLOWED_ORIGINS` | Recommended | Comma-separated origins allowed to POST |
| `TURNSTILE_SECRET_KEY` | No | Enables Cloudflare Turnstile verification |
| `GH_REPO_ID` | For attachments | Numeric backend repository ID (or a repository node ID like `R_...`, resolved when a file is uploaded) |
| `GH_UPLOAD_TOKEN` | For attachments | User token with push access to the backend repo; only used for asset uploads |
| `RESEND_API_KEY` | For auto-reply | Resend API key — store as a **secret** |
| `AUTO_REPLY_FROM` | For auto-reply | Verified sender address/name |
| `AUTO_REPLY_SUBJECT` | No | Subject template for the auto-reply |
| `AUTO_REPLY_TEMPLATE` | No | Plain-text body template; literal `\n` becomes a newline |
| `USER_AGENT` | No | User-Agent sent to the GitHub API |
| `DEBUG` | No | `true` returns upstream error details. Local use only |

\* Provide either `DISCUSSION_IDS` **or** one `DISCUSSION_ID_<TYPE>` per category.

## 7. Verify

Submit a test message. A successful request returns:

```json
{ "success": true }
```

The comment URL is deliberately **not** returned — exposing it would let anyone
walk back to the thread and read other people's submissions.

Check the discussion thread for a new comment from your app's bot account.
The comment includes `Name`, `Email`, `Site` (when known), `Type`, optional
`Subject`, `Submitted`, and the message.

Visitors never sign in to GitHub. If you see the form submitting without any
GitHub login prompt, the flow is working as intended: only the serverless
function uses the GitHub App credentials. When attachments are enabled, the
comment also includes escaped links under `**Attachments:**`.

---

## Optional features

These features are off until configured and do not change the core submission
flow.

### File attachments

File attachments are **disabled by default**. GitHub's `user-attachments`
endpoint rejects GitHub App installation tokens, so enabling uploads means
creating, storing, rotating and protecting a separate user PAT. Turn the picker
on only if you accept that responsibility: set `attachments.enabled: true` in
`public/config.js` (or `attachments="true"` on the drop-in widget) and configure
two extra server-side variables:

1. **`GH_REPO_ID`** — the numeric ID of the backend repository. Find it with
   `gh api repos/OWNER/REPO --jq .id`, or from the repository page metadata. A
   GraphQL repository node ID (`R_...`) also works; the backend resolves it to
   the numeric database ID when a file is uploaded. A stale or non-numeric value
   never blocks ordinary text-only submissions.
2. **`GH_UPLOAD_TOKEN`** — a user token (classic PAT with `repo` scope, or a
   fine-grained PAT with **Contents: Read and write** on the backend repository)
   that has push access. GitHub's `user-attachments` endpoint rejects GitHub App
   installation tokens, so this separate token is used only for uploads; the
   GitHub App token still posts the Discussion comment.

Supported attachments are PNG, JPEG, GIF, WebP, MP4, MOV and WebM — up to 3
files and 3 MB total, sent as base64 JSON to stay below serverless request body
limits. SVG and arbitrary documents are rejected. Keep the picker off
(`attachments.enabled: false`, and omit the widget attribute) unless both
variables are configured; text-only submissions never need them. Keep the
backend repository private if attachments contain personal data. To raise the
limits, update both `lib/attachments.js` and `public/config.js` (and remember
Vercel's 4.5 MB request body limit).

### Email auto-reply

Create a [Resend](https://resend.com) API key and verify your sending domain.
Set `RESEND_API_KEY` (as a secret) and `AUTO_REPLY_FROM` (for example
`Formz4u <formz4u@your-domain.example>`). Optional templates:

- `AUTO_REPLY_SUBJECT` — defaults to `We received your message`
- `AUTO_REPLY_TEMPLATE` — plain text; supports `{{name}}`, `{{email}}`,
  `{{type}}`, `{{subject}}`, `{{message}}` and `{{site}}`. Defaults to a short
  acknowledgement that quotes the message.

The reply is sent only after GitHub accepts the comment. If the provider fails,
the failure is logged server-side and the submission still returns success.

### Slack and Discord notifications

Add webhook secrets to the repository (**Settings → Secrets and variables →
Actions**):

| Secret / variable | Purpose |
| --- | --- |
| `SLACK_WEBHOOK_URL` | Slack incoming webhook URL |
| `DISCORD_WEBHOOK_URL` | Discord channel webhook URL |
| `NOTIFY_INCLUDE_EMAIL` | Optional repository variable; `true` includes the full email (masked by default) |

The workflow lives in `.github/workflows/notify.yml`, runs on
`discussion_comment`, and ignores human-authored comments. It sends to whichever
webhooks are configured and exits successfully when neither is set. Like the CSV
export, GitHub only triggers `discussion_comment` workflows from the default
branch.

### Multi-language labels

The site includes `en`, `es`, `fr`, `de` and `hi` form labels. Set `locale` in
`public/config.js` to a language code or `'auto'`; visitors can also switch
using the picker on the contact form. Add per-language category names with the
optional `labels` object on each `categories` entry. The widget reads its
`locale` attribute (including `locale="auto"`), host page `lang`, or browser
language, and accepts `subject="true"` and `attachments="true"` as optional
features.

---

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `The contact form is not configured correctly.` | A required environment variable is missing or `DISCUSSION_IDS` is not valid JSON | Check the function logs — the exact missing variable is logged server-side. Confirm the variable is set for the active environment (Production vs Preview) and redeploy after changing it |
| `Unknown inquiry type.` | A `value` in `config.js` has no matching key in `DISCUSSION_IDS` | Make the keys match exactly (lower-case) |
| `Origin not allowed.` | The requesting origin is not in `ALLOWED_ORIGINS`, or no allow-list is set and the request is cross-origin | Add the origin, including the scheme and without a trailing slash; unset `ALLOWED_ORIGINS` only allows same-origin requests |
| `Invalid JSON body.` | The request body was not valid JSON | Send JSON from the form/widget or check a custom integration |
| `Unable to deliver your message right now.` | GitHub rejected the call | Usually a bad private key, wrong installation ID, or the App lacks `Discussions: Read & write`. Set `DEBUG=true` locally to see the upstream message |
| `Could not resolve to Discussion node with the global id of 'DIC_...'` | `DISCUSSION_IDS` contains a Discussion **category** ID (`DIC_...`) instead of a Discussion thread ID (`D_...`) | Query `repository.discussions` as shown in [section 4](#4-collect-the-discussion-node-ids) and use the `D_...` IDs |
| A configured Discussion thread was deleted | GitHub cannot resolve the old node ID | Recreate the thread and update its ID in `DISCUSSION_IDS` or `DISCUSSION_ID_<TYPE>` |
| `error: Could not resolve "node:crypto"` on Cloudflare | `nodejs_compat` is not enabled | Add the `nodejs_compat` compatibility flag in the Pages dashboard **and** keep it in `wrangler.toml` |
| Submissions silently rejected with 422 | The honeypot or timing check fired | Ensure the hidden `company` input is empty and the form is not auto-filled instantly |
| CSV export workflow does nothing | The comment was not authored by the App bot, or the manual run had no `discussion_number` input | The workflow intentionally ignores human-written comments; re-run manually with a Discussion number to backfill |
| CSV export workflow does not trigger | The workflow file is not on the default branch | GitHub only fires `discussion_comment` workflows from the default branch — merge it there first |
| `data/submissions.csv` is committed with unmasked emails | `EXPORT_INCLUDE_EMAIL` is set to `true` | Unset the repository variable; never enable it in a public repository |
| Attachment upload returns `404` | `GH_UPLOAD_TOKEN` lacks push access, is a GitHub App installation token, or `GH_REPO_ID` is wrong | Use a user token with push access to the backend repository and the correct numeric `GH_REPO_ID` |
| `File attachments are not enabled on this site yet.` | `GH_UPLOAD_TOKEN` (or `GH_REPO_ID`) is not set on the deployed backend | Add the missing secret/variable to the active deployment environment and redeploy; text-only submissions do not need it |
| Attachment rejected as unsupported | Only PNG/JPEG/GIF/WebP/MP4/MOV/WebM are accepted, up to 3 files and 3 MB total | Convert the file or disable attachments in `public/config.js` |
| Auto-reply is not sent | `RESEND_API_KEY` or `AUTO_REPLY_FROM` is missing, or the sender domain is not verified | Check both variables and the server logs; a provider error does not fail the submission |
| Slack/Discord workflow does not trigger | The workflow is not on the default branch, or the comment was written by a human | Merge the workflow to the default branch; only bot-authored comments notify |
| Cloudflare one-click button does not deploy this repo | Cloudflare's `Deploy to Cloudflare` button only supports Workers apps | Use the Pages dashboard import link or `npm run deploy` after creating a Pages project |
