/**
 * Formz4u — frontend application.
 *
 * Reads everything brand- and form-specific from `window.FORMZ4U_CONFIG`
 * (see config.js) so this file rarely needs editing.
 */

const CONFIG = window.FORMZ4U_CONFIG || {};
const VIEWS = ['home', 'features', 'embed', 'showcase', 'contact'];
const I18N = window.FORMZ4U_I18N || {
  languages: [{ code: 'en', label: 'English' }],
  resolveLocale: () => 'en',
  translate: (_locale, key) => key,
};

const DEFAULT_ATTACHMENT_ACCEPT =
  'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/quicktime,video/webm';

function getAttachmentConfig() {
  const raw = CONFIG.attachments || {};
  return {
    enabled: raw.enabled !== false,
    maxFiles: Number.isFinite(raw.maxFiles) && raw.maxFiles > 0 ? raw.maxFiles : 3,
    maxSizeMb: Number.isFinite(raw.maxSizeMb) && raw.maxSizeMb > 0 ? raw.maxSizeMb : 3,
    maxTotalMb: Number.isFinite(raw.maxTotalMb) && raw.maxTotalMb > 0 ? raw.maxTotalMb : 3,
    accept: raw.accept || DEFAULT_ATTACHMENT_ACCEPT,
  };
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma === -1 ? result : result.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

const i18n = {
  locale: 'en',

  init() {
    const saved = localStorage.getItem('formz4u-locale');
    const configured = CONFIG.locale === 'auto' ? navigator.language : CONFIG.locale;
    this.locale = I18N.resolveLocale(saved || configured || navigator.language || 'en');
    const select = document.getElementById('contact-language');
    if (select) {
      select.replaceChildren(...I18N.languages.map(({ code, label }) => new Option(label, code)));
      select.value = this.locale;
      select.addEventListener('change', () => {
        this.locale = I18N.resolveLocale(select.value);
        localStorage.setItem('formz4u-locale', this.locale);
        this.apply();
      });
    }
    this.apply();
  },

  t(key, vars = {}) {
    const config = getAttachmentConfig();
    return I18N.translate(this.locale, key, {
      maxFiles: config.maxFiles,
      maxSize: config.maxSizeMb,
      maxTotal: config.maxTotalMb,
      ...vars,
    });
  },

  apply() {
    document.documentElement.lang = this.locale;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = this.t(el.dataset.i18n);
    });
    contactForm.applyLocale?.();
  },
};

/* -------------------------------------------------------------------------- */
/* 1. Branding                                                                */
/* -------------------------------------------------------------------------- */

const branding = {
  apply() {
    const brand = CONFIG.brand || {};
    const year = new Date().getFullYear();

    this.setText('[data-brand-name]', brand.name);
    this.setText('[data-brand-tagline]', brand.tagline);
    this.setText('[data-brand-description]', brand.description);
    this.setText('[data-brand-copyright]', brand.owner ? `© ${year} ${brand.owner}` : '');

    if (brand.name) document.title = `${brand.name} | Open-source GitHub-backed forms`;

    if (brand.repoUrl) {
      const repo = brand.repoUrl.replace(/\/+$/, '');
      document.querySelectorAll('[data-brand-repo]').forEach((el) => el.setAttribute('href', repo));
      document.querySelectorAll('[data-brand-fork]').forEach((el) => el.setAttribute('href', `${repo}/fork`));
      document.querySelectorAll('[data-brand-docs]').forEach((el) => {
        const doc = el.dataset.brandDocs;
        el.setAttribute('href', doc ? `${repo}/blob/main/docs/${doc}` : `${repo}/tree/main/docs`);
      });
    } else {
      document.querySelectorAll('[data-brand-repo], [data-brand-fork], [data-brand-docs]').forEach((el) => {
        el.removeAttribute('href');
      });
    }

    if (brand.website) {
      document.querySelectorAll('[data-brand-website]').forEach((el) => {
        el.setAttribute('href', brand.website);
      });
    } else {
      document.querySelectorAll('[data-brand-website]').forEach((el) => {
        el.removeAttribute('href');
      });
    }
    this.setText('[data-brand-website-label]', brand.websiteLabel);

    const contactEmail = (CONFIG.showcase || {}).contactEmail;
    if (contactEmail) {
      document.querySelectorAll('[data-brand-contact]').forEach((el) => {
        el.setAttribute('href', `mailto:${contactEmail}`);
        el.textContent = contactEmail;
      });
    }
  },

  setText(selector, value) {
    if (!value) return;
    document.querySelectorAll(selector).forEach((el) => {
      el.textContent = value;
    });
  },
};

