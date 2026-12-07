import { roomFailureMessage } from './room-operation-result.js';
import { validationMessage } from './i18n/validation.js';
import { bindLocalInput } from './edit-gestures.js';
import { DEFAULT_LIGHTING, lightingCatalog } from './graphics/lighting-settings.js';

import { i18n, t } from './i18n/index.js';

const qualityLevels = ['low', 'medium', 'high'];
const format = value => i18n.number(Number(value), { maximumFractionDigits: 2 });

export function bindLightingControls(root, session, setHelper, signal) {
  const document = root.ownerDocument;
  const container = root.querySelector('[data-lighting-groups]');
  const message = root.querySelector('[data-lighting-message]');
  const controls = [];
  const labels = [];
  const helpButtons = [];
  const editingRoom = {};
  let current = DEFAULT_LIGHTING;

  function setLabel(node, key) {
    node.textContent = t(key);
    labels.push({ node, key });
  }

  function translateHelp(button, group) {
    const topic = t('education.topic.lighting') + ' ? ' + t(`lighting.${group}`);
    button.title = t('education.trigger', { topic });
    button.setAttribute('aria-label', button.title);
  }

  let validationError;
  function report(text = '', error) {
    validationError = error;
    message.textContent = error ? (error instanceof Error ? validationMessage(error) : roomFailureMessage(error)) : text;
    message.hidden = !message.textContent;
  }
  i18n.subscribe(() => {
    if (validationError) report('', validationError);
  }, signal);

  function attempt(action) {
    try { action(); report(); } catch (error) { report('', error); }
  }

  function addField(parent, group, key, rule) {
    const label = document.createElement('label');
    const title = document.createElement('span');
    setLabel(title, group === 'hemisphere' && key === 'color' ? 'lighting.sky' :
      key.startsWith('target') ? `controls.${key}` : `lighting.${key}`);
    const quality = key === 'shadowQuality';
    const input = document.createElement(quality ? 'select' : 'input');
    input.dataset.lightProperty = key;
    const slider = Array.isArray(rule);
    const toggle = typeof rule === 'boolean';
    const output = document.createElement('output');
    let gesture;
    if (quality) {
      label.className = 'geometry-field material-field';
      input.className = 'geometry-select';
      for (const name of qualityLevels) {
        const option = document.createElement('option');
        option.value = name;
        setLabel(option, `lighting.${name}`);
        input.append(option);
      }
      label.append(title, input);
    } else if (slider) {
      label.className = 'range-control';
      input.type = 'range';
      [input.min, input.max, input.step] = rule.slice(1).map(String);
      const line = document.createElement('span');
      line.className = 'range-label';
      line.append(title, output);
      label.append(line, input);
    } else {
      label.className = 'custom-color-control';
      input.type = toggle ? 'checkbox' : 'color';
      label.append(title, input);
    }
    if (slider || input.type === 'color') {
      const parse = slider ? Number : (value) => value;
      gesture = bindLocalInput(input, {
        signal,
        getEntity: () => editingRoom,
        preview(value) {
          if (slider) output.value = format(value);
          attempt(() => session.preview(group, { [key]: parse(value) }));
        },
        restore(_, willCommit) { if (!willCommit) session.cancel(); },
        commit(value) { attempt(() => session.commit(group, { [key]: parse(value) })); },
      });
    } else {
      input.addEventListener('change', () => {
        attempt(() => session.commit(group, { [key]: toggle ? input.checked : input.value }));
      }, { signal });
    }
    controls.push({ group, key, input, output, slider, toggle, gesture });
    parent.append(label);
  }

  function helperOption(parent, group, type, key) {
    const label = document.createElement('label');
    label.className = 'custom-color-control';
    const title = document.createElement('span');
    setLabel(title, key);
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.lightHelper = type;
    input.addEventListener('change', () => setHelper(group, type, input.checked), { signal });
    label.append(title, input);
    parent.append(label);
  }

  for (const [group, fields] of Object.entries(lightingCatalog)) {
    const section = document.createElement('details');
    section.className = 'lighting-group';
    section.dataset.lightGroup = group;
    section.open = group === 'directional';
    const summary = document.createElement('summary');
    setLabel(summary, `lighting.${group}`);
    const hint = document.createElement('p');
    hint.className = 'geometry-description';
    setLabel(hint, `lighting.hint.${group}`);
    section.append(summary, hint);
    for (const [key, rule] of Object.entries(fields)) addField(section, group, key, rule);
    if (['hemisphere', 'directional', 'point', 'spot'].includes(group)) {
      helperOption(section, group, 'light', 'lighting.helper');
    }
    if (['directional', 'spot'].includes(group)) {
      helperOption(section, group, 'shadow', 'lighting.shadowHelper');
    }
    const reset = document.createElement('button');
    reset.className = 'reset-appearance reset-lighting';
    reset.type = 'button';
    setLabel(reset, 'lighting.restore');
    reset.addEventListener('click', () => attempt(() => session.commit(group, null)), { signal });
    section.append(reset);
    const wrapper = document.createElement('div');
    wrapper.className = 'education-anchor education-subgroup';
    const help = document.createElement('button');
    help.type = 'button';
    help.className = 'education-trigger object-action';
    help.dataset.educationTopic = 'lighting';
    help.dataset.educationScope = group;
    translateHelp(help, group);
    helpButtons.push({ help, group });
    help.textContent = '</>';
    help.setAttribute('aria-controls', 'education-help');
    help.setAttribute('aria-expanded', 'false');
    wrapper.append(help, section);
    container.append(wrapper);
  }

  root.querySelector('[data-reset-lighting]').addEventListener('click', () => {
    attempt(() => session.commit(null, null));
  }, { signal });

  function sync(state) {
    current = state;
    for (const { group, key, input, output, slider, toggle, gesture } of controls) {
      if (gesture?.entity) continue;
      const value = state[group][key];
      if (toggle) input.checked = value;
      else input.value = String(value);
      if (slider) output.value = format(value);
    }
  }
  sync(DEFAULT_LIGHTING);
  i18n.subscribe(() => {
    for (const { node, key } of labels) node.textContent = t(key);
    for (const { help, group } of helpButtons) translateHelp(help, group);
    for (const { slider, input, output } of controls) if (slider) output.value = format(input.value);
  }, signal);

  return {
    get current() { return current; },
    report,
    sync,
    cancel() { for (const { gesture } of controls) gesture?.cancel(); },
  };
}
