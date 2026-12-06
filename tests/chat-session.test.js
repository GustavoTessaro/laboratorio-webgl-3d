import test from 'node:test';
import assert from 'node:assert/strict';
import { chatTextStats, createChatOperationId, createChatSession, GLOBAL_CHAT, ROOM_CHAT } from '../src/chat-session.js';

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
  let wall = baseline;
  let timeout;
  let delay;
  const chat = createChatSession({
    acquire: async () => client, release: async () => {}, now: () => clock, wallNow: () => wall,
    makeId: () => 'my-operation', setTimer: (callback, ms) => { timeout = callback; delay = ms; },
    clearTimer: () => { timeout = null; },
  });
  return {
    chat, fire: (type, scope, subscriptionId, data) => handlers.get(type)({ scope, subscriptionId, data }),
    get delay() { return delay; },
    advance(ms, runTimer = true) { clock += ms; wall += ms; if (runTimer) timeout?.(); },
    adjustWall(ms) { wall += ms; },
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

test('operation IDs encode server-estimated UTC as RFC 9562 UUIDv7', () => {
  const id = createChatOperationId(baseline);
  assert.match(id, /^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.equal(Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16), baseline);
  assert.notEqual(createChatOperationId(baseline), id);
});

test('expiry remains monotonic across stale history pages, wall-clock changes and offline suspension', async () => {
  const generation = 'g', id = 'active';
  const f = fixture(async () => page(id, boundary(generation, 1, 1), [message(generation, 1)]));
  await f.chat.connect(GLOBAL_CHAT, 'Ana');
  f.adjustWall(72 * 3_600_000);
  f.chat.resume();
  assert.equal(f.chat.messages(GLOBAL_CHAT).length, 1);
  f.adjustWall(-72 * 3_600_000);
  f.advance(86_399_999, false);
  f.fire('ChatRetentionAdvanced', GLOBAL_CHAT, id, boundary(generation, 1, 1));
  assert.equal(f.chat.messages(GLOBAL_CHAT).length, 1);
  f.chat.transport('disconnected');
  f.chat.suspend();
  f.adjustWall(60_000);
  f.chat.resume();
  assert.equal(f.chat.messages(GLOBAL_CHAT).length, 0);
  f.chat.transport('connected');
  await flush();
  assert.equal(f.chat.messages(GLOBAL_CHAT).length, 0);
});

test('a live sequence gap requests the missing page once and does not count duplicate deliveries', async () => {
  const generation = 'g', id = 'active';
  let reads = 0;
  const { chat, fire } = fixture(async (method, ...args) => {
    if (method === 'JoinGlobalChat') return page(id, boundary(generation, 1, 1), [message(generation, 1)]);
    reads += 1;
    assert.deepEqual(args[2], { generation, sequence: 1 });
    return page(id, boundary(generation, 1, 3), [message(generation, 2), message(generation, 3)]);
  });
  await chat.connect(GLOBAL_CHAT, 'Ana');
  fire('ChatMessageReceived', GLOBAL_CHAT, id, message(generation, 3));
  fire('ChatMessageReceived', GLOBAL_CHAT, id, message(generation, 3));
  await flush();
  assert.equal(reads, 1);
  assert.deepEqual(chat.messages(GLOBAL_CHAT).map(item => item.sequence), [1, 2, 3]);
  assert.deepEqual([...chat.state(GLOBAL_CHAT).unread].sort(), [2, 3]);
});

test('voluntary Global leave cancels recovery even when the transport is lost during revocation', async () => {
  let joins = 0;
  let rejectLeave;
  const { chat } = fixture(async (method) => {
    if (method === 'JoinGlobalChat') {
      joins += 1;
      return page('g1', boundary('g', 1, 0));
    }
    assert.equal(method, 'LeaveChat');
    return new Promise((_, reject) => { rejectLeave = reject; });
  });
  await chat.connect(GLOBAL_CHAT, 'Ana');
  chat.setDraft(GLOBAL_CHAT, 'preservar');
  const leaving = chat.leaveGlobal();
  chat.transport('reconnecting');
  chat.transport('connected');
  rejectLeave(Error('disconnected'));
  await leaving;
  assert.equal(joins, 1);
  assert.equal(chat.wantsGlobal, false);
  assert.equal(chat.state(GLOBAL_CHAT).draft, 'preservar');
});

test('restarting a generation replaces history and late acknowledgments cannot clear a different generation draft', async () => {
  let joins = 0;
  let confirm;
  const { chat, fire } = fixture(async (method) => {
    if (method !== 'JoinGlobalChat') return new Promise(resolve => { confirm = resolve; });
    joins += 1;
    const generation = `gen-${joins}`;
    return page(`sub-${joins}`, boundary(generation, 1, 1), [message(generation, 1)], false, joins > 1);
  });
  await chat.connect(GLOBAL_CHAT, 'Ana');
  chat.setDraft(GLOBAL_CHAT, 'envio anterior');
  const sending = chat.send(GLOBAL_CHAT);
  chat.transport('reconnecting');
  chat.transport('connected');
  await flush();
  confirm({ id: 'my-operation', generation: 'gen-1' });
  await sending;
  fire('ChatMessageReceived', GLOBAL_CHAT, 'sub-1', message('gen-1', 2));
  assert.deepEqual(chat.messages(GLOBAL_CHAT).map(item => item.id), ['gen-2:1']);
  assert.equal(chat.state(GLOBAL_CHAT).draft, 'envio anterior');
  assert.match(chat.state(GLOBAL_CHAT).error, /incerta/);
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
