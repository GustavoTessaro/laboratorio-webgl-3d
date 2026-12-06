import { classifyRoomFailure } from './room-operation-result.js';
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';

import { COLLABORATION_PROTOCOL_VERSION } from './collaboration-protocol.js';
import { rememberManagement, managementFor } from './temporary-room-access.js';
import { createRoomDelivery } from './room-delivery.js';
import { classifyJoinFailure, recoverRoom, ROOM_RECOVERY_TIMEOUT, untilAborted } from './room-recovery.js';
import { HUB_URL } from './collaboration-availability.js';

export { COLLABORATION_PROTOCOL_VERSION, COLLABORATION_ROOM_ID } from './collaboration-protocol.js';
export { fetchRoomAvailability } from './collaboration-availability.js';

export class CollaborationClient {
  constructor(handlers = {}, { connection, retryDelays, wait, recoveryTimeoutMs = ROOM_RECOVERY_TIMEOUT,
    temporaryInvite = null } = {}) {
    if (!connection && !HUB_URL) {
      throw new Error('Configure VITE_COLLABORATION_URL para habilitar a colaboração.');
    }
    if (!connection && !import.meta.env?.DEV) {
      let hubUrl;
      try {
        hubUrl = new URL(HUB_URL);
      } catch {
        throw new Error('VITE_COLLABORATION_URL deve ser uma URL HTTPS absoluta.');
      }
      if (hubUrl.protocol !== 'https:' || hubUrl.pathname !== '/hubs/laboratory') {
        throw new Error('VITE_COLLABORATION_URL deve usar HTTPS e terminar em /hubs/laboratory.');
      }
    }

    this.handlers = handlers;
    this.joined = false;
    this.sceneRequested = false;
    this.hydrating = false;
    this.recoveryOptions = { retryDelays, wait, recoveryTimeoutMs };
    this.recovery = null;
    this.displayName = '';
    this.initialEntities = [];
    this.initialCreations = [];
    this.temporaryInvite = temporaryInvite ? Object.freeze({ ...temporaryInvite }) : null;
    this.admittedRoomId = this.temporaryInvite?.roomId ?? null;
    this.connectPromise = null;
    this.joinPromise = null;
    this.lastSnapshot = null;
    this.connectionGeneration = 0;
    this.stopPromise = null;
    this.heldLocks = new Set();
    this.pendingLocks = new Map();
    this.queuedRoomEvents = [];
    this.renewalTimer = null;
    this.connection = connection ?? new HubConnectionBuilder()
      .withUrl(HUB_URL)
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(LogLevel.Warning)
      .build();

    this.delivery = createRoomDelivery({
      prepare: (event, value, signal) => this.handlers.prepareRoomEvent?.(event, value, signal),
      apply: (event, value) => this.handlers[event]?.(value),
      onError: (error) => {
        this.joined = false;
        this.handlers.onStatus?.('error', 'Não foi possível carregar a cena compartilhada. Entre na sala para tentar novamente.');
        this.handlers.onRoomLoadError?.(error);
      },
    });
    const orderedRoomEvent = (event, handler) => this.connection.on(event, (value) => {
      if (event === 'EnvironmentReconciled' && this.admittedRoomId && value?.roomId !== this.admittedRoomId) return;
      if (this.joined || this.hydrating) this.delivery.push(handler, value);
      else if (this.joinPromise && !this.delivery.signal.aborted) this.queuedRoomEvents.push([handler, value]);
    });
    orderedRoomEvent('ParticipantJoined', 'onParticipantJoined');
    orderedRoomEvent('ParticipantUpdated', 'onParticipantJoined');
    orderedRoomEvent('ParticipantLeft', 'onParticipantLeft');
    orderedRoomEvent('EntityUpserted', 'onEntityUpserted');
    orderedRoomEvent('EntityPreviewed', 'onEntityPreviewed');
    orderedRoomEvent('EntityDeleted', 'onEntityDeleted');
    orderedRoomEvent('RoomLightingChanged', 'onLighting');
    orderedRoomEvent('RoomParticlesChanged', 'onParticles');
    orderedRoomEvent('EnvironmentApplied', 'onEnvironment');
    orderedRoomEvent('EnvironmentReconciled', 'onSnapshot');
    orderedRoomEvent('LockChanged', 'onLockChanged');
    orderedRoomEvent('LockExpired', 'onLockChanged');
    this.connection.on('TemporaryRoomEnded', ({ roomId, reason }) => {
      if (this.temporaryInvite && roomId === this.admittedRoomId && (this.joined || this.joinPromise))
        this.handlers.onRoomEnded?.({ roomId, reason });
    });
    this.connection.onreconnecting(() => {
      this.invalidateRoom();
      this.handlers.onTransportState?.('reconnecting');
      if (this.sceneRequested) this.handlers.onStatus?.('reconnecting', 'Reconectando à colaboração…');
    });
    this.connection.onreconnected(() => {
      if (this.connection.state !== HubConnectionState.Connected) return;
      this.handlers.onTransportState?.('connected');
      if (this.sceneRequested) return this.recoverCurrentRoom(true).catch(() => {});
    });
    this.connection.onclose(() => {
      this.invalidateRoom();
      this.handlers.onTransportState?.('disconnected');
      if (!this.stopping && this.sceneRequested) {
        this.handlers.onStatus?.('unavailable', 'Não foi possível restabelecer a conexão. Tente novamente.');
      }
    });
  }

