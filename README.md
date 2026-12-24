<div align="center">

# [Formz4u](https://form.automationexpert.dpdns.org)

**Open-source forms for static sites. Submissions land in your GitHub Discussions.**

No database. No monthly fee. No third party reading your visitors' messages.
Visitors never sign in to GitHub — only your serverless function talks to the API.

A product by [AutomationExpert](https://automationexpert.dpdns.org).

[![CI](https://github.com/Automationxperts/contact-form/actions/workflows/ci.yml/badge.svg)](https://github.com/Automationxperts/contact-form/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Node](https://img.shields.io/badge/node-%3E%3D22.19-brightgreen.svg)](package.json)

[Setup](docs/SETUP.md) · [Embed in your site](docs/EMBED.md) · [Deploy](docs/DEPLOY.md) · [Architecture](docs/ARCHITECTURE.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

</div>

---

## Why

Static sites can't process forms. The usual answers all have a catch:

| Option | The catch |
| --- | --- |
| Formspree / Getform / Basin | Free tier caps out at ~50 submissions/month, then it's a subscription |
| `mailto:` links | Opens the visitor's mail client. Most of them bounce |
| Google Forms | Off-brand, and Google processes your visitors' data |
| Roll your own + database | A database, a schema, backups and a bill, for a contact form |

Formz4u posts each submission as a comment on a GitHub Discussion in a
repository you own. You already have notifications, search, threading, an audit
trail and webhooks. You pay nothing.

> **About the name:** Formz4u — forms for you. The MIT license lets you fork and
> rebrand it for your own project.

## Features

- **Deploy anywhere** — one codebase runs unchanged on Cloudflare Pages, Netlify and Vercel free tiers, with one-click deploy links below
- **Drop-in widget** — add one `<script>` and `<formz4u-form>` to any static page; Shadow DOM keeps your styles isolated
- **In-site embed page** — auto-detects the deployed site URL and shows a copy-ready snippet with working copy buttons
- **No visitor sign-in** — the browser posts to your function; the function authenticates with a GitHub App installation token
- **Write-only by design** — no code path can read, list or query submissions; the API never returns a thread URL
- **File attachments (optional, off by default)** — images and short videos can be uploaded to GitHub's asset store when you supply a separate user PAT; see [File attachments](#file-attachments)
- **Email auto-reply (optional)** — send a configurable acknowledgement to the submitter through [Resend](https://resend.com) after delivery succeeds
- **Slack / Discord notifications (optional)** — the included Actions workflow forwards new bot-authored submissions to webhooks
- **Multi-language form labels** — built-in English, Spanish, French, German and Hindi labels with a picker and `auto` browser detection
- **Spam resistant** — honeypot field, submission-timing check and optional [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/)
- **Hardened input handling** — length caps, email validation, control-character stripping, and `@mention` neutralisation so submitters can't mass-ping your users
- **Origin allow-listing** — with `ALLOWED_ORIGINS` unset, only same-origin browser requests are accepted
- **Multi-site attribution** — one backend can serve all your projects; every comment and CSV row can include a `Site` label
- **One-file configuration** — rebrand it, define categories, attachments, language and showcase entries in [`public/config.js`](public/config.js)
- **Showcase page** — list projects using Formz4u and show a configurable "contact me to be added" note
- **Polished landing page** — quick-start steps, FAQ, open-source callout and contact details built in
- **CSV export** — an included workflow appends every submission to a spreadsheet-safe CSV (`data/submissions.csv`) with a `Site` column and a manual backfill option
- **No build step** — plain ES modules, one runtime dependency, small vanilla JS
- **Accessible** — labelled inputs, keyboard navigation, skip link, `prefers-reduced-motion`, live error announcements, responsive mobile menu

## Quick start

```bash
git clone https://github.com/Automationxperts/contact-form.git
cd contact-form
npm install
cp .env.example .env.local   # fill in your GitHub App credentials
npm run dev                  # http://localhost:8788 or the port wrangler prints
```

Then:

1. Create a GitHub App with `Discussions: Read & write` and install it on one repository → **[SETUP.md](docs/SETUP.md)**
2. Create one Discussion thread per form category and collect their node IDs
3. Edit [`public/config.js`](public/config.js) with your branding, categories, contact email and showcase entries
4. Deploy and set the environment variables → **[DEPLOY.md](docs/DEPLOY.md)**

## Deploy in one click

- [Deploy to Cloudflare Pages](https://dash.cloudflare.com/?to=/:account/pages/new/provider/github) — opens the Pages import flow so you can pick your fork and set the `public` output directory. (Cloudflare's `Deploy to Cloudflare` button currently supports Workers apps only, so Pages uses this dashboard link.)
- [Deploy to Netlify](https://app.netlify.com/start/deploy?repository=https://github.com/Automationxperts/contact-form#GH_APP_ID=&GH_PRIVATE_KEY=&GH_INSTALLATION_ID=&DISCUSSION_IDS=) — clones the repo and prompts for the required GitHub App variables.
- [Deploy to Vercel](https://vercel.com/new/clone?repository-url=https://github.com/Automationxperts/contact-form&env=GH_APP_ID,GH_PRIVATE_KEY,GH_INSTALLATION_ID,DISCUSSION_IDS) — clones the repo and prompts for the required variables.

All three flows still need the Discussion node IDs from [SETUP.md](docs/SETUP.md) and the environment variables listed below. Optional features (attachments, auto-reply, notifications) can be configured after the first deploy.

## Use it in another static site

Open the **Embed** page on your deployed site: it detects the current URL and
renders a copy-ready snippet with a copy button. You can also write it by hand:

```html
<script src="https://forms.your-domain.example/embed.js" defer></script>

<formz4u-form
  endpoint="https://forms.your-domain.example/api/github-submit"
  site="my-portfolio"
  categories="general:General Inquiry,bug:Report a Bug"
></formz4u-form>
```

Set `ALLOWED_ORIGINS` on the backend to the site's origin, and you're done. No
GitHub login is shown to visitors and no build step is required. See
**[docs/EMBED.md](docs/EMBED.md)** and [`examples/embed.html`](examples/embed.html)
for attributes, theming, events and multi-site setup.

## How it works

```mermaid
flowchart LR
    A[Visitor] --> B[Static site or embed widget]
    B -->|POST /api/github-submit| C[Serverless function]
    C -->|GitHub App JWT| D[GitHub GraphQL API]
    D --> E[(Discussion thread)]
    E -.webhook.-> F[Actions workflow]
    F --> G[data/submissions.csv]
```

The function authenticates as a GitHub App installation, mints a short-lived
token, and appends a single `addDiscussionComment` mutation. It never reads or
lists Discussions or submissions and never returns a comment URL. Optional
attachment uploads use GitHub's write-only asset upload endpoint with a separate
server-side `GH_UPLOAD_TOKEN`. Full details in [ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Do visitors need a GitHub account?** No. Visitors only see the form and send a
normal `POST` request to your function. The GitHub App credentials live in the
serverless environment, never in the browser.

**Where do messages live?** As comments on GitHub Discussions in your backend
repository. Anyone with read access to that repository can read them — make the
backend repository **private** if submissions contain personal data.

## Configuration

`public/config.js` is public by design and contains no secrets:

```js
window.FORMZ4U_CONFIG = {
  brand: {
    name: 'Acme Support',
    tagline: 'Talk to a human.',
    description: 'We usually reply within one business day.',
    owner: 'Acme Inc.',
    website: 'https://acme.example',
    websiteLabel: 'Acme Inc.',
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
  // en, es, fr, de, hi, or 'auto' to follow the visitor's browser language.
  locale: 'en',
  // Optional file picker. Off by default: enabling requires a user PAT
  // (GH_UPLOAD_TOKEN) plus GH_REPO_ID on the backend.
  attachments: {
    enabled: false,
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

`showcase.contactEmail` is also used for the footer and Embed page help link.
`brand.website` and `brand.websiteLabel` drive the "A product by …" footer
attribution. For this repository's deployment, the owner/website is
[AutomationExpert](https://automationexpert.dpdns.org) and the contact email is
`formz4u@automationexpert.dpdns.org`.

Credentials live in environment variables — see [`.env.example`](.env.example):

| Variable | Required | Purpose |
| --- | --- | --- |
| `GH_APP_ID` | Yes | GitHub App ID |
| `GH_PRIVATE_KEY` | Yes | Contents of the `.pem` file |
| `GH_INSTALLATION_ID` | Yes | Installation ID |
| `DISCUSSION_IDS` | Yes | JSON map of category → discussion node ID |
| `ALLOWED_ORIGINS` | Recommended | Comma-separated origins allowed to POST; unset means same-origin only |
| `TURNSTILE_SECRET_KEY` | No | Enables captcha verification |
| `GH_REPO_ID` | For optional attachments | Numeric ID of the backend repository (a repository node ID like `R_...` is also accepted and resolved on upload) |
| `GH_UPLOAD_TOKEN` | For optional attachments | User PAT with push access to the backend repository (the asset endpoint rejects App installation tokens; you must rotate and protect this token) |
| `RESEND_API_KEY` | For auto-reply | Resend API key; store as a secret |
| `AUTO_REPLY_FROM` | For auto-reply | Verified sender, e.g. `Formz4u <formz4u@your-domain.example>` |
| `AUTO_REPLY_SUBJECT` | No | Auto-reply subject template; supports `{{name}}`, `{{subject}}`, etc. |
| `AUTO_REPLY_TEMPLATE` | No | Plain-text auto-reply body template |

Slack and Discord notifications use repository **Actions secrets** named
`SLACK_WEBHOOK_URL` and `DISCORD_WEBHOOK_URL` instead of server environment
variables. See [docs/SETUP.md](docs/SETUP.md#optional-features).

## API

**`POST /api/github-submit`**

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "type": "general",
  "subject": "Optional subject",
  "message": "Hello!",
  "site": "my-docs-site",
  "company": "",
  "elapsedMs": 8421,
  "turnstileToken": "",
  "attachments": [
    {
      "name": "screenshot.png",
      "type": "image/png",
      "data": "<base64 without the data: prefix>"
    }
  ]
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `name` | Yes | Max 100 characters |
| `email` | Yes | Max 254 characters, format validated |
| `type` | Yes | Must match a key in `DISCUSSION_IDS` |
| `subject` | No | Max 150 characters |
| `message` | Yes | 10–5000 characters |
| `site` | No | Max 80 characters; falls back to the request origin host |
| `company` | — | Honeypot. Must be empty |
| `elapsedMs` | No | Time on form. Under 2000 ms is rejected |
| `turnstileToken` | If enabled | Cloudflare Turnstile response token |
| `attachments` | No | Up to 3 PNG/JPEG/GIF/WebP/MP4/MOV/WebM files, 3 MB total. Disabled by default; enabling requires a user PAT (`GH_UPLOAD_TOKEN`) and `GH_REPO_ID`. SVG and documents are rejected |

Responses: `200 {"success": true}` · `400` invalid input or malformed JSON · `403` origin or captcha rejected · `405` wrong method · `422` spam heuristics · `500`
misconfigured · `502` GitHub unavailable.

## Optional features

### File attachments

File attachments are **disabled by default** (`attachments.enabled: false` in
`public/config.js`; the widget additionally requires `attachments="true"`)
because GitHub's `uploads.github.com/user-attachments/assets` endpoint rejects
GitHub App installation tokens and requires a separate user PAT with push access.
Using that token means creating, rotating and protecting it yourself, so leave
the picker disabled unless you need uploads and accept that responsibility.

To enable them, set `GH_REPO_ID` to the backend repository's numeric ID and
`GH_UPLOAD_TOKEN` to a server-side user PAT with push access to that repository.
The token is only sent to GitHub, never returned to the browser or logged.
Attachments are validated for MIME type, extension, count and size, and upload
failures fail the submission rather than silently dropping files.

### Email auto-reply

Set `RESEND_API_KEY` and `AUTO_REPLY_FROM` to send a plain-text acknowledgement
after GitHub accepts the comment. `AUTO_REPLY_SUBJECT` and `AUTO_REPLY_TEMPLATE`
are optional templates supporting `{{name}}`, `{{email}}`, `{{type}}`,
`{{subject}}`, `{{message}}` and `{{site}}`. Sender values have newlines stripped
and template substitutions are single-pass. Auto-reply failures are logged
server-side and never fail an already-stored submission. Verify your sending
domain in Resend before enabling this.

### Slack and Discord notifications

The included [`.github/workflows/notify.yml`](.github/workflows/notify.yml)
workflow listens for new bot-authored Discussion comments and posts formatted
messages to Slack and/or Discord. Add `SLACK_WEBHOOK_URL` and/or
`DISCORD_WEBHOOK_URL` under **Settings → Secrets and variables → Actions →
Secrets**. Emails are masked by default; set the repository variable
`NOTIFY_INCLUDE_EMAIL=true` only for a private channel. Messages are truncated
and neutralise mass mentions. Like the CSV export, GitHub only runs
`discussion_comment` workflows from the default branch.

### Multi-language labels

The full site translates its form headings, labels, validation/status messages
and selectable category `labels` into `en`, `es`, `fr`, `de` and `hi`. Set
`locale` in `public/config.js` to a fixed language or `'auto'` to use the
visitor's browser language; visitors can override it with the language picker.
The drop-in widget detects its locale from the `locale` attribute, host page
`lang`, or browser language, and accepts `locale="auto"`. Its labels live in
`public/embed.js` so it remains a single self-contained script.

## CSV export

When the workflow is present on the repository's default branch, every new
submission comment authored by the GitHub App bot is appended to
`data/submissions.csv` by
[`.github/workflows/export-csv.yml`](.github/workflows/export-csv.yml).

- Columns: `Date, Type, Name, Email, Subject, Message, CommentId, Site`
- Emails are masked unless the repository variable `EXPORT_INCLUDE_EMAIL` is
  set to `true` (do not enable this in a public repository).
- Rows are deduplicated by `CommentId`, so the workflow is safe to re-run.
- Values are CSV-quoted and guarded against spreadsheet formula injection.
- Pre-`Site` 7-column files and the older `main` branch 5-column format are
  migrated automatically when the next row is written.

To **backfill** existing submissions (for example after merging the workflow or adding the `Site` column), open **Actions → Export submissions to CSV → Run
workflow** and enter a Discussion number. Every bot-authored comment in that
discussion that is not already in the CSV is appended; human-written comments are ignored. Leave the input empty to run a no-op check.

The workflow needs `contents: write` permission and an unprotected default
branch so `github-actions[bot]` can commit the CSV.

## Project structure

```text
public/          Static site — index.html, embed.js, app.js, i18n.js, style.css, config.js, robots.txt
lib/             Platform-agnostic backend logic (start here)
api/             Vercel + Netlify entry point (thin re-export)
functions/api/   Cloudflare Pages entry point (thin re-export)
scripts/         Tested CSV export and Slack/Discord notification workflow logic
examples/        Copy-paste integration examples
test/            Node test-runner suite
docs/            Setup, embed, deployment and architecture guides
```

## Development

```bash
npm run dev           # Cloudflare Pages dev server
npm run dev:netlify   # Netlify dev server
npm run dev:vercel    # Vercel dev server
npm run lint          # ESLint
npm test              # Node's built-in test runner
```

## Use it, adapt it, share it

Formz4u is free and open source under the MIT license, built by
[AutomationExpert](https://automationexpert.dpdns.org). If you like this project
and adapt it, **star and fork the GitHub repo and feel free to use it** for your
own static sites. You can rebrand it through [`public/config.js`](public/config.js)
and swap the widget name in [`public/embed.js`](public/embed.js) without touching
the backend.

Want your project listed on the **Projects** page? Email
[formz4u@automationexpert.dpdns.org](mailto:formz4u@automationexpert.dpdns.org) or open a pull request adding it to `showcase.sites`.

## Roadmap

- [x] Drop-in embeddable widget (`<script>` tag, no page rebuild)
- [x] Multi-site attribution and configurable showcase page
- [x] In-site embed guide with auto-detected site URL and copy buttons
- [x] File attachment support via GitHub's asset upload
- [x] Optional email auto-reply to the submitter
- [x] Slack / Discord notification workflow
- [x] Netlify / Vercel / Cloudflare one-click deploy buttons
- [x] Multi-language form labels.

Have an idea? [Open a feature request](https://github.com/Automationxperts/contact-form/issues/new/choose).

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Good first issues are labelled [`good first issue`](https://github.com/Automationxperts/contact-form/labels/good%20first%20issue).

Found a security problem? Please follow [SECURITY.md](SECURITY.md) rather than opening a public issue.

## License

[MIT](LICENSE) — use it, fork it, sell what you build with it. Attribution
appreciated but not required.