/* -------------------------------------------------------------------------- */
/* 2. SPA routing                                                             */
/* -------------------------------------------------------------------------- */

const ROUTES = {
  home: '/',
  features: '/features',
  embed: '/embed',
  showcase: '/projects',
  contact: '/contact',
};

const PATH_ROUTES = {
  '/': 'home',
  '/home': 'home',
  '/index.html': 'home',
  '/features': 'features',
  '/embed': 'embed',
  '/projects': 'showcase',
  '/showcase': 'showcase',
  '/contact': 'contact',
};

function viewFromLocation() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path !== '/') return PATH_ROUTES[path] || null;
  // Keep old `#features` bookmarks working and upgrade them to clean paths.
  const hash = window.location.hash.replace(/^#\/?/, '');
  return VIEWS.includes(hash) ? hash : 'home';
}

const router = {
  current: '',

  navigate(viewId, { historyMode = 'push' } = {}) {
    const target = document.getElementById(`view-${viewId}`);
    if (!target) return;

    document.querySelectorAll('.view').forEach((view) => view.classList.add('hidden'));
    target.classList.remove('hidden');
    this.updateNavLinks(viewId);
    this.setMenu(false);

    if (viewId === 'contact') contactForm.reset();

    window.lucide?.createIcons();
    if (historyMode !== 'none') {
      const url = ROUTES[viewId] || '/';
      if (historyMode === 'replace') {
        window.history.replaceState({ view: viewId }, '', url);
      } else {
        window.history.pushState({ view: viewId }, '', url);
      }
    }
    if (this.current !== viewId) {
      window.scrollTo({ top: 0, behavior: historyMode === 'none' ? 'auto' : 'smooth' });
    }
    this.current = viewId;
  },

  syncFromLocation() {
    const viewId = viewFromLocation();
    if (viewId) this.navigate(viewId, { historyMode: 'none' });
  },

  updateNavLinks(activeId) {
    document.querySelectorAll('.nav-links button').forEach((btn) => {
      const isActive = btn.id === `nav-${activeId}`;
      btn.classList.toggle('active-page', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
  },

  setMenu(open) {
    const nav = document.getElementById('site-nav');
    const toggle = document.getElementById('nav-toggle');
    if (!nav || !toggle) return;

    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  },

  toggleMenu() {
    const nav = document.getElementById('site-nav');
    this.setMenu(!nav?.classList.contains('open'));
  },
};

/* -------------------------------------------------------------------------- */
/* 3. Theme (system / light / dark)                                           */
/* -------------------------------------------------------------------------- */

const themeManager = {
  sequence: ['system', 'light', 'dark'],

  init() {
    this.apply(localStorage.getItem('theme') || 'system');
  },

  toggle() {
    const current = localStorage.getItem('theme') || 'system';
    const next = this.sequence[(this.sequence.indexOf(current) + 1) % this.sequence.length];
    this.apply(next);
  },

  apply(mode) {
    const root = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    root.setAttribute('data-theme', mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode);
    localStorage.setItem('theme', mode);

    const icon = document.querySelector('#theme-btn i');
    if (icon) {
      icon.setAttribute('data-lucide', { system: 'monitor', dark: 'moon', light: 'sun' }[mode]);
      window.lucide?.createIcons();
    }

    document.getElementById('theme-btn')?.setAttribute('aria-label', `Theme: ${mode}. Activate to change.`);
  },
};

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if ((localStorage.getItem('theme') || 'system') === 'system') themeManager.apply('system');
});

/* -------------------------------------------------------------------------- */
/* 3.5 Showcase / projects using Formz4u                                      */
/* -------------------------------------------------------------------------- */

const showcase = {
  render() {
    const config = CONFIG.showcase || {};
    const title = document.querySelector('[data-showcase-title]');
    const description = document.querySelector('[data-showcase-description]');
    const grid = document.getElementById('showcase-grid');
    const contact = document.getElementById('showcase-contact');
    if (!grid) return;

    if (config.title && title) title.textContent = config.title;
    if (config.description && description) description.textContent = config.description;

    grid.replaceChildren();
    const sites = Array.isArray(config.sites) ? config.sites : [];

    if (!sites.length) {
      const empty = document.createElement('div');
      empty.className = 'card showcase-empty';
      const heading = document.createElement('h3');
      heading.textContent = 'Your project could be next';
      const text = document.createElement('p');
      text.textContent = 'No sites are listed yet. Deploy Formz4u or embed the widget and get in touch to be added here.';
      empty.append(heading, text);
      grid.append(empty);
    }

    for (const site of sites) {
      if (!site || !site.name) continue;
      const card = document.createElement('article');
      card.className = 'card showcase-card';

      const heading = document.createElement('h3');
      if (site.url) {
        const link = document.createElement('a');
        link.href = site.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = site.name;
        heading.append(link);
      } else {
        heading.textContent = site.name;
      }
      card.append(heading);

      if (site.description) {
        const text = document.createElement('p');
        text.textContent = site.description;
        card.append(text);
      }
      grid.append(card);
    }

    if (config.contactEmail && contact) {
      contact.classList.remove('hidden');
      const note = contact.querySelector('[data-showcase-note]');
      const link = contact.querySelector('[data-showcase-email]');
      if (note && config.contactNote) note.textContent = config.contactNote;
      if (link) {
        link.href = `mailto:${config.contactEmail}`;
        link.textContent = config.contactEmail;
      }
    } else if (contact) {
      contact.classList.add('hidden');
    }

    window.lucide?.createIcons();
  },
};

/* -------------------------------------------------------------------------- */
/* 3.75 Embed instructions                                                    */
/* -------------------------------------------------------------------------- */

const DEFAULT_CATEGORIES = [
  { value: 'general', label: 'General Inquiry' },
  { value: 'feature', label: 'Feature Request' },
  { value: 'bug', label: 'Bug Report' },
  { value: 'feedback', label: 'Feedback' },
];

async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy path below.
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-1000px';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);

  let copied;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  textarea.remove();
  return copied;
}

