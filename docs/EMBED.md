# Using Threadquill in another project

There are two ways to adopt Threadquill:

1. **Drop-in widget** — keep your existing static site and add one script plus one tag.
2. **Full hosted site** — deploy this repository as-is and customise `public/config.js`.

Both use the same serverless backend. Visitors never need a GitHub account and never
sign in: only the backend talks to GitHub using a GitHub App installation token.

---

## Option A: drop-in widget (recommended for existing sites)

Deploy the Threadquill backend once (see [SETUP.md](SETUP.md) and
[DEPLOY.md](DEPLOY.md)), then add two lines to any static page:

```html
<script src="https://forms.your-domain.example/embed.js" defer></script>

<threadquill-form
  endpoint="https://forms.your-domain.example/api/github-submit"
  site="my-portfolio"
  categories="general:General Inquiry,bug:Report a Bug"
></threadquill-form>
```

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
2. Give each site a stable `site="..."` attribute (or omit it and Threadquill uses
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
| `turnstile-key` | No | Cloudflare Turnstile site key; requires `TURNSTILE_SECRET_KEY` on the backend |

The widget uses a Shadow DOM, so host-page CSS does not leak in or out. To match
your brand, set CSS custom properties on the element:

```css
threadquill-form {
  --tq-accent: #16a34a;
  --tq-radius: 10px;
}
```

### JavaScript events

The widget dispatches bubbling custom events:

- `threadquill:success` — submission returned `200`
- `threadquill:error` — with `event.detail.message`

```js
document.addEventListener('threadquill:success', () => {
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

Copy `public/config.js` and edit branding, categories, endpoint and the optional
showcase list. Deploy the whole repository to Cloudflare Pages, Netlify or Vercel.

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

The `contactEmail` also powers the "If you wish to have your site here, contact…"
note shown on the Showcase page.

---

## Security reminders for cross-origin use

- Never place `GH_PRIVATE_KEY` or other secrets in the frontend.
- Keep `ALLOWED_ORIGINS` tight; never ship `*` in production.
- Enable Turnstile if the endpoint is public and you expect abuse.
- Make the backend Discussions repository private if submissions contain personal data.
