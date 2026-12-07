import { i18n, t } from './i18n/index.js';
import { validationMessage } from './i18n/validation.js';

export function bindBaseFields(root, scene, signal, onChange) {
  if (!root?.matches?.('[data-base-fields]')) return { sync() {} };
  const form = root.querySelector('[data-base-inputs]');
  const status = root.querySelector('[data-base-error]');
  const document = root.ownerDocument;
  const fields = [];
  let selected;
  let error;
  for (const group of ['position', 'rotation', 'scale']) {
    for (const axis of ['x', 'y', 'z']) {
      const label = document.createElement('label');
      label.className = 'geometry-field';
      const caption = document.createElement('span');
      const input = document.createElement('input');
      input.type = 'number';
      input.step = group === 'rotation' ? '1' : '0.01';
      input.className = 'geometry-select';
      input.dataset.baseComponent = `${group}.${axis}`;
      const factor = group === 'rotation' ? 180 / Math.PI : 1;
      input.addEventListener('change', () => {
        const value = input.valueAsNumber;
        error = null;
        try {
          if (selected && Number.isFinite(value)) {
            scene.setBaseComponent(selected.id, group, axis, value / factor);
            onChange();
          }
        } catch (failure) { error = failure; }
        render(true);
      }, { signal });
      label.append(caption, input);
      form.append(label);
      fields.push({ group, axis, input, caption, factor });
    }
  }
  function render(force = false) {
    const base = selected && scene.serializeEntity(selected.id);
    for (const { input, group, axis, factor } of fields) {
      if (force || document.activeElement !== input) {
        input.value = base ? String(Number((base[group][axis] * factor).toFixed(4))) : '';
      }
    }
    status.textContent = error ? validationMessage(error) : '';
  }
  function translate() {
    for (const { caption, group, axis } of fields) {
      caption.textContent = `${t(`physics.base.${group}`)} ${axis.toUpperCase()}${group === 'rotation' ? ' (°)' : ''}`;
    }
    if (error) status.textContent = validationMessage(error);
  }
  translate();
  i18n.subscribe(translate, signal);
  return { sync(entity, locked) {
    root.hidden = !scene.canEditModelAppearance();
    form.disabled = !entity || locked;
    const changed = selected !== entity;
    if (changed) error = null;
    selected = entity;
    render(changed);
  } };
}
