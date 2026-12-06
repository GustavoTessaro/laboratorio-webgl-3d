import test from 'node:test';
import assert from 'node:assert/strict';
import { chatTextStats, createChatSession, GLOBAL_CHAT, ROOM_CHAT } from '../src/chat-session.js';

const baseline = Date.UTC(2026, 11, 6, 12);
const boundary = (generation, firstRetainedSequence, lastSequence, time = baseline) => ({
  generation, firstRetainedSequence, lastSequence, serverTimeUtc: new Date(time).toISOString(),
});
const message = (generation, sequence) => ({
  generation, sequence, id: `${generation}:${sequence}`, text: '<b>texto</b>',
  expiresAtUtc: new Date(baseline + 86_400_000).toISOString(),
});
const page = (subscriptionId, meta, messages = [], hasMore = false, truncated = false) =>
  ({ subscriptionId, messages, hasMore, truncated, boundary: meta });
const flush = () => new Promise(resolve => setImmediate(resolve));

function fixture(invoke) {
  const handlers = new Map();
  const client = { startTransport: async () => {}, connection: {
    state: 'Connected',
    on: (name, handler) => handlers.set(name, handler),
    off: (name) => handlers.delete(name),
    invoke,
  } };
  let clock = baseline;
  let timeout;
  let delay;
  const chat = createChatSession({
    acquire: async () => client, release: async () => {}, now: () => clock,
    makeId: () => 'my-operation', setTimer: (callback, ms) => { timeout = callback; delay = ms; },
    clearTimer: () => { timeout = null; },
  });
  return {
    chat, fire: (type, scope, subscriptionId, data) => handlers.get(type)({ scope, subscriptionId, data }),
    get delay() { return delay; },
    advance(ms) { clock += ms; timeout?.(); },
  };
}

test('chat counts Unicode scalars and UTF-8 bytes and accepts LF but rejects controls and lone surrogates', () => {
  assert.deepEqual(chatTextStats('😀'.repeat(500)), { characters: 500, bytes: 2000, valid: true });
  assert.equal(chatTextStats('😀'.repeat(501)).valid, false);
  assert.equal(chatTextStats('a\nb').valid, true);
  for (const text of ['\u0085', '\u202eabc', 'a\tb', '\ud800', '\u00a0\n']) {
    assert.equal(chatTextStats(text).valid, false);
  }
});

test('chat deduplicates events concurrent with join and pages, orders messages and reconciles unread at retention', async () => {
  let f;
  const generation = 'global';
  f = fixture(async (method, ...args) => {
    if (method === 'JoinGlobalChat') {
      f.fire('ChatMessageReceived', GLOBAL_CHAT, 'g1', message(generation, 4));
      return page('g1', boundary(generation, 1, 3), [message(generation, 1)], true);
    }
    assert.equal(method, 'GetChatHistory');
    assert.deepEqual(args, [GLOBAL_CHAT, 'g1', { generation, sequence: 1 }]);
    return page('g1', boundary(generation, 1, 4), [2, 3, 4].map(i => message(generation, i)));
  });
  await f.chat.connect(GLOBAL_CHAT, 'Ana');
  await flush();
  assert.deepEqual(f.chat.messages(GLOBAL_CHAT).map(item => item.sequence), [1, 2, 3, 4]);
  assert.deepEqual([...f.chat.state(GLOBAL_CHAT).unread], [4]);
  f.chat.markRead(GLOBAL_CHAT, [3]);
  assert.equal(f.chat.state(GLOBAL_CHAT).unread.size, 1);
  f.fire('ChatMessageReceived', GLOBAL_CHAT, 'g1', message(generation, 5));
  f.fire('ChatRetentionAdvanced', GLOBAL_CHAT, 'g1', boundary(generation, 5, 5));
  assert.deepEqual([...f.chat.state(GLOBAL_CHAT).unread], [5]);
  f.chat.markRead(GLOBAL_CHAT, [5]);
  assert.equal(f.chat.state(GLOBAL_CHAT).unread.size, 0);
  assert.equal(f.delay, 86_400_000);
  f.advance(86_399_999);
  assert.equal(f.chat.messages(GLOBAL_CHAT).length, 1);
  f.advance(1);
  assert.equal(f.chat.messages(GLOBAL_CHAT).length, 0);
});

