import { i18n, t } from './index.js';
import { locales } from './catalogs.js';
import { POSITION_PRECISION } from '../graphics/inspection-data.js';

const messages = new WeakMap();

export function showLocalizedStatus(node, key, values) {
  messages.set(node, { key, values });
  node.textContent = key ? t(key, values) : '';
}

export function bindLocalizedStatus(node, signal) {
  i18n.subscribe(() => {
    const message = messages.get(node);
    if (message) showLocalizedStatus(node, message.key, message.values);
  }, signal);
}

export function bindStaticTranslations(document, signal) {
  const attributes = { Title: 'title', Placeholder: 'placeholder', Label: 'aria-label' };
  const items = [...document.querySelectorAll('[data-i18n], [data-i18n-title], [data-i18n-placeholder], [data-i18n-label]')];
  function render() {
    document.documentElement.lang = i18n.locale;
    document.title = t('shell.title');
    for (const element of items) {
      if (element.dataset.i18n !== undefined) {
        const key = element.dataset.i18n;
        const values = key === 'interface.uniqueHint' ? {
          precision: i18n.number(1 / POSITION_PRECISION, { maximumFractionDigits: 6 }),
        } : undefined;
        element.textContent = t(key, values);
      }
      for (const [suffix, attribute] of Object.entries(attributes)) {
        const key = element.dataset[`i18n${suffix}`];
        if (key) element.setAttribute(attribute, t(key, { title: document.title }));
      }
    }
  }
  render();
  i18n.subscribe(render, signal);
}

export function bindLanguageMenu(root, signal) {
  const trigger = root.querySelector('[data-language-toggle]');
  const menu = root.querySelector('[role=menu]');
  const options = [...menu.querySelectorAll('[data-language]')];
  const document = root.ownerDocument;
  let previousFocus;
  const selected = () => options.find(option => option.dataset.language === i18n.locale);
  function render() {
    const { label, flag, short } = locales[i18n.locale];
    trigger.setAttribute('aria-label', t('shell.language', { name: label }));
    trigger.title = trigger.getAttribute('aria-label');
    trigger.querySelector('use').setAttribute('href', `#flag-${flag}`);
    trigger.querySelector('[data-language-short]').textContent = short;
    for (const option of options) {
      option.setAttribute('aria-checked', String(option === selected()));
    }
  }
  function close(restore = true) {
    if (menu.hidden) return;
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restore) (previousFocus?.isConnected ? previousFocus : trigger).focus({ preventScroll: true });
  }
  function open(keyboard) {
    previousFocus = keyboard ? trigger : document.activeElement;
    if (!previousFocus || previousFocus === document.body) previousFocus = trigger;
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    if (keyboard) selected().focus({ preventScroll: true });
  }
  // Pointer activation keeps an edited field focused and does not commit its draft by blurring it.
  root.addEventListener('mousedown', event => {
    if (event.target.closest('[data-language-toggle], [data-language]')) event.preventDefault();
  }, { signal });
  root.addEventListener('click', event => {
    const option = event.target.closest('[data-language]');
    if (option) {
      i18n.setLocale(option.dataset.language);
      close();
    } else if (trigger.contains(event.target)) {
      if (menu.hidden) open(event.detail === 0);
      else close();
    }
  }, { signal });
  document.addEventListener('pointerdown', event => {
    if (!root.contains(event.target)) close(false);
  }, { signal });
  document.addEventListener('focusin', event => {
    if (!root.contains(event.target)) close(false);
  }, { signal });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      close();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!root.contains(event.target)) return;
    if (menu.hidden && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      open(true);
    } else if (!menu.hidden && event.key === 'Tab') close();
    else if (!menu.hidden && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const position = Math.max(0, options.indexOf(document.activeElement));
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 :
        (position + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      options[index].focus({ preventScroll: true });
    }
  }, { signal, capture: true });
  render();
  i18n.subscribe(render, signal);
}
