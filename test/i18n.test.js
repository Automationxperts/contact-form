import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/i18n.js', import.meta.url), 'utf8');

function loadI18n() {
  const context = { window: {} };
  vm.runInNewContext(source, context);
  return context.window.FORMZ4U_I18N;
}

describe('form label translations', () => {
  const i18n = loadI18n();

  it('resolves regional locale codes and falls back to English', () => {
    assert.equal(i18n.resolveLocale('ES-mx'), 'es');
    assert.equal(i18n.resolveLocale('fr_CA'), 'fr');
    assert.equal(i18n.resolveLocale('pt-BR'), 'en');
    assert.equal(i18n.resolveLocale(''), 'en');
  });

  it('translates labels and interpolates attachment limits in every locale', () => {
    assert.equal(i18n.translate('en', 'name'), 'Full name');
    assert.equal(i18n.translate('es', 'name'), 'Nombre completo');
    assert.equal(i18n.translate('fr', 'send'), 'Envoyer le message');
    assert.equal(i18n.translate('de', 'email'), 'E-Mail-Adresse');
    assert.equal(i18n.translate('hi', 'message'), 'संदेश');
    for (const { code } of i18n.languages) {
      const help = i18n.translate(code, 'attachmentsHelp', { maxFiles: 3, maxSize: 3 });
      assert.match(help, /3/);
      assert.doesNotMatch(help, /\{maxFiles\}|\{maxSize\}/);
    }
  });

  it('lists the supported languages with readable names', () => {
    assert.equal(
      i18n.languages.map((language) => language.code).join(','),
      'en,es,fr,de,hi',
    );
    for (const language of i18n.languages) {
      assert.ok(language.label);
    }
  });
});