test('chat restores Global by cursor and discards old room events and drafts on scene changes', async () => {
  let globalJoin = 0;
  let roomJoin = 0;
  const { chat, fire } = fixture(async (method, ...args) => {
    if (method === 'JoinGlobalChat') {
      globalJoin += 1;
      if (globalJoin === 2) assert.deepEqual(args[1], { generation: 'global', sequence: 1 });
      return page(`global-${globalJoin}`, boundary('global', 1, globalJoin), [message('global', globalJoin)]);
    }
    assert.equal(method, 'JoinRoomChat');
    roomJoin += 1;
    return page(`room-${roomJoin}`, boundary(`room-gen-${roomJoin}`, 1, 0));
  });
  await chat.connect(GLOBAL_CHAT, 'Bia');
  chat.setDraft(GLOBAL_CHAT, 'rascunho');
  chat.setScene({ id: 'a', name: 'A' }, true);
  await chat.connect(ROOM_CHAT);
  chat.setDraft(ROOM_CHAT, 'privado de A');
  chat.setScene({ id: 'b', name: 'B' }, true);
  await chat.connect(ROOM_CHAT);
  fire('ChatMessageReceived', ROOM_CHAT, 'room-1', message('room-gen-1', 1));
  assert.equal(chat.state(ROOM_CHAT).draft, '');
  assert.equal(chat.messages(ROOM_CHAT).length, 0);
  chat.transport('reconnecting');
  chat.setScene(null, false);
  chat.transport('connected');
  await flush();
  fire('ChatMessageReceived', GLOBAL_CHAT, 'global-1', message('global', 3));
  assert.equal(chat.state(GLOBAL_CHAT).draft, 'rascunho');
  assert.deepEqual(chat.messages(GLOBAL_CHAT).map(item => item.sequence), [1, 2]);
  assert.deepEqual([...chat.state(GLOBAL_CHAT).unread], [2]);
});

test('chat does not retry an uncertain send or turn its draft into a confirmed message', async () => {
  let sends = 0;
  const { chat } = fixture(async (method, request) => {
    if (method === 'JoinGlobalChat') return page('g1', boundary('g', 1, 0));
    sends += 1;
    assert.equal(request.messageId, 'my-operation');
    throw Error('Transport lost');
  });
  await chat.connect(GLOBAL_CHAT, 'Bia');
  chat.setDraft(GLOBAL_CHAT, 'preservar texto');
  await chat.send(GLOBAL_CHAT);
  await chat.send(GLOBAL_CHAT);
  assert.equal(sends, 1);
  assert.match(chat.state(GLOBAL_CHAT).error, /incerta/);
  assert.equal(chat.state(GLOBAL_CHAT).draft, 'preservar texto');
  assert.equal(chat.messages(GLOBAL_CHAT).length, 0);
});

test('chat loads earlier pages from the local window and bounds it at the 101st message', async () => {
  const generation = 'global';
  let cursor = 0;
  const { chat, fire } = fixture(async (method, ...args) => {
    if (method === 'GetChatHistory') {
      assert.equal(args[2].sequence, cursor);
    }
    const messages = Array.from({ length: 25 }, () => message(generation, ++cursor));
    return page('g', boundary(generation, 1, 100), messages, cursor < 100);
  });
  await chat.connect(GLOBAL_CHAT, 'Ana');
  await flush();
  assert.equal(chat.messages(GLOBAL_CHAT)[0].sequence, 76);
  await chat.loadOlder(GLOBAL_CHAT);
  assert.equal(chat.messages(GLOBAL_CHAT)[0].sequence, 51);
  fire('ChatRetentionAdvanced', GLOBAL_CHAT, 'g', boundary(generation, 2, 101));
  fire('ChatMessageReceived', GLOBAL_CHAT, 'g', message(generation, 101));
  assert.equal(chat.state(GLOBAL_CHAT).messages.size, 100);
  assert.equal(chat.state(GLOBAL_CHAT).messages.has(1), false);
  assert.deepEqual([...chat.state(GLOBAL_CHAT).unread], [101]);
});
