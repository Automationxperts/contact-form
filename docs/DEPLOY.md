# Deployment

The same codebase runs unchanged on three platforms. Pick one — all three have a
free tier that comfortably covers a contact form.

| | Cloudflare Pages | Netlify | Vercel |
| --- | --- | --- | --- |
| Publish directory | `public` | `public` | `public` |
| Function directory | `functions/` | `api/` | `api/` |
| Config file | `wrangler.toml` | `netlify.toml` | `vercel.json` |
| Extra setup | `nodejs_compat` flag | none | none |

Complete [SETUP.md](SETUP.md) first — you need the GitHub App credentials before
any of this works.

## One-click deploy buttons

- [Deploy to Cloudflare Pages](https://dash.cloudflare.com/?to=/:account/pages/new/provider/github) — opens the Pages import flow; select your fork and set the output directory to `public`. Cloudflare's `Deploy to Cloudflare` button only supports Workers apps, so Pages uses this dashboard link.
- [Deploy to Netlify](https://app.netlify.com/start/deploy?repository=https://github.com/Automationxperts/contact-form#GH_APP_ID=&GH_PRIVATE_KEY=&GH_INSTALLATION_ID=&DISCUSSION_IDS=) — clones the repo and prompts for the required variables.
- [Deploy to Vercel](https://vercel.com/new/clone?repository-url=https://github.com/Automationxperts/contact-form&env=GH_APP_ID,GH_PRIVATE_KEY,GH_INSTALLATION_ID,DISCUSSION_IDS) — clones the repo and prompts for the required variables.

All platforms also need the Discussion node IDs from [SETUP.md](SETUP.md). Optional
features (attachments, email auto-reply, Slack/Discord notifications) can be added
after the first deploy.

---

## Cloudflare Pages

**Recommended.** Generous free tier and the same platform as Turnstile.

### Via the dashboard

1. **Workers & Pages → Create → Pages → Connect to Git**, select your fork.
2. Build settings:
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: `public`
3. **Settings → Functions → Compatibility flags**: add `nodejs_compat` to both
   Production and Preview. Without it `@octokit/auth-app` cannot load `node:crypto`.
4. **Settings → Environment variables**: add the variables from
   [SETUP.md](SETUP.md#6-deploy). Use **Encrypt** for `GH_PRIVATE_KEY`.
5. Redeploy.

### Via the CLI

```bash
npm install
npx wrangler pages secret put GH_PRIVATE_KEY
npx wrangler pages secret put GH_APP_ID
npx wrangler pages secret put GH_INSTALLATION_ID
npx wrangler pages secret put DISCUSSION_IDS
# Optional features:
npx wrangler pages secret put GH_UPLOAD_TOKEN
npx wrangler pages secret put RESEND_API_KEY
npm run deploy
```

Add `GH_REPO_ID` and `AUTO_REPLY_FROM` as plain environment variables when using
attachments or auto-reply. See [SETUP.md](SETUP.md#optional-features) for the full
list and for configuring `SLACK_WEBHOOK_URL` / `DISCORD_WEBHOOK_URL` as GitHub
Actions secrets.

### Local development

```bash
cp .env.example .env.local
npm run dev          # http://localhost:8788
```

`wrangler pages dev` reads `.env.local` automatically.

---

## Netlify

1. **Add new site → Import an existing project**, select your fork.
2. Build settings are read from `netlify.toml`; leave the build command empty.
3. **Site configuration → Environment variables**: add the variables from
   [SETUP.md](SETUP.md#6-deploy).
4. Deploy.

`netlify.toml` already sets `functions = "api"`, the `/api/github-submit`
redirect, and `included_files = ["lib/**"]` so the shared backend is bundled.

```bash
npm install -g netlify-cli
npm run dev:netlify   # http://localhost:8888
```

---

## Vercel

1. **Add New → Project**, select your fork.
2. Framework preset: **Other**. `vercel.json` sets the output directory.
3. **Settings → Environment Variables**: add the variables from
   [SETUP.md](SETUP.md#6-deploy) and make sure they are scoped to
   **Production** (and **Preview** if you use preview deployments). Mark
   `GH_PRIVATE_KEY` as sensitive.
4. Deploy or redeploy — environment variable changes only apply to new
   deployments.

```bash
npm install -g vercel
npm run dev:vercel    # http://localhost:3000
```

---

## Using the form on a different domain

If your website and the function are on different origins — for example a GitHub
Pages site calling a Cloudflare Pages function:

1. Set `endpoint` in `public/config.js` to the absolute function URL:
   ```js
   endpoint: 'https://forms.example.workers.dev/api/github-submit',
   ```
2. Set `ALLOWED_ORIGINS` on the function to your website's origin:
   ```
   ALLOWED_ORIGINS=https://example.com,https://www.example.com
   ```

Origins must include the scheme and no trailing slash. Requests from any other
origin receive `403 Origin not allowed.` When `ALLOWED_ORIGINS` is unset, only
same-origin browser requests are accepted.

### One backend for several projects

You can point every project site at the same deployed backend:

1. Add all site origins to `ALLOWED_ORIGINS`.
2. Either use the drop-in widget with `site="project-name"` or set `site` in each
   site's `public/config.js`. If omitted, Formz4u records the request origin host.
3. Open the **Embed** page on the deployed Formz4u site to copy a snippet with the
   auto-detected URL, or see [EMBED.md](EMBED.md) for the full drop-in snippet and
   widget attributes.

Both the Discussion comment and the exported CSV include a `Site` field so you
can tell submissions apart. Each site can also pick its own default form
language via `locale` in `public/config.js` (or `locale="auto"` on the widget).

---

## Hardening a public deployment

1. **Enable Turnstile.** Create a widget at
   [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile),
   put the site key in `public/config.js` and the secret key in
   `TURNSTILE_SECRET_KEY`. The widget renders automatically once the site key is set.
2. **Add rate limiting at the edge.** Serverless functions have no shared state,
   so use your host's controls: Cloudflare WAF rate-limiting rules, Netlify's
   firewall traffic rules, or Vercel's firewall.
3. **Lock down CORS** with `ALLOWED_ORIGINS`. Never ship `*` in production.
4. **Keep the backend repository private** if submissions contain personal data.
5. **Serve `embed.js` from the same deployment** (or copy it into your site) so
   other projects can use the widget without adding server secrets.
6. **Guard optional integrations.** Store `GH_UPLOAD_TOKEN`, `RESEND_API_KEY` and
   webhook URLs as encrypted secrets. Attachments are disabled in
   `public/config.js` by default; enable them only if you configure a user PAT
   (`GH_UPLOAD_TOKEN`) and are prepared to rotate and protect it.
7. **Watch request size limits.** Attachments are base64 in the JSON body; the
   default 3 MB total keeps requests below Vercel's 4.5 MB limit and Cloudflare's
   body cap. Raise the limits only after checking your host's limit.
