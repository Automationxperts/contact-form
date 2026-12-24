# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
this project adheres to [Semantic Versioning](https://semver.org/).

## [1.3.6] - 2026-12-24

### Changed

- Replaced the logo, favicon and apple-touch-icon assets with the supplied
  transparent-background version so the mark sits cleanly on both light and dark
  themes.

## [1.3.5] - 2026-12-24

### Added

- Project logo wired into the site: `public/logo.png` in the header mark,
  `public/favicon.png` as the browser icon, `public/apple-touch-icon.png` for
  mobile home screens, and the logo as the Open Graph / Twitter preview image.
  The supplied image was converted from JPEG-in-PNG to real PNGs at each size.

### Changed

- Public site assets now use root-relative URLs (`/style.css`, `/app.js`,
  `/favicon.png`, and so on) so clean section URLs with a trailing slash still
  load every asset correctly before the router normalises the address.

## [1.3.4] - 2026-12-24

### Changed

- Section navigation now uses clean paths (`/features`, `/embed`, `/projects`,
  `/contact`, plus the `/showcase` alias) instead of hash URLs. Legacy
  `#features`-style bookmarks are upgraded to the clean URL on load.
- Direct links and page refreshes keep working on every host: Cloudflare Pages
  uses its built-in SPA fallback, Netlify gets rewrites in `netlify.toml`, and
  Vercel gets rewrites in `vercel.json`.

## [1.3.3] - 2026-12-24

### Changed

- File attachments are now disabled by default in `public/config.js` and no
  longer advertised on the public site. GitHub's asset upload endpoint rejects
  GitHub App installation tokens and requires a separate user PAT
  (`GH_UPLOAD_TOKEN`) with push access, which would have to be created, rotated
  and protected separately. Text-only submissions are unaffected, and the
  optional backend support remains available for self-hosters who explicitly
  enable it and configure the token themselves.
- The full site's attachment field starts hidden and is only shown when
  `attachments.enabled` is true; the drop-in widget keeps its existing opt-in
  `attachments="true"` attribute.

### Documentation

- Updated README, setup, deploy, embed, architecture and `.env.example` docs to
  mark file attachments as disabled by default and explain the PAT requirement.

## [1.3.2] - 2026-12-24

### Fixed

- Submitting the form with a file when the optional attachment credentials are
  missing no longer returns the generic `The contact form is not configured
  correctly.` error. It now returns a clear `503` message explaining that file
  attachments are not enabled on the site yet, while text-only submissions keep
  working.

### Documentation

- Documented that `GH_UPLOAD_TOKEN` must be configured as a server secret before
  attachments can be uploaded in production.

## [1.3.1] - 2026-12-24

### Fixed

- `GH_REPO_ID` is no longer validated as strictly numeric while loading the
  shared configuration. A repository node ID (`R_...`) or stale optional
  attachment setting caused every text-only submission to fail with
  `The contact form is not configured correctly.` even though attachments were
  unused.
- Repository node IDs in `GH_REPO_ID` are now resolved to their numeric database
  ID through GraphQL only when a file is actually uploaded, so existing
  deployments using the node ID work without editing environment variables.

## [1.3.0] - 2026-12-24

### Added

- Optional **file attachments** on the full site and opt-in drop-in widget
  (`attachments="true"`). Accepts PNG, JPEG, GIF, WebP, MP4, MOV and WebM (up to
  3 files, 3 MB total), validates MIME types, extensions, names and base64 data,
  uploads through GitHub's `user-attachments` asset endpoint, and appends escaped
  Markdown links under `**Attachments:**` in the Discussion comment. Requires
  `GH_REPO_ID` and a server-side `GH_UPLOAD_TOKEN`, because GitHub's asset
  endpoint rejects GitHub App installation tokens.
- Optional **email auto-reply** through Resend's HTTPS API (no new runtime
  dependency). Configure `RESEND_API_KEY`, `AUTO_REPLY_FROM`, optional
  `AUTO_REPLY_SUBJECT` / `AUTO_REPLY_TEMPLATE` (or legacy `AUTO_REPLY_BODY`).
  Templates support `{{name}}`, `{{email}}`, `{{type}}`, `{{subject}}`,
  `{{message}}` and `{{site}}`; sender/subject headers strip CR/LF and failures
  never fail an already-stored submission.
- Optional **Slack / Discord notification workflow**
  (`.github/workflows/notify.yml` + `scripts/notify.js`) triggered on bot-authored
  `discussion_comment` events. Uses repository Actions secrets
  `SLACK_WEBHOOK_URL` / `DISCORD_WEBHOOK_URL`, masks emails by default and
  neutralises Slack/Discord pings and mentions.