  invalidateRoom() {
    this.connectionGeneration += 1;
    this.recovery?.controller.abort();
    this.recovery = null;
    this.joined = this.hydrating = false;
    this.delivery.reset();
    this.joinPromise = null;
    this.queuedRoomEvents.length = 0;
    this.heldLocks.clear();
    this.pendingLocks.clear();
    this.stopRenewal();
  }

  recoverCurrentRoom(restoring) {
    if (this.recovery) return this.recovery.task;
    const generation = this.connectionGeneration;
    const controller = new AbortController();
    const { signal } = controller;
    const { recoveryTimeoutMs, retryDelays, wait } = this.recoveryOptions;
    const timeout = new Error('O tempo de recuperação automática foi esgotado.');
    timeout.name = 'TimeoutError';
    const timer = setTimeout(() => controller.abort(timeout), recoveryTimeoutMs);
    this.handlers.onStatus?.('joining', restoring ? 'Ingressando novamente na sala…' : 'Ingressando na sala…');
    const task = recoverRoom(() => this.joinRoom(generation, signal, restoring), {
      signal, retryDelays, wait,
      canRetry: () => this.connection.state === HubConnectionState.Connected,
      onWaiting: (reason) => this.handlers.onStatus?.('waiting', reason === 'rate'
        ? 'Aguarde antes de tentar outro ingresso…'
        : 'Aguardando disponibilidade da sala…'),
    }).catch(async (error) => {
      if (generation !== this.connectionGeneration) throw error;
      const outcome = classifyJoinFailure(error);
      if (['expired', 'closed'].includes(outcome) && this.lastSnapshot?.temporaryRoom) {
        this.handlers.onRoomEnded?.({ roomId: this.admittedRoomId, reason: outcome });
        throw error;
      }
      const recoveredLater = ['transient', 'offline', 'timeout', 'ambiguous', 'rate'].includes(outcome);
      if (outcome !== 'cancelled') {
        // Retire only the graphical admission when Global still owns the transport.
        if (this.handlers.keepTransportAfterRoomFailure?.()) {
          try { await this.leaveScene({ preserveTarget: true }); }
          catch { await this.stop().catch(() => {}); }
        } else await this.stop().catch(() => {});
        const detail = classifyRoomFailure(error).message;
        const message = ['protocol', 'capacity'].includes(outcome) ? detail :
          recoveredLater ? 'A recuperação automática foi encerrada. Tente novamente ou volte ao modo local.' :
          'Não foi possível ingressar na sala. ' + detail;
        this.handlers.onStatus?.(recoveredLater ? 'unavailable' : 'error', message);
      }
      throw error;
    }).finally(() => {
      clearTimeout(timer);
      if (this.recovery?.controller === controller) this.recovery = null;
    });
    this.recovery = { controller, task };
    return task;
  }

