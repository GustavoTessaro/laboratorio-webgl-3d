import { educationCatalog } from './catalog.js';
import { threeVersion } from './example-values.js';
import { i18n, t } from '../i18n/index.js';

export function exampleTokens(source) {
  const pattern = /\/\/[^\n]*|'[^'\n]*'|"(?:\\.|[^"\\\n])*"|\b(?:import|as|from|const|let|new|if|else|for|function|return|true|false|async|await|class|extends|uniform|varying|attribute|float|vec[234]|void)\b|\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b/g;
  const tokens = [];
  let cursor = 0;
  for (const match of source.matchAll(pattern)) {
    const [text] = match;
    if (match.index > cursor) tokens.push({ text: source.slice(cursor, match.index) });
    const kind = text.startsWith('//') ? 'comment' : /^['"]/.test(text) ? 'string' : /^\d/.test(text) ? 'number' : 'keyword';
    tokens.push({ text, kind });
    cursor = match.index + text.length;
  }
  if (cursor < source.length) tokens.push({ text: source.slice(cursor) });
  return tokens;
}

export function bindEducationHelp(dialog, triggerRoot, {
  readContext, signal, catalog = educationCatalog, focusFallback,
  copyText = (text) => dialog.ownerDocument.defaultView.navigator.clipboard.writeText(text),
}) {
  const document = dialog.ownerDocument;
  const title = dialog.querySelector('[data-education-title]');
  const source = dialog.querySelector('[data-education-source]');
  const details = dialog.querySelector('[data-education-details]');
  const values = dialog.querySelector('[data-education-values]');
  const version = dialog.querySelector('[data-education-version]');
  const code = dialog.querySelector('code');
  const notes = dialog.querySelector('[data-education-notes]');
  const links = dialog.querySelector('[data-education-links]');
  const feedback = dialog.querySelector('[data-education-feedback]');
  let trigger;
  let topic;
  let previousKey;
  let previousLocale;
  let copyAttempt = 0;
  let copyFeedbackKey;
  function translate() {
    version.textContent = t('education.version', { version: threeVersion });
    links.setAttribute('aria-label', t('education.documentation'));
    feedback.textContent = copyFeedbackKey ? t(copyFeedbackKey) : '';
    for (const button of triggerRoot.querySelectorAll('button[data-education-topic]')) {
      const label = t('education.trigger', { topic: t(`education.topic.${button.dataset.educationTopic}`) });
      button.title = label;
      button.setAttribute('aria-label', label);
    }
  }
  translate();
  i18n.subscribe(() => {
    translate();
    refresh();
  }, signal);

  function item(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function refresh(...ids) {
    if (!topic || (ids.length && !ids.includes(topic.id))) return;
    const state = topic.read(readContext(topic.id, trigger.dataset.educationScope));
    if (!state || (state.key === previousKey && previousLocale === i18n.locale)) return;
    previousKey = state.key;
    previousLocale = i18n.locale;
    const lesson = topic.present(state);
    title.textContent = lesson.title;
    source.textContent = lesson.source;
    details.replaceChildren(...lesson.details.map((text) => item('p', text)));
    values.replaceChildren(...lesson.values.flatMap(({ label, value, unit }) => [
      item('dt', label), item('dd', unit ? `${formatValue(value)} · ${unit}` : formatValue(value)),
    ]));
    notes.textContent = lesson.notes;
    const references = lesson.links.filter(({ url }) => /^https:\/\/threejs\.org\/docs\//.test(url)).map(({ label, url }) => {
      const link = item('a', t('education.apiLink', { api: label }));
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    });
    links.replaceChildren(...references);
    if (code.textContent !== lesson.code) {
      copyAttempt++;
      copyFeedbackKey = undefined;
      feedback.textContent = '';
      code.replaceChildren(...exampleTokens(lesson.code).map(({ text, kind }) => {
        if (!kind) return document.createTextNode(text);
        const span = item('span', text);
        span.className = `education-token-${kind}`;
        return span;
      }));
    }
  }

  function formatValue(value) {
    return typeof value === 'number' ? i18n.number(value, { maximumFractionDigits: 6 }) : value;
  }

  function reset() {
    copyAttempt++;
    const previousTrigger = trigger;
    trigger = topic = previousKey = undefined;
    previousTrigger?.setAttribute('aria-expanded', 'false');
    if (previousTrigger?.closest('[hidden]')) {
      focusFallback?.();
    } else if (previousTrigger?.getClientRects?.().length === 0) {
      const groupSelector = 'details, .education-anchor';
      for (let group = previousTrigger.closest(groupSelector); group; group = group.parentElement?.closest(groupSelector)) {
        const summary = group.querySelector(':scope > summary, :scope > details > summary');
        if (summary?.getClientRects().length) {
          summary.focus({ preventScroll: true });
          return;
        }
      }
      focusFallback?.();
    } else previousTrigger?.focus({ preventScroll: true });
  }

  function close() {
    if (!dialog.open) return;
    dialog.close();
    reset();
  }

  triggerRoot.addEventListener('click', (event) => {
    const button = event.target.closest?.('button[data-education-topic]');
    if (!button) return;
    if (button === trigger) return close();
    const next = catalog.resolve(button.dataset.educationTopic);
    if (!next) return;
    trigger?.setAttribute('aria-expanded', 'false');
    trigger = button;
    topic = next;
    previousKey = undefined;
    copyAttempt++;
    copyFeedbackKey = undefined;
    feedback.textContent = '';
    refresh();
    if (!dialog.open) dialog.show();
    dialog.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
    title.focus({ preventScroll: true });
  }, { signal });
  dialog.querySelector('[data-education-close]').addEventListener('click', close, { signal });
  dialog.addEventListener('close', () => { if (!dialog.open && topic) reset(); }, { signal });
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }, { signal });
  dialog.querySelector('[data-education-copy]').addEventListener('click', async () => {
    const attempt = ++copyAttempt;
    try {
      await copyText(code.textContent);
      if (attempt === copyAttempt) {
        copyFeedbackKey = 'education.copied';
        feedback.textContent = t(copyFeedbackKey);
      }
    } catch {
      if (attempt !== copyAttempt) return;
      const selection = document.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection?.removeAllRanges();
      selection?.addRange(range);
      copyFeedbackKey = 'education.copySelection';
      feedback.textContent = t(copyFeedbackKey);
    }
  }, { signal });
  signal.addEventListener('abort', close, { once: true });

  return { refresh };
}
