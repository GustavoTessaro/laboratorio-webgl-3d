import { catalogs, locales } from './catalogs.js';

export const DEFAULT_LOCALE = 'pt-BR';
export const LOCALE_STORAGE_KEY = 'laboratorio-webgl-3d.locale';
const parameterPattern = /\{([A-Za-z][\w]*)\}/g;

export function createI18n({ storage, messages = catalogs } = {}) {
  let locale = DEFAULT_LOCALE;
  try {
    const saved = storage?.getItem(LOCALE_STORAGE_KEY);
    if (Object.hasOwn(locales, saved ?? '')) locale = saved;
  } catch { /* The preference remains available in memory. */ }
  const listeners = new Set();
  const formats = new Map();
  function formatter(Type, options, language = locale) {
    const key = JSON.stringify([Type.name, language, options]);
    if (!formats.has(key)) formats.set(key, new Type(language, options));
    return formats.get(key);
  }
  return {
    get locale() { return locale; },
    setLocale(next) {
      const resolved = Object.hasOwn(locales, next ?? '') ? next : DEFAULT_LOCALE;
      if (resolved === locale) return false;
      locale = resolved;
      formats.clear();
      try { storage?.setItem(LOCALE_STORAGE_KEY, locale); } catch { /* Keep the active locale in memory. */ }
      for (const listener of [...listeners]) listener(locale);
      return true;
    },
    subscribe(listener, signal) {
      const remove = () => {
        listeners.delete(listener);
        signal?.removeEventListener('abort', remove);
      };
      if (!signal?.aborted) {
        listeners.add(listener);
        signal?.addEventListener('abort', remove, { once: true });
      }
      return remove;
    },
    t(key, values = {}) {
      const resolve = (language) => Object.hasOwn(messages[language] ?? {}, key) ? messages[language][key] : undefined;
      const localized = resolve(locale);
      const entry = localized ?? resolve(DEFAULT_LOCALE);
      const template = entry && typeof entry === 'object'
        ? entry[formatter(Intl.PluralRules, undefined, localized == null ? DEFAULT_LOCALE : locale).select(values.count)] ?? entry.other
        : entry;
      return (template ?? key).replace(parameterPattern, (token, name) =>
        Object.hasOwn(values, name) ? String(values[name]) : token);
    },
    number(value, options) { return formatter(Intl.NumberFormat, options).format(value); },
    date(value, options) { return formatter(Intl.DateTimeFormat, options).format(value); },
    list(values, options) { return formatter(Intl.ListFormat, options).format(values); },
    unit(value, unit, options) { return formatter(Intl.NumberFormat, { ...options, style: 'unit', unit }).format(value); },
  };
}

let storage;
try { storage = globalThis.localStorage; } catch { /* Storage may be blocked by the browser. */ }
export const i18n = createI18n({ storage });
export const t = (key, values) => i18n.t(key, values);

export function backendErrorKey(error) {
  const code = /\[(?:ROOM|CHAT):([A-Za-z]+)(?::\d{1,6})?\]/.exec(error?.message ?? String(error ?? ''))?.[1];
  const key = `errors.${code}`;
  return Object.hasOwn(catalogs[DEFAULT_LOCALE], key) ? key : 'errors.unknown';
}

export function auditCatalogs(messages = catalogs, used = []) {
  const issues = [];
  const baseline = messages[DEFAULT_LOCALE] ?? {};
  const parameters = (text) => typeof text === 'string'
    ? [...new Set([...text.matchAll(parameterPattern)].map(match => match[1]))].sort().join(',') : null;
  for (const key of used) if (!Object.hasOwn(baseline, key)) issues.push(`Unregistered key: ${key}`);
  for (const locale of Object.keys(locales)) {
    const catalog = messages[locale] ?? {};
    for (const [key, base] of Object.entries(baseline)) {
      const translated = catalog[key];
      if (translated === undefined) issues.push(`${locale}: missing ${key}`);
      else if (typeof base === 'object' && typeof translated === 'object' && translated) {
        for (const form of new Intl.PluralRules(locale).resolvedOptions().pluralCategories) {
          const text = translated[form] ?? translated.other;
          if (typeof text !== 'string' || !text.trim() || parameters(text) !== parameters(base[form] ?? base.other)) issues.push(`${locale}: invalid ${key}.${form}`);
        }
      } else if (typeof translated !== 'string' || !translated.trim() || parameters(translated) !== parameters(base)) issues.push(`${locale}: invalid ${key}`);
    }
    for (const key of Object.keys(catalog)) if (!Object.hasOwn(baseline, key)) issues.push(`${locale}: unexpected ${key}`);
  }
  return issues;
}
