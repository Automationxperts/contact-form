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
 *     locale="auto"
 *     attachments="false"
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

  const MESSAGES = {
    en: {
      title: 'Send a message',
      intro: 'We usually reply within one business day.',
      name: 'Full name',
      email: 'Email address',
      inquiryType: 'Inquiry type',
      selectType: 'Select inquiry type',
      subject: 'Subject',
      message: 'Message',
      attachments: 'Attachments',
      attachmentsHelp: 'Optional — up to {maxFiles} files, {maxSize} MB total.',
      send: 'Send Message',
      sending: 'Sending…',
      sentTitle: 'Message sent',
      sentBody: "Your message was delivered. You'll hear back soon.",
      sendAnother: 'Send another message',
      missingEndpoint: 'This form is missing its endpoint setting.',
      genericError: 'Your message could not be sent. Please try again.',
      maxFiles: 'You can attach up to {maxFiles} files.',
      fileTooLarge: '"{name}" is larger than {maxSize} MB.',
      totalTooLarge: 'Attachments are too large in total. Maximum is {maxSize} MB.',
      unsupportedFile: '"{name}" is not a supported file type.',
      fileReadError: 'Could not read "{name}".',
    },
    es: {
      title: 'Envía un mensaje',
      intro: 'Normalmente respondemos en un día hábil.',
      name: 'Nombre completo',
      email: 'Correo electrónico',
      inquiryType: 'Tipo de consulta',
      selectType: 'Selecciona el tipo de consulta',
      subject: 'Asunto',
      message: 'Mensaje',
      attachments: 'Archivos adjuntos',
      attachmentsHelp: 'Opcional: hasta {maxFiles} archivos, {maxSize} MB en total.',
      send: 'Enviar mensaje',
      sending: 'Enviando…',
      sentTitle: 'Mensaje enviado',
      sentBody: 'Tu mensaje se entregó. Te responderemos pronto.',
      sendAnother: 'Enviar otro mensaje',
      missingEndpoint: 'A este formulario le falta la configuración del endpoint.',
      genericError: 'No se pudo enviar tu mensaje. Inténtalo de nuevo.',
      maxFiles: 'Puedes adjuntar hasta {maxFiles} archivos.',
      fileTooLarge: '"{name}" supera los {maxSize} MB.',
      totalTooLarge: 'Los archivos adjuntos son demasiado grandes en total. Máximo: {maxSize} MB.',
      unsupportedFile: '"{name}" no es un tipo de archivo compatible.',
      fileReadError: 'No se pudo leer "{name}".',
    },
    fr: {
      title: 'Envoyer un message',
      intro: 'Nous répondons généralement sous un jour ouvré.',
      name: 'Nom complet',
      email: 'Adresse e-mail',
      inquiryType: 'Type de demande',
      selectType: 'Sélectionnez le type de demande',
      subject: 'Objet',
      message: 'Message',
      attachments: 'Pièces jointes',
      attachmentsHelp: 'Facultatif — jusqu’à {maxFiles} fichiers, {maxSize} Mo au total.',
      send: 'Envoyer le message',
      sending: 'Envoi…',
      sentTitle: 'Message envoyé',
      sentBody: 'Votre message a bien été envoyé. Vous aurez bientôt une réponse.',
      sendAnother: 'Envoyer un autre message',
      missingEndpoint: 'Il manque le paramètre endpoint de ce formulaire.',
      genericError: 'Votre message n’a pas pu être envoyé. Veuillez réessayer.',
      maxFiles: 'Vous pouvez joindre jusqu’à {maxFiles} fichiers.',
      fileTooLarge: '« {name} » dépasse {maxSize} Mo.',
      totalTooLarge: 'Les pièces jointes sont trop volumineuses au total. Maximum : {maxSize} Mo.',
      unsupportedFile: '« {name} » n’est pas un type de fichier pris en charge.',
      fileReadError: 'Impossible de lire « {name} ».',
    },
    de: {
      title: 'Nachricht senden',
      intro: 'Wir antworten normalerweise innerhalb eines Werktags.',
      name: 'Vollständiger Name',
      email: 'E-Mail-Adresse',
      inquiryType: 'Anfragetyp',
      selectType: 'Anfragetyp auswählen',
      subject: 'Betreff',
      message: 'Nachricht',
      attachments: 'Anhänge',
      attachmentsHelp: 'Optional — bis zu {maxFiles} Dateien, insgesamt {maxSize} MB.',
      send: 'Nachricht senden',
      sending: 'Wird gesendet…',
      sentTitle: 'Nachricht gesendet',
      sentBody: 'Ihre Nachricht wurde zugestellt. Sie erhalten bald eine Antwort.',
      sendAnother: 'Weitere Nachricht senden',
      missingEndpoint: 'Diesem Formular fehlt die Endpoint-Einstellung.',
      genericError: 'Ihre Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es erneut.',
      maxFiles: 'Sie können bis zu {maxFiles} Dateien anhängen.',
      fileTooLarge: '„{name}“ ist größer als {maxSize} MB.',
      totalTooLarge: 'Die Anhänge sind insgesamt zu groß. Maximum: {maxSize} MB.',
      unsupportedFile: '„{name}“ ist kein unterstützter Dateityp.',
      fileReadError: '„{name}“ konnte nicht gelesen werden.',
    },
    hi: {
      title: 'संदेश भेजें',
      intro: 'हम आमतौर पर एक कार्यदिवस में उत्तर देते हैं।',
      name: 'पूरा नाम',
      email: 'ईमेल पता',
      inquiryType: 'पूछताछ का प्रकार',
      selectType: 'पूछताछ का प्रकार चुनें',
      subject: 'विषय',
      message: 'संदेश',
      attachments: 'अटैचमेंट',
      attachmentsHelp: 'वैकल्पिक — अधिकतम {maxFiles} फ़ाइलें, कुल {maxSize} MB.',
      send: 'संदेश भेजें',
      sending: 'भेजा जा रहा है…',
      sentTitle: 'संदेश भेजा गया',
      sentBody: 'आपका संदेश पहुंचा दिया गया है। हम जल्द ही उत्तर देंगे।',
      sendAnother: 'एक और संदेश भेजें',
      missingEndpoint: 'इस फ़ॉर्म में endpoint सेटिंग नहीं है।',
      genericError: 'आपका संदेश भेजा नहीं जा सका। कृपया फिर से प्रयास करें।',
      maxFiles: 'आप अधिकतम {maxFiles} फ़ाइलें संलग्न कर सकते हैं।',
      fileTooLarge: '"{name}" {maxSize} MB से बड़ी है।',
      totalTooLarge: 'अटैचमेंट कुल मिलाकर बहुत बड़े हैं। अधिकतम {maxSize} MB है।',
      unsupportedFile: '"{name}" समर्थित फ़ाइल प्रकार नहीं है।',
      fileReadError: '"{name}" पढ़ी नहीं जा सकी।',
    },
  };

  const ATTACHMENT_CONFIG = {
    maxFiles: 3,
    maxSizeMb: 3,
    maxTotalMb: 3,
    accept:
      'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/quicktime,video/webm',
  };

  const resolveLocale = (raw) => {
    const code = String(raw || '').trim().toLowerCase().split(/[-_]/)[0];
    return MESSAGES[code] ? code : 'en';
  };

  const translate = (locale, key, vars = {}) => {
    const template = MESSAGES[resolveLocale(locale)][key] ?? MESSAGES.en[key] ?? key;
    return String(template).replace(/\{(\w+)\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
    );
  };

  const readFileAsBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const comma = result.indexOf(',');
        resolve(comma === -1 ? result : result.slice(comma + 1));
      };
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });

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
    input[type="file"] { padding: 10px; }
    input[type="file"]::file-selector-button {
      margin-right: 10px;
      padding: 7px 10px;
      border: 1px solid var(--f4u-border);
      border-radius: 8px;
      background: var(--f4u-surface);
      color: var(--f4u-text);
      font: inherit;
      cursor: pointer;
    }
    textarea { min-height: 120px; resize: vertical; }
    input:focus, select:focus, textarea:focus {
      outline: none;
      border-color: var(--f4u-accent);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--f4u-accent) 18%, transparent);
    }
    .field-help { color: var(--f4u-muted); font-size: 0.8rem; }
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
      this._locale = 'en';
    }

    connectedCallback() {
      if (this._rendered) return;
      this._rendered = true;
      this.render();
    }

    get endpoint() {
      return this.getAttribute('endpoint') || '';
    }

    t(key, vars = {}) {
      return translate(this._locale, key, vars);
    }

    attachmentVars() {
      return {
        maxFiles: ATTACHMENT_CONFIG.maxFiles,
        maxSize: ATTACHMENT_CONFIG.maxSizeMb,
        maxTotal: ATTACHMENT_CONFIG.maxTotalMb,
      };
    }

    render() {
      const configuredLocale =
        this.getAttribute('locale') ||
        document.documentElement.lang ||
        navigator.language ||
        window.FORMZ4U_CONFIG?.locale ||
        'en';
      const detectedLocale = configuredLocale === 'auto' ? navigator.language || 'en' : configuredLocale;
      this._locale = resolveLocale(detectedLocale);
      const t = (key, vars) => this.t(key, vars);
      const attachmentVars = this.attachmentVars();
      const title = escapeHtml(this.getAttribute('title') || t('title'));
      const intro = escapeHtml(this.getAttribute('intro') || t('intro'));
      const showSubject = this.getAttribute('subject') === 'true';
      const showAttachments = this.getAttribute('attachments') === 'true';
      const categories = parseCategories(this.getAttribute('categories'));
      const attachmentsMarkup = showAttachments
        ? `
              <div class="field">
                <label for="f4u-attachments">${escapeHtml(t('attachments'))}</label>
                <input id="f4u-attachments" name="attachments" type="file" multiple accept="${ATTACHMENT_CONFIG.accept}">
                <span class="field-help">${escapeHtml(t('attachmentsHelp', attachmentVars))}</span>
              </div>`
        : '';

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
                  <label for="f4u-name">${escapeHtml(t('name'))}</label>
                  <input id="f4u-name" name="name" type="text" autocomplete="name" maxlength="100" required>
                </div>
                <div class="field">
                  <label for="f4u-email">${escapeHtml(t('email'))}</label>
                  <input id="f4u-email" name="email" type="email" autocomplete="email" maxlength="254" required>
                </div>
              </div>
              <div class="field">
                <label for="f4u-type">${escapeHtml(t('inquiryType'))}</label>
                <select id="f4u-type" name="type" required></select>
              </div>
              <div class="field${showSubject ? '' : ' hidden'}" data-subject>
                <label for="f4u-subject">${escapeHtml(t('subject'))}</label>
                <input id="f4u-subject" name="subject" type="text" maxlength="150">
              </div>
              <div class="field">
                <label for="f4u-message">${escapeHtml(t('message'))}</label>
                <textarea id="f4u-message" name="message" maxlength="5000" minlength="10" required></textarea>
              </div>${attachmentsMarkup}
              <div class="honeypot">
                <label for="f4u-company">Company (leave this field empty)</label>
                <input id="f4u-company" name="company" type="text" tabindex="-1" autocomplete="off">
              </div>
              <div class="turnstile" data-turnstile></div>
              <button type="submit">${escapeHtml(t('send'))}</button>
            </form>
          </div>
          <div class="success hidden" role="status" aria-live="polite">
            <h2>${escapeHtml(t('sentTitle'))}</h2>
            <p>${escapeHtml(t('sentBody'))}</p>
            <button type="button" class="secondary" data-reset>${escapeHtml(t('sendAnother'))}</button>
          </div>
        </section>
      `;

      const select = this.shadowRoot.querySelector('select');
      const placeholder = new Option(t('selectType'), '', true, true);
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
      button.textContent = isLoading ? this.t('sending') : this.t('send');
    }

    async collectAttachments() {
      if (this.getAttribute('attachments') !== 'true') return [];
      const input = this.shadowRoot.querySelector('input[type="file"]');
      const files = Array.from(input?.files || []);
      if (!files.length) return [];
      if (files.length > ATTACHMENT_CONFIG.maxFiles) {
        throw new Error(this.t('maxFiles', this.attachmentVars()));
      }

      const allowedTypes = new Set(ATTACHMENT_CONFIG.accept.split(','));
      const maxFileBytes = ATTACHMENT_CONFIG.maxSizeMb * 1024 * 1024;
      const maxTotalBytes = ATTACHMENT_CONFIG.maxTotalMb * 1024 * 1024;
      let totalBytes = 0;
      const attachments = [];

      for (const file of files) {
        if (file.size > maxFileBytes) {
          throw new Error(
            this.t('fileTooLarge', { name: file.name, maxSize: ATTACHMENT_CONFIG.maxSizeMb }),
          );
        }
        if (!allowedTypes.has(String(file.type).toLowerCase())) {
          throw new Error(this.t('unsupportedFile', { name: file.name }));
        }
        totalBytes += file.size;
        if (totalBytes > maxTotalBytes) {
          throw new Error(this.t('totalTooLarge', { maxSize: ATTACHMENT_CONFIG.maxTotalMb }));
        }

        let data;
        try {
          data = await readFileAsBase64(file);
        } catch {
          throw new Error(this.t('fileReadError', { name: file.name }));
        }
        attachments.push({ name: file.name, type: file.type, data });
      }

      return attachments;
    }

    async onSubmit(event) {
      event.preventDefault();
      const form = this.shadowRoot.querySelector('form');

      if (!form.reportValidity()) return;
      if (!this.endpoint) {
        this.showError(this.t('missingEndpoint'));
        return;
      }

      this.clearError();
      this.setLoading(true);

      try {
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
          attachments: await this.collectAttachments(),
        };

        const response = await fetch(this.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.error || this.t('genericError'));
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
      const attachments = this.shadowRoot.querySelector('input[type="file"]');
      if (attachments) attachments.value = '';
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
