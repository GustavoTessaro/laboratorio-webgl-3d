import { GraphicValidationError } from './i18n/validation.js';
import { bindRoomDialog, bindRoomPanel } from './room-ui.js';
import { bindSceneExportDialog } from './scene-export-dialog.js';
import { createSceneExport } from './scene-export.js';
import { bindImportDialog } from './scene-import-dialog.js';
import { checkSharedSceneSize, parseSceneDocument, sceneFileMessage } from './scene-import.js';
import { createTemporaryRoomRequest, isRoomCode, readTemporaryInvite } from './temporary-room-access.js';
import { bindLocalModeExit } from './local-mode-exit.js';
import { bindDeleteConfirmation } from './delete-confirmation.js';
import { classifyRoomFailure } from './room-operation-result.js';
import { MAX_ENTITIES, requireEntityCapacity } from './graphics/entity-capacity.js';
import './style.css';
import { createScene } from './scene.js';
import { COLLABORATION_PROTOCOL_VERSION } from './collaboration-protocol.js';
import { prepareCatalogModels } from './room-delivery.js';
import { sameGeometryParameters } from './graphics/geometries.js';
import { sameMaterialSettings } from './graphics/object-materials.js';
import { createTransformPreviews } from './edit-gestures.js';
import { createEntityEditJournal, createEntityIntent, deliverEntityEdit, discardEntityOperations, initialRoomSeed } from './entity-edit-queue.js';
import { createControlsPanel } from './controls-panel.js';
import { bindLightingControls } from './lighting-controls.js';
import { createLightingSession } from './lighting-session.js';
import { createRoomSettingsSession } from './room-settings-session.js';
import { bindParticleControls } from './particle-controls.js';
import { bindInspectorControls } from './inspector-controls.js';
import { bindEnvironmentControls } from './environment-controls.js';
import { ENVIRONMENT_VERSION, prepareEnvironment } from './graphics/environment-presets.js';
import { sameTrajectory } from './graphics/trajectory-settings.js';
import { sameModelAppearance, samePhysics } from './graphics/extended-entity-settings.js';
import { changeParticles, EMPTY_PARTICLES, sameParticleSettings } from './graphics/particle-settings.js';
import { createModelLibrary } from './graphics/model-assets.js';
import { isCatalogModel, PRIVATE_MODEL } from './graphics/model-settings.js';
import { bindModelControls } from './model-controls.js';
import { fetchRoomAvailability } from './collaboration-availability.js';
import { createChatSession } from './chat-session.js';
import { bindChatPanel } from './chat-panel.js';
import { backendErrorKey, DEFAULT_LOCALE, i18n, t } from './i18n/index.js';
import { bindLanguageMenu, bindStaticTranslations } from './i18n/interface.js';

const container = document.querySelector('#scene-container');
const message = document.querySelector('#webgl-message');
const collaborationStatus = document.querySelector('#collaboration-status');
const collaborationOpenButton = document.querySelector('#collaboration-open');
const collaborationDialog = document.querySelector('#collaboration-dialog');
const collaborationForm = document.querySelector('#collaboration-form');
const collaborationMessage = document.querySelector('#collaboration-message');
const roomEndNotice = document.querySelector('[data-room-end-notice]');
const roomEndPanel = document.querySelector('[data-room-ended]');
const endedExportButton = document.querySelector('[data-export-ended-scene]');
const leaveRoomButton = document.querySelector('[data-leave-room]');
const useLocalButton = document.querySelector('[data-collaboration-local]');

function sameEntityState(first, second) {
  if (!first || !second) return first === second;
  return ['id', 'name', 'type', 'color', 'materialMode'].every((key) => first[key] === second[key]) &&
    sameGeometryParameters(first.geometryParameters, second.geometryParameters) &&
    sameTrajectory(first.trajectory, second.trajectory) &&
    sameModelAppearance(first.modelAppearance, second.modelAppearance) &&
    samePhysics(first.physics, second.physics) &&
    sameMaterialSettings(first.materialSettings, second.materialSettings) &&
    ['position', 'rotation', 'scale'].every((key) =>
      ['x', 'y', 'z'].every((axis) => first[key][axis] === second[key][axis]),
    ) &&
    ['enabled', 'axis', 'speed'].every((key) => first.animation[key] === second.animation[key]);
}

const pageLifetime = new AbortController();
const { signal } = pageLifetime;
let disposePage;
bindStaticTranslations(document, signal);
bindLanguageMenu(document.querySelector('[data-language-picker]'), signal);