  get connected() {
    return this.joined && this.connection.state === HubConnectionState.Connected;
  }

  async connect(displayName, initialEntities, initialCreations = []) {
    if (this.stopPromise) {
      const pendingConnect = this.connectPromise;
      await this.stopPromise;
      if (pendingConnect) {
        try {
          await pendingConnect;
        } catch (error) {
          if (error.name !== 'AbortError') throw error;
        }
      }
    }
    if (this.recovery) return this.recovery.task;
    if (this.connectPromise) return this.connectPromise;
    if (this.connected && this.lastSnapshot) return this.lastSnapshot;

    this.sceneRequested = true;
    this.displayName = displayName;
    this.initialEntities = initialEntities;
    this.initialCreations = initialCreations;
    const generation = ++this.connectionGeneration;
    const attempt = this.connectAndJoin(generation);
    this.connectPromise = attempt;
    try {
      return await attempt;
    } finally {
      if (this.connectPromise === attempt) this.connectPromise = null;
    }
  }

  async joinRoom(generation, signal, restoring) {
    if (generation !== this.connectionGeneration) {
      throw new DOMException('A tentativa de conexão foi cancelada.', 'AbortError');
    }
    if (this.connection.state !== HubConnectionState.Connected) {
      throw new Error('A conexão SignalR ainda não está pronta para entrar na sala.');
    }
    if (this.joinPromise) return this.joinPromise;
    if (this.joined && this.lastSnapshot) return this.lastSnapshot;

    this.delivery.reset();
    const firstDelivery = this.delivery.signal;
    this.queuedRoomEvents.length = 0;
    const invocation = this.temporaryInvite
      ? this.connection.invoke('JoinTemporaryRoom', COLLABORATION_PROTOCOL_VERSION, {
        code: this.temporaryInvite.code, displayName: this.displayName, expectedRoomId: this.admittedRoomId,
      })
      : this.connection.invoke(
      'JoinRoom',
      this.displayName,
      COLLABORATION_PROTOCOL_VERSION,
      this.initialEntities,
      this.initialCreations,
    );
    const request = invocation.catch((cause) => {
      const error = new Error(cause?.message ?? String(cause), { cause });
      error.joinOutcome = classifyJoinFailure(cause, true);
      throw error;
    });
    const attempt = untilAborted(request, signal).then(async (snapshot) => {
      signal.throwIfAborted();
      if (snapshot.protocolVersion !== COLLABORATION_PROTOCOL_VERSION) {
        throw new Error('[ROOM:protocol] A sala usa uma versão incompatível. Atualize a página.');
      }
      if (this.temporaryInvite && (!snapshot.temporaryRoom ||
          (this.admittedRoomId && snapshot.roomId !== this.admittedRoomId))) {
        throw new Error('[ROOM:validation] O convite não corresponde à sala original.');
      }
      if (this.temporaryInvite) this.admittedRoomId = snapshot.roomId;
      this.handlers.onStatus?.('hydrating', 'Recuperando a cena compartilhada…');
      const loading = this.handlers.prepareRoomEvent?.('onSnapshot', snapshot, firstDelivery);
      if (loading) await untilAborted(loading, signal);
      signal.throwIfAborted();
      firstDelivery.throwIfAborted();
      this.hydrating = true;
      this.handlers.onSnapshot?.(snapshot, true);
      for (const [handler, value] of this.queuedRoomEvents.splice(0)) this.delivery.push(handler, value);
      await untilAborted(this.delivery.drain(), signal);
      firstDelivery.throwIfAborted();
      signal.throwIfAborted();
      this.hydrating = false;
      this.joined = true;
      this.lastSnapshot = snapshot;
      this.handlers.onStatus?.('connected', restoring
        ? 'Colaboração restabelecida.'
        : 'Conectado');
      this.handlers.onRoomReady?.();
      if (this.temporaryInvite && managementFor(this.admittedRoomId)) {
        void this.authorizeTemporaryRoomClosure().catch(() => {});
      }
      return snapshot;
    }).catch((error) => {
      if (generation === this.connectionGeneration) {
        this.hydrating = this.joined = false;
        this.delivery.reset();
        this.queuedRoomEvents.length = 0;
      }
      throw error;
    });
    this.joinPromise = attempt;
    try {
      return await attempt;
    } finally {
      if (this.joinPromise === attempt) this.joinPromise = null;
    }
  }

