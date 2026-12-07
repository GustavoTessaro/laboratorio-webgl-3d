import { originalModelAppearance } from './graphics/model-appearance.js';
import { i18n, t } from './i18n/index.js';
import { bindAdvancedModelAppearance } from './model-advanced-appearance-controls.js';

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
  const advanced = root.querySelector('[data-model-advanced]');
  const syncAdvanced = advanced?.ownerDocument && bindAdvancedModelAppearance(advanced, signal, patch => apply({
    material: { kind: 'original', ...selected?.modelAppearance.settings?.material, ...patch },
  }));
  const renderOpacity = () => { output.value = i18n.number(Number(controls.opacity.value), { style: 'percent' }); };
  const renderStatus = () => { if (statusKey) state.textContent = t(statusKey); };

  function sync(entity, isLocked) {
    selected = entity;
    locked = isLocked;
    const controller = entity?.modelAppearance;
    panel.hidden = !controller;
    procedural.hidden = Boolean(controller);
    if (!controller) return;
    const local = scene.canEditModelAppearance(entity.id);
    const compatible = controller.compatible();
    fields.disabled = !local || !compatible || locked || controller.pending;
    reset.disabled = !controller.settings;
    mixed.hidden = !controller.mixed;
    const settings = controller.settings ?? originalModelAppearance;
    syncAdvanced?.(settings.material, controller.firstShader);
    for (const [key, input] of Object.entries(controls)) {
      if (input.type === 'checkbox') input.checked = settings[key];
      else input.value = settings[key];
    }
    statusKey = controller.pending ? 'modelAppearance.loading' : !local ? 'modelAppearance.localOnly' : !compatible ? 'modelAppearance.incompatible'
      : controller.settings ? 'modelAppearance.customized' : 'modelAppearance.original';
    renderOpacity();
    renderStatus();
  }

  async function apply(patch) {
    if (!selected || locked || fields.disabled) return;
    const entity = selected;
    try {
      const result = scene.setModelAppearance(entity.id, patch === null ? null : {
        ...(entity.modelAppearance.settings ?? originalModelAppearance), ...patch,
      });
      if (result instanceof Promise) {
        statusKey = 'modelAppearance.loading';
        fields.disabled = true;
        renderStatus();
        await result;
      }
      if (selected !== entity) return;
      sync(entity, locked);
      onChange();
    } catch (error) {
      if (selected !== entity) return;
      sync(entity, locked);
      statusKey = error?.key ?? 'modelAppearance.incompatible';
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
