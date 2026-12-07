import { DEFAULT_PHYSICS, GRAVITY_PRESETS } from './graphics/gravity.js';
import { i18n, t } from './i18n/index.js';
import { validationMessage } from './i18n/validation.js';

export function gravityPreset(gravity) {
  return Object.keys(GRAVITY_PRESETS).find(key => GRAVITY_PRESETS[key] === gravity) ?? 'custom';
}

export function physicsPresentation(settings, state, available = true, wave = false) {
  const status = !available ? 'local' : wave ? 'wave' : settings.enabled ? state?.status ?? 'ready' : 'disabled';
  return {
    key: `physics.${status}`,
    play: status === 'ready' || status === 'paused',
    pause: status === 'running' || status === 'resting',
    reset: ['running', 'paused', 'resting', 'limited'].includes(status),
    resume: status === 'paused',
  };
}

export function bindPhysicsControls(root, scene, signal, onChange) {
  if (!root?.matches?.('[data-control-section=physics]')) return { sync() {} };
  const document = root.ownerDocument;
  const fields = root.querySelector('[data-physics-fields]');
  const enabled = root.querySelector('[data-physics-enabled]');
  const floor = root.querySelector('[data-physics-floor]');
  const preset = root.querySelector('[data-physics-preset]');
  const status = root.querySelector('[data-physics-status]');
  const notice = root.querySelector('[data-physics-error]');
  const remove = root.querySelector('[data-physics-remove]');
  const [play, pause, reset] = ['play', 'pause', 'reset'].map(key => root.querySelector(`[data-physics-command=${key}]`));
  const labels = [];
  let entity;
  let locked;
  let lastStatus;
  let error;
  for (const [key, value] of Object.entries({ custom: null, ...GRAVITY_PRESETS })) {
    const option = document.createElement('option');
    option.value = key;
    labels.push(() => { option.textContent = value === null ? t('physics.custom') :
      `${t(`physics.${key}`)} · ${i18n.number(value)} m/s²`; });
    preset.append(option);
  }

  function edit(patch) {
    if (!entity || locked || !scene.canEditModelAppearance(entity.id)) return;
    error = null;
    try {
      const replaceTrajectory = Boolean(patch?.enabled && entity.trajectory?.enabled);
      if (!replaceTrajectory || document.defaultView.confirm(t('physics.replaceTrajectory'))) {
        scene.setPhysics(entity.id, patch === null ? null : { ...entity.physics, ...patch }, { replaceTrajectory });
        onChange();
      }
    } catch (failure) { error = failure; }
    updateFields();
    updateStatus();
  }

  const numbers = Object.entries({ gravity: 30, restitution: 1 }).map(([key, max]) => {
    const label = document.createElement('label');
    label.className = 'range-control';
    const caption = document.createElement('span');
    caption.className = 'range-label';
    const title = document.createElement('span');
    const value = document.createElement('output');
    const range = document.createElement('input');
    const number = document.createElement('input');
    caption.append(title, value);
    label.append(caption, range);
    number.className = 'geometry-select';
    range.type = 'range';
    number.type = 'number';
    for (const input of [range, number]) {
      input.min = 0;
      input.max = max;
      input.step = 0.01;
      input.dataset.physicsValue = key;
      input.addEventListener('change', () => {
        if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber >= 0 && input.valueAsNumber <= max) {
          edit({ [key]: input.valueAsNumber });
        } else {
          error = { key: 'physics.invalid' };
          updateFields();
          updateStatus();
        }
      }, { signal });
    }
    const renderValue = input => {
      value.textContent = i18n.number(Number(input)) + (key === 'gravity' ? ' m/s²' : '');
    };
    range.addEventListener('input', () => renderValue(range.value), { signal });
    labels.push(() => {
      title.textContent = t(`physics.${key}`);
      number.setAttribute('aria-label', title.textContent);
      renderValue(range.value);
    });
    root.querySelector('[data-physics-numbers]').append(label, number);
    return { key, range, number, renderValue };
  });

  function updateFields() {
    const settings = entity?.physics ?? DEFAULT_PHYSICS;
    enabled.checked = settings.enabled;
    floor.checked = settings.floor;
    preset.value = gravityPreset(settings.gravity);
    for (const { key, range, number, renderValue } of numbers) {
      range.value = number.value = String(settings[key]);
      renderValue(settings[key]);
    }
  }

  function updateStatus() {
    const settings = entity?.physics ?? DEFAULT_PHYSICS;
    const available = scene.canEditModelAppearance(entity?.id);
    const wave = entity?.materialSettings?.kind === 'shader' && entity.materialSettings.shader?.id === 'wave';
    const disabled = !entity || !available || locked || Boolean(entity.editingTransform);
    const view = physicsPresentation(settings, entity?.physicsState, available, wave);
    const key = entity ? view.key : 'physics.noSelection';
    if (key !== lastStatus) {
      lastStatus = key;
      status.textContent = t(key);
      play.firstElementChild.hidden = view.resume;
      play.lastElementChild.hidden = !view.resume;
    }
    if (fields.disabled !== disabled) fields.disabled = disabled;
    for (const [element, value] of [[enabled, wave], [play, !view.play], [pause, !view.pause],
      [reset, !view.reset], [remove, settings === DEFAULT_PHYSICS]]) {
      if (element.disabled !== value) element.disabled = value;
    }
    const message = error ? error instanceof Error ? validationMessage(error) : t(error.key) : '';
    if (notice.textContent !== message) notice.textContent = message;
  }

  enabled.addEventListener('change', () => edit({ enabled: enabled.checked }), { signal });
  floor.addEventListener('change', () => edit({ floor: floor.checked }), { signal });
  preset.addEventListener('change', () => {
    if (Object.hasOwn(GRAVITY_PRESETS, preset.value)) edit({ gravity: GRAVITY_PRESETS[preset.value] });
    else numbers[0].number.focus();
  }, { signal });
  remove.addEventListener('click', () => edit(null), { signal });
  for (const button of [play, pause, reset]) button.addEventListener('click', () => {
    if (!entity) return;
    scene.physicsCommand(entity.id, button.dataset.physicsCommand);
    updateStatus();
  }, { signal });
  function translate() {
    lastStatus = undefined;
    for (const label of labels) label();
    updateStatus();
  }
  i18n.subscribe(translate, signal);
  scene.setPhysicsObserver?.(() => {
    if (root.open && !root.closest('[hidden]')) updateStatus();
  });
  translate();
  return {
    sync(next, nextLocked) {
      if (entity !== next) error = null;
      entity = next;
      locked = nextLocked;
      updateFields();
      updateStatus();
    },
  };
}