try {
  const modelLibrary = createModelLibrary();
  const sceneControls = createScene(container, { models: modelLibrary });
  i18n.subscribe(sceneControls.refreshPresenceLabels, signal);
  disposePage = sceneControls.dispose;
  const serverEntities = new Map();
  const participants = new Map();
  const editLocks = new Map();
  const pendingOperations = [];
  const scheduledOperations = new Set();
  const provisionalCreations = new Map();
  sceneControls.setReservedCapacity(() => {
    if (!lightingSession.shared && !connectionAttemptInProgress) return 0;
    let reserved = 0;
    for (const id of provisionalCreations.keys()) {
      if (!serverEntities.has(id) && !sceneControls.getEntity(id)) reserved += 1;
    }
    return reserved;
  });
  const activeEdits = new Map();
  const editJournal = createEntityEditJournal(sameEntityState);
  const roomAppearanceTextures = new Set();
  const releaseRoomAppearance = [];
  signal.addEventListener('abort', () => {
    for (const release of releaseRoomAppearance.splice(0)) release();
  }, { once: true });
  const retryTimers = new Map();
  const previews = createTransformPreviews((entity, isCurrent) => {
    const before = activeEdits.get(entity.id)?.before;
    if (before) return enqueueOperation({ kind: 'update', entity, before, final: false, isCurrent });
  });
  const roomDialog = bindRoomDialog(collaborationDialog, signal);
  let displayedInviteHash;
  let requestedMode = 'public';
  let activeRoom = null;
  let endedScene = null;
  let endingNotice;
  let manager = false;
  let creationClient = null;
  let creationAttempt = null;
  let collaborationClient = null;
  let collaborationConnected = false;
  let statusText = '';
  let operationMessageKey;
  let operationQueue = Promise.resolve();
  let roomEpoch = 0;
  let roomRequested = false;
  let displayName = '';
  let connectionAttemptInProgress = false;
  let connectionAttemptId = 0;
  let unresolvedEnvironment = null;
  let environmentRetryAt = 0;
  let transportTransition = Promise.resolve();
  const chatSession = createChatSession({
    onDisabled: () => chatPanel.enable(false),
    async acquire() {
      const { CollaborationClient } = await import('./collaboration.js');
      await transportTransition;
      signal.throwIfAborted();
      return createCollaborationClient(CollaborationClient);
    },
    async release({ failed = false } = {}) {
      if (roomRequested || (chatSession.wantsGlobal && !failed)) return;
      const client = collaborationClient;
      collaborationClient = null;
      if (client) transportTransition = transportTransition.then(() => client.stop()).catch(() => {});
      await transportTransition;
    },
  });
  const chatPanel = bindChatPanel(document.querySelector('#chat-panel'), document.querySelector('#chat-toggle'),
    chatSession, signal, { displayName: () => displayName });
  async function availability(requestSignal) {
    const state = await fetchRoomAvailability(AbortSignal.any([requestSignal, AbortSignal.timeout(5000)]));
    if (!requestSignal.aborted) chatPanel.enable(state.chatEnabled);
    return state;
  }
  void availability(signal).catch(() => {});

  const panel = createControlsPanel(document.querySelector('.controls-panel'), sceneControls, {
    getLock: (id) => editLocks.get(id),
    isLocked: isLockedByAnother,
    canDragPoints: () => !roomRequested || collaborationConnected,
    onCategoryLeaving(category) {
      sceneControls.cancelTransformEdit();
      if (category === 'environment') {
        lightingControls.cancel();
        particleControls.cancel();
      }
    },
    onCategoryChange: () => syncInspectorVisibility(),
    beginPointEdit,
    getConfirmedEntity: (id) => roomRequested ? serverEntities.get(id) ?? null : undefined,
    readRoomContext(id, scope) {
      if (id === 'lighting') return {
        lightingGroup: scope,
        lighting: lightingControls.current,
        confirmedLighting: lightingSession.shared ? lightingSession.confirmed : undefined,
        lightingDraft: lightingSession.draft?.group,
      };
      if (id === 'particles') {
        const selection = particleControls.selection;
        return {
          particle: selection.effect,
          confirmedParticle: particleSession.shared ? particleSession.confirmed[selection.id] ?? null : undefined,
          particleDraft: selection.id !== null && particleSession.draft?.id === selection.id,
        };
      }
      if (id === 'models') return { modelExample: modelControls.exampleId };
      return {
        environmentId: scope === 'environment' ? environmentControls.selectedId : null,
        mode: activeRoom?.temporaryRoom ? 'temporary' : activeRoom ? 'public' : 'individual',
        objectCount: sceneControls.getEntities().length,
        effectCount: particleControls.count,
      };
    },
    onDelete(id) {
      if (!roomRequested) {
        sceneControls.removeEntity(id);
        return;
      }
      if (!collaborationConnected) {
        panel.reportObjectAction(() => t('recovery.offline'));
        return;
      }
      if ([...scheduledOperations, ...pendingOperations].some((item) => item.kind === 'delete' && item.id === id)) return;
      deleteConfirmation.open(sceneControls.getEntity(id));
    },
  });
  const deleteConfirmation = bindDeleteConfirmation(document.querySelector('#delete-entity-dialog'), {
    validate(id) {
      if (!collaborationConnected) return () => t('errors.transient');
      if (!serverEntities.has(id)) return () => t('validation.deleteMissing');
      if (sceneControls.getSelectedEntity()?.id !== id) return () => t('validation.deleteSelection');
      if (isLockedByAnother(id)) return () => t('recovery.locked');
      return null;
    },
    deleteEntity: (id) => enqueueOperation({ kind: 'delete', id, confirmedByUser: true }),
    report: panel.reportObjectAction,
    restoreFocus(id) {
      if (roomRequested) panel.focusAfterDelete(id);
    },
  }, signal);

  function isLockedByAnother(id) {
    const lock = editLocks.get(id);
    return Boolean(lock && lock.participantId !== collaborationClient?.connection.connectionId);
  }

  const { syncSelectedEntity, cancelLocalInputs } = panel;
  function renderEntityList() {
    panel.renderEntityList();
    deleteConfirmation.checkExists((id) => Boolean(sceneControls.getEntity(id)));
    modelControls.sync(sceneControls.getSelectedEntity());
    panel.refreshEducation('scene');
  }
  const lightingSession = createLightingSession({
    render(settings) {
      if (signal.aborted) return;
      sceneControls.applyLighting(settings);
      lightingControls.sync(settings);
      panel.refreshEducation('lighting');
    },
    send: (command) => collaborationClient.updateLighting(command),
    onError: (_, result) => lightingControls.report('', result),
  });
  const lightingControls = bindLightingControls(
    document.querySelector('.lighting-controls'), lightingSession, sceneControls.setLightingHelper, signal,
  );
  const particleSession = createRoomSettingsSession({
    initial: EMPTY_PARTICLES,
    change: changeParticles,
    equal: sameParticleSettings,
    stateValue: (snapshot) => snapshot.effects,
    render(settings) {
      if (signal.aborted) return;
      sceneControls.particles.apply(settings);
      particleControls.sync(settings);
      panel.refreshEducation('particles', 'scene');
    },
    send: (command) => collaborationClient.updateParticles(command),
    onError: (_, result) => particleControls.report('', result),
  });
  const particleControls = bindParticleControls(
    document.querySelector('.particle-controls'), particleSession, sceneControls.particles, signal,
    () => panel.refreshEducation('particles'),
  );
  const allowsPrivate = () => !roomRequested;
  const modelControls = bindModelControls(document.querySelector('[data-model-import]'), {
    scene: sceneControls, library: modelLibrary, allowsPrivate, onExampleChange: () => panel.refreshEducation('models'),
  }, signal);
  const syncInspectorVisibility = bindInspectorControls(
    document.querySelector('[data-graphics-inspector]'), sceneControls.inspector, signal,
  );
  const environmentControls = bindEnvironmentControls(document.querySelector('[data-environments]'), {
    load: loadEnvironment,
    onSelection: () => panel.refreshEducation('scene'),
    frame(preset, ids) {
      sceneControls.setCameraPreset(preset.camera);
      if (ids.length) sceneControls.frameEntities(ids);
      else sceneControls.frameAll();
    },
  }, signal);

  const roomPanel = bindRoomPanel(document.querySelector('.participants-controls'), {
    warning: document.querySelector('[data-room-expiration-warning]'),
    onManagementChange(authorized) {
      manager = authorized;
      environmentControls.setCanReplace(!activeRoom?.temporaryRoom || manager);
    },
    onExpired(roomId) { finishTemporaryRoom({ roomId, reason: 'expired' }); },
    async onCloseRoom(roomId) {
      if (!manager || activeRoom?.roomId !== roomId) return;
      await collaborationClient.closeTemporaryRoom();
      finishTemporaryRoom({ roomId, reason: 'closed' });
    },
  }, signal);

  const exportDialog = bindSceneExportDialog(document.querySelector('#scene-export-dialog'),
    document.querySelector('[data-export-status]'), signal);
  for (const trigger of document.querySelectorAll('[data-export-current-scene], [data-export-expiring-scene]')) {
    trigger.addEventListener('click', () => exportDialog.open(currentExportSource(), trigger), { signal });
  }
  endedExportButton.addEventListener('click', () => {
    if (endedScene) exportDialog.open(endedScene, endedExportButton);
  }, { signal });
  const importDialog = bindImportDialog(document.querySelector('#scene-import-dialog'), {
    canImport: () => !roomRequested,
    backup: (trigger) => {
      const source = currentExportSource();
      exportDialog.open(source, trigger);
      return true;
    },
    async apply(snapshot, importSignal) {
      await prepareCatalogModels(snapshot.entities, modelLibrary, isCatalogModel, importSignal);
      if (roomRequested) throw new Error('Volte ao modo individual antes de importar.');
      await sceneControls.importScene(snapshot, importSignal);
      resetEntityOperations();
      lightingSession.replaceLocal(snapshot.lighting);
      particleSession.replaceLocal(snapshot.particles);
      roomEndPanel.hidden = true;
      endedScene = null;
      renderEntityList();
      syncSelectedEntity();
    },
  }, signal);

  function currentExportSource() {
    return {
      entities: activeRoom ? [...serverEntities.values()] : sceneControls.getSharedEntities(),
      lighting: lightingSession.confirmed,
      particles: particleSession.confirmed,
      privateNames: sceneControls.getPrivateModelNames(),
      pending: Boolean(activeRoom ? hasPendingRoomOperations() : sceneControls.hasAppearanceDraft()),
      suggestedName: activeRoom?.temporaryRoom?.name ?? (activeRoom ? 'sala-publica' : 'laboratorio-webgl-3d'),
    };
  }

  function applyEnvironmentChange(change, shared) {
    const replace = change.mode === 'replace';
    if (replace) {
      modelControls.cancel('models.cancel');
      for (const id of activeEdits.keys()) cancelContinuousEdit(id);
      cancelLocalInputs();
      lightingControls.cancel();
      particleControls.cancel();
      for (const [id, creation] of provisionalCreations) {
        creation.cancelled = true;
        abandonCreation(id);
      }
    }
    if (shared && !replace) makeRoomForConfirmedEntities(change.entities);
    sceneControls.applyEnvironmentEntities(change.entities, replace, shared);
    if (shared) {
      if (replace) {
        serverEntities.clear();
        editLocks.clear();
      }
      for (const entity of change.entities) serverEntities.set(entity.id, entity);
      lightingSession.accept(change.lighting);
      particleSession.accept(change.particles);
    } else {
      if (replace) lightingSession.replaceLocal(change.lighting);
      particleSession.replaceLocal(change.particles, !replace);
    }
    renderEntityList();
    syncSelectedEntity();
  }

  async function loadEnvironment(preset, mode) {
    const client = collaborationClient;
    if (roomRequested && !client?.connected) {
      throw new GraphicValidationError('recovery.offline', 'Reconecte à sala ou escolha continuar no modo local.');
    }
    if (performance.now() < environmentRetryAt) {
      throw new GraphicValidationError('errors.rate', 'Aguarde antes de aplicar outro ambiente.');
    }
    if (mode === 'replace' && activeRoom?.temporaryRoom && !manager) {
      throw new GraphicValidationError('environment.creatorOnly', 'Somente o criador pode substituir a cena temporária.');
    }
    if (mode === 'replace' && (activeEdits.size || lightingSession.pending || particleSession.pending)) {
      throw new GraphicValidationError('interface.finishEdits', 'Conclua as edições em andamento antes de substituir a cena.');
    }
    if (!client?.connected) {
      const change = prepareEnvironment(preset.id, mode, {
        entities: sceneControls.getEntities(),
        lighting: lightingSession.confirmed,
        particles: particleSession.confirmed,
      });
      applyEnvironmentChange(change, false);
      return change.entities.map(({ id }) => id);
    }

    const command = unresolvedEnvironment?.environmentId === preset.id && unresolvedEnvironment.mode === mode
      ? unresolvedEnvironment
      : { environmentId: preset.id, mode, operationId: crypto.randomUUID(), catalogVersion: ENVIRONMENT_VERSION };
    if (unresolvedEnvironment && unresolvedEnvironment !== command) {
      throw new GraphicValidationError('interface.retryEnvironment', 'Confirme primeiro a tentativa anterior usando o mesmo ambiente e modo.');
    }
    const epoch = roomEpoch;
    await operationQueue;
    if (epoch !== roomEpoch) throw new GraphicValidationError('environment.cancelled', 'A aplicação do ambiente foi encerrada neste navegador.');
    if (pendingOperations.length || activeEdits.size) {
      throw new GraphicValidationError('interface.finishEdits', 'Conclua a sincronização das edições antes de aplicar um ambiente.');
    }
    if (mode === 'add' && !unresolvedEnvironment) {
      requireEntityCapacity(sceneControls.capacityUsed(), preset.objects.length);
    }
    unresolvedEnvironment = command;
    try {
      const ids = await client.applyEnvironment(command);
      if (epoch !== roomEpoch) throw new GraphicValidationError('environment.cancelled', 'A aplicação do ambiente foi encerrada neste navegador.');
      unresolvedEnvironment = null;
      return ids;
    } catch (error) {
      if (epoch !== roomEpoch) throw error;
      const result = classifyRoomFailure(error, client.connected);
      if (result.status === 'rate') {
        environmentRetryAt = performance.now() + result.retryAfterMs;
        throw error;
      }
      if (result.terminal) {
        unresolvedEnvironment = null;
        throw error;
      }
      throw new GraphicValidationError('interface.retryEnvironment', 'A confirmação do ambiente está pendente. Após reconectar, repita o mesmo ambiente e modo.');
    }
  }

  disposePage = () => {
    pageLifetime.abort();
    for (const id of activeEdits.keys()) previews.end(id);
    activeEdits.clear();
    for (const timer of retryTimers.values()) clearTimeout(timer);
    retryTimers.clear();
    editJournal.clear();
    lightingSession.leave();
    particleSession.leave();
    panel.dispose();
    chatSession.dispose();
    sceneControls.dispose();
    modelLibrary.dispose();
    void collaborationClient?.stop().catch(() => {});
  };

  function renderConnectionLabels(state = collaborationStatus.dataset.state) {
    const mode = t(requestedMode === 'public' ? 'room.public' : 'room.temporary');
    const button = { disconnected: 'collaboration', unavailable: 'retry', error: 'retry' }[state] ?? state;
    let detail = t(`room.${state}`);
    if (state === 'error' || state === 'unavailable') detail = t(backendErrorKey(statusText));
    if (i18n.locale === DEFAULT_LOCALE && statusText && !['disconnected', 'error', 'unavailable'].includes(state)) detail = statusText;
    const label = !roomRequested && state !== 'leaving' ? t('room.individual') : `${mode} · ${detail}`;
    const buttonLabel = t(`room.${button}`);
    if (collaborationStatus.textContent !== label) collaborationStatus.textContent = label;
    if (collaborationOpenButton.textContent !== buttonLabel) collaborationOpenButton.textContent = buttonLabel;
  }
  i18n.subscribe(() => renderConnectionLabels(), signal);
  renderConnectionLabels();

  function setCollaborationStatus(state, text) {
    if (signal.aborted) return;
    const previousState = collaborationStatus.dataset.state;
    statusText = text;
    collaborationStatus.dataset.state = state;
    renderConnectionLabels(state);
    localModeExit.setRoomRequested(roomRequested);
    importDialog.sync();
    collaborationOpenButton.hidden = state === 'connected';
    collaborationConnected = state === 'connected';
    chatSession.setScene(activeRoom ? {
      id: activeRoom.roomId, name: activeRoom.temporaryRoom?.name,
    } : null, collaborationConnected, state === 'error');
    const loading = ['connecting', 'reconnecting', 'joining', 'waiting', 'hydrating', 'leaving'].includes(state);
    collaborationOpenButton.dataset.loading = String(loading);
    collaborationOpenButton.disabled = state === 'connected' || loading;
    roomDialog.setBusy(loading || connectionAttemptInProgress);
    if (state !== previousState && ['disconnected', 'reconnecting', 'unavailable', 'error'].includes(state)) {
      lightingControls.cancel();
      lightingSession.pause();
      particleControls.cancel();
      particleSession.pause();
      for (const id of activeEdits.keys()) cancelContinuousEdit(id);
      cancelLocalInputs();
      participants.clear();
      editLocks.clear();
      for (const entityId of serverEntities.keys()) {
        sceneControls.clearRemoteTransformPreview(entityId);
        updatePresence(entityId);
      }
      renderParticipants();
      if (sceneControls.getSelectedEntity()) {
        sceneControls.setSelectedEntityEditable(true);
        syncSelectedEntity();
      }
    }
  }

  function renderParticipants() {
    roomPanel.renderParticipants(participants, collaborationClient?.connection.connectionId, collaborationConnected);
  }

  function updatePresence(entityId) {
    const lock = editLocks.get(entityId);
    const lastEditor = serverEntities.get(entityId)?.lastEditor;
    sceneControls.setEntityPresence(entityId, lock?.participantName ?? null, lastEditor ?? null);
  }

  let operationMessageArgs;
  function showCollaborationMessage(text, key, args) {
    operationMessageKey = key;
    operationMessageArgs = args;
    collaborationMessage.textContent = text;
  }
  i18n.subscribe(() => {
    if (operationMessageKey) collaborationMessage.textContent = t(operationMessageKey, operationMessageArgs);
    if (!roomEndPanel.hidden && endingNotice) renderEndingNotice();
  }, signal);

  function renderEndingNotice() {
    const { reason, pending } = endingNotice;
    const parts = [t(reason === 'closed' ? 'recovery.creatorClosed' : 'errors.expired'), t('recovery.sceneKept')];
    if (pending) parts.push(t('recovery.changesLost'));
    roomEndNotice.textContent = parts.join(' ');
  }

  function showOperation(key, args) {
    showCollaborationMessage(t(key, args), key, args);
  }

  function makeRoomForConfirmedEntities(incoming) {
    const incomingIds = new Set(incoming.map(({ id }) => id));
    let excess = sceneControls.count() +
      incoming.filter(({ id }) => !sceneControls.getEntity(id)).length - MAX_ENTITIES;
    if (excess <= 0) return;
    // A durable addition takes precedence over the local rendering of an unconfirmed creation.
    // Keep its command until the server answers, including after an ambiguous delivery.
    for (const id of provisionalCreations.keys()) {
      if (incomingIds.has(id) || serverEntities.has(id) || !sceneControls.getEntity(id)) continue;
      discardProvisionalView(id);
      if (--excess <= 0) break;
    }
  }

  function confirmCreation(id) {
    const operation = provisionalCreations.get(id);
    if (!operation) return false;
    operation.confirmed = true;
    provisionalCreations.delete(id);
    clearTimeout(retryTimers.get(operation));
    retryTimers.delete(operation);
    return true;
  }

  function abandonCreation(id) {
    provisionalCreations.delete(id);
    discardEntityOperations(pendingOperations, id, (operation) => {
      clearTimeout(retryTimers.get(operation));
      retryTimers.delete(operation);
    });
    editJournal.discardEntity(id);
  }

  function discardProvisionalView(id) {
    cancelContinuousEdit(id);
    cancelLocalInputs(id);
    sceneControls.removeSharedEntity(id);
    renderEntityList();
    syncSelectedEntity();
  }

  function restoreServerEntity(entityId, refresh = true) {
    if (signal.aborted) return;
    const authoritative = serverEntities.get(entityId);
    if (!authoritative || activeEdits.has(entityId)) return;
    const visible = editJournal.project(authoritative);
    makeRoomForConfirmedEntities([authoritative]);
    if (!sameEntityState(sceneControls.serializeEntity(entityId), visible)) {
      cancelLocalInputs(entityId);
      sceneControls.applySharedEntity(visible);
    } else sceneControls.clearRemoteTransformPreview(entityId);
    const local = sceneControls.getEntity(entityId);
    if (local) local.lastEditor = authoritative.lastEditor ?? null;
    updatePresence(entityId);
    if (refresh) {
      renderEntityList();
      if (sceneControls.getSelectedEntity()?.id === entityId) syncSelectedEntity();
    }
  }

  function deferOperation(operation) {
    if (operation.epoch === roomEpoch && !pendingOperations.includes(operation)) pendingOperations.push(operation);
  }

  function finishEdit(operation) {
    if (!operation.final) return;
    clearTimeout(retryTimers.get(operation));
    retryTimers.delete(operation);
    editJournal.finish(operation);
    restoreServerEntity(operation.entity.id);
    if (pendingOperations.length && collaborationClient?.connected) void flushPendingOperations();
  }

  async function processEdit(operation) {
    const { entity, final } = operation;
    const current = () => operation.epoch === roomEpoch && !signal.aborted;
    const client = collaborationClient;
    if (final && editJournal.hasEarlier(operation)) {
      deferOperation(operation);
      return;
    }
    const connectionId = client?.connection.connectionId;
    const sameConnection = () => client?.connected && client.connection.connectionId === connectionId;
    const pointEdit = Boolean(operation.pointLease);
    const previewEdit = !final ? activeEdits.get(entity.id) : null;
    try {
      if (pointEdit && !operation.sent && !operation.pointLease()) {
        finishEdit(operation);
        return;
      }
      const result = await deliverEntityEdit(client, {
        ...operation,
        isCurrent: () => current() && (!operation.isCurrent || operation.isCurrent()),
        canSend: () => (!pointEdit || operation.sent || operation.pointLease()) &&
          (!previewEdit?.point || (previewEdit.current() && client?.heldLocks.has(entity.id))),
        onSending: () => { if (pointEdit) operation.sent = true; },
      }, (id) => serverEntities.has(id));
      if (!current() || !final) return;
      if (result.status === 'offline' || (result.status === 'locked' && result.lock.ownerName)) {
        if (pointEdit && !operation.sent) {
          finishEdit(operation);
          return;
        }
        deferOperation(operation);
        if (result.lock) showOperation('recovery.lockedBy', { name: result.lock.ownerName });
        return;
      }
      if (result.status === 'removed' || !serverEntities.has(entity.id)) {
        showOperation('recovery.removed');
      } else if (result.status === 'locked') {
        showOperation('recovery.locked');
      }
      finishEdit(operation);
    } catch (error) {
      if (!current()) return;
      const result = classifyRoomFailure(error, sameConnection());
      if (!final) {
        if (result.terminal && previewEdit?.point && previewEdit.current()) {
          cancelContinuousEdit(entity.id);
          reportOperationResult(result);
        }
        return;
      }
      if (result.terminal || (pointEdit && !operation.sent)) {
        finishEdit(operation);
        reportOperationResult(result);
      } else {
        retryOperation(operation, result);
      }
    } finally {
      if (final && current() && sameConnection() && !activeEdits.has(entity.id) && client.heldLocks.has(entity.id)) {
        try { await client.releaseEditLock(entity.id); }
        catch (error) { showOperation(backendErrorKey(error)); }
      }
    }
  }

  function reportOperationResult(result) {
    const status = result.status;
    const roomStatuses = ['capacity', 'validation', 'conflict', 'transient', 'protocol', 'expired', 'closed'];
    const key = result.key ?? (status === 'rate' ? 'recovery.retry' : roomStatuses.includes(status) ? `errors.${status}`
      : status === 'offline' ? 'recovery.offline' : status === 'ambiguous' ? 'recovery.pending' : 'errors.unknown');
    const args = status === 'rate' ? { delay: i18n.unit(result.retryAfterMs / 1000, 'second') } : result.args;
    showOperation(key, args);
    panel.reportObjectAction(() => t(key, args));
  }

  function retryOperation(operation, result) {
    deferOperation(operation);
    showOperation(result.status === 'offline' ? 'recovery.offline' : 'recovery.pending');
    if (result.status === 'rate') reportOperationResult(result);
    const retry = operation.retryCount ?? 0;
    if (result.status !== 'offline' && retry < 4 && !retryTimers.has(operation)) {
      operation.retryCount = retry + 1;
      retryTimers.set(operation, setTimeout(() => {
        retryTimers.delete(operation);
        if (!signal.aborted && collaborationClient?.connected) void flushPendingOperations();
      }, Math.max(result.retryAfterMs ?? 0, 1000 * 2 ** retry)));
    }
  }

  async function processOperation(operation) {
    const id = operation.entity?.id ?? operation.id;
    if (operation.epoch !== roomEpoch || operation.cancelled || operation.confirmed || (operation.isCurrent && !operation.isCurrent())) return;
    if (operation.kind !== 'create' && provisionalCreations.has(id) && !serverEntities.has(id)) {
      if (operation.final !== false) deferOperation(operation);
      return;
    }
    if (operation.kind === 'update') {
      if (!operation.final || editJournal.has(operation)) return processEdit(operation);
      return;
    }
    const client = collaborationClient;
    if (!client?.connected) {
      deferOperation(operation);
      return;
    }
    const connectionId = client.connection.connectionId;
    const sameConnection = () => client.connected && client.connection.connectionId === connectionId;
    try {
      if (operation.kind === 'delete') {
        if (!serverEntities.has(id)) return;
        const lock = await client.acquireEditLock(id);
        if (operation.epoch !== roomEpoch) return;
        if (!sameConnection()) {
          deferOperation(operation);
          return;
        }
        if (!lock.granted) {
          if (lock.ownerName && !operation.confirmedByUser) deferOperation(operation);
          reportOperationResult(lock.ownerName ? { key: 'recovery.lockedBy', args: { name: lock.ownerName } } : { key: 'recovery.locked' });
          return;
        }
        try {
          await client.deleteEntity(id);
        } finally {
          if (sameConnection() && client.heldLocks.has(id)) {
            try { await client.releaseEditLock(id); }
            catch (error) { showOperation(backendErrorKey(error)); }
          }
        }
        return;
      }

      const result = await client.createEntity({ operationId: operation.operationId, entity: operation.entity });
      if (operation.epoch !== roomEpoch) return;
      if (!['created', 'alreadyCreated', 'alreadyDeleted'].includes(result?.status)) {
        throw new Error('A confirmação da criação não pôde ser identificada.');
      }
      confirmCreation(id);
      if (result.status === 'alreadyDeleted') {
        serverEntities.delete(id);
        editLocks.delete(id);
        abandonCreation(id);
        discardProvisionalView(id);
        reportOperationResult({ key: 'recovery.creationRemoved' });
      }
      renderEntityList();
      if (pendingOperations.length) void flushPendingOperations();
    } catch (error) {
      if (signal.aborted || operation.epoch !== roomEpoch || operation.confirmed || operation.cancelled) return;
      const result = classifyRoomFailure(error, sameConnection());
      if (!result.terminal) {
        retryOperation(operation, result);
        return;
      }
      if (operation.kind === 'create') {
        if (serverEntities.has(id)) confirmCreation(id);
        else {
          abandonCreation(id);
          discardProvisionalView(id);
        }
      }
      reportOperationResult(result);
    }
  }

  function enqueueOperation(operation) {
    if (operation.entity?.type === PRIVATE_MODEL || sceneControls.getEntity(operation.id)?.privateModel) {
      return Promise.resolve();
    }
    operation.epoch = roomEpoch;
    if (roomRequested && operation.final !== false &&
        new Set([...pendingOperations, ...scheduledOperations]).size >= 200) {
      if (operation.kind === 'create') discardProvisionalView(operation.entity.id);
      if (operation.kind === 'update') restoreServerEntity(operation.entity.id);
      reportOperationResult({ key: 'recovery.queueFull' });
      return Promise.resolve();
    }
    if (operation.kind === 'create') provisionalCreations.set(operation.entity.id, operation);
    if (operation.kind === 'delete' && !roomRequested) {
      const creation = provisionalCreations.get(operation.id);
      if (creation) {
        creation.cancelled = true;
        abandonCreation(operation.id);
      }
      return Promise.resolve();
    }
    if (operation.kind === 'update' && operation.final) {
      if (!operation.before || sameEntityState(operation.before, operation.entity)) return Promise.resolve();
      editJournal.track(operation);
    }
    if (!collaborationConnected) {
      if (operation.pointLease) finishEdit(operation);
      else if (operation.final !== false) deferOperation(operation);
      return Promise.resolve();
    }
    scheduledOperations.add(operation);
    operationQueue = operationQueue.then(() => processOperation(operation)).catch(console.error)
      .finally(() => scheduledOperations.delete(operation));
    return operationQueue;
  }

  function publishEntity(entity, { continuous, before }) {
    if (!entity) return Promise.resolve();
    if (continuous) return previews.push(entity);
    panel.refreshEducation('transforms');
    return enqueueOperation({ kind: 'update', entity, before, final: true });
  }

  function flushPendingOperations() {
    const epoch = roomEpoch;
    operationQueue = operationQueue.then(async () => {
      if (epoch !== roomEpoch) return;
      const batch = pendingOperations.splice(0);
      for (const operation of batch) scheduledOperations.add(operation);
      try {
        for (const operation of batch) {
          if (epoch !== roomEpoch) break;
          if (retryTimers.has(operation)) deferOperation(operation);
          else await processOperation(operation);
          scheduledOperations.delete(operation);
        }
      } finally {
        for (const operation of batch) scheduledOperations.delete(operation);
      }
    }).catch(console.error);
    return operationQueue;
  }

  function applyRoomSnapshot(snapshot, joining = false) {
    if (snapshot.protocolVersion !== COLLABORATION_PROTOCOL_VERSION) {
      throw new Error('A sala usa uma versão de protocolo incompatível.');
    }
    // A temporary room gets its initial content from CreateTemporaryRoom, not
    // from the local edit journal. A reconnect keeps the room's own queue.
    if (joining && !activeRoom && snapshot.temporaryRoom) resetEntityOperations();
    modelControls.cancel('models.cancel');
    for (const id of activeEdits.keys()) cancelContinuousEdit(id);
    cancelLocalInputs();
    const sameRoom = activeRoom?.roomId === snapshot.roomId;
    sceneControls.applySharedSnapshot(snapshot.entities, sameRoom);
    serverEntities.clear();
    for (const entity of snapshot.entities) {
      serverEntities.set(entity.id, entity);
    }
    activeRoom = { roomId: snapshot.roomId, temporaryRoom: snapshot.temporaryRoom };
    roomDialog.setLocked(true);
    roomPanel.setRoom(snapshot, collaborationClient?.temporaryInvite?.code);
    participants.clear();
    for (const participant of snapshot.participants) participants.set(participant.id, participant);
    editLocks.clear();
    for (const lock of snapshot.locks) editLocks.set(lock.entityId, lock);
    lightingControls.cancel();
    const ready = Boolean(collaborationClient?.connected);
    lightingSession.resume(snapshot.lighting, ready);
    particleControls.cancel();
    particleSession.resume(snapshot.particles, ready);
    for (const entity of snapshot.entities) restoreServerEntity(entity.id, false);
    renderEntityList();
    syncSelectedEntity();
    renderParticipants();
    if (!joining && ready) void flushPendingOperations();
  }

  function createCollaborationClient(CollaborationClient, temporaryInvite) {
    if (collaborationClient) return collaborationClient;
    const handlers = {
      keepTransportAfterRoomFailure: () => chatSession.wantsGlobal,
      onTransportState: (state) => chatSession.transport(state),
      prepareRoomEvent(event, message, deliverySignal) {
        const entities = event === 'onEntityUpserted' ? [message] :
          (event === 'onSnapshot' || event === 'onEnvironment') ? message.entities : [];
        if (!entities.length) return;
        const epoch = roomEpoch;
        const models = prepareCatalogModels(entities, modelLibrary, isCatalogModel, deliverySignal);
        const pending = entities.filter(entity => {
          const id = entity.modelAppearance?.material?.textureId;
          return id && !roomAppearanceTextures.has(id);
        });
        if (!pending.length) return models;
        return Promise.resolve(models).then(async () => {
          const release = await sceneControls.prepareAppearanceTextures(pending, deliverySignal);
          if (!release) return;
          if (deliverySignal.aborted || signal.aborted || roomEpoch !== epoch) {
            release();
            return;
          }
          for (const entity of pending) roomAppearanceTextures.add(entity.modelAppearance.material.textureId);
          releaseRoomAppearance.push(release);
        });
      },
      onRoomLoadError(error) {
        showOperation(error instanceof GraphicValidationError ? error.key : backendErrorKey(error), error.values);
      },
      onStatus: setCollaborationStatus,
      onSnapshot: applyRoomSnapshot,
      onRoomEnded: finishTemporaryRoom,
      onRoomReady() {
        renderParticipants();
        lightingSession.activate();
        particleSession.activate();
        if (collaborationDialog.open) collaborationDialog.close();
        void flushPendingOperations();
      },
      onEnvironment: (change) => applyEnvironmentChange(change, true),
      onLighting: lightingSession.accept,
      onParticles: particleSession.accept,
      onParticipantJoined: (participant) => {
        participants.set(participant.id, participant);
        renderParticipants();
      },
      onParticipantLeft: (participantId) => {
        participants.delete(participantId);
        renderParticipants();
      },
      onEntityUpserted: (entity) => {
        serverEntities.set(entity.id, entity);
        restoreServerEntity(entity.id);
      },
      onEntityPreviewed: (entity) => {
        if (serverEntities.has(entity.id) && !activeEdits.has(entity.id)) {
          const pointPreviewChanged = sceneControls.applyRemoteTransformPreview(entity);
          if (pointPreviewChanged && sceneControls.getSelectedEntity()?.id === entity.id) panel.syncPointEditors();
        }
      },
      onEntityDeleted: (entityId) => {
        serverEntities.delete(entityId);
        cancelContinuousEdit(entityId);
        cancelLocalInputs(entityId);
        editLocks.delete(entityId);
        sceneControls.removeSharedEntity(entityId);
        renderEntityList();
      },
      onLockChanged: (lock) => {
        const ownLock = editLocks.get(lock.entityId)?.participantId === collaborationClient.connection.connectionId;
        if (!lock.participantId) {
          editLocks.delete(lock.entityId);
          sceneControls.clearRemoteTransformPreview(lock.entityId);
        } else {
          editLocks.set(lock.entityId, lock);
        }
        if (ownLock && lock.participantId !== collaborationClient.connection.connectionId) {
          const edit = activeEdits.get(lock.entityId);
          if (!edit || edit.leaseReady) {
            collaborationClient.heldLocks.delete(lock.entityId);
            cancelContinuousEdit(lock.entityId);
          }
        }
        updatePresence(lock.entityId);
        renderEntityList();
        syncSelectedEntity();
        if (!lock.participantId && collaborationClient?.connected && pendingOperations.length > 0) {
          void flushPendingOperations().catch((error) => {
            showOperation(backendErrorKey(error));
          });
        }
      },
      onLockLost: (entityId) => {
        cancelContinuousEdit(entityId);
        restoreServerEntity(entityId);
        if (sceneControls.getSelectedEntity()?.id === entityId) syncSelectedEntity();
        showOperation('recovery.lockLost');
      },
      onTransportError: (error) => {
        showOperation(backendErrorKey(error));
      },
    };
    const client = new CollaborationClient(Object.fromEntries(Object.entries(handlers).map(([event, handler]) =>
      [event, (...args) => {
        if (collaborationClient === client && !signal.aborted) return handler(...args);
      }],
    )), { temporaryInvite });
    collaborationClient = client;
    return client;
  }

  function beginContinuousEdit(id, cancel) {
    if (activeEdits.has(id)) return null;
    const client = collaborationClient;
    const connectionId = client?.connection.connectionId;
    const epoch = roomEpoch;
    const edit = {
      before: sceneControls.serializeEntity(id), cancel,
      current: () => epoch === roomEpoch && activeEdits.get(id) === edit && !signal.aborted,
      connected: () => client === collaborationClient && client?.connected &&
        client.connection.connectionId === connectionId,
    };
    activeEdits.set(id, edit);
    if (edit.connected()) {
      previews.start(id);
      edit.acquisition = operationQueue.then(async () => {
        if (!edit.current() || !edit.connected()) return false;
        const lock = await client.acquireEditLock(id);
        if (!lock.granted) {
          throw new GraphicValidationError(lock.ownerName ? 'recovery.lockedBy' : 'recovery.locked',
            'Bloqueio do objeto não concedido.', lock.ownerName ? { name: lock.ownerName } : undefined);
        }
        if (!edit.current() || !edit.connected()) return false;
        edit.leaseReady = true;
        return true;
      }).catch((error) => {
        if (edit.current()) {
          cancelContinuousEdit(id);
          if (error instanceof GraphicValidationError) showOperation(error.key, error.values);
          else showOperation(backendErrorKey(error));
        }
        return false;
      });
      operationQueue = edit.acquisition;
    }
    return edit;
  }

  function cancelContinuousEdit(id) {
    const edit = activeEdits.get(id);
    if (!edit) return;
    edit.cancel();
    if (edit.current()) endContinuousEdit(id, edit);
  }

  function endContinuousEdit(id, edit, finalEntity, pointEdit = false) {
    if (!edit?.current()) return;
    previews.end(id);
    activeEdits.delete(id);
    const client = collaborationClient;
    if (finalEntity) enqueueOperation({
      kind: 'update', entity: finalEntity, before: edit.before, final: true,
      pointLease: pointEdit ? () => edit.connected() && client.heldLocks.has(id) : null,
    });
    restoreServerEntity(id);
    operationQueue = operationQueue.then(async () => {
      if (edit.connected() && !activeEdits.has(id) && client.heldLocks.has(id)) await client.releaseEditLock(id);
    }).catch((error) => showOperation(backendErrorKey(error)));
  }

  function beginPointEdit(entity, cancel) {
    if (!roomRequested) return null;
    if (!collaborationConnected || !serverEntities.has(entity.id) || isLockedByAnother(entity.id)) return false;
    const id = entity.id;
    const edit = beginContinuousEdit(id, cancel);
    if (!edit) return false;
    edit.point = true;
    return {
      preview(snapshot) { if (edit.current()) previews.push(snapshot); },
      cancel() { endContinuousEdit(id, edit); },
      commit(snapshot) {
        previews.end(id);
        void edit.acquisition.then((acquired) => endContinuousEdit(id, edit, acquired ? snapshot : null, true));
      },
    };
  }

  sceneControls.setCollaborationHandlers({
    onEntityCreated: (entity) => {
      if (entity.id !== '00000000-0000-4000-8000-000000000001') {
        enqueueOperation(createEntityIntent(entity));
      }
    },
    onEntityDeleted: (id) => {
      const task = enqueueOperation({ kind: 'delete', id });
      renderEntityList();
      return task;
    },
    onEntityChanged: publishEntity,
    onEditStateChange: (entityId, editing, finalEntity) => {
      if (sceneControls.getEntity(entityId)?.privateModel) return;
      if (editing) {
        if (!beginContinuousEdit(entityId, sceneControls.cancelTransformEdit)) return false;
      } else {
        endContinuousEdit(entityId, activeEdits.get(entityId), finalEntity);
        panel.refreshEducation('transforms');
      }
    },
  });

  sceneControls.setSelectionChangeHandler(() => {
    const selectedId = sceneControls.getSelectedEntity()?.id;
    for (const [id, edit] of activeEdits) {
      if (edit.point && id !== selectedId) cancelContinuousEdit(id);
    }
    renderEntityList();
    syncSelectedEntity();
  });

  function openCollaboration() {
    if (!roomRequested && displayedInviteHash !== location.hash) {
      displayedInviteHash = location.hash;
      roomDialog.setInvitation(readTemporaryInvite(displayedInviteHash));
    }
    roomDialog.open();
    void roomDialog.refreshAvailability(availability);
  }

  collaborationOpenButton.addEventListener('click', openCollaboration, { signal });
  window.addEventListener('hashchange', () => {
    if (roomRequested) return;
    if (!readTemporaryInvite(location.hash)) {
      displayedInviteHash = location.hash;
      roomDialog.setInvitation(null);
    } else if (!document.querySelector('dialog[open]:not(#collaboration-dialog)')) {
      openCollaboration();
    }
  }, { signal });
  collaborationDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    useLocalButton.click();
  }, { signal });

  const localModeExit = bindLocalModeExit(leaveRoomButton, useLocalButton, {
    dialog: collaborationDialog,
    hasPending: hasPendingRoomOperations,
    confirm: (message) => window.confirm(message),
    leave: returnToLocal,
  }, signal);

  function hasPendingRoomOperations() {
    return pendingOperations.length > 0 ||
      [...scheduledOperations].some((operation) => operation.final !== false && !operation.confirmed) ||
      activeEdits.size > 0 || lightingSession.pending || particleSession.pending ||
      Boolean(unresolvedEnvironment || creationClient);
  }

  function resetEntityOperations() {
    for (const id of activeEdits.keys()) cancelContinuousEdit(id);
    roomEpoch += 1;
    operationQueue = Promise.resolve();
    pendingOperations.length = 0;
    scheduledOperations.clear();
    for (const timer of retryTimers.values()) clearTimeout(timer);
    retryTimers.clear();
    editJournal.clear();
    provisionalCreations.clear();
  }

  function finishTemporaryRoom({ roomId, reason }) {
    if (!activeRoom?.temporaryRoom || activeRoom.roomId !== roomId || signal.aborted) return;
    const pending = hasPendingRoomOperations();
    try {
      const source = currentExportSource();
      endedScene = {
        document: createSceneExport(source), suggestedName: source.suggestedName,
        pending: source.pending, privateNames: source.privateNames,
      };
    } catch {
      endedScene = null;
    }
    returnToLocal({ ended: true });
    endingNotice = { reason, pending };
    renderEndingNotice();
    endedExportButton.hidden = !endedScene;
    roomEndPanel.hidden = false;
  }

  function returnToLocal({ ended = false } = {}) {
    if (roomRequested) setCollaborationStatus('leaving', 'Saindo da colaboração…');
    const client = collaborationClient;
    const keepTransport = chatSession.wantsGlobal;
    if (!keepTransport) collaborationClient = null;
    creationClient = null;
    const confirmedSettings = activeRoom ? [lightingSession.confirmed, particleSession.confirmed] : null;
    if (activeRoom) {
      cancelLocalInputs();
      sceneControls.cancelAppearanceDrafts();
      sceneControls.cancelTransformEdit();
      sceneControls.applySharedSnapshot([...serverEntities.values()], true);
    }
    roomAppearanceTextures.clear();
    for (const release of releaseRoomAppearance.splice(0)) release();
    activeRoom = null;
    roomPanel.setRoom(null);
    roomDialog.setLocked(false);
    if (creationAttempt?.result) creationAttempt = null;
    if (roomRequested) resetEntityOperations();
    roomRequested = false;
    unresolvedEnvironment = null;
    environmentRetryAt = 0;
    connectionAttemptId += 1;
    connectionAttemptInProgress = false;
    collaborationDialog.close();
    deleteConfirmation.cancel();
    modelControls.cancel('models.cancel');
    lightingSession.leave();
    particleSession.leave();
    if (confirmedSettings) {
      lightingSession.replaceLocal(confirmedSettings[0]);
      particleSession.replaceLocal(confirmedSettings[1]);
    }
    participants.clear();
    editLocks.clear();
    modelControls.setParked(sceneControls.setPrivateModelsVisible(true));
    renderParticipants();
    renderEntityList();
    syncSelectedEntity();
    setCollaborationStatus('disconnected', 'Desconectado');
    showCollaborationMessage('');
    serverEntities.clear();
    collaborationOpenButton.focus();
    if (client) {
      // Serialize the next room admission with the previous departure on the shared connection.
      transportTransition = transportTransition.then(async () => {
        if (!keepTransport) await client.stop();
        else {
          try { await client.leaveScene({ ended }); }
          catch { await client.stop(); }
        }
      }).catch(() => {});
    }
  }

  collaborationForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (connectionAttemptInProgress) return;
    if (sceneControls.hasAppearanceDraft()) {
      showOperation('modelAppearance.loading');
      return;
    }

    const choice = roomDialog.values();
    displayName = choice.displayName;
    if (!displayName || (choice.mode === 'create' && !choice.name) ||
        (choice.mode === 'join' && !isRoomCode(choice.code))) {
      const key = !displayName ? 'dialog.requiredDisplayName' :
        choice.mode === 'create' ? 'dialog.requiredRoomName' : 'dialog.invalidCode';
      showCollaborationMessage(t(key), key);
      return;
    }
    let seedDocument;
    if (!activeRoom && choice.mode === 'create') {
      try {
        if (choice.seedType === 'file') {
          if (!choice.seed) throw new GraphicValidationError('interface.chooseFile', 'Selecione um arquivo de cena válido.');
          seedDocument = choice.seed;
        } else if (choice.seedType === 'current') {
          const source = currentExportSource();
          if (source.privateNames.length && !window.confirm(
            t('recovery.omittedModels', { names: i18n.list(source.privateNames) }),
          )) return;
          seedDocument = createSceneExport(source);
          parseSceneDocument(seedDocument);
        }
        if (seedDocument) checkSharedSceneSize(seedDocument);
      } catch (error) {
        showCollaborationMessage(sceneFileMessage(error));
        return;
      }
    }

    requestedMode = activeRoom ? requestedMode : choice.mode;
    roomEndPanel.hidden = true;
    endedScene = null;
    roomRequested = true;
    syncSelectedEntity();
    connectionAttemptInProgress = true;
    modelControls.cancel('models.cancel');
    modelControls.setParked(sceneControls.setPrivateModelsVisible(false));
    const attemptId = ++connectionAttemptId;
    const current = () => attemptId === connectionAttemptId && !signal.aborted;
    setCollaborationStatus('connecting', 'Conectando à sala…');
    showCollaborationMessage('');
    try {
      const { CollaborationClient } = await import('./collaboration.js');
      await transportTransition;
      if (!current()) return;

      const client = createCollaborationClient(CollaborationClient);
      let target = null;
      if (!activeRoom) {
        if (choice.mode === 'join') target = { code: choice.code, roomId: choice.expectedRoomId };
        if (choice.mode === 'create') {
          const seedKey = seedDocument ? JSON.stringify(seedDocument) : '';
          if (!creationAttempt || creationAttempt.request.name !== choice.name ||
              creationAttempt.request.displayName !== displayName || creationAttempt.seedKey !== seedKey) {
            const request = createTemporaryRoomRequest(choice.name, displayName);
            if (seedDocument) request.scene = seedDocument;
            creationAttempt = { request, seedKey };
          }
          const draft = creationAttempt;
          if (!draft.result) {
            const creator = client;
            creationClient = creator;
            try {
              showCollaborationMessage(t('dialog.creating'), 'dialog.creating');
              draft.result = await creator.createTemporaryRoom(draft.request);
            } finally {
              if (creationClient === creator) creationClient = null;
            }
          }
          if (!current()) return;
          target = { code: draft.result.code, roomId: draft.result.roomId };
        }
        client.setRoomTarget(target);
      }
      const seed = target || activeRoom ? { snapshots: [], creations: [] } :
        initialRoomSeed(sceneControls.getSharedEntities(), provisionalCreations);
      await client.connect(displayName, seed.snapshots, seed.creations);
      if (current()) {
        showCollaborationMessage('');
        collaborationDialog.close();
      }
    } catch (error) {
      if (!current() || error.name === 'AbortError') return;
      if (!activeRoom && choice.mode === 'create') {
        modelControls.setParked(sceneControls.setPrivateModelsVisible(true));
        renderEntityList();
      }
      if (!['unavailable', 'error'].includes(collaborationStatus.dataset.state)) {
        setCollaborationStatus('error', 'Não foi possível entrar na sala.');
      }
      const result = classifyRoomFailure(error);
      if (choice.mode === 'create' && result.terminal && !creationAttempt?.result) creationAttempt = null;
      const key = backendErrorKey(error);
      showCollaborationMessage(t(key), key);
    } finally {
      if (current()) {
        connectionAttemptInProgress = false;
        roomDialog.setBusy(false);
        if (allowsPrivate()) modelControls.setParked(sceneControls.setPrivateModelsVisible(true));
        else modelControls.sync();
      }
    }
  }, { signal });

  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) disposePage();
  }, { signal });

  if (readTemporaryInvite(location.hash)) openCollaboration();

} catch (error) {
  pageLifetime.abort();
  disposePage?.();
  console.error('Não foi possível inicializar o WebGL.', error);
  message.hidden = false;
  container.classList.add('scene-container--unsupported');
  document.querySelectorAll('button, input').forEach((control) => {
    control.disabled = true;
  });
}
