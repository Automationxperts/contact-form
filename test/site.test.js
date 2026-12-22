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

  it('keeps the public site free of the old name and email', () => {
    const files = [
      'public/index.html',
      'public/app.js',
      'public/config.js',
      'public/embed.js',
      'public/style.css',
      'public/robots.txt',
      'examples/embed.html',
    ];
    for (const file of files) {
      assert.doesNotMatch(read(file), /threadquill|admin@automationexpert/i, `${file} still references old branding`);
    }
  });
});