  async connectAndJoin(generation) {
    const restoring = Boolean(this.lastSnapshot);
    if (this.connection.state === HubConnectionState.Disconnected) {
      this.handlers.onStatus?.('connecting', 'Conectando ao transporte…');
      try {
        await this.startTransport();
      } catch (error) {
        if (generation !== this.connectionGeneration) {
          throw new DOMException('A tentativa de conexão foi cancelada.', 'AbortError');
        }
        const result = classifyRoomFailure(error);
        this.handlers.onStatus?.('unavailable', result.status === 'rate' || result.status === 'capacity'
          ? result.message : 'Não foi possível conectar ao transporte. Tente novamente.');
        throw error;
      }
    }
    if (generation !== this.connectionGeneration) {
      throw new DOMException('A tentativa de conexão foi cancelada.', 'AbortError');
    }
    if (this.connection.state !== HubConnectionState.Connected) {
      throw new Error('A conexão SignalR não chegou ao estado conectado.');
    }
    return this.recoverCurrentRoom(restoring);
  }

  async acquireEditLock(entityId) {
    if (!this.connected) return { granted: false, reason: 'A colaboração está desconectada.' };
    if (this.heldLocks.has(entityId)) return { granted: true };
    if (this.pendingLocks.has(entityId)) return this.pendingLocks.get(entityId);

    const connectionId = this.connection.connectionId;
    const request = this.connection.invoke('AcquireEditLock', entityId)
      .then((result) => {
        if (!this.connected || connectionId !== this.connection.connectionId) {
          return { granted: false, reason: 'A conexão mudou durante o bloqueio.' };
        }
        if (result.granted) {
          this.heldLocks.add(entityId);
          this.startRenewal();
        }
        return result;
      })
      .finally(() => {
        if (this.pendingLocks.get(entityId) === request) this.pendingLocks.delete(entityId);
      });
    this.pendingLocks.set(entityId, request);
    return request;
  }

  async releaseEditLock(entityId) {
    this.heldLocks.delete(entityId);
    if (this.connected) await this.connection.invoke('ReleaseEditLock', entityId);
    if (this.heldLocks.size === 0) this.stopRenewal();
  }

  async invokeConfirmed(method, ...args) {
    const signal = this.delivery.signal;
    const result = await this.invokeReady(method, ...args);
    signal.throwIfAborted();
    await this.delivery.drain();
    signal.throwIfAborted();
    return result;
  }

  createEntity(command) {
    return this.invokeConfirmed('CreateEntity', command);
  }

  updateEntity(edit) {
    return edit.final ? this.invokeConfirmed('UpdateEntity', edit) : this.invokeReady('UpdateEntity', edit);
  }

  updateLighting({ group, patch }) {
    return this.invokeReady('UpdateLighting', group, patch);
  }

  updateParticles(command) {
    return this.invokeReady('UpdateParticles', command);
  }

  applyEnvironment(command) {
    const credential = this.temporaryInvite && command.mode === 'replace' &&
      managementFor(this.admittedRoomId);
    return this.invokeConfirmed('ApplyEnvironment', credential ?
      { ...command, managementCredential: credential } : command);
  }

