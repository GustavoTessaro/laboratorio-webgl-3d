import { i18n, t } from './i18n/index.js';
import { GraphicValidationError, validationMessage } from './i18n/validation.js';
import { bindLocalInput } from './edit-gestures.js';
import { bindShaderControls } from './shader-controls.js';
import {
  MATERIAL_DEFAULTS, MATERIAL_RANGES, TEXTURE_TRANSFORM, textureCatalog, textureUrl,
} from './graphics/object-materials.js';

const fields = [
  ['opacity'], ['side'], ['transparent'], ['roughness', 'standard'], ['metalness', 'standard'],
  ['shininess', 'phong'], ['specular', 'phong'], ['emissive', 'lit'], ['emissiveIntensity', 'lit'],
];
const format = value => i18n.number(Number(value), { maximumFractionDigits: 2 });

export function bindMaterialControls(root, scene, signal, refresh, onPreview = () => {}) {
  const document = root.ownerDocument;
  const kind = root.querySelector('#material-kind');
  const materialFields = root.querySelector('[data-material-fields]');
  const textureFields = root.querySelector('[data-texture-fields]');
  const textureMapping = root.querySelector('[data-texture-mapping]');
  const imageTexturePanel = root.querySelector('[data-image-texture-panel]');
  const shaderStatus = root.querySelector('[data-shader-status]');
  const textureOptions = root.querySelector('[data-texture-options]');
  const textureStatus = root.querySelector('[data-texture-status]');
  const reset = root.querySelector('[data-reset-texture]');
  const hint = document.createElement('p');
  hint.className = 'geometry-description';
  const opacityHint = document.createElement('p');
  opacityHint.className = 'geometry-description';
  opacityHint.textContent = t('appearance.opacityHint');
  materialFields.append(hint, opacityHint);
  let selected;
  let statusKey;
  let statusError;
  const controls = [];
  const translations = [];
  function bindText(node, key, attribute = 'textContent') {
    node[attribute] = t(key);
    translations.push({ node, key, attribute });
  }

  function report(message = '', key, error) {
    statusKey = key;
    statusError = error;
    shaderStatus.textContent = message;
    shaderStatus.hidden = !message;
  }
  function update(entity, changes, preview = false) {
    try {
      scene.setMaterialSettings(entity, { ...entity.materialSettings, ...changes }, preview);
      showShaderStatus(entity);
    } catch (error) {
      scene.setMaterialSettings(entity, entity.materialSettings, true);
      if (error instanceof GraphicValidationError) report(validationMessage(error), undefined, error);
      else {
        const key = error?.code === 'shaderWaveBounds' ? 'shader.waveBounds' : 'errors.validation';
        report(t(key), key);
      }
    }
    if (preview) onPreview();
    else refresh();
  }
  const shaderControls = bindShaderControls(root, scene, signal, update, report, onPreview);

  function addField(group, [key, context]) {
    const label = document.createElement('label');
    const title = document.createElement('span');
    bindText(title, `appearance.${key}`);
    const limits = MATERIAL_RANGES[key];
    const input = document.createElement(key === 'side' ? 'select' : 'input');
    input.dataset.materialProperty = key;
    const output = document.createElement('output');
    let gesture;
    if (key === 'side') {
      input.className = 'geometry-select';
      for (const value of ['front', 'back', 'double']) {
        const option = document.createElement('option');
        option.value = value;
        bindText(option, `appearance.side.${value}`);
        input.append(option);
      }
      label.className = 'geometry-field material-field';
      label.append(title, input);
    } else if (key === 'transparent') {
      input.type = 'checkbox';
      label.className = 'custom-color-control';
      bindText(label, 'appearance.opacityHint', 'title');
      label.append(title, input);
    } else {
      const line = document.createElement('span');
      line.className = 'range-label';
      input.type = limits ? 'range' : 'color';
      label.className = limits ? 'range-control' : 'custom-color-control';
      if (limits) {
        [input.min, input.max, input.step] = limits.map(String);
        line.append(title, output);
        label.append(line, input);
      } else label.append(title, input);

      const parse = limits ? Number : (value) => value;
      gesture = bindLocalInput(input, {
        signal,
        getEntity: scene.getSelectedEntity,
        preview(value, entity) {
          if (limits) output.value = format(Number(value));
          scene.setMaterialSettings(entity, { ...entity.materialSettings, [key]: parse(value) }, true);
          onPreview();
        },
        restore(entity, willCommit) {
          if (!willCommit) {
            scene.setMaterialSettings(entity, entity.materialSettings, true);
            showValue(entity.materialSettings);
            onPreview();
          }
        },
        commit(value, entity) { update(entity, { [key]: parse(value) }); },
      });
    }
    function showValue(settings) {
      if (key === 'transparent') input.checked = settings[key];
      else input.value = String(settings[key]);
      if (limits) output.value = format(settings[key]);
    }
    if (!gesture) input.addEventListener('change', () => {
      if (selected) update(selected, { [key]: key === 'transparent' ? input.checked : input.value });
    }, { signal });
    controls.push({ label, input, context, gesture, showValue, limits, output });
    group.append(label);
  }

  fields.forEach((field) => addField(materialFields, field));
  Object.keys(TEXTURE_TRANSFORM).forEach(key => addField(textureFields, [key, 'texture']));
  const textureButtons = [null, ...Object.keys(textureCatalog)].map((id) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'texture-option';
    button.dataset.textureId = id ?? '';
    if (id) {
      const image = document.createElement('img');
      image.src = textureUrl(id);
      image.alt = '';
      image.loading = 'lazy';
      button.append(image);
    }
    const name = document.createElement('span');
    bindText(name, `appearance.texture.${id ?? 'none'}`);
    button.append(name);
    button.addEventListener('click', () => {
      if (selected) update(selected, { textureId: id });
    }, { signal });
    return { id, button };
  });
  textureOptions.replaceChildren(...textureButtons.map(({ button }) => button));
  kind.addEventListener('change', () => {
    if (selected) update(selected, { kind: kind.value,
      shader: kind.value === 'shader' ? selected.materialSettings.shader ?? { id: 'gradient' }
        : selected.materialSettings.shader });
  }, { signal });
  reset.addEventListener('click', () => {
    if (selected) update(selected, TEXTURE_TRANSFORM);
  }, { signal });

  function cancel(id) {
    shaderControls.cancel(id);
    for (const { gesture } of controls) {
      if (gesture?.entity && (id === undefined || gesture.entity.id === id)) gesture.cancel();
    }
  }

  function showTextureStatus() {
    const failed = selected?.mesh.userData?.textureStatus === 'error';
    textureStatus.hidden = !failed;
    textureStatus.textContent = failed ? t('appearance.textureFailed') : '';
  }
  function showShaderStatus(entity = selected) {
    report(entity?.mesh.userData?.shaderFallback ? t('appearance.shaderFallback') : '');
  }
  const onShaderStatus = () => showShaderStatus();
  signal.addEventListener('abort', () => {
    selected?.mesh.removeEventListener?.('texture-status', showTextureStatus);
    selected?.mesh.removeEventListener?.('shader-status', onShaderStatus);
  }, { once: true });

  i18n.subscribe(() => {
    for (const { node, key, attribute } of translations) node[attribute] = t(key);
    opacityHint.textContent = t('appearance.opacityHint');
    hint.textContent = t(`appearance.lesson.${selected?.materialSettings.kind ?? MATERIAL_DEFAULTS.kind}`);
    for (const { limits, output, input } of controls) if (limits) output.value = format(input.value);
    showTextureStatus();
    if (statusError) report(validationMessage(statusError), undefined, statusError);
    else if (statusKey) report(t(statusKey), statusKey);
    else if (selected?.mesh.userData?.shaderFallback) showShaderStatus();
  }, signal);

  return {
    cancel,
    sync(entity, locked) {
      if (entity !== selected || locked) cancel();
      if (entity !== selected) {
        selected?.mesh.removeEventListener?.('texture-status', showTextureStatus);
        entity?.mesh.addEventListener?.('texture-status', showTextureStatus);
        selected?.mesh.removeEventListener?.('shader-status', onShaderStatus);
        entity?.mesh.addEventListener?.('shader-status', onShaderStatus);
        showShaderStatus(entity);
      }
      selected = entity;
      const settings = entity?.materialSettings ?? MATERIAL_DEFAULTS;
      const disabled = !entity || locked;
      kind.value = settings.kind;
      kind.disabled = reset.disabled = disabled;
      hint.textContent = t(`appearance.lesson.${settings.kind}`);
      imageTexturePanel.hidden = settings.kind === 'shader';
      textureMapping.hidden = !settings.textureId || settings.kind === 'shader';
      shaderControls.sync(entity, settings, disabled);
      for (const { id, button } of textureButtons) {
        button.disabled = disabled;
        button.setAttribute('aria-pressed', String(settings.textureId === id));
      }
      for (const { label, input, context, gesture, showValue } of controls) {
        label.hidden = context === 'lit' ? !['standard', 'phong'].includes(settings.kind)
          : context === 'texture' ? textureMapping.hidden : Boolean(context && context !== settings.kind);
        input.disabled = disabled || label.hidden;
        if (label.hidden) gesture?.cancel();
        if (!gesture?.entity) showValue(settings);
      }
      showTextureStatus();
    },
  };
}
