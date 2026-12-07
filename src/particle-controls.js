import { roomFailureMessage } from './room-operation-result.js';
import { validationMessage } from './i18n/validation.js';
import { i18n, t } from './i18n/index.js';
import { bindLocalInput } from './edit-gestures.js';
import { PARTICLE_BUDGET, PARTICLE_TYPES, particleRules } from './graphics/particle-settings.js';

const format = value => i18n.number(Number(value), { maximumFractionDigits: 2 });
const fieldName = key => t(['color', 'opacity'].includes(key) ? `appearance.${key}` : `particle.${key}`);
const effectName = kind => t(`particle.${kind}`);

export function bindParticleControls(root, session, system, signal, onSelection = () => {}) {
  const document = root.ownerDocument;
  const addType = root.querySelector('[data-particle-add-type]');
  const add = root.querySelector('[data-particle-add]');
  const selection = root.querySelector('[data-particle-selection]');
  const type = root.querySelector('[data-particle-type]');
  const editor = root.querySelector('[data-particle-editor]');
  const fields = root.querySelector('[data-particle-fields]');
  const hint = root.querySelector('[data-particle-hint]');
  const count = root.querySelector('[data-particle-count]');
  const message = root.querySelector('[data-particle-message]');
  const play = root.querySelector('[data-particle-play]');
  let current = {};
  let selectedId = null;
  let renderedId = null;
  let renderedType = null;
  let fieldsLifetime = new AbortController();
  let controls = [];

  function option(value, name) {
    const element = document.createElement('option');
    element.value = value;
    element.textContent = name;
    return element;
  }
  const typeOptions = [];
  for (const select of [addType, type]) {
    const options = PARTICLE_TYPES.map(kind => option(kind, effectName(kind)));
    typeOptions.push(...options);
    select.replaceChildren(...options);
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
  function cancel() {
    for (const { gesture } of controls) gesture?.cancel();
  }
  signal.addEventListener('abort', () => fieldsLifetime.abort(), { once: true });

  function renderFields(id, effectType) {
    fields.replaceChildren();
    if (!effectType) return;
    for (const [key, rule] of Object.entries(particleRules(effectType))) {
      const label = document.createElement('label');
      const title = document.createElement('span');
      title.textContent = fieldName(key);
      const input = document.createElement('input');
      input.dataset.particleField = key;
      const output = document.createElement('output');
      const toggle = typeof rule === 'boolean';
      const slider = Array.isArray(rule) && key !== 'seed';
      let gesture;
      if (slider || key === 'color') {
        label.className = slider ? 'range-control' : 'custom-color-control';
        input.type = slider ? 'range' : 'color';
        if (slider) {
          [input.min, input.max, input.step] = rule.slice(1).map(String);
          const line = document.createElement('span');
          line.className = 'range-label';
          line.append(title, output);
          label.append(line, input);
        } else label.append(title, input);
        const command = (value) => ({ operation: 'patch', id, patch: { [key]: slider ? Number(value) : value } });
        gesture = bindLocalInput(input, {
          getEntity: () => selectedId,
          signal: fieldsLifetime.signal,
          preview(value) {
            if (slider) output.value = format(Number(value));
            attempt(() => session.preview(command(value)));
          },
          restore(_, willCommit) { if (!willCommit) session.cancel(); },
          commit(value) { attempt(() => session.commit(command(value))); },
        });
      } else {
        label.className = toggle ? 'custom-color-control' : 'particle-seed';
        input.type = toggle ? 'checkbox' : 'number';
        if (!toggle) [input.min, input.max, input.step] = rule.slice(1).map(String);
        label.append(title, input);
        input.addEventListener('change', () => {
          attempt(() => session.commit({
            operation: 'patch', id, patch: { [key]: toggle ? input.checked : input.valueAsNumber },
          }));
          sync(current);
        }, { signal: fieldsLifetime.signal });
      }
      fields.append(label);
      controls.push({ key, title, input, output, toggle, slider, gesture });
    }
  }

  let selectionKey;
  let selectionOptions = [];
  function sync(effects) {
    current = effects;
    const ids = Object.keys(effects);
    if (!Object.hasOwn(effects, selectedId)) selectedId = ids[0] ?? null;
    const effect = effects[selectedId];
    const key = ids.map((id) => `${id}:${effects[id].type}`).join('|');
    if (selectionKey !== key) {
      selectionKey = key;
      selectionOptions = ids.length
        ? ids.map((id, index) => option(id, selectionLabel(effects, id, index)))
        : [option('', t('particle.none'))];
      selection.replaceChildren(...selectionOptions);
    }
    selection.value = selectedId ?? '';
    selection.disabled = !effect;
    editor.hidden = !effect;
    add.disabled = ids.length >= PARTICLE_BUDGET.effects;
    translateReadout(effects);
    if (renderedId !== selectedId || renderedType !== effect?.type) {
      const previous = controls;
      controls = [];
      renderedId = selectedId;
      renderedType = effect?.type;
      fieldsLifetime.abort();
      fieldsLifetime = new AbortController();
      for (const { gesture } of previous) gesture?.cancel();
      renderFields(selectedId, effect?.type);
    }
    if (!effect) return;
    type.value = effect.type;

    for (const { key, input, output, toggle, slider, gesture } of controls) {
      if (gesture?.entity) continue;
      if (toggle) input.checked = effect[key];
      else input.value = String(effect[key]);
      if (slider) output.value = format(effect[key]);
    }
  }

  function selectionLabel(effects, id, index) {
    return id ? `${format(index + 1)} ? ${effectName(effects[id].type)}` : t('particle.none');
  }

  function translateReadout(effects) {
    const configs = Object.values(effects);
    const active = configs.reduce((total, config) => total + (config.enabled ? config.count : 0), 0);
    count.value = t('particle.counts', { active: format(active), max: format(PARTICLE_BUDGET.total),
      count: format(configs.length), limit: format(PARTICLE_BUDGET.effects) });
    const effect = effects[selectedId];
    if (effect) {
      hint.textContent = t(`particle.hint.${effect.type}`);
      play.textContent = t(system.isPlaying(selectedId) ? 'controls.pauseLocal' : 'particle.resume');
    }
  }

  i18n.subscribe(() => {
    for (const option of typeOptions) option.textContent = effectName(option.value);
    for (const [index, option] of selectionOptions.entries()) option.textContent = selectionLabel(current, option.value, index);
    for (const { key, title, input, output, slider } of controls) {
      title.textContent = fieldName(key);
      if (slider) output.value = format(input.value);
    }
    translateReadout(current);
  }, signal);

  function commit(operation, patch = null) {
    if (selectedId) attempt(() => session.commit({ operation, id: selectedId, patch }));
  }
  add.addEventListener('click', () => {
    cancel();
    const id = crypto.randomUUID();
    selectedId = id;
    attempt(() => session.commit({ operation: 'add', id, patch: { type: addType.value } }));
  }, { signal });
  selection.addEventListener('change', () => {
    const id = selection.value;
    cancel();
    selectedId = id;
    sync(current);
    onSelection();
  }, { signal });
  type.addEventListener('change', () => {
    const kind = type.value;
    cancel();
    commit('patch', { type: kind });
  }, { signal });
  root.querySelector('[data-particle-reset]').addEventListener('click', () => { cancel(); commit('reset'); }, { signal });
  root.querySelector('[data-particle-remove]').addEventListener('click', () => { cancel(); commit('remove'); }, { signal });
  play.addEventListener('click', () => {
    system.setPlaying(selectedId, !system.isPlaying(selectedId));
    sync(current);
  }, { signal });
  root.querySelector('[data-particle-restart]').addEventListener('click', () => system.restart(selectedId), { signal });
  sync(current);
  return {
    sync, report, cancel,
    get selection() { return { id: selectedId, effect: current[selectedId] }; },
    get count() { return Object.keys(current).length; },
  };
}
