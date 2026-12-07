import { i18n, t } from './i18n/index.js';

const number = (value) => i18n.number(value, { maximumFractionDigits: 2 });

export function bindCameraControls(root, scene, signal, onChange = () => {}) {
  const projection = root.querySelector('#camera-projection');
  const hint = root.querySelector('#camera-projection-hint');
  const fov = root.querySelector('#camera-fov');
  const zoom = root.querySelector('#camera-zoom');
  const fovGroup = root.querySelector('[data-camera-fov]');
  const zoomGroup = root.querySelector('[data-camera-zoom]');
  const fovValue = root.querySelector('output[for="camera-fov"]');
  const zoomValue = root.querySelector('output[for="camera-zoom"]');
  const position = root.querySelector('#camera-position');
  const targets = root.querySelectorAll('[data-camera-target]');
  const space = root.querySelector('#transform-space');
  const spaceStatus = root.querySelector('#transform-space-status');
  const message = root.querySelector('[data-camera-message]');
  const frameSelected = root.querySelector('[data-frame-selected]');
  let messageKey;
  let lastProjection;
  let lastLocale;

  function formatReadouts(state) {
    fovValue.value = `${number(state.fov)}°`;
    zoomValue.value = `${number(state.zoom)}×`;
    position.value = state.position.map((value, index) => `${'XYZ'[index]} ${number(value)}`).join(' · ');
    if (state.projection !== lastProjection || i18n.locale !== lastLocale) {
      lastProjection = state.projection;
      lastLocale = i18n.locale;
      hint.textContent = t(state.projection === 'perspective' ? 'controls.perspectiveHint' : 'controls.orthographicHint');
    }
  }
  i18n.subscribe(() => {
    formatReadouts(scene.getCameraState());
    translateSpace(scene.getTransformSpace());
    if (messageKey) message.textContent = t(messageKey);
  }, signal);

  function sync(state) {
    projection.value = state.projection;
    fovGroup.hidden = state.projection !== 'perspective';
    zoomGroup.hidden = state.projection !== 'orthographic';
    fov.value = String(state.fov);
    zoom.value = String(state.zoom);
    formatReadouts(state);
    targets.forEach((input, index) => {
      if (root.ownerDocument.activeElement !== input) input.value = state.target[index].toFixed(2);
    });
    onChange('camera');
  }

  function syncSpace() {
    const state = scene.getTransformSpace();
    space.value = state.preferred;
    translateSpace(state);
    onChange('transforms');
  }

  function translateSpace({ effective, scaling }) {
    spaceStatus.textContent = t(scaling ? 'controls.spaceScaling' :
      effective === 'world' ? 'controls.spaceWorld' : 'controls.spaceLocal');
  }

  function run(action, unavailable = 'controls.cameraBlocked') {
    const accepted = action() !== false;
    messageKey = accepted ? undefined : unavailable;
    message.hidden = accepted;
    message.textContent = messageKey ? t(messageKey) : '';
    if (!accepted) sync(scene.getCameraState());
  }

  scene.setCameraChangeHandler(sync);
  projection.addEventListener('change', () => run(() => scene.setCameraProjection(projection.value)), { signal });
  fov.addEventListener('input', () => run(() => scene.setCameraFov(Number(fov.value))), { signal });
  zoom.addEventListener('input', () => run(() => scene.setCameraZoom(Number(zoom.value))), { signal });
  targets.forEach((input, index) => {
    input.addEventListener('change', () => {
      run(() => scene.setCameraTarget(input.dataset.cameraTarget, input.valueAsNumber));
      input.value = scene.getCameraState().target[index].toFixed(2);
    }, { signal });
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') input.blur(); }, { signal });
  });
  root.querySelectorAll('[data-camera-view]').forEach((button) => {
    button.addEventListener('click', () => run(() => scene.setCameraPreset(button.dataset.cameraView)), { signal });
  });
  root.querySelectorAll('[data-camera-axis]').forEach((input) => {
    input.addEventListener('change', () => scene.setCoordinateHelper(input.dataset.cameraAxis, input.checked), { signal });
  });
  frameSelected.addEventListener('click', () => run(scene.frameSelected), { signal });
  root.querySelector('[data-frame-all]').addEventListener('click', () => {
    run(scene.frameAll, 'controls.frameBlocked');
  }, { signal });
  root.querySelector('[data-reset-camera]').addEventListener('click', () => run(scene.resetCamera), { signal });
  space.addEventListener('change', () => {
    scene.setTransformSpace(space.value);
    syncSpace();
  }, { signal });
  syncSpace();

  return {
    syncSpace,
    syncSelection(hasSelection) { frameSelected.disabled = !hasSelection; },
    dispose() { scene.setCameraChangeHandler(); },
  };
}
