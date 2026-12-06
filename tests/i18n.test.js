import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogs, locales } from '../src/i18n/catalogs.js';
import { auditCatalogs, backendErrorKey, createI18n, LOCALE_STORAGE_KEY } from '../src/i18n/index.js';

test('locale preference is the only persisted datum and failed storage leaves a usable language', () => {
  const writes = [];
  const translator = createI18n({ storage: {
    getItem: () => 'fr',
    setItem: (...args) => writes.push(args),
  } });
  assert.equal(translator.locale, 'fr');
  assert.equal(translator.setLocale('fr'), false);
  assert.equal(translator.setLocale('de'), true);
  assert.deepEqual(writes, [[LOCALE_STORAGE_KEY, 'de']]);
  const blocked = createI18n({ storage: {
    getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); },
  } });
  assert.equal(blocked.locale, 'pt-BR');
  assert.equal(blocked.setLocale('es'), true);
  assert.equal(blocked.t('controls.category.camera'), 'Cámara');
  blocked.setLocale('__proto__');
  assert.equal(blocked.locale, 'pt-BR');
});

test('fallback, named interpolation, plurals and Intl leave canonical values intact', () => {
  const messages = { ...catalogs, de: {} };
  const translator = createI18n({ messages });
  translator.setLocale('de');
  assert.equal(translator.t('room.presenceLast', { name: '{version} <Ana>' }), 'Última edição: {version} <Ana>');
  assert.equal(translator.t('missing.key'), 'missing.key');
  assert.equal(translator.t('chat.unread', { count: 1 }), '1 mensagem não lida');
  assert.equal(translator.t('chat.unread', { count: 2 }), '2 mensagens não lidas');
  const descriptor = { name: 'Meu cubo', position: 1.25, type: 'box', id: 'original' };
  const original = JSON.stringify(descriptor);
  assert.equal(translator.number(descriptor.position), '1,25');
  assert.match(translator.unit(12.5, 'meter'), /12,5/);
  const instant = new Date('2026-12-06T13:00:00Z');
  assert.equal(translator.date(instant, { dateStyle: 'short', timeZone: 'UTC' }), '06.12.26');
  translator.setLocale('en-US');
  assert.equal(translator.number(descriptor.position), '1.25');
  assert.equal(JSON.stringify(descriptor), original);
});

test('catalog audit identifies absent keys and divergent parameters, and verifies initial HTML coverage', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-title|-label|-placeholder|-empty)?="([^"]+)"/g)].map(match => match[1]);
  for (const file of ['main.js', 'controls-panel.js', 'chat-panel.js', 'scene.js', 'education/help-panel.js', 'i18n/interface.js']) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    keys.push(...[...source.matchAll(/\bt\('([a-z]+\.[\w.]+)'/g)].map(match => match[1]));
  }
  assert.deepEqual(auditCatalogs(catalogs, keys), []);
  const bad = { ...catalogs, fr: { ...catalogs.fr, 'room.presenceLast': '{wrong}' } };
  delete bad.fr['shell.title'];
  const issues = auditCatalogs(bad, ['missing']);
  assert.ok(issues.includes('fr: missing shell.title'));
  assert.ok(issues.includes('fr: invalid room.presenceLast'));
  assert.ok(issues.includes('Unregistered key: missing'));
  assert.deepEqual([...html.matchAll(/role="menuitemradio"[^>]+data-language="([^"]+)"/g)].map(match => match[1]), Object.keys(locales));
  assert.match(html, /aria-haspopup="menu" aria-expanded="false" aria-controls="language-menu"/);
});

test('one notification per change, with abort cleanup and safe backend keys', () => {
  const translator = createI18n();
  const seen = [];
  const lifetime = new AbortController();
  translator.subscribe(locale => seen.push(locale), lifetime.signal);
  translator.setLocale('en-US');
  translator.setLocale('en-US');
  translator.setLocale('es');
  lifetime.abort();
  translator.setLocale('fr');
  assert.deepEqual(seen, ['en-US', 'es']);
  assert.equal(backendErrorKey(Error('[ROOM:rate:500] internal detail')), 'errors.rate');
  assert.equal(backendErrorKey(Error('[CHAT:capacity] internal detail')), 'errors.capacity');
  assert.equal(backendErrorKey(Error('private credentials')), 'errors.unknown');
});