- **One-click deploy buttons** on the site for Cloudflare Pages, Netlify and
  Vercel, with Netlify/Vercel prompting for the required environment variables.
  Cloudflare's link opens the Pages import flow because its deploy button only
  supports Workers apps.
- **Multi-language form labels** for English, Spanish, French, German and Hindi
  on the full site (`public/i18n.js`) and inside the self-contained widget
  (`public/embed.js`), with a language picker, `locale` config/attribute
  (including `'auto'` browser detection) and optional translated category
  `labels`.
- Comprehensive tests for attachments, auto-reply, notification formatting and
  delivery, translations, deploy links and documentation.

### Changed

- Attachment and auto-reply configuration is ignored when not set, preserving
  compatibility with existing deployments and environment variables.
- The widget only shows the attachment picker when `attachments="true"` is
  present, keeping existing embeds unchanged.

### Documentation

- Updated README, setup, deploy, embed and architecture guides, `.env.example`
  and `SECURITY.md` with the new features, optional variables, security notes and
  troubleshooting entries. Replaced the stale `forms4u` hostname in the embed
  guide.

## [1.2.0] - 2026-12-22

### Added

- **Embed** page on the site that auto-detects the deployed origin from
  `window.location.origin`, fills in the `<script>` and `<formz4u-form>` snippet,
  and provides working copy buttons (with a clipboard fallback) plus an optional
  site-label field that updates the snippet live.
- Landing page quick-start steps, highlights strip, FAQ and an open-source
  callout linking to the GitHub repo and fork URL.
- Visible adoption guideline: if you like this project and adapt it, star and
  fork the GitHub repo and feel free to use it.
- Accessible mobile navigation toggle so every page stays reachable on small
  screens.
- `public/robots.txt`, improved social metadata, theme-color and refreshed
  favicon.
- Static regression tests covering branding, contact email, the widget name and
  the embed section.
- Manual **Run workflow** backfill for the CSV export: enter a Discussion number
  to append every bot-authored comment not already in `data/submissions.csv`.
- Browser back/forward navigation between views now works, including deep links.
- Footer and home-page attribution: "A product by AutomationExpert" with a link
  to <https://automationexpert.dpdns.org>, configurable through `brand.website`
  and `brand.websiteLabel` in `public/config.js`.
- Added AutomationExpert as package author and updated the MIT copyright holder.

### Changed

- The CSV export logic moved into `scripts/export-csv.js` with unit tests for
  masking, formula guarding, deduplication, pagination and legacy file migration
  (including the older 5-column `main` branch format).
- CI now runs on pushes to every branch, not just `main`.
- `DEBUG` is parsed case-insensitively, and empty/null `elapsedMs` values are
  treated as missing instead of an instant submission.

### Fixed

- Discussion **category** IDs (`DIC_...`) are rejected during config loading with
  an actionable server log instead of being sent to GitHub and failing with
  `Could not resolve to Discussion node`.
- Environment values with surrounding quotes, trailing whitespace or a UTF-8
  BOM are normalised before validation, so pasted secrets, origins and
  `DISCUSSION_IDS` JSON no longer fail with `The contact form is not configured
  correctly.` or silently lose origins.
- The public Vercel deployment sends form submissions to the Cloudflare Pages
  backend where the GitHub App credentials are configured, while forks and
  other hosts keep the same-origin `/api/github-submit` endpoint.
- Single-line submission fields (name, subject, site, type) collapse newlines so
  they cannot forge extra `**Field:**` header lines in Discussion comments.
- CSV export now ignores `**Subject:**` / `**Site:**` lines inside the message
  fence and strips protective backticks around neutralised `@mentions` and
  references.
- Vercel adapter passes only the first `x-forwarded-for` address to Turnstile.
- Removed the stray top margin on the Features page primary button so "Get the
  embed code" and "Try the form" align correctly in the action row.

- **Renamed the project from Threadquill to Formz4u** across the site, docs,
  package metadata, default User-Agent, config global
  (`window.FORMZ4U_CONFIG`), widget custom element (`<formz4u-form>`), widget
  events (`formz4u:success`, `formz4u:error`) and CSS variables (`--f4u-*`).
- Contact email is now `formz4u@automationexpert.dpdns.org` in the showcase,
  footer and Embed page help link.
- Widget, example and documentation links now point to Formz4u and explain how
  the auto-detected snippet works on other static sites.

## [1.1.0] - 2026-12-21

### Added

- Drop-in embeddable widget (`public/embed.js`) exposing the
  `<threadquill-form>` custom element. Works on any static site with one script
  tag and one element; styles are isolated in a Shadow DOM.
- Embed guide (`docs/EMBED.md`) and copy-paste example (`examples/embed.html`),
  including cross-origin setup and use of one backend for several projects.
- Optional `site` field on submissions. Falls back to the request origin host;
  shown in Discussion comments and exported CSV rows.
