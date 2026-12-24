# Using Formz4u in another project

There are two ways to adopt Formz4u:

1. **Drop-in widget** — keep your existing static site and add one script plus one tag.
2. **Full hosted site** — deploy this repository as-is and customise `public/config.js`.

Both use the same serverless backend. Visitors never need a GitHub account and never
sign in: only the backend talks to GitHub using a GitHub App installation token.

---

## Option A: drop-in widget (recommended for existing sites)

Deploy the Formz4u backend once (see [SETUP.md](SETUP.md) and
[DEPLOY.md](DEPLOY.md)), then add two lines to any static page:

```html
<script src="https://forms.your-domain.example/embed.js" defer></script>

<formz4u-form
  endpoint="https://forms.your-domain.example/api/github-submit"
  site="my-portfolio"
  categories="general:General Inquiry,bug:Report a Bug"
></formz4u-form>
```

The deployed site includes an **Embed** page that does this for you: it detects
the site URL from `window.location.origin` (for example `http://localhost:8788`
during development or `https://form.automationexpert.dpdns.org` in
production), fills in the script and endpoint URLs, and offers copy buttons for
the snippet and the detected URL. You can also add an optional site label there
and watch the snippet update immediately. The copied snippet works on any other
static site once that site's origin is allowed by the backend.

Or copy `public/embed.js` into your project's static assets and use a relative
`src="/embed.js"` if your host serves it.

### Cross-origin setup

When the page and the backend are on different domains, add the page's origin to
`ALLOWED_ORIGINS` on the backend:

```text
ALLOWED_ORIGINS=https://your-site.example,https://www.your-site.example
```

Include the scheme, no trailing slash, comma-separated. Origins not on the list get
`403 Origin not allowed.` When `ALLOWED_ORIGINS` is unset, only same-origin requests
work.

### One backend for all of your projects

A single deployment can serve many static sites:

1. Add every site's origin to `ALLOWED_ORIGINS`.
2. Give each site a stable `site="..."` attribute (or omit it and Formz4u uses
   the request's origin host).
3. Keep the category values in each widget matching the keys in `DISCUSSION_IDS`.

Each submission's Discussion comment and exported CSV row includes a `Site` field so
you can tell which project it came from.

### Widget attributes

| Attribute | Required | Description |
| --- | --- | --- |
| `endpoint` | Yes | Full URL of `/api/github-submit` on your deployment |
| `site` | No | Label recorded with the submission; defaults to the request origin host |
| `categories` | No | Comma-separated `value:Label` pairs. Defaults to `general`, `feature`, `bug`, `feedback` |
| `title` | No | Heading shown above the form |
| `intro` | No | Short line shown under the heading |
| `subject` | No | `"true"` shows the optional subject field |
| `locale` | No | `en`, `es`, `fr`, `de`, `hi`, or `auto` to follow the visitor's browser language. Defaults to the host page `lang` or browser language |
| `attachments` | No | `"true"` shows the optional file picker. Off by default; requires a user PAT (`GH_UPLOAD_TOKEN`) + `GH_REPO_ID` on the backend |
| `turnstile-key` | No | Cloudflare Turnstile site key; requires `TURNSTILE_SECRET_KEY` on the backend |

Attachments accept PNG, JPEG, GIF, WebP, MP4, MOV and WebM up to 3 files and 3 MB
in total. The widget checks the same limits in the browser before submitting.

The widget uses a Shadow DOM, so host-page CSS does not leak in or out. To match
your brand, set CSS custom properties on the element:

```css
formz4u-form {
  --f4u-accent: #16a34a;
  --f4u-radius: 10px;
}
```

### JavaScript events

The widget dispatches bubbling custom events:

- `formz4u:success` — submission returned `200`
- `formz4u:error` — with `event.detail.message`

```js
document.addEventListener('formz4u:success', () => {
  // e.g. analytics.track('contact_form_submitted')
});
```

### Try it locally

```bash
npm install
cp .env.example .env.local   # fill in GitHub App credentials
npm run dev                  # serves public/ and functions/ on :8788
```

Copy `examples/embed.html` to `public/embed-example.html` and open
`http://localhost:8788/embed-example.html` to experiment (the example's
`endpoint` already points at `http://localhost:8788/api/github-submit`).
Remember to set `ALLOWED_ORIGINS` if the page and function are on different ports
or hosts.

---

## Option B: deploy the full site

Copy `public/config.js` and edit branding, categories, language, attachments,
endpoint and the optional showcase list. Deploy the whole repository to
Cloudflare Pages, Netlify or Vercel using the one-click links in the
[README](../README.md#deploy-in-one-click).

To list your own projects on the landing page, add entries to `showcase.sites` in
`public/config.js`:

```js
showcase: {
  contactEmail: 'you@example.com',
  sites: [
    { name: 'My Docs', url: 'https://docs.example.com', description: 'Documentation site.' },
    { name: 'My Blog', url: 'https://blog.example.com', description: 'Personal blog.' },
  ],
},
```

The `contactEmail` powers the "If you wish to have your site here, contact…"
note on the Showcase page, the footer contact link and the Embed page help link.

---

## Security reminders for cross-origin use

- Never place `GH_PRIVATE_KEY` or other secrets in the frontend.
- Keep `ALLOWED_ORIGINS` tight; never ship `*` in production.
- Enable Turnstile if the endpoint is public and you expect abuse.
- Make the backend Discussions repository private if submissions contain personal data.
- Keep `attachments.enabled: false` on the site (and omit `attachments="true"`)
  unless you configure a user PAT (`GH_UPLOAD_TOKEN`) and `GH_REPO_ID` on the
  backend and are prepared to rotate and protect that token.
- Never expose the Resend API key or webhook URLs in frontend files; keep them in
  server environment variables or GitHub Actions secrets.

---

## Like Formz4u?

If you like this project and adapt it, star and fork the
[GitHub repo](https://github.com/Automationxperts/contact-form) and feel free to use
it. The MIT license means you can rebrand and publish your own version.
