# Architecture

## Why GitHub Discussions?

Contact forms need somewhere to put messages. The usual options are a database
(operational cost), a SaaS form service (per-submission pricing, third-party
data processing) or email relay (deliverability headaches).

GitHub Discussions is already free, already authenticated, already has an audit
trail, already has search, already sends notifications, and already emits
webhooks you can automate against. It just needed a write-only front door.

## Request flow

```mermaid
sequenceDiagram
    participant V as Visitor
    participant S as Static site (public/)
    participant F as Serverless function
    participant GH as GitHub GraphQL API
    participant W as Actions workflow

    V->>S: Fills in the form
    S->>F: POST /api/github-submit
    Note over F: Origin allow-list<br/>Honeypot + timing<br/>Validation + sanitisation<br/>Turnstile (optional)
    F->>GH: Exchange App key for installation token
    GH-->>F: Short-lived token
    opt Attachments supplied
        F->>GH: Upload files to user-attachments/assets (GH_UPLOAD_TOKEN)
        GH-->>F: Attachment URLs
    end
    F->>GH: addDiscussionComment mutation
    GH-->>F: Comment node id
    opt Auto-reply configured
        F->>F: Send acknowledgement through Resend
    end
    F-->>S: { "success": true }
    Note right of F: The comment URL is never returned
    GH->>W: discussion_comment webhook
    W->>W: Append masked row to data/submissions.csv
    W->>W: Post optional Slack/Discord notification
```

## Module layout

```
public/                 Static site — no build step
  config.js             The only file most adopters edit. Contains no secrets.
  app.js                Branding, routing, theme, showcase, embed snippets, i18n, form submission
  embed.js              Drop-in <formz4u-form> widget (Shadow DOM, self-contained i18n)
  i18n.js               Form label translations for en, es, fr, de, hi
  index.html            Markup with data-brand-* / data-showcase-* / data-i18n hooks
  style.css             Design tokens + components
  robots.txt            Search-engine crawl policy
  _headers              Security headers (Cloudflare Pages)

lib/                    Platform-agnostic backend
  config.js             Env parsing, discussion map resolution, limits, auto-reply settings
  validate.js           Input validation, sanitisation, attachment parsing, comment rendering
  attachments.js        Attachment decoding, limits and GitHub asset upload
  auto-reply.js         Resend payload/template rendering and optional sending
  cors.js               Origin allow-listing + same-origin fallback
  turnstile.js          Optional captcha verification
  handler.js            Core pipeline + per-platform adapters

api/github-submit.js         Vercel (default export) + Netlify (handler export)
functions/api/github-submit.js  Cloudflare Pages (onRequestPost/onRequestOptions)
scripts/export-csv.js        Parsing, masking, formula guard, migration, manual backfill
scripts/notify.js            Slack/Discord formatting, masking and webhook delivery
.github/workflows/notify.yml Webhook-triggered Slack/Discord alerts
examples/embed.html          Copy-paste widget integration example
docs/EMBED.md                Using Formz4u in other static sites
```

The two entry points are three lines each. **All logic lives in `lib/`**, which
is what stops the platforms from drifting apart — the original version of this
project had two independently maintained copies that had already diverged.

## Trust boundaries

Everything crossing into the system from the browser is untrusted:

1. **Transport** — `lib/cors.js` decides whether the origin may talk to us at all.
   An explicit `ALLOWED_ORIGINS` list wins; when unset, only requests whose
   `Origin` matches the request `Host` are accepted from browsers.
2. **Shape** — `lib/validate.js` enforces types, lengths and formats, and strips
   control characters. An optional `site` label (or the origin host as fallback)
   is recorded alongside the submission for multi-site deployments.
3. **Attachments (disabled by default)** — `lib/validate.js` and
   `lib/attachments.js` allow only image/video MIME types with matching
   extensions, sanitise file names, cap files at 3 and 3 MB total, and accept
   only `https://github.com/user-attachments/assets/...` URLs back from GitHub
   before linking them in Markdown. Because GitHub rejects App installation
   tokens on the upload endpoint, enabling this optional feature requires a
   separate user PAT (`GH_UPLOAD_TOKEN`) that is server-side only and never
   returned to the browser.
4. **Rendering** — `buildComment()` neutralises `@mentions` and `#123`
   references, then wraps the message in a code fence sized to be longer than
   any backtick run inside it, so user text cannot forge the `**Name:**` header
   fields that the export workflow parses. Attachment labels are Markdown-escaped.
5. **Optional email** — `lib/auto-reply.js` sends only after GitHub accepts the
   comment, strips CR/LF from sender and subject headers, and renders templates in
   a single pass so submitted text cannot expand placeholders. Failures are logged
   and never fail the submission.
6. **Downstream** — the export workflow loads `scripts/export-csv.js` inside
   `actions/github-script` (JavaScript), never through `${{ }}` shell
   interpolation. It parses header fields only before the `**Message:**` marker
   so message text cannot spoof optional `Subject` or `Site` fields, and
   CSV-quotes plus formula-guards every value. The notification workflow uses
   `scripts/notify.js` to ignore human comments, mask emails by default, escape
   Slack formatting/pings and neutralise Discord mentions.

Errors flow the other way through a single funnel in `lib/handler.js`: only
`ValidationError` messages reach the user. Everything else is logged and
replaced with a generic message so GitHub API internals and configuration state
never leak.

## Design constraints

These are deliberate and PRs that break them will be asked to change:

- **No build step.** Plain ES modules everywhere. Clone, set env vars, deploy.
- **No frontend framework.** ~250 lines of vanilla JS is enough.
- **One runtime dependency.** `@octokit/auth-app`, only because RSA-signed JWT
  minting is not something to hand-roll. Resend, Slack, Discord and GitHub asset
  uploads all use built-in `fetch`.
- **No read path.** There is deliberately no code that queries or lists
  discussions. The endpoint can only append comments and upload attachments.
- **No visitor login.** Visitors never authenticate with GitHub. Only the
  serverless function mints a short-lived installation token from the GitHub App
  credentials stored in its environment.
