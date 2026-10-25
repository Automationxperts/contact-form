/**
 * Threadquill — site configuration.
 *
 * This is the only file most people need to edit. It contains no secrets:
 * everything here is public by design and shipped to the browser.
 * Server credentials live in environment variables (see .env.example).
 */
window.THREADQUILL_CONFIG = {
  /* ------------------------------------------------------------------ */
  /* Branding                                                            */
  /* ------------------------------------------------------------------ */
  brand: {
    name: 'Threadquill',
    tagline: 'Open-source forms for static sites.',
    description:
      'Collect messages without a database or subscription. Submissions land in GitHub Discussions you control — visitors never sign in.',
    // Shown in the footer. Set to your name or organisation.
    owner: 'Threadquill Contributors',
    repoUrl: 'https://github.com/Automationxperts/contact-form',
  },

  /* ------------------------------------------------------------------ */
  /* Backend                                                             */
  /* ------------------------------------------------------------------ */
  // Same-origin by default. Point this at an absolute URL if you host the
  // function separately from the site (remember to set ALLOWED_ORIGINS).
  endpoint: '/api/github-submit',

  // Optional label for this site when one backend serves several projects.
  // Leave empty to use the request origin automatically.
  site: '',

  /* ------------------------------------------------------------------ */
  /* Form categories                                                     */
  /* ------------------------------------------------------------------ */
  // Each `value` must match a key in the server's DISCUSSION_IDS map.
  categories: [
    { value: 'general', label: 'General Inquiry' },
    { value: 'feature', label: 'Feature Request' },
    { value: 'bug', label: 'Bug Report' },
    { value: 'feedback', label: 'Feedback' },
  ],

  // Set to true to show an optional single-line subject field.
  showSubjectField: false,

  /* ------------------------------------------------------------------ */
  /* Projects / showcase                                                 */
  /* ------------------------------------------------------------------ */
  // Add sites using Threadquill here. They appear on the Showcase page.
  showcase: {
    title: 'Projects using Threadquill',
    description: 'Real static sites collecting messages with GitHub Discussions.',
    // "If you wish to have your site here, contact ..." note uses this address.
    contactEmail: 'admin@automationexpert.dpdns.org',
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