  async createTemporaryRoom(request) {
    const generation = this.connectionGeneration;
    await this.startTransport();
    if (generation !== this.connectionGeneration) throw new DOMException('Conexão encerrada.', 'AbortError');
    const result = await this.connection.invoke('CreateTemporaryRoom', COLLABORATION_PROTOCOL_VERSION, request);
    if (generation !== this.connectionGeneration) throw new DOMException('Conexão encerrada.', 'AbortError');
    rememberManagement(result.roomId, result.managementCredential);
    return result;
  }

  async startTransport() {
    if (this.stopPromise) await this.stopPromise;
    if (this.startPromise) return this.startPromise;
    if (this.connection.state === HubConnectionState.Connected) return;
    const attempt = this.connection.start();
    this.startPromise = attempt;
    try {
      await attempt;
      this.handlers.onTransportState?.('connected');
    } finally {
      if (this.startPromise === attempt) this.startPromise = null;
    }
  }

  setRoomTarget(invite) {
    this.temporaryInvite = invite ? Object.freeze({ ...invite }) : null;
    this.admittedRoomId = invite?.roomId ?? null;
    this.lastSnapshot = null;
  }

  async leaveScene({ ended = false, preserveTarget = false } = {}) {
    this.sceneRequested = false;
    this.invalidateRoom();
    if (!preserveTarget) this.setRoomTarget(null);
    if (!ended && this.connection.state === HubConnectionState.Connected) {
      try { await this.connection.invoke('LeaveRoom'); }
      catch (error) {
        if (!/\[ROOM:(validation|expired|closed)\]/.test(String(error?.message))) throw error;
      }
    }
  }

  authorizeTemporaryRoomClosure() {
    return this.invokeReady('AuthorizeTemporaryRoomClosure', managementFor(this.admittedRoomId));
  }

  closeTemporaryRoom() {
    return this.invokeReady('CloseTemporaryRoom', this.admittedRoomId, managementFor(this.admittedRoomId));
  }

  async deleteEntity(entityId) {
    await this.invokeConfirmed('DeleteEntity', entityId);
    this.heldLocks.delete(entityId);
    if (this.heldLocks.size === 0) this.stopRenewal();
  }

  async invokeReady(method, ...args) {
    if (!this.connected) throw new Error('[ROOM:transient] A sala ainda não está pronta.');
    const generation = this.connectionGeneration;
    try { return await this.connection.invoke(method, ...args); }
    catch (error) {
      const { status } = classifyRoomFailure(error);
      if (generation === this.connectionGeneration && this.temporaryInvite && ['expired', 'closed'].includes(status)) {
        this.handlers.onRoomEnded?.({ roomId: this.admittedRoomId, reason: status });
      }
      throw error;
    }
  }

  async stop() {
    if (this.stopPromise) return this.stopPromise;
    this.sceneRequested = false;
    this.stopping = true;
    this.invalidateRoom();
    const attempt = this.stopConnection();
    this.stopPromise = attempt;
    try {
      await attempt;
    } finally {
      if (this.stopPromise === attempt) this.stopPromise = null;
      this.stopping = false;
    }
  }

  async stopConnection() {
    if (this.connection.state !== HubConnectionState.Disconnected) {
      await this.connection.stop();
    }
  }

  startRenewal() {
    if (this.renewalTimer) return;
    this.renewalTimer = window.setInterval(async () => {
      if (!this.connected) return;
      const connectionId = this.connection.connectionId;
      for (const entityId of this.heldLocks) {
        try {
          const renewed = await this.connection.invoke('RenewEditLock', entityId);
          if (!this.connected || connectionId !== this.connection.connectionId) return;
          if (!renewed) {
            this.heldLocks.delete(entityId);
            this.handlers.onLockLost?.(entityId);
          }
        } catch (error) {
          if (classifyRoomFailure(error).status !== 'rate') this.handlers.onTransportError?.(error);
        }
      }
      if (this.heldLocks.size === 0) this.stopRenewal();
    }, 6000);
  }

  stopRenewal() {
    if (!this.renewalTimer) return;
    window.clearInterval(this.renewalTimer);
    this.renewalTimer = null;
  }
}
