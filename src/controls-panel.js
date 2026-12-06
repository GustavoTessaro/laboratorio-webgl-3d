import { bindSceneObjectList } from './scene-object-list.js';
import { CAPACITY_MESSAGE, MAX_ENTITIES } from './graphics/entity-capacity.js';
import { bindLocalInput } from './edit-gestures.js';
import { bindGeometryControls } from './geometry-controls.js';
import { bindMaterialControls } from './material-controls.js';
import { bindCameraControls } from './camera-controls.js';
import { bindTrajectoryControls } from './trajectory-controls.js';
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
  const cameraControls = bindCameraControls(root, sceneControls, signal, refreshEducation);
  const trajectoryControls = bindTrajectoryControls(root.querySelector('[data-trajectory-controls]'), sceneControls,
    signal, { canDragPoints, beginPointEdit, onChange: () => refreshEducation('trajectories') });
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
  const modelAppearance = root.querySelector('[data-model-appearance]');

  root.ownerDocument.addEventListener('trajectory-out-of-bounds', () => {
    const message = 'A transformação faria a geometria ou a trajetória ultrapassar os limites da cena.';
    trajectoryControls.report(message);
    objectActionMessage.hidden = false;
    objectActionMessage.textContent = message;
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
    refreshEducation('transforms', 'materials', 'textures', 'shaders', 'animation', 'models');
    modelAppearance.hidden = !entity?.model;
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
    copyPropertiesButton.disabled = !hasSelection || lockedByAnotherParticipant || Boolean(entity?.model);
    applyPropertiesButton.disabled = !hasSelection ||
      lockedByAnotherParticipant ||
      Boolean(entity?.model) ||
      !sceneControls.hasCopiedProperties();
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
      rotationToggleButton.textContent = 'Iniciar rotação';
      rotationSpeedInput.value = '45';
      rotationSpeedOutput.value = '45°/s';
      rotationStatus.textContent = 'Nenhum objeto selecionado';
      return;
    }

    if (!colorGesture.entity) updateColorSelection(entity.color);
    materialButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(
        button.dataset.materialMode === entity.materialMode,
      ));
    });
    rotationToggleButton.setAttribute('aria-pressed', String(entity.animation.enabled));
    rotationToggleButton.textContent = entity.animation.enabled
      ? 'Pausar rotação'
      : 'Iniciar rotação';
    rotationStatus.textContent = entity.animation.enabled
      ? 'Animação ativa'
      : 'Animação pausada';
    if (!speedGesture.entity) {
      rotationSpeedInput.value = String(entity.animation.speed);
      rotationSpeedOutput.value = `${entity.animation.speed}°/s`;
    }
    rotationAxisButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.rotationAxis === entity.animation.axis));
    });
  }

  function renderEntityList() {
    const count = sceneControls.count();
    const full = atCapacity();
    renderCapacity(count);
    entityCapacityMessage.textContent = count > MAX_ENTITIES
      ? `A cena existente tem ${count} objetos. Os dados foram preservados. Reduza para menos de ${MAX_ENTITIES} para adicionar outro objeto.`
      : CAPACITY_MESSAGE;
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
    const capacity = t('controls.capacity', { count: i18n.number(count), max: i18n.number(MAX_ENTITIES) });
    if (entityCapacity.textContent !== capacity) entityCapacity.textContent = capacity;
  }

  i18n.subscribe(() => {
    renderSelectionName(sceneControls.getSelectedEntity());
    renderCapacity(sceneControls.count());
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
    catch (error) { reportObjectAction(error.message); return; }
    objectActionMessage.hidden = Boolean(duplicate);
    objectActionMessage.textContent = duplicate
      ? ''
      : 'Não foi possível duplicar: não há uma posição válida dentro dos limites.';
  }, { signal });

  deleteObjectButton.addEventListener('click', () => {
    const entity = sceneControls.getSelectedEntity();
    if (!entity) return;
    objectActionMessage.hidden = true;
    objectActionMessage.textContent = '';
    onDelete(entity.id);
  }, { signal });

  copyPropertiesButton.addEventListener('click', () => {
    const entity = sceneControls.getSelectedEntity();
    if (!entity) return;
    sceneControls.copyEntityProperties(entity.id);
    applyPropertiesButton.disabled = false;
    objectActionMessage.hidden = true;
    objectActionMessage.textContent = '';
  }, { signal });

  applyPropertiesButton.addEventListener('click', () => {
    const entity = sceneControls.getSelectedEntity();
    if (!entity || !sceneControls.hasCopiedProperties()) return;
    const applied = sceneControls.applyCopiedProperties(entity.id);
    objectActionMessage.hidden = applied;
    objectActionMessage.textContent = applied ? '' : 'As propriedades copiadas ultrapassam os limites da cena neste objeto.';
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
    try {
      action();
      trajectoryControls.report('');
      syncSelectedEntity();
    } catch (error) {
      rotationStatus.textContent = error.message;
      trajectoryControls.report(error.message);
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
      rotationSpeedOutput.value = `${value}°/s`;
      refreshEducation('animation');
    },
    restore: (entity) => {
      entity.previewRotationSpeed = undefined;
      if (sceneControls.getSelectedEntity() === entity) {
        rotationSpeedInput.value = String(entity.animation.speed);
        rotationSpeedOutput.value = `${entity.animation.speed}°/s`;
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

  function reportObjectAction(message) {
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
