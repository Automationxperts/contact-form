/**
 * Formz4u — site configuration.
 *
 * This is the only file most people need to edit. It contains no secrets:
 * everything here is public by design and shipped to the browser.
 * Server credentials live in environment variables (see .env.example).
 */
window.FORMZ4U_CONFIG = {
  /* ------------------------------------------------------------------ */
  /* Branding                                                            */
  /* ------------------------------------------------------------------ */
  brand: {
    name: 'Formz4u',
    tagline: 'Open-source forms for static sites.',
    description:
      'Collect messages without a database or subscription. Submissions land in GitHub Discussions you control — visitors never sign in.',
    // Shown in the footer. Set to your name or organisation.
    owner: 'AutomationExpert',
    website: 'https://automationexpert.dpdns.org',
    websiteLabel: 'AutomationExpert',
    repoUrl: 'https://github.com/Automationxperts/contact-form',
  },

  /* ------------------------------------------------------------------ */
  /* Backend                                                             */
  /* ------------------------------------------------------------------ */
  // Same-origin by default. Point this at an absolute URL if you host the
  // function separately from the site (remember to set ALLOWED_ORIGINS).
  // The public Vercel deployment uses the Cloudflare-hosted backend, where the
  // GitHub App credentials are configured; forks keep the same-origin default.
  endpoint:
    typeof window !== 'undefined' && window.location?.hostname === 'formz4u.vercel.app'
      ? 'https://contact-form-5he.pages.dev/api/github-submit'
      : '/api/github-submit',

  // Optional label for this site when one backend serves several projects.
  // Leave empty to use the request origin automatically.
  site: '',

  /* ------------------------------------------------------------------ */
  /* Form categories                                                     */
  /* ------------------------------------------------------------------ */
  // Each `value` must match a key in the server's DISCUSSION_IDS map.
  // Optional `labels` provide per-language category names on the full site.
  categories: [
    {
      value: 'general',
      label: 'General Inquiry',
      labels: {
        es: 'Consulta general',
        fr: 'Demande générale',
        de: 'Allgemeine Anfrage',
        hi: 'सामान्य पूछताछ',
      },
    },
    {
      value: 'feature',
      label: 'Feature Request',
      labels: {
        es: 'Solicitud de función',
        fr: 'Demande de fonctionnalité',
        de: 'Funktionswunsch',
        hi: 'सुविधा अनुरोध',
      },
    },
    {
      value: 'bug',
      label: 'Bug Report',
      labels: {
        es: 'Informe de error',
        fr: 'Rapport de bug',
        de: 'Fehlerbericht',
        hi: 'बग रिपोर्ट',
      },
    },
    {
      value: 'feedback',
      label: 'Feedback',
      labels: {
        es: 'Comentarios',
        fr: 'Commentaires',
        de: 'Feedback',
        hi: 'प्रतिक्रिया',
      },
    },
  ],

  // Set to true to show an optional single-line subject field.
  showSubjectField: false,

  // Default language for the form labels. Supported: en, es, fr, de, hi.
  // Set to 'auto' to follow the visitor's browser language, or leave a locale
  // code for a fixed default. Visitors can still use the language picker.
  locale: 'en',

  // Optional file attachments uploaded to GitHub's asset store. Disabled by
  // default because GitHub's upload endpoint rejects GitHub App installation
  // tokens and requires a separate user PAT (GH_UPLOAD_TOKEN) with push access
  // that you must create, store, rotate and protect yourself. Enable only if
  // you accept that responsibility and also set GH_REPO_ID on the backend.
  // Files are sent as base64 JSON, so the 3 MB total keeps requests below
  // Vercel's body limit.
  attachments: {
    enabled: false,
    maxFiles: 3,
    maxSizeMb: 3,
    maxTotalMb: 3,
    accept:
      'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/quicktime,video/webm',
  },

  /* ------------------------------------------------------------------ */
  /* Projects / showcase                                                 */
  /* ------------------------------------------------------------------ */
  // Add sites using Formz4u here. They appear on the Showcase page.
  showcase: {
    title: 'Projects using Formz4u',
    description: 'Real static sites collecting messages with GitHub Discussions.',
    // Shown on the Showcase page, in the footer and on the Embed page.
    contactEmail: 'formz4u@automationexpert.dpdns.org',
    contactNote: 'If you wish to have your site here, get in touch:',
    sites: [
      // { name: 'My Docs', url: 'https://docs.example.com', description: 'Documentation site.' },
    ],
  },

  /* ------------------------------------------------------------------ */
  /* Spam protection (optional)                                          */
  /* ------------------------------------------------------------------ */
  // Cloudflare Turnstile site key. Leave empty to disable the widget.
  // When set, you must also set TURNSTILE_SECRET_KEY on the server.
  turnstileSiteKey: '',
};