const embed = {
  origin: '',
  endpoint: '',
  siteLabel: '',
  snippetEl: null,

  init() {
    this.snippetEl = document.getElementById('embed-snippet-code');
    if (!this.snippetEl) return;

    const detected = this.detectOrigin();
    this.origin = detected.origin;
    this.endpoint = this.resolveEndpoint();
    this.siteLabel = CONFIG.site || '';

    const originEl = document.getElementById('embed-origin-url');
    if (originEl) originEl.textContent = this.origin;

    const note = document.querySelector('[data-origin-note]');
    if (note && !detected.live) {
      note.textContent = 'Preview fallback — open this site over http(s) to auto-detect its live URL.';
    }

    this.bindLabelInput();
    this.render();
    this.bindCopyButtons();
  },

  detectOrigin() {
    const { protocol, origin } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && origin && origin !== 'null') {
      return { origin: origin.replace(/\/+$/, ''), live: true };
    }
    return { origin: 'https://your-formz4u-site.example', live: false };
  },

  resolveEndpoint() {
    const raw = CONFIG.endpoint || '/api/github-submit';
    try {
      return new URL(raw, `${this.origin}/`).href;
    } catch {
      return `${this.origin}/api/github-submit`;
    }
  },

  escapeAttr(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  },

  categoriesAttr() {
    const categories = Array.isArray(CONFIG.categories) && CONFIG.categories.length
      ? CONFIG.categories
      : DEFAULT_CATEGORIES;
    return categories
      .filter((category) => category && category.value)
      .map((category) => `${category.value}:${category.label || category.value}`)
      .join(',');
  },

  buildSnippet() {
    const site = this.siteLabel.trim();
    const siteLine = site ? `\n  site="${this.escapeAttr(site)}"` : '';
    const categories = this.escapeAttr(this.categoriesAttr());

    return [
      `<script src="${this.escapeAttr(this.origin)}/embed.js" defer></script>`,
      '',
      '<formz4u-form',
      `  endpoint="${this.escapeAttr(this.endpoint)}"${siteLine}`,
      `  categories="${categories}"`,
      '></formz4u-form>',
    ].join('\n');
  },

  render() {
    if (!this.snippetEl) return;
    this.snippetEl.textContent = this.buildSnippet();
  },

  bindLabelInput() {
    const input = document.getElementById('embed-site-label');
    if (!input) return;
    input.value = this.siteLabel;
    input.addEventListener('input', () => {
      this.siteLabel = input.value;
      this.render();
    });
  },

  bindCopyButtons() {
    const status = document.getElementById('copy-status');

    document.querySelectorAll('[data-copy-target]').forEach((button) => {
      button.addEventListener('click', async () => {
        const target = document.querySelector(button.dataset.copyTarget);
        if (!target) return;

        const copied = await copyToClipboard(target.textContent.trim());
        this.showCopyFeedback(button, copied);
        if (status) {
          status.textContent = copied
            ? 'Copied to clipboard.'
            : 'Copy failed. Select the text and copy it manually.';
        }
      });
    });
  },

  showCopyFeedback(button, copied) {
    const label = button.querySelector('[data-copy-label]') || button;
    if (!button.dataset.copyLabel) button.dataset.copyLabel = label.textContent;

    label.textContent = copied ? 'Copied!' : 'Copy failed';
    button.classList.toggle('copied', copied);

    clearTimeout(button._copyTimer);
    button._copyTimer = setTimeout(() => {
      label.textContent = button.dataset.copyLabel;
      button.classList.remove('copied');
    }, 2200);
  },
};

