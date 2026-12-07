import { GraphicValidationError, validationMessage } from './i18n/validation.js';
import { bindSceneObjectList } from './scene-object-list.js';
import { MAX_ENTITIES } from './graphics/entity-capacity.js';
import { bindLocalInput } from './edit-gestures.js';
import { bindGeometryControls } from './geometry-controls.js';
import { bindMaterialControls } from './material-controls.js';
import { bindModelAppearanceControls } from './model-appearance-controls.js';
import { bindCameraControls } from './camera-controls.js';
import { bindTrajectoryControls } from './trajectory-controls.js';
import { bindPhysicsControls } from './physics-controls.js';
import { bindBaseFields } from './base-transform-fields.js';
import { bindEducationHelp } from './education/help-panel.js';
import { createEducationContext } from './education/control-context.js';
import { bindControlNavigation } from './control-navigation.js';
import { i18n, t } from './i18n/index.js';

export function createControlsPanel(root, sceneControls, {
  getLock, isLocked, onDelete, canDragPoints, beginPointEdit, getConfirmedEntity, readRoomContext,
  onCategoryLeaving, onCategoryChange,
}) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const dialog = root.ownerDocument.querySelector?.('#education-help');
  const navigation = bindControlNavigation(root, {
    signal,
    beforeChange(category) {
      cancelLocalInputs();
      onCategoryLeaving?.(category);
    },
    onChange: onCategoryChange,
  });
  const selectedName = root.querySelector('[data-control-selection]');
  let colorDraft;
  const help = dialog && bindEducationHelp(dialog, root, {
    signal,
    focusFallback: navigation.focus,
    readContext: createEducationContext(sceneControls, {
      getConfirmedEntity, readRoomContext, getColorDraft: (entity) => entity && colorGesture.entity === entity ? colorDraft : undefined,
    }),
  });
  const refreshEducation = (...ids) => help?.refresh(...ids);
  const refreshAppearanceEducation = () => refreshEducation('materials', 'textures', 'shaders');
  const geometryControls = bindGeometryControls(root, sceneControls, signal, {
    canDragPoints, beginPointEdit, onChange: () => refreshEducation('geometry', 'inspection'),
    onAdvancedAdded: () => navigation.show('object', 'geometry'),
  });
  const materialControls = bindMaterialControls(root, sceneControls, signal, syncSelectedEntity, refreshAppearanceEducation);
  const modelAppearanceControls = bindModelAppearanceControls(root, sceneControls, signal,
    () => refreshEducation('materials', 'models', 'textures', 'shaders', 'inspection'));
  const cameraControls = bindCameraControls(root, sceneControls, signal, refreshEducation);
  const trajectoryControls = bindTrajectoryControls(root.querySelector('[data-trajectory-controls]'), sceneControls,
    signal, { canDragPoints, beginPointEdit, onChange: () => refreshEducation('trajectories'),
      onPhysicsTransition: () => syncSelectedEntity() });
  const physicsControls = bindPhysicsControls(root.querySelector('[data-control-section=physics]'), sceneControls, signal,
    syncSelectedEntity);
  const baseFields = bindBaseFields(root.querySelector('[data-base-fields]'), sceneControls, signal, syncSelectedEntity);
  const objects = bindSceneObjectList(root.querySelector('#scene-object-list'), {
    onSelect: sceneControls.selectEntity,
    focusFallback: () => root.querySelector('#scene-objects-title').focus(),
  }, signal);
  const duplicateObjectButton = root.querySelector('[data-duplicate-object]');
  const deleteObjectButton = root.querySelector('[data-delete-object]');
  const copyPropertiesButton = root.querySelector('[data-copy-properties]');
  const applyPropertiesButton = root.querySelector('[data-apply-properties]');
  const addObjectButton = root.querySelector('[data-add-object]');
  const entityCapacity = root.querySelector('[data-entity-capacity]');
  const entityCapacityMessage = root.querySelector('[data-entity-capacity-message]');
  const atCapacity = () => sceneControls.capacityUsed() >= MAX_ENTITIES;
  const objectActionMessage = root.querySelector('#object-action-message');
  const transformModeButtons = root.querySelectorAll('[data-transform-mode]');
  const colorButtons = root.querySelectorAll('[data-object-color]');
  const materialButtons = root.querySelectorAll('[data-material-mode]');
  const customColorInput = root.querySelector('#custom-object-color');
  const resetAppearanceButton = root.querySelector('[data-reset-appearance]');
  const rotationToggleButton = root.querySelector('[data-toggle-rotation]');
  const rotationStatus = root.querySelector('[data-animation-status]');
  const rotationSpeedInput = root.querySelector('#rotation-speed');
  const rotationSpeedOutput = root.querySelector('#rotation-speed-value');
  const rotationAxisButtons = root.querySelectorAll('[data-rotation-axis]');
  const resetOrientationButton = root.querySelector('[data-reset-orientation]');
  let objectActionPresentation;
  let rotationError;

  root.ownerDocument.addEventListener('trajectory-out-of-bounds', () => {
    trajectoryControls.report('', new GraphicValidationError('validation.sceneBounds', 'Transformação fora dos limites.'));
    reportObjectAction(() => t('validation.sceneBounds'));
  }, { signal });

  function updateColorSelection(color) {
    const normalizedColor = color.toLowerCase();
    colorButtons.forEach((button) => {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.objectColor.toLowerCase() === normalizedColor),
      );
    });
    customColorInput.value = normalizedColor;
  }

  function updateObjectListSelection() {
    objects.select(sceneControls.getSelectedEntity()?.id);
  }

  function syncPointEditors(entity = sceneControls.getSelectedEntity(), locked = Boolean(entity && isLocked(entity.id))) {
    geometryControls.sync(entity, locked);
    trajectoryControls.sync(entity, locked);
    refreshEducation('geometry', 'inspection');
  }

  function syncSelectedEntity() {
    rotationError = undefined;
    const entity = sceneControls.getSelectedEntity();
    renderSelectionName(entity);
    const hasSelection = Boolean(entity);
    cameraControls.syncSelection(hasSelection);
    const lockedByAnotherParticipant = Boolean(entity && isLocked(entity.id));
    for (const input of localInputs) {
      if (input.entity && (input.entity !== entity || lockedByAnotherParticipant)) input.cancel();
    }
    sceneControls.setSelectedEntityEditable(!lockedByAnotherParticipant);
    syncPointEditors(entity, lockedByAnotherParticipant);
    materialControls.sync(entity?.model ? null : entity, lockedByAnotherParticipant);
    physicsControls.sync(entity, lockedByAnotherParticipant);
    baseFields.sync(entity, lockedByAnotherParticipant);
    refreshEducation('transforms', 'materials', 'textures', 'shaders', 'animation', 'models', 'physics');
    modelAppearanceControls.sync(entity, lockedByAnotherParticipant);
    const selectionDependentControls = [
      ...colorButtons,
      customColorInput,
      ...materialButtons,
      resetAppearanceButton,
      rotationToggleButton,
      rotationSpeedInput,
      ...rotationAxisButtons,
      resetOrientationButton,
    ];
    selectionDependentControls.forEach((control) => {
      control.disabled = !hasSelection || lockedByAnotherParticipant;
    });
    if (entity?.model) {
      for (const control of [...colorButtons, customColorInput, ...materialButtons, resetAppearanceButton]) control.disabled = true;
    }
    duplicateObjectButton.disabled = !hasSelection || lockedByAnotherParticipant || atCapacity();
    deleteObjectButton.disabled = !hasSelection || lockedByAnotherParticipant;
    copyPropertiesButton.disabled = !hasSelection || lockedByAnotherParticipant ||
      Boolean(entity?.model && (!sceneControls.canEditModelAppearance(entity.id) || !entity.modelAppearance.compatible()));
    applyPropertiesButton.disabled = !hasSelection ||
      lockedByAnotherParticipant ||
      !sceneControls.canApplyCopiedProperties(entity?.id);
    transformModeButtons.forEach((button) => {
      button.disabled = lockedByAnotherParticipant;
    });
    updateObjectListSelection();
    if (!entity) {
      [...colorButtons, ...materialButtons, ...rotationAxisButtons].forEach((button) => {
        button.setAttribute('aria-pressed', 'false');
      });
      customColorInput.value = '#6c8cff';
      rotationToggleButton.setAttribute('aria-pressed', 'false');
      rotationToggleButton.textContent = t('controls.startRotation');
      rotationSpeedInput.value = '45';
      rotationSpeedOutput.value = `${i18n.number(45)}°/s`;
      rotationStatus.textContent = t('controls.selection.empty');
      return;
    }

    if (!colorGesture.entity) updateColorSelection(entity.color);
    materialButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(
        button.dataset.materialMode === entity.materialMode,
      ));
    });
    rotationToggleButton.setAttribute('aria-pressed', String(entity.animation.enabled));
    rotationToggleButton.textContent = t(entity.animation.enabled ? 'interface.pauseRotation' : 'controls.startRotation');
    rotationStatus.textContent = t(entity.animation.enabled ? 'interface.rotationActive' : 'controls.paused');
    if (!speedGesture.entity) {
      rotationSpeedInput.value = String(entity.animation.speed);
      rotationSpeedOutput.value = `${i18n.number(entity.animation.speed)}°/s`;
    }
    rotationAxisButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.rotationAxis === entity.animation.axis));
    });
  }

  function renderEntityList() {
    const count = sceneControls.count();
    const full = atCapacity();
    renderCapacity(count);
    entityCapacityMessage.hidden = !full;
    addObjectButton.disabled = full;
    const selected = sceneControls.getSelectedEntity();
    duplicateObjectButton.disabled = full || !selected || isLocked(selected.id);
    objects.render(sceneControls.getEntities(), getLock, selected?.id);
  }

  function renderSelectionName(entity) {
    const name = entity?.name ?? t('controls.selection.empty');
    if (selectedName.textContent !== name) selectedName.textContent = name;
  }

  function renderCapacity(count) {
    const limit = i18n.number(MAX_ENTITIES);
    entityCapacityMessage.textContent = count > MAX_ENTITIES
      ? t('validation.existingObjectLimit', { count: i18n.number(count), limit })
      : t('validation.objectLimit', { limit });
    const capacity = t('controls.capacity', { count: i18n.number(count), max: i18n.number(MAX_ENTITIES) });
    if (entityCapacity.textContent !== capacity) entityCapacity.textContent = capacity;
  }

  i18n.subscribe(() => {
    renderSelectionName(sceneControls.getSelectedEntity());
    renderCapacity(sceneControls.count());
    const selected = sceneControls.getSelectedEntity();
    rotationToggleButton.textContent = t(selected?.animation?.enabled ? 'interface.pauseRotation' : 'controls.startRotation');
    rotationStatus.textContent = rotationError ? validationMessage(rotationError)
      : t(!selected ? 'controls.selection.empty' : selected.animation?.enabled ? 'interface.rotationActive' : 'controls.paused');
    rotationSpeedOutput.value = `${i18n.number(Number(rotationSpeedInput.value))}°/s`;
    if (objectActionPresentation) reportObjectAction(objectActionPresentation);
  }, signal);

  function focusAfterDelete(id) {
    if (!deleteObjectButton.disabled && deleteObjectButton.getClientRects().length &&
        sceneControls.getSelectedEntity()?.id === id) deleteObjectButton.focus();
    else if (root.querySelector('#scene-object-list').getClientRects().length) objects.focus(id);
    else navigation.focus();
  }

  transformModeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const mode = button.getAttribute('aria-pressed') === 'true'
        ? null
        : button.dataset.transformMode;
      sceneControls.setTransformMode(mode);
      cameraControls.syncSpace();
      transformModeButtons.forEach((option) => {
        option.setAttribute('aria-pressed', String(option === button && mode !== null));
      });
    }, { signal });
  });

  duplicateObjectButton.addEventListener('click', () => {
    const entity = sceneControls.getSelectedEntity();
    if (!entity) return;

    let duplicate;
    try { duplicate = sceneControls.duplicateEntity(entity.id); }
    catch (error) { reportObjectAction(() => validationMessage(error)); return; }
    reportObjectAction(duplicate ? '' : () => t('validation.duplicateBounds'));
  }, { signal });

  deleteObjectButton.addEventListener('click', () => {
    const entity = sceneControls.getSelectedEntity();
    if (!entity) return;
    reportObjectAction('');
    onDelete(entity.id);
  }, { signal });

  copyPropertiesButton.addEventListener('click', () => {
    const entity = sceneControls.getSelectedEntity();
    if (!entity) return;
    sceneControls.copyEntityProperties(entity.id);
    applyPropertiesButton.disabled = !sceneControls.canApplyCopiedProperties(entity.id);
    reportObjectAction('');
  }, { signal });

  applyPropertiesButton.addEventListener('click', async () => {
    const entity = sceneControls.getSelectedEntity();
    if (!entity || !sceneControls.hasCopiedProperties()) return;
    try {
      const result = sceneControls.applyCopiedProperties(entity.id);
      const applied = result instanceof Promise ? await result : result;
      if (sceneControls.getSelectedEntity() !== entity) return;
      reportObjectAction(applied ? '' : () => t('validation.propertiesBounds'));
      if (applied && entity.model) {
        modelAppearanceControls.sync(entity, Boolean(isLocked(entity.id)));
        syncSelectedEntity();
      }
    } catch (error) { reportObjectAction(() => validationMessage(error)); }
  }, { signal });

  colorButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const { objectColor } = button.dataset;
      sceneControls.setColor(objectColor);
      syncSelectedEntity();
    }, { signal });
  });

  const colorGesture = bindLocalInput(customColorInput, {
    signal,
    getEntity: () => {
      const entity = sceneControls.getSelectedEntity();
      return entity?.model ? null : entity;
    },
    preview(value, entity) {
      colorDraft = value;
      entity.mesh.material.color.set(value);
      refreshAppearanceEducation();
    },
    restore: (entity) => {
      colorDraft = undefined;
      entity.mesh.material.color.set(entity.color);
      if (sceneControls.getSelectedEntity() === entity) updateColorSelection(entity.color);
      refreshAppearanceEducation();
    },
    commit: (value, entity) => {
      sceneControls.setColor(value, entity);
      syncSelectedEntity();
    },
  });

  materialButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const { materialMode } = button.dataset;
      sceneControls.setWireframe(materialMode === 'wireframe');
      syncSelectedEntity();
    }, { signal });
  });

  resetAppearanceButton.addEventListener('click', () => {
    sceneControls.resetAppearance();
    syncSelectedEntity();
  }, { signal });

  function updateRotation(action) {
    rotationError = undefined;
    try {
      action();
      trajectoryControls.report('');
      syncSelectedEntity();
    } catch (error) {
      rotationError = error;
      rotationStatus.textContent = validationMessage(error);
      trajectoryControls.report('', error);
    }
  }

  rotationToggleButton.addEventListener('click', () => {
    updateRotation(sceneControls.toggleRotation);
  }, { signal });

  const speedGesture = bindLocalInput(rotationSpeedInput, {
    signal,
    getEntity: sceneControls.getSelectedEntity,
    preview: (value, entity) => {
      entity.previewRotationSpeed = Number(value);
      rotationSpeedOutput.value = `${i18n.number(Number(value))}°/s`;
      refreshEducation('animation');
    },
    restore: (entity) => {
      entity.previewRotationSpeed = undefined;
      if (sceneControls.getSelectedEntity() === entity) {
        rotationSpeedInput.value = String(entity.animation.speed);
        rotationSpeedOutput.value = `${i18n.number(entity.animation.speed)}°/s`;
      }
      refreshEducation('animation');
    },
    commit: (value, entity) => {
      updateRotation(() => sceneControls.setRotationSpeed(Number(value), entity));
    },
  });

  rotationAxisButtons.forEach((button) => {
    button.addEventListener('click', () => {
      updateRotation(() => sceneControls.setRotationAxis(button.dataset.rotationAxis));
    }, { signal });
  });

  resetOrientationButton.addEventListener('click', () => {
    updateRotation(sceneControls.resetOrientation);
  }, { signal });

  const localInputs = [colorGesture, speedGesture];

  function cancelLocalInputs(entityId) {
    geometryControls.cancel(entityId);
    materialControls.cancel(entityId);
    trajectoryControls.cancel(entityId);
    for (const input of localInputs) {
      if (entityId === undefined || input.entity?.id === entityId) input.cancel();
    }
  }

  function reportObjectAction(presentation) {
    objectActionPresentation = typeof presentation === 'function' ? presentation : undefined;
    const message = objectActionPresentation ? objectActionPresentation() : presentation;
    objectActionMessage.textContent = message;
    objectActionMessage.hidden = !message;
  }

  return {
    reportObjectAction,
    focusAfterDelete,
    syncSelectedEntity,
    syncPointEditors,
    refreshEducation,
    renderEntityList,
    cancelLocalInputs,
    dispose() {
      lifetime.abort();
      geometryControls.dispose();
      cameraControls.dispose();
      cancelLocalInputs();
    },
  };
}
