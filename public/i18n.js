/**
 * Formz4u form-label translations.
 *
 * Loaded by the full site before `app.js`. The drop-in widget (`embed.js`) is a
 * single self-contained script, so it carries its own compact copy of the same
 * strings and can be used without this file.
 */
(() => {
  const translations = {
    en: {
      language: 'Language',
      formHeading: 'Send a Message',
      formIntro: 'Choose a category to route your message to the right thread. No GitHub account needed.',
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
      language: 'Idioma',
      formHeading: 'Envía un mensaje',
      formIntro: 'Elige una categoría para enviar tu mensaje al hilo correcto. No necesitas una cuenta de GitHub.',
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
      language: 'Langue',
      formHeading: 'Envoyer un message',
      formIntro: 'Choisissez une catégorie pour envoyer votre message au bon fil. Aucun compte GitHub requis.',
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
      language: 'Sprache',
      formHeading: 'Nachricht senden',
      formIntro: 'Wählen Sie eine Kategorie, um Ihre Nachricht an den richtigen Thread zu senden. Kein GitHub-Konto erforderlich.',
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
      language: 'भाषा',
      formHeading: 'संदेश भेजें',
      formIntro: 'सही थ्रेड में संदेश भेजने के लिए श्रेणी चुनें। GitHub खाते की आवश्यकता नहीं है।',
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

  const languages = [
    { code: 'en', label: 'English' },
    { code: 'es', label: 'Español' },
    { code: 'fr', label: 'Français' },
    { code: 'de', label: 'Deutsch' },
    { code: 'hi', label: 'हिन्दी' },
  ];

  function resolveLocale(raw) {
    const code = String(raw || '').trim().toLowerCase().split(/[-_]/)[0];
    return translations[code] ? code : 'en';
  }

  function translate(locale, key, vars = {}) {
    const code = resolveLocale(locale);
    const template = translations[code][key] ?? translations.en[key] ?? key;
    return String(template).replace(/\{(\w+)\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
    );
  }

  window.FORMZ4U_I18N = { translations, languages, resolveLocale, translate };
})();
