import { i18n, t } from './i18n/index.js';

export const GLOBAL_CHAT = 0;
export const ROOM_CHAT = 1;
const PAGE_SIZE = 25;
const HISTORY_LIMIT = 100;
const encoder = new TextEncoder();
const disallowed = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u;

export function createChatOperationId(utc) {
  const random = crypto.getRandomValues(new Uint8Array(10));
  random[0] = (random[0] & 15) | 0x70;
  random[2] = (random[2] & 63) | 0x80;
  const hex = Math.floor(utc).toString(16).padStart(12, '0') +
    Array.from(random, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function chatTextStats(text) {
  const characters = [...text].length;
  const bytes = encoder.encode(text).length;
  const nonBlank = /[^\p{White_Space}]/u.test(text);
  return { characters, bytes, valid: nonBlank && characters <= 500 && bytes <= 2000 && !disallowed.test(text) };
}

function channel(scope) {
  return {
    scope, wanted: false, subscriptionId: null, generation: null, messages: new Map(), unread: new Set(),
    own: new Set(), seen: new Set(), readThrough: 0, cursor: 0, floor: 1, visible: PAGE_SIZE, draft: '', name: '',
    latest: 0, attemptedGap: null, hasMore: false, truncated: false, status: 'idle', errorKey: '',
    get error() {
      const args = this.errorKey === 'recovery.retry' ? { delay: i18n.unit(this.retryAfterMs / 1000, 'second') } : undefined;
      return this.errorKey ? t(this.errorKey, args) : '';
    },
    sending: null, uncertain: null, joining: null, loading: false,
  };
}

function chatError(error) {
  const [, code, milliseconds] = String(error?.message ?? '').match(/\[(?:CHAT|ROOM):([a-zA-Z]+)(?::(\d{1,6}))?\]/) ?? [];
  const definitive = ['validation', 'rate', 'capacity', 'disabled', 'subscription', 'expired',
    'closed', 'conflict', 'transient'].includes(code);
  const label = code === 'generation' ? 'recovery.chatGeneration'
    : code === 'operationExpired' ? 'recovery.chatOperationExpired' : undefined;
  const retryAfterMs = code === 'rate' && milliseconds ? Number(milliseconds) : undefined;
  const key = retryAfterMs ? 'recovery.retry' : definitive ? `errors.${code}` : label ?? 'chat.connectionLost';
  return { code, definitive, key, label, retryAfterMs };
}

function showChatFailure(state, result, uncertain = false) {
  state.retryAfterMs = result.retryAfterMs;
  state.errorKey = uncertain && !result.definitive ? result.label ?? 'chat.uncertain' : result.key;
}

export function createChatSession({
  acquire, release, now = () => performance.timeOrigin + performance.now(),
  wallNow = Date.now, setTimer = setTimeout, clearTimer = clearTimeout,
  makeId = createChatOperationId, onDisabled,
}) {
  const global = channel(GLOBAL_CHAT);
  const states = [global, channel(ROOM_CHAT)];
  const listeners = new Set();
  let client;
  let detach;
  let currentRoom = null;
  let sceneReady = false;
  let timer;
  let serverOffset = null;
  let operationOffset = 0;
  let latestServerCalibration = -Infinity;
  let suspendedAt;
  let disposed = false;
  const serverNow = () => now() + (serverOffset ?? 0);

  function prune(state) {
    for (const [sequence, message] of state.messages) {
      if (Date.parse(message.expiresAtUtc) <= serverNow()) state.floor = Math.max(state.floor, sequence + 1);
    }
    for (const [sequence, message] of state.messages) {
      if (sequence < state.floor) {
        state.messages.delete(sequence);
        state.unread.delete(sequence);
        state.seen.delete(sequence);
        state.own.delete(message.id);
      }
    }
    while (state.messages.size > HISTORY_LIMIT) {
      const oldest = Math.min(...state.messages.keys());
      state.own.delete(state.messages.get(oldest).id);
      state.messages.delete(oldest);
      state.floor = Math.max(state.floor, oldest + 1);
      state.unread.delete(oldest);
      state.seen.delete(oldest);
    }
  }

  function refresh() {
    if (disposed) return;
    clearTimer(timer);
    let earliest = Infinity;
    for (const state of states) {
      prune(state);
      advanceCursor(state);
      for (const message of state.messages.values()) earliest = Math.min(earliest, Date.parse(message.expiresAtUtc));
    }
    if (Number.isFinite(earliest)) timer = setTimer(refresh, Math.max(1, earliest - serverNow()));
    for (const listener of listeners) listener();
  }

  function windowFor(state) {
    return [...state.messages.values()].sort((a, b) => a.sequence - b.sequence);
  }

  function boundary(state, data) {
    const utc = Date.parse(data.serverTimeUtc);
    const offset = utc - now();
    if (Number.isFinite(offset)) {
      serverOffset = Math.max(serverOffset ?? -Infinity, offset);
      if (utc >= latestServerCalibration) {
        latestServerCalibration = utc;
        operationOffset = offset;
      }
    }
    state.floor = Math.max(state.floor, data.firstRetainedSequence);
    state.latest = Math.max(state.latest, data.lastSequence);
  }

  function insert(state, message) {
    if (message.generation !== state.generation || message.sequence < state.floor ||
        Date.parse(message.expiresAtUtc) <= serverNow() || state.messages.has(message.sequence)) return;
    state.messages.set(message.sequence, message);
    if (state.uncertain?.id === message.id && state.uncertain.generation === message.generation) {
      if (state.draft === state.uncertain.text) state.draft = '';
      state.uncertain = null;
      state.errorKey = '';
    }
    if (message.sequence > state.readThrough && !state.seen.has(message.sequence) && !state.own.has(message.id))
      state.unread.add(message.sequence);
  }

  function page(state, result, initial = false) {
    if (state.generation !== result.boundary.generation) {
      state.messages.clear();
      state.unread.clear();
      state.own.clear();
      state.seen.clear();
      state.floor = 1;
      state.readThrough = 0;
      state.cursor = 0;
      state.latest = 0;
      state.attemptedGap = null;
    }
    if (result.truncated && state.cursor > result.boundary.lastSequence) state.cursor = result.boundary.firstRetainedSequence - 1;
    if (initial) state.readThrough = result.boundary.lastSequence;
    state.generation = result.boundary.generation;
    state.truncated ||= result.truncated;
    boundary(state, result.boundary);
    for (const message of result.messages) insert(state, message);
    state.cursor = Math.max(state.cursor, state.floor - 1, result.messages.at(-1)?.sequence ?? 0);
    advanceCursor(state);
  }

  function advanceCursor(state) {
    state.cursor = Math.max(state.cursor, state.floor - 1);
    while (state.messages.has(state.cursor + 1)) state.cursor += 1;
    state.hasMore = state.cursor < state.latest;
  }

  function applyEvent(state, type, value) {
    if (!state.wanted || state.subscriptionId !== value.subscriptionId || state.generation !== value.data.generation) return;
    if (type === 'ChatChannelInvalidated') {
      const next = channel(state.scope);
      next.errorKey = value.data.reason === 'capacity' ? 'errors.capacity' : 'chat.invalidated';
      next.name = state.name;
      if (state.scope === GLOBAL_CHAT) next.draft = state.draft;
      states[state.scope] = next;
      void release();
    } else if (type === 'ChatRetentionAdvanced') {
      boundary(state, value.data);
    } else {
      state.latest = Math.max(state.latest, value.data.sequence);
      insert(state, value.data);
    }
    refresh();
    if (states[state.scope] === state && state.hasMore && !state.joining && !state.loading &&
        state.attemptedGap !== state.cursor) {
      state.attemptedGap = state.cursor;
      void loadPages(state, 1);
    }
  }

  function attach(next) {
    if (client === next) return;
    detach?.();
    client = next;
    const subscriptions = ['ChatMessageReceived', 'ChatRetentionAdvanced', 'ChatChannelInvalidated'].map(type => {
      const handler = (value) => {
        if (disposed || client !== next) return;
        const state = states[value.scope];
        if (!state) return;
        if (state.joining && state.joining.events.length < 120) state.joining.events.push([type, value]);
        if (state.subscriptionId) applyEvent(state, type, value);
      };
      client.connection.on(type, handler);
      return [type, handler];
    });
    detach = () => subscriptions.forEach(([type, handler]) => next.connection.off(type, handler));
  }

  async function loadPages(state, maxPages, calibrate = false) {
    if (state.loading || !state.subscriptionId || (!state.hasMore && !calibrate)) return;
    const subscription = state.subscriptionId;
    const transport = client;
    const valid = () => state.wanted && states[state.scope] === state && state.subscriptionId === subscription && client === transport;
    state.loading = true;
    refresh();
    try {
      for (let i = 0; i < maxPages && (state.hasMore || calibrate); i += 1) {
        const data = await transport.connection.invoke('GetChatHistory', state.scope, subscription,
          { generation: state.generation, sequence: state.cursor });
        if (!valid() || data.subscriptionId !== subscription || data.boundary.generation !== state.generation) return;
        page(state, data);
      }
    } catch (error) {
      if (valid()) showChatFailure(state, chatError(error));
    } finally {
      if (valid()) {
        state.loading = false;
        refresh();
      }
    }
  }

  async function join(state) {
    if (!state.wanted || state.subscriptionId || state.joining || (state.scope === ROOM_CHAT && !sceneReady)) return;
    const joining = { events: [] };
    const valid = () => state.wanted && states[state.scope] === state && state.joining === joining;
    state.joining = joining;
    state.status = 'connecting';
    state.errorKey = '';
    refresh();
    let transport;
    try {
      transport = await acquire();
      if (!valid()) return;
      attach(transport);
      await transport.startTransport();
      if (!valid() || (state.scope === ROOM_CHAT && !sceneReady)) return;
      const cursor = state.generation && { generation: state.generation, sequence: state.cursor };
      const result = state.scope === GLOBAL_CHAT
        ? await transport.connection.invoke('JoinGlobalChat', state.name, cursor)
        : await transport.connection.invoke('JoinRoomChat', cursor);
      if (!valid()) {
        if (transport.connection.state === 'Connected')
          await transport.connection.invoke('LeaveChat', state.scope, result.subscriptionId).catch(() => {});
        return;
      }
      state.subscriptionId = result.subscriptionId;
      state.status = 'connected';
      page(state, result, !cursor);
      for (const [type, value] of joining.events) {
        if (!valid()) break;
        applyEvent(state, type, value);
      }
      if (valid()) void loadPages(state, 3);
    } catch (error) {
      if (valid()) {
        const result = chatError(error);
        if (result.code === 'disabled') {
          states[GLOBAL_CHAT] = channel(GLOBAL_CHAT);
          states[ROOM_CHAT] = channel(ROOM_CHAT);
          onDisabled?.();
          void release();
          refresh();
          return;
        }
        state.status = 'error';
        showChatFailure(state, result);
        if (state.scope === GLOBAL_CHAT) void release({ failed: true });
      }
    } finally {
      if (valid()) {
        state.joining = null;
        refresh();
      }
    }
  }

  function pause(state) {
    state.subscriptionId = null;
    state.joining = null;
    state.loading = false;
    if (state.wanted) state.status = 'reconnecting';
  }

  return {
    listen(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    get room() { return currentRoom; },
    get wantsGlobal() { return states[GLOBAL_CHAT].wanted; },
    state(scope) { return states[scope]; },
    messages(scope) {
      const state = states[scope];
      return windowFor(state).slice(-state.visible);
    },
    canLoadOlder(scope) {
      const state = states[scope];
      return state.messages.size > state.visible || state.hasMore;
    },
    refresh,
    suspend() {
      suspendedAt ??= { monotonic: now(), wall: wallNow() };
    },
    resume() {
      let calibrate = false;
      if (suspendedAt && serverOffset !== null) {
        const missed = (wallNow() - suspendedAt.wall) - (now() - suspendedAt.monotonic);
        // Some platforms stop the monotonic clock during sleep. Err on the side of
        // retiring content after a forward discrepancy while the page was suspended.
        if (missed > 2000) {
          serverOffset += missed;
          calibrate = true;
        }
      }
      suspendedAt = null;
      refresh();
      if (calibrate) {
        const subscribed = states.find(state => state.subscriptionId && state.wanted);
        if (subscribed) void loadPages(subscribed, 1, true);
      }
    },
    setDraft(scope, text) { states[scope].draft = text; },
    discardDraft(scope) {
      const state = states[scope];
      state.draft = '';
      state.errorKey = '';
      refresh();
    },
    markRead(scope, sequences) {
      const state = states[scope];
      for (const sequence of sequences) {
        if (state.unread.delete(sequence)) state.seen.add(sequence);
      }
    },
    loadOlder(scope) {
      const state = states[scope];
      state.visible = Math.min(HISTORY_LIMIT, state.visible + PAGE_SIZE);
      state.errorKey = '';
      refresh();
      return loadPages(state, 1);
    },
    connect(scope, name) {
      const state = states[scope];
      if (scope === ROOM_CHAT && !currentRoom) return;
      state.wanted = true;
      if (scope === GLOBAL_CHAT) state.name = name.trim();
      return join(state);
    },
    async leaveGlobal() {
      const state = states[GLOBAL_CHAT];
      state.wanted = false;
      state.joining = null;
      state.loading = false;
      const subscription = state.subscriptionId;
      state.status = 'leaving';
      refresh();
      try {
        if (subscription) {
          try { await client.connection.invoke('LeaveChat', GLOBAL_CHAT, subscription); }
          catch (error) {
            if (state.subscriptionId === subscription && chatError(error).code !== 'subscription') throw error;
          }
        }
        if (states[GLOBAL_CHAT] !== state) return;
        states[GLOBAL_CHAT] = channel(GLOBAL_CHAT);
        states[GLOBAL_CHAT].name = state.name;
        states[GLOBAL_CHAT].draft = state.draft;
        states[GLOBAL_CHAT].uncertain = state.uncertain;
        await release();
      } catch {
        state.status = 'error';
        state.errorKey = 'chat.leaveFailed';
      }
      refresh();
    },
    setScene(room, ready, terminal = false) {
      const changed = room?.id !== currentRoom?.id;
      currentRoom = room;
      sceneReady = ready;
      if (changed || terminal) states[ROOM_CHAT] = channel(ROOM_CHAT);
      const state = states[ROOM_CHAT];
      if (!ready && (state.subscriptionId || state.joining)) pause(state);
      if (ready && state.wanted) void join(state);
      refresh();
    },
    transport(state) {
      if (state === 'connected') {
        const globalState = states[GLOBAL_CHAT];
        if (globalState.wanted) void join(globalState);
      } else {
        pause(states[GLOBAL_CHAT]);
        pause(states[ROOM_CHAT]);
        if (state === 'disconnected') {
          for (const channel of states) {
            if (!channel.wanted) continue;
            channel.status = 'error';
            channel.errorKey = 'chat.connectionLost';
          }
        }
        refresh();
      }
    },
    async send(scope) {
      const state = states[scope];
      const text = state.draft;
      if (!state.wanted || state.status !== 'connected' || !state.subscriptionId || state.sending ||
          state.uncertain?.text === text || !chatTextStats(text).valid) return;
      const subscriptionId = state.subscriptionId;
      const generation = state.generation;
      const messageId = makeId(now() + operationOffset);
      state.sending = messageId;
      state.own.add(messageId);
      while (state.own.size > HISTORY_LIMIT) state.own.delete(state.own.values().next().value);
      state.errorKey = '';
      refresh();
      try {
        const receipt = await client.connection.invoke('SendChatMessage', { scope, subscriptionId, messageId, text, generation });
        if (states[scope] !== state) return;
        if (receipt?.id !== messageId || receipt.generation !== generation || state.generation !== generation)
          throw new Error('Confirmação de outra sessão.');
        if (state.draft === text) state.draft = '';
        state.status = state.subscriptionId ? 'connected' : state.status;
      } catch (error) {
        if (states[scope] !== state) return;
        const result = chatError(error);
        const received = [...state.messages.values()].some(message => message.id === messageId);
        if (received && state.draft === text) state.draft = '';
        if (!received) showChatFailure(state, result, true);
        if (!received && !result.definitive) state.uncertain = { id: messageId, text, generation };
      } finally {
        state.sending = null;
        if (states[scope] === state) refresh();
      }
    },
    dispose() { disposed = true; clearTimer(timer); detach?.(); listeners.clear(); states.length = 0; },
  };
}
