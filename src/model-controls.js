import { GraphicValidationError, validationMessage } from './i18n/validation.js';
import { i18n, t } from './i18n/index.js';
import { MAX_ENTITIES } from './graphics/entity-capacity.js';
import { loadModelAsset } from './graphics/model-assets.js';
import { modelCatalog, modelLimits, PRIVATE_MODEL } from './graphics/model-settings.js';

const format = value => i18n.number(value, { maximumFractionDigits: 2 });

export function bindModelControls(root, { scene, library, allowsPrivate, onExampleChange = () => {} }, signal) {
  const file = root.querySelector('[data-model-file]');
  const select = root.querySelector('[data-model-example]');
  const load = root.querySelector('[data-model-load]');
  const cancelButton = root.querySelector('[data-model-cancel]');
  const restore = root.querySelector('[data-model-restore]');
  const status = root.querySelector('[data-model-status]');
  const info = root.querySelector('[data-model-info]');
  let pending;
  let parked = 0;
  let selected;
  let statusKey;
  let statusValues;
  let statusModelId;
  let validationError;
  const options = [];
  function show(key, values, modelId) {
    validationError = undefined;
    statusKey = key;
    statusValues = values;
    statusModelId = modelId;
    renderStatus();
  }
  function renderStatus() {
    const values = statusModelId ? { name: t(`models.${statusModelId}`) } : statusValues;
    status.textContent = validationError ? validationMessage(validationError) : statusKey ? t(statusKey, values) : '';
  }

  for (const id of Object.keys(modelCatalog)) {
    const option = root.ownerDocument.createElement('option');
    option.value = id;
    option.textContent = t(`models.${id}`);
    options.push(option);
    select.append(option);
  }

  function sync() {
    const local = allowsPrivate();
    const full = scene.capacityUsed() >= MAX_ENTITIES;
    file.disabled = Boolean(pending || !local || full);
    load.disabled = Boolean(pending || full);
    restore.disabled = full;
    cancelButton.hidden = !pending;
    restore.hidden = !local || !parked;
    const item = selected?.model;
    const example = modelCatalog[select.value];
    const details = item?.info ?? example;
    if (!details) return;
    info.textContent = [
      item?.name ?? t(`models.${select.value}`),
      `${format(details.bytes / 1024)} KiB`,
      t('models.stats', Object.fromEntries(['meshes', 'vertices', 'triangles', 'materials', 'textures'].map(key => [key, format(details[key])]))),
      t('models.static'),
      selected?.privateModel ? t('education.models.private') : 'Laboratório WebGL 3D · CC0 1.0',
    ].join(' · ');
  }

  function cancel(key) {
    if (!pending) return;
    pending.abort();
    pending = undefined;
    show(key);
    sync();
  }

  async function run(action, modelId) {
    cancel();
    const controller = new AbortController();
    pending = controller;
    show('models.loading');
    sync();
    try {
      const result = await action(controller.signal);
      controller.signal.throwIfAborted();
      show('models.added', { name: result.name }, modelId);
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof GraphicValidationError) {
          validationError = error;
          renderStatus();
        } else show('models.loadFailed');
      }
    } finally {
      if (pending === controller) {
        pending = undefined;
        sync();
      }
    }
  }

  file.addEventListener('change', () => {
    const input = file.files?.[0];
    file.value = '';
    if (!input || !allowsPrivate()) return;
    if (input.size > modelLimits.fileBytes) { show('models.fileLimit', { size: modelLimits.fileBytes / 1048576 }); return; }
    void run(async (loadSignal) => {
      const name = input.name.replace(/\.(gltf|glb)$/i, '').trim().slice(0, 64) || 'Modelo particular';
      const asset = await loadModelAsset(await input.arrayBuffer(), name, loadSignal);
      try {
        loadSignal.throwIfAborted();
        if (!allowsPrivate()) throw new GraphicValidationError('validation.privateModel', 'Arquivos particulares estão disponíveis somente no modo local.');
        return scene.createEntity(PRIVATE_MODEL, { modelAsset: asset });
      } finally {
        asset.release();
      }
    });
  }, { signal });
  select.addEventListener('change', () => { selected = null; sync(); onExampleChange(); }, { signal });
  load.addEventListener('click', () => {
    const type = select.value;
    void run(async (loadSignal) => {
      await library.load(type);
      loadSignal.throwIfAborted();
      return scene.createEntity(type);
    }, type);
  }, { signal });
  cancelButton.addEventListener('click', () => cancel('models.cancel'), { signal });
  restore.addEventListener('click', () => {
    parked = scene.setPrivateModelsVisible(true);
    show(parked ? 'models.parked' : 'models.restored', { count: format(parked) });
    sync();
  }, { signal });
  signal.addEventListener('abort', () => cancel(), { once: true });
  i18n.subscribe(() => {
    for (const option of options) option.textContent = t(`models.${option.value}`);
    renderStatus();
    sync();
  }, signal);
  sync();
  return {
    get exampleId() { return select.value; },
    cancel,
    sync(entity = selected) { selected = entity; sync(); },
    setParked(count) {
      parked = count;
      if (count) show('models.parked', { count: format(count) });
      sync();
    },
  };
}