/* -------------------------------------------------------------------------- */
/* 4. Contact form                                                            */
/* -------------------------------------------------------------------------- */

const contactForm = {
  formEl: null,
  startedAt: Date.now(),

  init() {
    this.formEl = document.getElementById('contact-form');
    if (!this.formEl) return;

    this.renderCategories();
    this.configureAttachments();
    if (CONFIG.showSubjectField) document.getElementById('subject-field')?.classList.remove('hidden');
    this.renderTurnstile();

    this.formEl.addEventListener('submit', (event) => this.onSubmit(event));
    this.formEl.addEventListener('input', () => this.clearError());
    this.applyLocale();
  },

  renderCategories() {
    const select = document.getElementById('inquiry_type');
    const categories = CONFIG.categories || [];
    if (!select || !categories.length) return;

    select.append(...categories.map((category) => new Option(this.categoryLabel(category), category.value)));
  },

  categoryLabel(category) {
    const labels = category?.labels || {};
    return labels[i18n.locale] || category?.label || category?.value || '';
  },

  applyLocale() {
    if (!this.formEl) return;
    const select = document.getElementById('inquiry_type');
    if (select) {
      const placeholder = select.querySelector('option[value=""]');
      if (placeholder) placeholder.textContent = i18n.t('selectType');
      const categories = CONFIG.categories || [];
      categories.forEach((category, index) => {
        const option = select.options[index + 1];
        if (option && category?.value) option.textContent = this.categoryLabel(category);
      });
    }
    const btn = document.getElementById('submit-btn');
    if (btn && !btn.disabled) btn.textContent = i18n.t('send');
  },

  configureAttachments() {
    const field = document.getElementById('attachment-field');
    const input = document.getElementById('user_attachments');
    if (!field || !input) return;
    const config = getAttachmentConfig();
    field.classList.toggle('hidden', !config.enabled);
    input.required = false;
    input.accept = config.accept;
  },

  async collectAttachments() {
    const config = getAttachmentConfig();
    if (!config.enabled) return [];
    const input = document.getElementById('user_attachments');
    const files = Array.from(input?.files || []);
    if (!files.length) return [];
    if (files.length > config.maxFiles) {
      throw new Error(i18n.t('maxFiles'));
    }

    const allowedTypes = new Set(
      config.accept
        .split(',')
        .map((type) => type.trim().toLowerCase())
        .filter(Boolean),
    );
    const maxFileBytes = config.maxSizeMb * 1024 * 1024;
    const maxTotalBytes = config.maxTotalMb * 1024 * 1024;
    let totalBytes = 0;
    const attachments = [];

    for (const file of files) {
      if (file.size > maxFileBytes) {
        throw new Error(i18n.t('fileTooLarge', { name: file.name, maxSize: config.maxSizeMb }));
      }
      if (allowedTypes.size && !allowedTypes.has(String(file.type).toLowerCase())) {
        throw new Error(i18n.t('unsupportedFile', { name: file.name }));
      }
      totalBytes += file.size;
      if (totalBytes > maxTotalBytes) {
        throw new Error(i18n.t('totalTooLarge', { maxSize: config.maxTotalMb }));
      }

      let data;
      try {
        data = await readFileAsBase64(file);
      } catch {
        throw new Error(i18n.t('fileReadError', { name: file.name }));
      }
      attachments.push({ name: file.name, type: file.type, data });
    }

    return attachments;
  },

  renderTurnstile() {
    const siteKey = CONFIG.turnstileSiteKey;
    const mount = document.getElementById('turnstile-widget');
    if (!siteKey || !mount) return;

    mount.dataset.sitekey = siteKey;
    mount.classList.add('cf-turnstile');
    mount.classList.remove('hidden');

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    script.async = true;
    script.defer = true;
    document.head.append(script);
  },

  reset() {
    document.getElementById('contact-ui')?.classList.remove('hidden');
    document.getElementById('success-ui')?.classList.add('hidden');
    this.formEl?.reset();
    const attachments = document.getElementById('user_attachments');
    if (attachments) attachments.value = '';
    this.clearError();
    this.startedAt = Date.now();
    if (CONFIG.turnstileSiteKey && typeof window.turnstile?.reset === 'function') {
      try {
        window.turnstile.reset();
      } catch {
        // Widget may not have finished rendering yet; the next load handles it.
      }
    }
  },

  showError(message) {
    const box = document.getElementById('form-error');
    if (!box) return;
    box.textContent = message;
    box.classList.remove('hidden');
  },

  clearError() {
    document.getElementById('form-error')?.classList.add('hidden');
  },

  setLoading(isLoading) {
    const btn = document.getElementById('submit-btn');
    if (!btn) return;
    btn.disabled = isLoading;
    btn.textContent = isLoading ? i18n.t('sending') : i18n.t('send');
  },

  async buildPayload() {
    const value = (id) => document.getElementById(id)?.value ?? '';
    return {
      name: value('user_name'),
      email: value('user_email'),
      type: value('inquiry_type'),
      subject: value('user_subject'),
      message: value('user_message'),
      site: CONFIG.site || '',
      // Honeypot: hidden from humans, filled in by naive bots.
      company: value('company'),
      elapsedMs: Date.now() - this.startedAt,
      turnstileToken: this.formEl?.querySelector('[name="cf-turnstile-response"]')?.value || '',
      attachments: await this.collectAttachments(),
    };
  },

  async onSubmit(event) {
    event.preventDefault();
    if (this.formEl && !this.formEl.reportValidity()) return;
    this.clearError();
    this.setLoading(true);

    try {
      const payload = await this.buildPayload();
      const response = await fetch(CONFIG.endpoint || '/api/github-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || i18n.t('genericError'));
      }

      document.getElementById('contact-ui')?.classList.add('hidden');
      document.getElementById('success-ui')?.classList.remove('hidden');
      window.lucide?.createIcons();
    } catch (error) {
      this.showError(error.message);
    } finally {
      this.setLoading(false);
    }
  },
};

/* -------------------------------------------------------------------------- */
/* 5. Boot                                                                    */
/* -------------------------------------------------------------------------- */

document.addEventListener('DOMContentLoaded', () => {
  branding.apply();
  themeManager.init();
  showcase.render();
  embed.init();
  i18n.init();
  contactForm.init();

  document.querySelectorAll('[data-navigate]').forEach((el) => {
    el.addEventListener('click', () => router.navigate(el.dataset.navigate));
  });
  document.getElementById('nav-toggle')?.addEventListener('click', () => router.toggleMenu());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') router.setMenu(false);
  });
  document.getElementById('theme-btn')?.addEventListener('click', () => themeManager.toggle());

  window.addEventListener('popstate', () => router.syncFromLocation());
  window.addEventListener('hashchange', () => {
    const hash = window.location.hash.replace(/^#\/?/, '');
    if (VIEWS.includes(hash)) router.navigate(hash, { historyMode: 'replace' });
  });

  router.navigate(viewFromLocation() || 'home', { historyMode: 'replace' });
});
