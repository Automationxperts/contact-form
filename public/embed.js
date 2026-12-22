/**
 * Formz4u drop-in widget.
 *
 * Usage on any static page:
 *
 *   <script src="https://your-formz4u-host/embed.js" defer></script>
 *   <formz4u-form
 *     endpoint="https://your-formz4u-host/api/github-submit"
 *     site="my-static-site"
 *     categories="general:General inquiry,bug:Report a bug"
 *     subject="false"
 *     turnstile-key=""
 *   ></formz4u-form>
 *
 * Styles live inside a Shadow DOM so host-page CSS cannot break the form and
 * the form cannot leak styles back into the host page.
 */

(() => {
  const DEFAULT_CATEGORIES = [
    ['general', 'General Inquiry'],
    ['feature', 'Feature Request'],
    ['bug', 'Bug Report'],
    ['feedback', 'Feedback'],
  ];

  const STYLES = `
    :host {
      --f4u-accent: #0070f3;
      --f4u-bg: #ffffff;
      --f4u-text: #171717;
      --f4u-muted: #666666;
      --f4u-surface: #fafafa;
      --f4u-border: #e5e7eb;
      --f4u-danger: #d92d20;
      --f4u-radius: 14px;
      display: block;
      color: var(--f4u-text);
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.5;
    }
    @media (prefers-color-scheme: dark) {
      :host {
        --f4u-bg: #0b0b0c;
        --f4u-text: #ededed;
        --f4u-muted: #9ca3af;
        --f4u-surface: #141416;
        --f4u-border: #2a2a2e;
        --f4u-danger: #ff6b60;
      }
    }
    * { box-sizing: border-box; }
    .card {
      background: var(--f4u-surface);
      border: 1px solid var(--f4u-border);
      border-radius: var(--f4u-radius);
      padding: clamp(20px, 5vw, 32px);
      max-width: 620px;
    }
    h2 { margin: 0 0 6px; font-size: 1.35rem; }
    .intro { margin: 0 0 20px; color: var(--f4u-muted); font-size: 0.95rem; }
    form { display: flex; flex-direction: column; gap: 16px; }
    .row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; }
    .field { display: flex; flex-direction: column; gap: 6px; }
    label { font-size: 0.82rem; font-weight: 600; color: var(--f4u-muted); }
    input, select, textarea {
      width: 100%;
      padding: 12px 14px;
      border: 1px solid var(--f4u-border);
      border-radius: 10px;
      background: var(--f4u-bg);
      color: var(--f4u-text);
      font: inherit;
      font-size: 0.95rem;
    }
    textarea { min-height: 120px; resize: vertical; }
    input:focus, select:focus, textarea:focus {
      outline: none;
      border-color: var(--f4u-accent);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--f4u-accent) 18%, transparent);
    }
    .honeypot {
      position: absolute;
      left: -9999px;
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    button {
      border: none;
      border-radius: 10px;
      padding: 13px 18px;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      background: var(--f4u-accent);
      color: #fff;
    }
    button:disabled { opacity: 0.65; cursor: not-allowed; }
    button.secondary { background: var(--f4u-border); color: var(--f4u-text); }
    .error {
      border: 1px solid var(--f4u-danger);
      color: var(--f4u-danger);
      background: color-mix(in srgb, var(--f4u-danger) 8%, transparent);
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 0.9rem;
    }
    .hidden { display: none !important; }
    .success { text-align: center; padding: 8px 0; }
    .success h2 { margin-bottom: 8px; }
    .success p { color: var(--f4u-muted); margin: 0 0 18px; }
    .turnstile:empty { display: none; }
  `;

  const escapeHtml = (value) =>
    String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function parseCategories(raw) {
    const text = String(raw || '').trim();
    if (!text) return DEFAULT_CATEGORIES;
    const parsed = text
      .split(',')
      .map((entry) => {
        const index = entry.indexOf(':');
        if (index === -1) return [entry.trim(), entry.trim()];
        return [entry.slice(0, index).trim(), entry.slice(index + 1).trim()];
      })
      .filter(([value]) => value);
    return parsed.length ? parsed : DEFAULT_CATEGORIES;
  }

  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (!loadTurnstile.promise) {
      loadTurnstile.promise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.onload = () => resolve(window.turnstile);
        script.onerror = () => reject(new Error('Could not load captcha.'));
        document.head.append(script);
      });
    }
    return loadTurnstile.promise;
  }

  class Formz4uForm extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._startedAt = Date.now();
      this._turnstileToken = '';
      this._turnstileWidget = null;
    }

    connectedCallback() {
      if (this._rendered) return;
      this._rendered = true;
      this.render();
    }

    get endpoint() {
      return this.getAttribute('endpoint') || '';
    }

    render() {
      const title = escapeHtml(this.getAttribute('title') || 'Send a message');
      const intro = escapeHtml(
        this.getAttribute('intro') || 'We usually reply within one business day.',
      );
      const showSubject = this.getAttribute('subject') === 'true';
      const categories = parseCategories(this.getAttribute('categories'));

      this.shadowRoot.innerHTML = `
        <style>${STYLES}</style>
        <section class="card">
          <div class="contact">
            <h2>${title}</h2>
            <p class="intro">${intro}</p>
            <div class="error hidden" role="alert" aria-live="assertive"></div>
            <form>
              <div class="row">
                <div class="field">
                  <label for="f4u-name">Full name</label>
                  <input id="f4u-name" name="name" type="text" autocomplete="name" maxlength="100" required>
                </div>
                <div class="field">
                  <label for="f4u-email">Email address</label>
                  <input id="f4u-email" name="email" type="email" autocomplete="email" maxlength="254" required>
                </div>
              </div>
              <div class="field">
                <label for="f4u-type">Inquiry type</label>
                <select id="f4u-type" name="type" required></select>
              </div>
              <div class="field${showSubject ? '' : ' hidden'}" data-subject>
                <label for="f4u-subject">Subject</label>
                <input id="f4u-subject" name="subject" type="text" maxlength="150">
              </div>
              <div class="field">
                <label for="f4u-message">Message</label>
                <textarea id="f4u-message" name="message" maxlength="5000" minlength="10" required></textarea>
              </div>
              <div class="honeypot">
                <label for="f4u-company">Company (leave this field empty)</label>
                <input id="f4u-company" name="company" type="text" tabindex="-1" autocomplete="off">
              </div>
              <div class="turnstile" data-turnstile></div>
              <button type="submit">Send Message</button>
            </form>
          </div>
          <div class="success hidden" role="status" aria-live="polite">
            <h2>Message sent</h2>
            <p>Your message was delivered. You'll hear back soon.</p>
            <button type="button" class="secondary" data-reset>Send another message</button>
          </div>
        </section>
      `;

      const select = this.shadowRoot.querySelector('select');
      const placeholder = new Option('Select inquiry type', '', true, true);
      placeholder.disabled = true;
      select.add(placeholder);
      for (const [value, label] of categories) select.add(new Option(label, value));

      const form = this.shadowRoot.querySelector('form');
      form.addEventListener('submit', (event) => this.onSubmit(event));
      form.addEventListener('input', () => this.clearError());
      this.shadowRoot.querySelector('[data-reset]').addEventListener('click', () => this.reset());
      this.mountTurnstile();
    }

    mountTurnstile() {
      const key = this.getAttribute('turnstile-key');
      const target = this.shadowRoot.querySelector('[data-turnstile]');
      if (!key || !target) return;

      target.classList.remove('hidden');
      loadTurnstile()
        .then((turnstile) => {
          this._turnstileWidget = turnstile.render(target, {
            sitekey: key,
            callback: (token) => {
              this._turnstileToken = token;
            },
            'expired-callback': () => {
              this._turnstileToken = '';
            },
            'error-callback': () => {
              this._turnstileToken = '';
            },
          });
        })
        .catch((error) => this.showError(error.message));
    }

    showError(message) {
      const box = this.shadowRoot.querySelector('.error');
      box.textContent = message;
      box.classList.remove('hidden');
    }

    clearError() {
      this.shadowRoot.querySelector('.error')?.classList.add('hidden');
    }

    setLoading(isLoading) {
      const button = this.shadowRoot.querySelector('button[type="submit"]');
      button.disabled = isLoading;
      button.textContent = isLoading ? 'Sending…' : 'Send Message';
    }

    async onSubmit(event) {
      event.preventDefault();
      const form = this.shadowRoot.querySelector('form');

      if (!form.reportValidity()) return;
      if (!this.endpoint) {
        this.showError('This form is missing its endpoint setting.');
        return;
      }

      this.clearError();
      this.setLoading(true);

      const data = new FormData(form);
      const payload = {
        name: data.get('name') || '',
        email: data.get('email') || '',
        type: data.get('type') || '',
        subject: data.get('subject') || '',
        message: data.get('message') || '',
        site: this.getAttribute('site') || '',
        company: data.get('company') || '',
        elapsedMs: Date.now() - this._startedAt,
        turnstileToken: this._turnstileToken,
      };

      try {
        const response = await fetch(this.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.error || 'Your message could not be sent. Please try again.');
        }

        this.shadowRoot.querySelector('.contact').classList.add('hidden');
        this.shadowRoot.querySelector('.success').classList.remove('hidden');
        this.dispatchEvent(new CustomEvent('formz4u:success', { bubbles: true }));
      } catch (error) {
        this.showError(error.message);
        this.dispatchEvent(
          new CustomEvent('formz4u:error', { bubbles: true, detail: { message: error.message } }),
        );
      } finally {
        this.setLoading(false);
      }
    }

    reset() {
      const form = this.shadowRoot.querySelector('form');
      form.reset();
      this.clearError();
      this._startedAt = Date.now();
      this._turnstileToken = '';
      if (this._turnstileWidget !== null && window.turnstile) {
        window.turnstile.reset(this._turnstileWidget);
      }
      this.shadowRoot.querySelector('.contact').classList.remove('hidden');
      this.shadowRoot.querySelector('.success').classList.add('hidden');
      this.shadowRoot.querySelector('input')?.focus();
    }
  }

  if (!customElements.get('formz4u-form')) {
    customElements.define('formz4u-form', Formz4uForm);
  }
})();