- Configurable **Projects** / showcase page with a contact note for adding sites
  (`showcase.sites`, `showcase.contactEmail` in `public/config.js`).
- Browser-facing tests for Vercel, Netlify and Cloudflare adapters plus the full
  submission pipeline with a mocked GitHub API.

### Changed

- **Renamed the project from GitConnect to Threadquill** to avoid collision with
  existing products/domains. `window.GITCONNECT_CONFIG` still works as a fallback
  alongside `window.THREADQUILL_CONFIG`.
- `public/config.js` now documents `site` and `showcase`; visitor-facing copy
  clarifies that messages live in GitHub Discussions chosen by the site owner.
- CSV export includes a `Site` column and migrates older 7-column files safely.
- README, setup, deployment, architecture, security and contribution docs
  updated for the new name, widget and multi-site workflow.
- Upgraded Wrangler to v4, ESLint to v10 and globals to v17, and moved the
  supported/CI Node matrix to 22 and 24 (Wrangler 4.176 requires Node >= 22.19),
  clearing all dependency audit alerts.

### Fixed

- **Security:** when `ALLOWED_ORIGINS` is unset, cross-origin browser requests
  are now rejected (same-origin only) instead of being accepted server-side.
- Malformed JSON bodies now return `400 Invalid JSON body.` instead of a generic
  `502` upstream error across all adapters.
- The logo is a real keyboard-accessible button.
- The main contact form now uses native browser validation before submission.
- Turnstile widget state is reset when returning to the contact form.
- Mobile navigation keeps Features and Projects reachable (only Home is folded
  into the clickable logo).

## [1.0.0] - 2026-08-31

First release intended for general use. The project was relicensed under MIT and
restructured so anyone can deploy it for their own static site.

### Added

- Origin allow-listing via `ALLOWED_ORIGINS` (`lib/cors.js`).
- Spam protection: honeypot field, submission-timing heuristic and optional
  Cloudflare Turnstile verification (`TURNSTILE_SECRET_KEY`).
- Input validation and sanitisation: length caps, email format checking,
  control-character stripping and `@mention` / `#issue` neutralisation.
- Configurable form categories through `DISCUSSION_IDS` (JSON) or
  `DISCUSSION_ID_<TYPE>`, replacing the four hard-coded categories.
- `public/config.js` — a single, secret-free file for branding, categories,
  endpoint and Turnstile site key.
- Optional subject field, toggled from `config.js`.
- Test suite (`npm test`) covering configuration, validation and CORS.
- ESLint configuration and a CI workflow running lint, tests and `npm audit`.
- `.env.example`, `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, issue and pull request templates, and Dependabot.
- Documentation: `docs/SETUP.md`, `docs/DEPLOY.md`, `docs/ARCHITECTURE.md`.
- Security headers for all three platforms (`public/_headers`, `netlify.toml`,
  `vercel.json`).

### Changed

- **Breaking:** static assets moved to `public/`, which is now the publish
  directory on all three platforms. Backend source is no longer served publicly.
- **Breaking:** the backend was extracted into `lib/`; `api/github-submit.js` and
  `functions/api/github-submit.js` are now thin re-exports, so the Cloudflare,
  Netlify and Vercel code paths can no longer drift apart.
- **Breaking:** the request field `body` was renamed `message`. The old name is
  still accepted.
- Comment format: header fields plus the message inside a dynamically sized code
  fence, so user input cannot forge the fields parsed downstream.
- The CSV export workflow now writes `data/submissions.csv` with a `CommentId`
  column, quoted values and masked email addresses.
- Frontend rewritten to be configuration-driven, with inline error messages
  replacing `alert()` and full keyboard/screen-reader support.
- Relicensed from "All rights reserved" to MIT.

### Fixed

- **Critical:** command injection in `.github/workflows/export-csv.yml`. The
  untrusted comment body was interpolated into a bash script in a job with
  `contents: write`. It is now read inside `actions/github-script`.
- **High:** CSV formula injection in the export workflow. Values are now quoted
  and guarded against a leading `=`, `+`, `-` or `@`.
- **High:** `Access-Control-Allow-Origin: *` allowed anyone to use the endpoint
  and exhaust the GitHub App rate limit.
- **Medium:** raw GitHub API errors were returned to the client, leaking
  configuration and upstream internals.
- **Medium:** the successful response returned the discussion comment URL,
  letting anyone reach the thread and read other people's submissions.
- **Medium:** email addresses were committed unmasked to a CSV in a public
  repository. They are now masked unless `EXPORT_INCLUDE_EMAIL` is set.
- Cloudflare Pages published the function source and `node_modules` as static
  assets because the output directory was the repository root.

### Removed

- Duplicated backend implementation in `functions/api/github-submit.js`.
- Hard-coded branding, personal domains and "All rights reserved" notices.
