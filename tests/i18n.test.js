import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { catalogs, locales } from '../src/i18n/catalogs.js';
import { geometries } from '../src/graphics/geometries.js';
import { environments } from '../src/graphics/environment-presets.js';
import { TRAJECTORY_TYPES } from '../src/graphics/trajectory-settings.js';
import { validationMessage } from '../src/i18n/validation.js';
import { i18n } from '../src/i18n/index.js';
import { classifyRoomFailure, roomFailureMessage } from '../src/room-operation-result.js';
import { describeGeometry } from '../src/graphics/geometries.js';
import { encodeModelingPoints } from '../src/graphics/modeling-geometries.js';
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

test('catalog audit identifies missing and divergent keys referenced by markup and modules', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-title|-label|-placeholder|-empty)?="([^"]+)"/g)].map(match => match[1]);
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter(file => file.endsWith('.js'));
  for (const file of files) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    keys.push(...[...source.matchAll(/\b(?:t|GraphicValidationError)\('([a-z]+\.[\w.-]+)'/g)].map(match => match[1]));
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

test('environment presets resolve text by ID in the five catalogs', () => {
  const keys = environments.flatMap(({ id }) => ['name', 'description', 'objective'].map(field => `environment.${id}.${field}`));
  assert.equal(environments.length, 7);
  assert.deepEqual(auditCatalogs(catalogs, keys), []);
  for (const key of keys) assert.notEqual(catalogs.fr[key], catalogs['pt-BR'][key]);
});

test('localized point presets and trajectory options cover the full canonical registries', () => {
  const presets = ['lathe', 'extrude'].flatMap(type => Object.keys(geometries[type].modeling.presets));
  const keys = [
    ...presets.map(id => `points.preset.${id}`),
    ...Object.keys(TRAJECTORY_TYPES).map(id => `trajectory.${id}`),
  ];
  assert.equal(presets.length, 10);
  assert.equal(Object.keys(TRAJECTORY_TYPES).length, 5);
  assert.deepEqual(auditCatalogs(catalogs, keys), []);
});

test('accessible strings in index have an explicit static binding or a dynamic control owner', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const [tag] of html.matchAll(/<[a-z][^>]*\b(?:aria-label|placeholder|title)="[^"]*"[^>]*>/gi)) {
    if (/data-education-(?:topic|links)|\bid="language-toggle"/.test(tag)) continue;
    for (const [name, suffix] of [['aria-label', 'label'], ['placeholder', 'placeholder'], ['title', 'title']]) {
      if (new RegExp(`\\s${name}="`).test(tag)) assert.ok(tag.includes(`data-i18n-${suffix}="`), tag);
    }
  }
});

test('literal markup text is either bound or belongs to a documented display control', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const productTerms = new Set(['WebGL 3D', 'Three.js', 'WebGL', 'Chat', 'Standard · PBR', '&lt;/&gt;']);
  const languageLabels = new Set(Object.values(locales).flatMap(locale => [locale.label, locale.short]));
  const owned = /<title\b|\bid="(?:collaboration-status|collaboration-open|transform-space-status)"|\bdata-(?:room-create-capacity|chat-connect|chat-older|chat-send)(?:\s|$)|\bclass="collaboration-submit"/;
  for (const match of html.matchAll(/>([^<>]+)</g)) {
    const value = match[1].trim().replace(/\s+/g, ' ');
    if (!/[a-z]{2}/i.test(value) || /^data:image/.test(value)) continue;
    const tag = html.slice(html.lastIndexOf('<', match.index), match.index);
    if (/\bdata-i18n(?:-empty)?=/.test(tag) || owned.test(tag) || productTerms.has(value) || languageLabels.has(value)) continue;
    if (value === 'Nenhuma conexão ativa' && tag === '<li') continue; // Participant placeholder owned by bindRoomPanel.
    assert.fail(`Unbound HTML text: ${value} (${tag})`);
  }
});

test('graphical validation retains its diagnostic while presentation follows the locale', () => {
  const prior = i18n.locale;
  let failure;
  try {
    describeGeometry('lathe', encodeModelingPoints([[1, -1], [1, -1]]));
  } catch (error) {
    failure = error;
  }
  assert.equal(failure?.key, 'validation.latheProfile');
  try {
    for (const locale of Object.keys(locales)) {
      i18n.setLocale(locale);
      assert.equal(validationMessage(failure), catalogs[locale]['validation.latheProfile']);
      const rate = classifyRoomFailure(new Error('[ROOM:rate:1250] provider detail'));
      assert.equal(rate.retryAfterMs, 1250);
      assert.ok(roomFailureMessage(rate).includes(i18n.unit(1.25, 'second')));
      for (const code of ['capacity', 'validation', 'transient', 'conflict']) {
        assert.equal(roomFailureMessage(classifyRoomFailure(new Error(`[ROOM:${code}] provider detail`))), catalogs[locale][`errors.${code}`]);
      }
    }
  } finally {
    i18n.setLocale(prior);
  }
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

test('each geometry and its configurable fields have translations without changing canonical IDs', () => {
  const keys = new Set(['geometry.conventional', 'geometry.advanced']);
  for (const [type, { parameters }] of Object.entries(geometries)) {
    keys.add(`geometry.${type}`);
    for (const field of Object.keys(parameters)) keys.add(`geometry.field.${field}`);
  }
  assert.equal(Object.keys(geometries).length, 15);
  assert.deepEqual(auditCatalogs(catalogs, keys), []);
  assert.equal(catalogs.de['geometry.field.radius'], 'Radius');
  assert.equal(catalogs['en-US']['geometry.lathe'], 'Revolution');
});

test('known chat and room errors resolve by code and never display server details', () => {
  const translator = createI18n();
  for (const locale of Object.keys(locales)) {
    translator.setLocale(locale);
    for (const prefix of ['[CHAT:subscription]', '[ROOM:ambiguous]', '[ROOM:rate:6000]', '[ROOM:unrecognized]']) {
      const key = backendErrorKey(Error(`${prefix} internal path`));
      assert.equal(translator.t(key), catalogs[locale][key]);
      assert.doesNotMatch(translator.t(key), /internal path|\[ROOM|\[CHAT/);
    }
  }
});
