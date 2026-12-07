import { validationMessage } from './i18n/validation.js';
import { bindLocalInput } from './edit-gestures.js';
import { geometries } from './graphics/geometries.js';
import { createModelingControls } from './modeling-controls.js';
import { i18n, t } from './i18n/index.js';

function geometryHint(type) {
  switch (type) {
    case 'lathe': return t('interface.latheHint');
    case 'extrude': return t('interface.extrusionHint');
    case 'pyramid': return t('interface.pyramidHint');
    case 'plane': return t('interface.planeHint');
    case 'capsule': return t('interface.capsuleHint');
    case 'torusKnot': return t('interface.knotHint');
    default: return t('interface.meshDetail');
  }
}

const formatParameter = value => i18n.number(Number(value), { maximumFractionDigits: 2 });

export function bindGeometryControls(root, scene, signal, {
  canDragPoints = () => true, beginPointEdit = () => null, onChange = () => {}, onAdvancedAdded = () => {},
} = {}) {
  const document = root.ownerDocument;
  const add = root.querySelector('#add-object-shape');
  const shape = root.querySelector('#object-shape');
  const fields = root.querySelector('[data-geometry-fields]');
  const reset = root.querySelector('[data-reset-geometry]');
  const message = root.querySelector('[data-geometry-message]');
  let fieldLifetime = new AbortController();
  let renderedEntity;
  let renderedType;
  let geometryDescription;
  let showingModel = false;
  let controls = [];
  let modelingControls;

  const conventional = document.createElement('optgroup');
  const advanced = document.createElement('optgroup');
  const options = [];
  function makeOption(type) {
    const option = document.createElement('option');
    option.value = type;
    options.push(option);
    return option;
  }
  shape.replaceChildren();
  for (const [type, { modeling }] of Object.entries(geometries)) {
    shape.append(makeOption(type));
    (modeling ? advanced : conventional).append(makeOption(type));
  }
  add.replaceChildren(conventional, advanced);
  function translate() {
    if (renderedType && geometryDescription) geometryDescription.textContent = geometryHint(renderedType);
    if (showingModel) report(t('interface.modelGeometry'));
    conventional.label = t('geometry.conventional');
    advanced.label = t('geometry.advanced');
    for (const option of options) {
      option.textContent = t(`geometry.${option.value}`);
    }
    for (const { key, title, input, output } of controls) {
      title.textContent = t(`geometry.field.${key}`);
      input.setAttribute('aria-label', title.textContent);
      if (output) output.value = formatParameter(input.value);
    }
  }
  translate();
  i18n.subscribe(translate, signal);

  let validationError;
  function report(text = '', error) {
    validationError = error;
    message.textContent = error ? validationMessage(error) : text;
    message.hidden = !message.textContent;
  }
  i18n.subscribe(() => {
    if (validationError) report('', validationError);
  }, signal);

  function attempt(action) {
    try {
      action();
      report();
    } catch (error) {
      report('', error);
    }
  }

  function cancel(entityId) {
    modelingControls?.cancel(entityId);
    for (const { gesture } of controls) {
      if (entityId === undefined || gesture?.entity?.id === entityId) gesture?.cancel();
    }
  }

  function sync(entity, locked) {
    const imported = Boolean(entity?.model);
    showingModel = imported;
    if (imported) entity = null;
    const disabled = !entity || locked;
    shape.disabled = reset.disabled = disabled;
    shape.value = entity?.type ?? '';
    if (renderedEntity !== entity || renderedType !== entity?.type) {
      cancel();
      fieldLifetime.abort();
      fieldLifetime = new AbortController();
      renderedEntity = entity;
      renderedType = entity?.type;
      controls = [];
      modelingControls = null;
      fields.replaceChildren();
      report();
      if (entity) renderFields(entity);
    }
    if (imported) report(t('interface.modelGeometry'));
    modelingControls?.sync(disabled);
    for (const { key, input, output, gesture, label } of controls) {
      input.disabled = disabled;
      if (disabled) gesture?.cancel();
      const p = entity.geometrySpec.parameters;
      label.hidden = (key === 'curveSegments' && !p.rounded) ||
        (['bevelThickness', 'bevelSize', 'bevelSegments'].includes(key) && !p.bevelEnabled);
      if (!gesture?.entity) {
        if (input.type === 'checkbox') input.checked = Boolean(p[key]);
        else {
          input.value = String(p[key]);
          output.value = formatParameter(input.value);
        }
      }
    }
  }

  function edit(target, parameters, preview, fromDrag = false) {
    if (!fromDrag) modelingControls?.cancelDrag();
    try {
      if (scene.setGeometry(target, target.type, parameters, preview, fromDrag) === false && target.editingTransform)
        return false;
      report();
      return true;
    } catch (error) {
      if (!fromDrag) scene.cancelGeometryPreview(target);
      report('', error);
      return false;
    } finally {
      onChange();
    }
  }

  function cancelPreview(entity) {
    scene.cancelGeometryPreview(entity);
    onChange();
  }

  function renderFields(entity) {
    const hint = document.createElement('p');
    hint.className = 'geometry-description';
    hint.textContent = geometryHint(entity.type);
    geometryDescription = hint;
    fields.append(hint);
    const { parameters, modeling } = geometries[entity.type];
    if (modeling) modelingControls = createModelingControls(fields, entity, modeling, {
      edit, cancelPreview, getEntity: scene.getSelectedEntity, signal: fieldLifetime.signal,
      canDragPoints, clearMessage: report,
      beginPointEdit,
      serialize: () => scene.serializeEntity(entity.id),
    });
    for (const [key, [, min, max, step]] of Object.entries(parameters)) {
      const label = document.createElement('label');
      label.className = 'range-control';
      const row = document.createElement('span');
      row.className = 'range-label';
      const title = document.createElement('span');
      title.textContent = t(`geometry.field.${key}`);
      const input = document.createElement('input');
      const toggle = key === 'rounded' || key === 'bevelEnabled';
      input.type = toggle ? 'checkbox' : 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.dataset.geometryParameter = key;
      input.setAttribute('aria-label', title.textContent);
      const output = document.createElement('output');
      row.append(title);
      if (!toggle) row.append(output);
      label.append(row, input);
      fields.append(label);

      function apply(target, value, preview) {
        edit(target, { ...target.geometrySpec.overrides, [key]: Number(value) }, preview);
        modelingControls?.sync();
      }
      if (toggle) {
        input.addEventListener('change', () => {
          const target = scene.getSelectedEntity();
          if (!target) return;
          apply(target, input.checked, false);
          input.checked = Boolean(target.geometrySpec.parameters[key]);
        }, { signal: fieldLifetime.signal });
        controls.push({ key, title, input, label });
        continue;
      }
      const gesture = bindLocalInput(input, {
        signal: fieldLifetime.signal,
        getEntity: scene.getSelectedEntity,
        preview(value, target) {
          output.value = formatParameter(value);
          apply(target, value, true);
        },
        restore(target, willCommit) {
          if (!willCommit) {
            cancelPreview(target);
            input.value = String(target.geometrySpec.parameters[key]);
            output.value = formatParameter(input.value);
            report();
            modelingControls?.sync();
          }
        },
        commit(value, target) {
          apply(target, value, false);
          cancelPreview(target);
          input.value = String(target.geometrySpec.parameters[key]);
          output.value = formatParameter(input.value);
        },
      });
      controls.push({ key, title, input, output, gesture, label });
    }
  }

  root.querySelector('[data-add-object]').addEventListener('click', () => {
    try {
      const entity = scene.createEntity(add.value);
      if (entity.geometrySpec.model) onAdvancedAdded();
    }
    catch (error) {
      const status = root.querySelector('#object-action-message');
      status.textContent = validationMessage(error);
      status.hidden = false;
    }
  }, { signal });
  shape.addEventListener('change', () => {
    cancel();
    attempt(() => scene.selectObject(shape.value));
    shape.value = scene.getSelectedEntity()?.type ?? '';
  }, { signal });
  reset.addEventListener('click', () => {
    cancel();
    const entity = scene.getSelectedEntity();
    if (entity) attempt(() => scene.setGeometry(entity, entity.type, null));
  }, { signal });

  return {
    sync,
    cancel,
    dispose() {
      cancel();
      fieldLifetime.abort();
    },
  };
}
