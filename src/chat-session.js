export const GLOBAL_CHAT = 0;
export const ROOM_CHAT = 1;
const PAGE_SIZE = 25;
const HISTORY_LIMIT = 100;
const encoder = new TextEncoder();
const disallowed = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u;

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
    hasMore: false, truncated: false, status: 'idle', error: '', sending: null, uncertain: null, joining: null, loading: false,
  };
}

function chatError(error) {
  const code = String(error?.message ?? '').match(/\[(?:CHAT|ROOM):([a-z]+)(?::\d+)?\]/)?.[1];
  const messages = {
    validation: 'Verifique o nome ou o texto informado.',
    rate: 'Limite de frequência atingido. Aguarde antes de tentar novamente.',
    capacity: 'O chat está lotado. Tente novamente mais tarde.',
    disabled: 'O chat está indisponível.',
    subscription: 'A inscrição no chat mudou. Conecte-se novamente.',
    expired: 'A sala expirou.',
    closed: 'A sala foi encerrada.',
    conflict: 'O envio foi rejeitado por conflito.',
  };
  return { definitive: Boolean(messages[code]), text: messages[code] ?? 'A conexão com o chat foi interrompida.' };
}

export function createChatSession({
  acquire, release, now = () => performance.timeOrigin + performance.now(),
  setTimer = setTimeout, clearTimer = clearTimeout,
  makeId = () => crypto.randomUUID(),
}) {
  const global = channel(GLOBAL_CHAT);
  const states = [global, channel(ROOM_CHAT)];
  const listeners = new Set();
  let client;
  let detach;
  let currentRoom = null;
  let sceneReady = false;
  let timer;
  let serverOffset = 0;
  const serverNow = () => now() + serverOffset;

  function prune(state) {
    for (const [sequence, message] of state.messages) {
      if (sequence < state.floor || Date.parse(message.expiresAtUtc) <= serverNow()) {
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
      state.unread.delete(oldest);
      state.seen.delete(oldest);
    }
  }

  function refresh() {
    clearTimer(timer);
    let earliest = Infinity;
    for (const state of states) {
      prune(state);
      for (const message of state.messages.values()) earliest = Math.min(earliest, Date.parse(message.expiresAtUtc));
    }
    if (Number.isFinite(earliest)) timer = setTimer(refresh, Math.max(1, earliest - serverNow()));
    for (const listener of listeners) listener();
  }

  function windowFor(state) {
    return [...state.messages.values()].sort((a, b) => a.sequence - b.sequence);
  }

  function boundary(state, data) {
    serverOffset = Date.parse(data.serverTimeUtc) - now();
    state.floor = Math.max(state.floor, data.firstRetainedSequence);
  }

  function insert(state, message) {
    if (message.generation !== state.generation || message.sequence < state.floor ||
        Date.parse(message.expiresAtUtc) <= serverNow() || state.messages.has(message.sequence)) return;
    state.messages.set(message.sequence, message);
    if (state.uncertain?.id === message.id) {
      if (state.draft === state.uncertain.text) state.draft = '';
      state.uncertain = null;
      state.error = '';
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
    }
    if (result.truncated) state.cursor = result.boundary.firstRetainedSequence - 1;
    if (initial) state.readThrough = result.boundary.lastSequence;
    state.generation = result.boundary.generation;
    state.truncated ||= result.truncated;
    boundary(state, result.boundary);
    for (const message of result.messages) insert(state, message);
    state.cursor = Math.max(state.cursor, state.floor - 1, result.messages.at(-1)?.sequence ?? 0);
    state.hasMore = result.hasMore;
    if (!state.hasMore) advanceCursor(state);
  }

  function advanceCursor(state) {
    state.cursor = Math.max(state.cursor, state.floor - 1);
    while (state.messages.has(state.cursor + 1)) state.cursor += 1;
  }

  function applyEvent(state, type, value) {
    if (state.subscriptionId !== value.subscriptionId || state.generation !== value.data.generation) return;
    if (type === 'ChatChannelInvalidated') {
      const next = channel(state.scope);
      next.error = value.data.reason === 'capacity' ? 'O chat Global atingiu o limite de conexões.' : 'O canal foi encerrado.';
      next.name = state.name;
      if (state.scope === GLOBAL_CHAT) next.draft = state.draft;
      states[state.scope] = next;
      void release();
    } else if (type === 'ChatRetentionAdvanced') {
      boundary(state, value.data);
      if (!state.hasMore) advanceCursor(state);
    } else {
      insert(state, value.data);
      if (!state.hasMore) advanceCursor(state);
    }
    refresh();
  }

  function attach(next) {
    if (client === next) return;
    detach?.();
    client = next;
    const subscriptions = ['ChatMessageReceived', 'ChatRetentionAdvanced', 'ChatChannelInvalidated'].map(type => {
      const handler = (value) => {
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

  async function loadPages(state, maxPages) {
    if (state.loading || !state.subscriptionId || !state.hasMore) return;
    const subscription = state.subscriptionId;
    const transport = client;
    const valid = () => states[state.scope] === state && state.subscriptionId === subscription && client === transport;
    state.loading = true;
    refresh();
    try {
      for (let i = 0; i < maxPages && state.hasMore; i += 1) {
        const data = await transport.connection.invoke('GetChatHistory', state.scope, subscription,
          { generation: state.generation, sequence: state.cursor });
        if (!valid() || data.subscriptionId !== subscription) return;
        page(state, data);
      }
    } catch (error) {
      if (valid()) state.error = chatError(error).text;
    } finally {
      if (valid()) {
        state.loading = false;
        refresh();
      }
    }
  }

  async function join(state) {
    if (state.subscriptionId || state.joining || (state.scope === ROOM_CHAT && !sceneReady)) return;
    const joining = { events: [] };
    const valid = () => states[state.scope] === state && state.joining === joining;
    state.joining = joining;
    state.status = 'connecting';
    state.error = '';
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
        state.status = 'error';
        state.error = chatError(error).text;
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
    setDraft(scope, text) { states[scope].draft = text; },
    discardDraft(scope) {
      const state = states[scope];
      state.draft = '';
      state.error = '';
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
      state.error = '';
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
      state.status = 'leaving';
      refresh();
      try {
        if (state.subscriptionId) await client.connection.invoke('LeaveChat', GLOBAL_CHAT, state.subscriptionId);
        states[GLOBAL_CHAT] = channel(GLOBAL_CHAT);
        states[GLOBAL_CHAT].name = state.name;
        states[GLOBAL_CHAT].draft = state.draft;
        await release();
      } catch {
        state.status = state.subscriptionId ? 'connected' : 'error';
        state.error = 'Não foi possível sair do chat. Tente novamente.';
      }
      refresh();
    },
    setScene(room, ready) {
      const changed = room?.id !== currentRoom?.id;
      currentRoom = room;
      sceneReady = ready;
      if (changed) states[ROOM_CHAT] = channel(ROOM_CHAT);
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
            channel.error = 'Conexão perdida. Tente conectar ao chat novamente.';
          }
        }
        refresh();
      }
    },
    async send(scope) {
      const state = states[scope];
      const text = state.draft;
      if (!state.subscriptionId || state.sending || state.uncertain?.text === text || !chatTextStats(text).valid) return;
      const subscriptionId = state.subscriptionId;
      const messageId = makeId();
      state.sending = messageId;
      state.own.add(messageId);
      while (state.own.size > HISTORY_LIMIT) state.own.delete(state.own.values().next().value);
      state.error = '';
      refresh();
      try {
        await client.connection.invoke('SendChatMessage', { scope, subscriptionId, messageId, text });
        if (state.draft === text) state.draft = '';
        state.status = state.subscriptionId ? 'connected' : state.status;
      } catch (error) {
        const result = chatError(error);
        const received = [...state.messages.values()].some(message => message.id === messageId);
        if (received && state.draft === text) state.draft = '';
        if (!received) state.error = result.definitive ? result.text :
          'Confirmação incerta. O texto foi mantido. Confira o histórico antes de enviar outra mensagem.';
        if (!received && !result.definitive) state.uncertain = { id: messageId, text };
      } finally {
        state.sending = null;
        if (states[scope] === state) refresh();
      }
    },
    dispose() { clearTimer(timer); detach?.(); listeners.clear(); states.length = 0; },
  };
}
