import { originalModelAppearance } from './graphics/model-appearance.js';
import { i18n, t } from './i18n/index.js';

export function bindModelAppearanceControls(root, scene, signal, onChange) {
  const panel = root.querySelector('[data-model-appearance]');
  const procedural = root.querySelector('[data-procedural-appearance]');
  const state = root.querySelector('[data-model-appearance-state]');
  const mixed = root.querySelector('[data-model-appearance-mixed]');
  const fields = root.querySelector('[data-model-appearance-fields]');
  const output = root.querySelector('[data-model-opacity-value]');
  const reset = root.querySelector('[data-model-appearance-reset]');
  const controls = Object.fromEntries(Object.keys(originalModelAppearance).map(key => [key, root.querySelector(`[data-model-${key}]`)]));
  let selected;
  let statusKey;
  let locked;
  const renderOpacity = () => { output.value = i18n.number(Number(controls.opacity.value), { style: 'percent' }); };
  const renderStatus = () => { if (statusKey) state.textContent = t(statusKey); };

  function sync(entity, isLocked) {
    selected = entity;
    locked = isLocked;
    const controller = entity?.modelAppearance;
    panel.hidden = !controller;
    procedural.hidden = Boolean(controller);
    if (!controller) return;
    const local = scene.canEditModelAppearance();
    const compatible = controller.compatible();
    fields.disabled = !local || !compatible || locked;
    reset.disabled = !controller.settings;
    mixed.hidden = !controller.mixed;
    const settings = controller.settings ?? originalModelAppearance;
    for (const [key, input] of Object.entries(controls)) {
      if (input.type === 'checkbox') input.checked = settings[key];
      else input.value = settings[key];
    }
    statusKey = !local ? 'modelAppearance.localOnly' : !compatible ? 'modelAppearance.incompatible'
      : controller.settings ? 'modelAppearance.customized' : 'modelAppearance.original';
    renderOpacity();
    renderStatus();
  }

  function apply(patch) {
    if (!selected || locked || fields.disabled) return;
    const entity = selected;
    try {
      scene.setModelAppearance(entity.id, patch === null ? null : {
        ...(entity.modelAppearance.settings ?? originalModelAppearance), ...patch,
      });
      sync(entity, locked);
      onChange();
    } catch {
      sync(entity, locked);
      statusKey = 'modelAppearance.incompatible';
      renderStatus();
    }
  }

  controls.opacity.addEventListener('input', renderOpacity, { signal });
  for (const [key, input] of Object.entries(controls)) input.addEventListener('change', () => {
    apply({ [key]: key === 'opacity' ? Number(input.value) : input.type === 'checkbox' ? input.checked : input.value });
  }, { signal });
  reset.addEventListener('click', () => apply(null), { signal });
  i18n.subscribe(() => {
    if (!panel.hidden) { renderOpacity(); renderStatus(); }
  }, signal);
  return { sync };
}
