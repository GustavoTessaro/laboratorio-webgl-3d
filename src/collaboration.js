import { classifyRoomFailure } from './room-operation-result.js';
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';

import { COLLABORATION_PROTOCOL_VERSION } from './collaboration-protocol.js';
import { createRoomDelivery } from './room-delivery.js';

export { COLLABORATION_PROTOCOL_VERSION, COLLABORATION_ROOM_ID } from './collaboration-protocol.js';
const HUB_URL = import.meta.env.VITE_COLLABORATION_URL?.trim()
  || (import.meta.env.DEV ? 'http://localhost:5080/hubs/laboratory' : null);

export class CollaborationClient {
  constructor(handlers = {}) {
    if (!HUB_URL) {
      throw new Error('Configure VITE_COLLABORATION_URL para habilitar a colaboração.');
    }
    if (!import.meta.env.DEV) {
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
    this.displayName = '';
    this.initialEntities = [];
    this.connectPromise = null;
    this.joinPromise = null;
    this.lastSnapshot = null;
    this.connectionGeneration = 0;
    this.stopPromise = null;
    this.heldLocks = new Set();
    this.pendingLocks = new Map();
    this.queuedRoomEvents = [];
    this.renewalTimer = null;
    this.connection = new HubConnectionBuilder()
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
      if (this.joined) this.delivery.push(handler, value);
      else if (this.joinPromise && !this.delivery.signal.aborted) this.queuedRoomEvents.push([handler, value]);
    });
    orderedRoomEvent('ParticipantJoined', 'onParticipantJoined');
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
    this.connection.onreconnecting(() => {
      this.connectionGeneration += 1;
      this.joined = false;
      this.delivery.reset();
      this.joinPromise = null;
      this.queuedRoomEvents.length = 0;
      this.heldLocks.clear();
      this.pendingLocks.clear();
      this.handlers.onStatus?.('reconnecting', 'Reconectando à sala…');
    });
    this.connection.onreconnected(async () => {
      if (this.connection.state !== HubConnectionState.Connected) return;
      const generation = this.connectionGeneration;
      this.handlers.onStatus?.('reconnecting', 'Reconectando à sala...');
      try {
        await this.joinRoom(generation);
      } catch (error) {
        if (generation === this.connectionGeneration) {
          const result = classifyRoomFailure(error);
          this.handlers.onStatus?.(
            'error',
            result.status === 'protocol'
              ? result.message
              : 'Não foi possível sincronizar a reconexão. Tente conectar novamente.',
          );
        }
      }
    });
    this.connection.onclose(() => {
      this.joined = false;
      this.delivery.reset();
      this.joinPromise = null;
      this.queuedRoomEvents.length = 0;
      this.heldLocks.clear();
      this.pendingLocks.clear();
      this.stopRenewal();
      this.handlers.onStatus?.('disconnected', 'Colaboração desconectada · modo local');
    });
  }

  get connected() {
    return this.joined && this.connection.state === HubConnectionState.Connected;
  }

  async connect(displayName, initialEntities) {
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
    if (this.connectPromise) return this.connectPromise;
    if (this.connected && this.lastSnapshot) return this.lastSnapshot;

    this.displayName = displayName;
    this.initialEntities = initialEntities;
    const generation = ++this.connectionGeneration;
    const attempt = this.connectAndJoin(generation);
    this.connectPromise = attempt;
    try {
      return await attempt;
    } catch (error) {
      this.joined = false;
      if (generation !== this.connectionGeneration) {
        const cancellation = new Error('A tentativa de conexão foi cancelada.');
        cancellation.name = 'AbortError';
        throw cancellation;
      }
      this.handlers.onStatus?.(
        'error',
        'Não foi possível conectar agora. Verifique a conexão e tente novamente.',
      );
      throw error;
    } finally {
      if (this.connectPromise === attempt) this.connectPromise = null;
    }
  }

  async joinRoom(generation = this.connectionGeneration) {
    if (generation !== this.connectionGeneration) {
      throw new Error('A tentativa de conexão foi cancelada.');
    }
    if (this.connection.state !== HubConnectionState.Connected) {
      throw new Error('A conexão SignalR ainda não está pronta para entrar na sala.');
    }
    if (this.joinPromise) return this.joinPromise;
    if (this.joined && this.lastSnapshot) return this.lastSnapshot;

    this.delivery.reset();
    const firstDelivery = this.delivery.signal;
    this.queuedRoomEvents.length = 0;
    const attempt = this.connection.invoke(
      'JoinRoom',
      this.displayName,
      COLLABORATION_PROTOCOL_VERSION,
      this.initialEntities,
    ).then(async (snapshot) => {
      const loading = this.handlers.prepareRoomEvent?.('onSnapshot', snapshot, firstDelivery);
      if (loading) await loading;
      firstDelivery.throwIfAborted();
      if (generation !== this.connectionGeneration) {
        throw new Error('A tentativa de conexão foi cancelada.');
      }
      this.joined = true;
      this.lastSnapshot = snapshot;
      this.handlers.onStatus?.('connected', `Conectado à sala ${snapshot.roomId}`);
      this.handlers.onSnapshot?.(snapshot, true);
      for (const [handler, value] of this.queuedRoomEvents.splice(0)) this.delivery.push(handler, value);
      await this.delivery.drain();
      firstDelivery.throwIfAborted();
      this.handlers.onRoomReady?.();
      return snapshot;
    }).catch((error) => {
      if (generation === this.connectionGeneration && !firstDelivery.aborted) this.joined = false;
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
    this.handlers.onStatus?.('connecting', 'Conectando à sala...');
    if (this.connection.state === HubConnectionState.Disconnected) {
      await this.connection.start();
    }
    if (generation !== this.connectionGeneration) {
      throw new Error('A tentativa de conexão foi cancelada.');
    }
    if (this.connection.state !== HubConnectionState.Connected) {
      throw new Error('A conexão SignalR não chegou ao estado conectado.');
    }
    return this.joinRoom(generation);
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
    const result = await this.connection.invoke(method, ...args);
    signal.throwIfAborted();
    await this.delivery.drain();
    signal.throwIfAborted();
    return result;
  }

  createEntity(entity) {
    return this.invokeConfirmed('CreateEntity', entity);
  }

  updateEntity(edit) {
    return edit.final ? this.invokeConfirmed('UpdateEntity', edit) : this.connection.invoke('UpdateEntity', edit);
  }

  updateLighting({ group, patch }) {
    return this.connection.invoke('UpdateLighting', group, patch);
  }

  updateParticles(command) {
    return this.connection.invoke('UpdateParticles', command);
  }

  applyEnvironment(command) {
    return this.invokeConfirmed('ApplyEnvironment', command);
  }

  async deleteEntity(entityId) {
    await this.invokeConfirmed('DeleteEntity', entityId);
    this.heldLocks.delete(entityId);
    if (this.heldLocks.size === 0) this.stopRenewal();
  }

  async stop() {
    if (this.stopPromise) return this.stopPromise;
    this.connectionGeneration += 1;
    this.delivery.reset();
    this.queuedRoomEvents.length = 0;
    this.joined = false;
    this.stopRenewal();
    this.heldLocks.clear();
    this.pendingLocks.clear();
    const attempt = this.stopConnection();
    this.stopPromise = attempt;
    try {
      await attempt;
    } finally {
      if (this.stopPromise === attempt) this.stopPromise = null;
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
          this.handlers.onTransportError?.(error);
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
