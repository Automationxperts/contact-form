import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function loadPublicConfig(hostname) {
  const context = { window: { location: { hostname } } };
  vm.runInNewContext(read('public/config.js'), context);
  return context.window.FORMZ4U_CONFIG;
}

describe('Formz4u branding and embed page', () => {
  it('uses Formz4u branding and the configured contact email', () => {
    const config = read('public/config.js');
    assert.match(config, /window\.FORMZ4U_CONFIG\s*=/);
    assert.match(config, /name:\s*'Formz4u'/);
    assert.match(config, /owner:\s*'AutomationExpert'/);
    assert.match(config, /website:\s*'https:\/\/automationexpert\.dpdns\.org'/);
    assert.match(config, /contactEmail:\s*'formz4u@automationexpert\.dpdns\.org'/);
    assert.doesNotMatch(config, /threadquill|admin@automationexpert/i);

    assert.match(read('lib/config.js'), /formz4u-contact-form/);
  });

  it('uses the project logo and PNG favicons', () => {
    const html = read('public/index.html');
    assert.match(html, /<link rel="icon" type="image\/png"[^>]*href="\/favicon\.png"/);
    assert.match(html, /rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);
    assert.match(html, /<img src="\/logo\.png"[^>]*class="logo-mark"/);
    assert.match(html, /href="\/style\.css"/);
    assert.match(html, /src="\/i18n\.js"/);
    assert.match(html, /src="\/app\.js"/);
    assert.match(html, /property="og:image" content="https:\/\/form\.automationexpert\.dpdns\.org\/logo\.png"/);

    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const asset of ['public/logo.png', 'public/favicon.png', 'public/apple-touch-icon.png']) {
      const bytes = readFileSync(new URL(`../${asset}`, import.meta.url));
      assert.deepEqual(bytes.subarray(0, 8), pngSignature, `${asset} is not a PNG`);
    }
  });

  it('keeps file attachments disabled by default', () => {
    assert.equal(loadPublicConfig('localhost').attachments.enabled, false);
    const html = read('public/index.html');
    assert.match(html, /class="field hidden" id="attachment-field"/);
    assert.doesNotMatch(html, /<h3>File Attachments<\/h3>/);
    assert.doesNotMatch(html, /attachments="true"/);
  });

  it('uses clean section URLs with rewrites for every host', () => {
    const app = read('public/app.js');
    assert.match(app, /features: '\/features'/);
    assert.match(app, /embed: '\/embed'/);
    assert.match(app, /showcase: '\/projects'/);
    assert.match(app, /contact: '\/contact'/);
    assert.match(app, /history\.pushState/);
    assert.match(app, /history\.replaceState/);

    const routes = ['features', 'embed', 'projects', 'showcase', 'contact'];

    const netlify = read('netlify.toml');
    for (const route of routes) {
      assert.match(netlify, new RegExp(`from = "/${route}"\\s+to = "/index\\.html"\\s+status = 200`));
    }

    const vercel = JSON.parse(read('vercel.json'));
    for (const route of routes) {
      assert.ok(
        vercel.rewrites.some((rewrite) => rewrite.source === `/${route}` && rewrite.destination === '/'),
        `missing Vercel rewrite for /${route}`,
      );
    }
  });

  it('keeps the endpoint same-origin except on the public Vercel host', () => {
    assert.equal(loadPublicConfig('localhost').endpoint, '/api/github-submit');
    assert.equal(loadPublicConfig('contact-form-5he.pages.dev').endpoint, '/api/github-submit');
    assert.equal(
      loadPublicConfig('formz4u.vercel.app').endpoint,
      'https://contact-form-5he.pages.dev/api/github-submit',
    );
  });

  it('ships a Formz4u widget and example', () => {
    const widget = read('public/embed.js');
    assert.match(widget, /customElements\.define\('formz4u-form'/);
    assert.match(widget, /'formz4u:success'/);
    assert.match(widget, /'formz4u:error'/);
    assert.doesNotMatch(widget, /threadquill|--tq-/i);

    const example = read('examples/embed.html');
    assert.match(example, /<formz4u-form/);
    assert.match(example, /formz4u:success/);
    assert.doesNotMatch(example, /threadquill/i);
  });

  it('includes the auto-detected embed page with copyable snippets', () => {
    const html = read('public/index.html');
    assert.match(html, /id="view-embed"/);
    assert.match(html, /id="embed-origin-url"/);
    assert.match(html, /id="embed-snippet-code"/);
    assert.match(html, /data-copy-target="#embed-snippet-code"/);
    assert.match(html, /id="embed-site-label"/);
    assert.match(html, /star and fork/i);
    assert.match(html, /formz4u@automationexpert\.dpdns\.org/);
    assert.match(html, /A product by/);
    assert.match(html, /https:\/\/automationexpert\.dpdns\.org/);
    assert.match(html, /data-brand-website/);
    assert.doesNotMatch(html, /threadquill|admin@automationexpert/i);

    const css = read('public/style.css');
    assert.doesNotMatch(css, /#view-features\s+\.btn-shine\s*\{\s*margin-top/);

    const app = read('public/app.js');
    assert.match(app, /window\.location/);
    assert.match(app, /navigator\.clipboard/);
    assert.match(app, /formz4u-form/);
    assert.match(app, /popstate/);
    assert.doesNotMatch(app, /threadquill|GITCONNECT/i);
  });

  it('adds one-click deploy buttons and multi-language form labels', () => {
    const html = read('public/index.html');
    assert.match(html, /dash\.cloudflare\.com\/\?to=\/:account\/pages\/new\/provider\/github/);
    assert.match(html, /app\.netlify\.com\/start\/deploy\?repository=https:\/\/github\.com\/Automationxperts\/contact-form/);
    assert.match(html, /vercel\.com\/new\/clone\?repository-url=https:\/\/github\.com\/Automationxperts\/contact-form/);
    assert.match(html, /src="\/i18n\.js"/);
    assert.match(html, /id="contact-language"/);
    assert.match(html, /data-i18n="name"/);
    assert.match(html, /id="user_attachments"/);

    const i18n = read('public/i18n.js');
    for (const locale of ['en', 'es', 'fr', 'de', 'hi']) {
      assert.match(i18n, new RegExp(`^\\s{4}${locale}: \\{`, 'm'));
    }
    const widget = read('public/embed.js');
    assert.match(widget, /resolveLocale/);
    assert.match(widget, /attachments/);
    assert.match(widget, /Attachments/);
    assert.match(widget, /getAttribute\('attachments'\) === 'true'/);

    const readme = read('README.md');
    assert.match(readme, /dash\.cloudflare\.com\/\?to=\/:account\/pages\/new\/provider\/github/);
    assert.match(readme, /app\.netlify\.com\/start\/deploy\?repository=https:\/\/github\.com\/Automationxperts\/contact-form/);
    assert.match(readme, /vercel\.com\/new\/clone\?repository-url=https:\/\/github\.com\/Automationxperts\/contact-form/);
    assert.match(readme, /GH_UPLOAD_TOKEN/);
    assert.match(readme, /RESEND_API_KEY/);
    assert.match(readme, /SLACK_WEBHOOK_URL/);
  });

  it('keeps the public site free of the old name and email', () => {
    const files = [
      'public/index.html',
      'public/app.js',
      'public/config.js',
      'public/embed.js',
      'public/i18n.js',
      'public/style.css',
      'public/robots.txt',
      'examples/embed.html',
    ];
    for (const file of files) {
      assert.doesNotMatch(read(file), /threadquill|admin@automationexpert/i, `${file} still references old branding`);
    }
  });
});
