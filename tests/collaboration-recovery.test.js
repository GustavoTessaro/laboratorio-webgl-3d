import test from 'node:test';
import assert from 'node:assert/strict';
import { HubConnectionState, TimeoutError } from '@microsoft/signalr';
import { COLLABORATION_PROTOCOL_VERSION } from '../src/collaboration-protocol.js';
import { CollaborationClient } from '../src/collaboration.js';
import { classifyJoinFailure } from '../src/room-recovery.js';
import { createRoomSettingsSession } from '../src/room-settings-session.js';
import { createTemporaryRoomRequest, readTemporaryInvite, temporaryInviteUrl } from '../src/temporary-room-access.js';

const snapshot = { roomId: 'lab', protocolVersion: COLLABORATION_PROTOCOL_VERSION, entities: [] };
const transient = () => new Error('[ROOM:transient] A sala está carregando.');
const turn = () => new Promise((resolve) => setImmediate(resolve));

class Transport {
  state = HubConnectionState.Disconnected;
  connectionId = 'first';
  calls = [];
  events = new Map();
  replies = [];

  on(event, handler) { this.events.set(event, handler); }
  onreconnecting(handler) { this.reconnecting = handler; }
  onreconnected(handler) { this.reconnected = handler; }
  onclose(handler) { this.closed = handler; }
  async start() { this.state = HubConnectionState.Connected; }
  async stop() { this.state = HubConnectionState.Disconnected; this.closed(); }
  async invoke(method, ...args) {
    this.calls.push([method, ...args]);
    if (method === 'JoinRoom' || method === 'JoinTemporaryRoom')
      return this.replies.length ? this.replies.shift()() : snapshot;
  }

  lose() {
    this.state = HubConnectionState.Reconnecting;
    this.reconnecting();
  }

  restore() {
    this.state = HubConnectionState.Connected;
    this.connectionId += '-new';
    return this.reconnected();
  }
}

test('leaving the scene keeps the same transport and prevents an automatic graphic rejoin', async () => {
  const connection = new Transport();
  let starts = 0;
  connection.start = async () => {
    starts += 1;
    connection.state = HubConnectionState.Connected;
  };
  const client = new CollaborationClient({}, { connection });
  await Promise.all([client.startTransport(), client.connect('Ana', [])]);
  assert.equal(starts, 1);
  assert.equal(client.connected, true);
  await client.leaveScene();
  assert.equal(connection.state, HubConnectionState.Connected);
  connection.lose();
  await connection.restore();
  assert.equal(client.connected, false);
  assert.deepEqual(connection.calls.map(([method]) => method), ['JoinRoom', 'LeaveRoom']);
});

test('a rejected graphic recovery releases the scene while preserving the connected Global transport', async () => {
  const connection = new Transport();
  const client = new CollaborationClient({ keepTransportAfterRoomFailure: () => true }, { connection });
  await client.connect('Ana', []);
  connection.replies.push(() => { throw new Error('[ROOM:validation] Ingresso rejeitado.'); });
  connection.lose();
  await connection.restore();
  assert.equal(connection.state, HubConnectionState.Connected);
  assert.equal(client.connected, false);
  assert.deepEqual(connection.calls.map(([method]) => method), ['JoinRoom', 'JoinRoom', 'LeaveRoom']);
});

test('temporary invitations keep credentials out of URLs and produce a stable retry request', () => {
  const request = createTemporaryRoomRequest('Sala', 'Ana');
  assert.match(request.requestSecret, /^[0-9a-f]{64}$/);
  assert.notEqual(request.requestSecret, createTemporaryRoomRequest('Sala', 'Ana').requestSecret);
  const result = { roomId: 'original', code: 'ABCDEFGH', managementCredential: 'manager' };
  const url = new URL(temporaryInviteUrl('https://example.test/', result));
  assert.equal(url.search, '');
  assert.equal(url.href.includes('manager'), false);
  assert.deepEqual(readTemporaryInvite(url.hash), { roomId: 'original', code: 'ABCDEFGH' });
});

test('temporary reconnect is pinned to the original id and rejects recycled codes and foreign snapshots', async () => {
  const connection = new Transport();
  const applied = [];
  const original = { ...snapshot, roomId: 'original', temporaryRoom: { name: 'Original' } };
  connection.replies.push(() => original);
  const client = new CollaborationClient({ onSnapshot: (value) => applied.push(value) }, {
    connection, temporaryInvite: { code: 'ABCDEFGH' },
  });
  await client.connect('Ana', []);
  connection.events.get('EnvironmentReconciled')({ ...original, roomId: 'other' });
  connection.replies.push(() => ({ ...original, roomId: 'other' }));
  connection.lose();
  await connection.restore();
  assert.equal(connection.calls[0][2].expectedRoomId, null);
  assert.equal(connection.calls[1][2].expectedRoomId, 'original');
  assert.deepEqual(applied, [original]);
  assert.equal(client.connected, false);
});

test('a confirmation from a stopped temporary session cannot affect another session', async () => {
  const connection = new Transport();
  const original = { ...snapshot, roomId: 'original', temporaryRoom: { name: 'Original' } };
  connection.replies.push(() => original);
  const client = new CollaborationClient({}, { connection, temporaryInvite: { code: 'ABCDEFGH' } });
  await client.connect('Ana', []);
  let confirm;
  connection.invoke = () => new Promise((resolve) => { confirm = resolve; });
  const pending = client.createEntity({ operationId: 'pending' });
  await client.stop();
  confirm({ status: 'created' });
  await assert.rejects(pending, { name: 'AbortError' });
});

test('a terminal rejoin ends only the original temporary session and stops recovery', async () => {
  const connection = new Transport();
  const original = { ...snapshot, roomId: 'original', temporaryRoom: { name: 'Original' } };
  connection.replies.push(() => original);
  const ended = [];
  const client = new CollaborationClient({ onRoomEnded: (event) => {
    ended.push(event);
    void client.stop();
  } }, { connection, temporaryInvite: { code: 'ABCDEFGH' } });
  await client.connect('Ana', []);
  connection.events.get('TemporaryRoomEnded')({ roomId: 'other', reason: 'closed' });
  assert.deepEqual(ended, []);
  connection.replies.push(() => { throw new Error('[ROOM:closed] A sala foi encerrada.'); });
  connection.lose();
  await connection.restore();
  assert.deepEqual(ended, [{ roomId: 'original', reason: 'closed' }]);
  assert.equal(connection.calls.length, 2);
  assert.equal(client.connected, false);
});

test('a reconnected transport retries JoinRoom when persistence is temporarily unavailable', async () => {
  const connection = new Transport();
  const client = new CollaborationClient({}, { connection, retryDelays: [0], wait: async () => {} });
  await client.connect('Ana', []);
  connection.replies.push(() => { throw transient(); });
  connection.lose();
  await connection.restore();
  await turn();
  assert.equal(connection.calls.filter(([method]) => method === 'JoinRoom').length, 3);
  assert.equal(client.connected, true);
  await client.stop();
});


const invokes = (connection) => connection.calls.filter(([method]) => method === 'JoinRoom').length;

test('recoverable outcomes use increasing delays and manual retry can follow exhaustion', async () => {
  const connection = new Transport();
  const statuses = [];
  const waits = [];
  const client = new CollaborationClient({ onStatus: (state) => statuses.push(state) }, {
    connection, retryDelays: [1000, 2000], wait: async (ms) => { waits.push(ms); },
  });
  await client.connect('Ana', []);
  connection.lose();
  connection.replies.push(
    () => { throw transient(); },
    () => { throw new Error('[ROOM:ambiguous] Resultado ainda incerto.'); },
    () => { throw new TimeoutError(); },
  );
  await connection.restore();
  assert.deepEqual(waits, [1000, 2000]);
  assert.equal(invokes(connection), 4);
  assert.equal(statuses.at(-1), 'unavailable');
  assert.equal(connection.state, HubConnectionState.Disconnected);
  assert.equal(client.connected, false);
  await client.connect('Ana', []);
  assert.equal(invokes(connection), 5);
  assert.equal(client.connected, true);
  await client.stop();
});

test('protocol incompatibility and definitive validation stop without automatic retries', async () => {
  for (const marker of ['protocol', 'validation', 'capacity', 'conflict']) {
    const connection = new Transport();
    const messages = [];
    const client = new CollaborationClient({ onStatus: (...status) => messages.push(status) }, {
      connection, wait: () => assert.fail('an incompatible room must not retry'),
    });
    connection.replies.push(() => { throw new Error(`[ROOM:${marker}] Atualize a página.`); });
    await assert.rejects(client.connect('Ana', []), /Atualize a página/);
    assert.equal(invokes(connection), 1);
    assert.equal(messages.at(-1)[0], 'error');
    assert.equal(connection.state, HubConnectionState.Disconnected);
    await client.stop();
  }
});

test('a transport loss and voluntary exit invalidate separate pending waits without joining again', async () => {
  const connection = new Transport();
  const waiting = [];
  const client = new CollaborationClient({}, {
    connection, wait: (_, signal) => new Promise((resolve) => waiting.push({ signal, resolve })),
  });
  await client.connect('Ana', []);
  connection.replies.push(() => { throw transient(); });
  connection.lose();
  const recovery = connection.restore();
  await turn();
  assert.equal(waiting.length, 1);
  connection.lose();
  assert.equal(waiting[0].signal.aborted, true);
  await recovery;

  connection.replies.push(() => { throw transient(); });
  const nextRecovery = connection.restore();
  await turn();
  assert.equal(waiting.length, 2);
  const count = invokes(connection);
  await client.stop();
  assert.equal(waiting[1].signal.aborted, true);
  for (const { resolve } of waiting) resolve();
  await nextRecovery;
  assert.equal(invokes(connection), count);
});

test('the reconnect snapshot and buffered events finish before room mutations can resume', async () => {
  const connection = new Transport();
  const applied = [];
  let resolveSnapshot;
  let resolveEvent;
  const client = new CollaborationClient({
    prepareRoomEvent(event, value) {
      if (event === 'onSnapshot' && value.entities.length) return new Promise((resolve) => { resolveSnapshot = resolve; });
      if (event === 'onEntityUpserted') return new Promise((resolve) => { resolveEvent = resolve; });
    },
    onSnapshot: (value) => applied.push(value.entities.length),
    onEntityUpserted: () => applied.push('remote'),
    onRoomReady: () => applied.push('ready'),
  }, { connection });
  await client.connect('Ana', []);
  applied.length = 0;
  connection.lose();
  connection.replies.push(() => ({ ...snapshot, entities: [{ type: 'model-beacon' }] }));
  const recovery = connection.restore();
  await turn();
  connection.events.get('EntityUpserted')({ type: 'model-arch' });
  assert.equal(client.connected, false);
  await assert.rejects(client.createEntity({}), /transient/);
  await assert.rejects(client.updateLighting({}), /transient/);
  resolveSnapshot();
  await turn();
  assert.deepEqual(applied, [1]);
  assert.equal(client.connected, false);
  await assert.rejects(client.updateEntity({ final: true }), /transient/);
  const manual = client.connect('Ana', []);
  assert.equal(invokes(connection), 2);
  resolveEvent();
  await Promise.all([manual, recovery]);
  assert.deepEqual(applied, [1, 'remote', 'ready']);
  assert.equal(client.connected, true);
  assert.deepEqual(connection.calls.map(([method]) => method), ['JoinRoom', 'JoinRoom']);
  await client.stop();
});

test('a hung ingress is bounded and a fresh manual attempt starts after the transport is stopped', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const connection = new Transport();
  const statuses = [];
  const client = new CollaborationClient({ onStatus: (state) => statuses.push(state) }, {
    connection, recoveryTimeoutMs: 120000,
  });
  connection.replies.push(() => new Promise(() => {}));
  const first = client.connect('Ana', []);
  const rejected = assert.rejects(first, { name: 'TimeoutError' });
  await turn();
  t.mock.timers.tick(120000);
  await rejected;
  assert.equal(connection.state, HubConnectionState.Disconnected);
  assert.equal(statuses.at(-1), 'unavailable');
  await client.connect('Ana', []);
  assert.equal(invokes(connection), 2);
  await client.stop();
});

test('settings stage the confirmed state and resume pending changes only after hydration', async () => {
  const sent = [];
  const session = createRoomSettingsSession({
    initial: { floor: true, light: true },
    change: (state, patch) => ({ ...state, ...patch }),
    equal: (first, second) => first.floor === second.floor && first.light === second.light,
    stateValue: ({ settings }) => settings,
    render() {},
    async send(patch) {
      sent.push(patch);
      return { revision: 3, settings: { floor: false, light: false } };
    },
  });
  session.resume({ revision: 1, settings: { floor: true, light: true } });
  session.pause();
  session.commit({ floor: false });
  session.resume({ revision: 2, settings: { floor: true, light: false } }, false);
  assert.deepEqual(sent, []);
  assert.equal(session.pending, true);
  session.activate();
  await turn();
  assert.deepEqual(sent, [{ floor: false }]);
  assert.deepEqual(session.confirmed, { floor: false, light: false });
  assert.equal(session.pending, false);
});

test('classifies cancellation, transport failures, timeouts and ambiguous confirmations separately', () => {
  assert.equal(classifyJoinFailure(new DOMException('cancelled', 'AbortError')), 'cancelled');
  assert.equal(classifyJoinFailure(new TimeoutError()), 'timeout');
  assert.equal(classifyJoinFailure(Object.assign(new Error(), { statusCode: 503 })), 'offline');
  assert.equal(classifyJoinFailure(new Error('[ROOM:ambiguous] Confirmação pendente.')), 'ambiguous');
  assert.equal(classifyJoinFailure(new Error('Unexpected invocation error'), true), 'ambiguous');
  assert.equal(classifyJoinFailure(new Error('Catalog load failed')), 'invalid');
});


test('room recovery honors the structured server cooldown without retrying early', async () => {
  const connection = new Transport();
  const waits = [];
  const client = new CollaborationClient({}, {
    connection,
    retryDelays: [1000],
    wait: async (duration) => { waits.push(duration); },
  });
  connection.replies.push(() => { throw new Error('[ROOM:rate:4500] Aguarde.'); });
  await client.connect('Ana', []);
  assert.deepEqual(waits, [4500]);
  assert.equal(invokes(connection), 2);
  await client.stop();
});


test('throttled shared settings keep pending commands and other sessions keep working', async () => {
  let now = 0;
  let nextId = 0;
  const tasks = new Map();
  const timers = {
    performance: { now: () => now },
    setTimeout(fn, delay) { tasks.set(++nextId, { fn, delay }); return nextId; },
    clearTimeout(id) { tasks.delete(id); },
  };
  const sent = [];
  const errors = [];
  const options = {
    initial: { count: 0 },
    change: (_, count) => ({ count }),
    equal: (first, second) => first.count === second.count,
    stateValue: ({ settings }) => settings,
    render() {},
    onError: (message) => errors.push(message),
    timers,
  };
  const throttled = createRoomSettingsSession({
    ...options,
    async send(count) {
      sent.push(count);
      if (sent.length === 1) throw new Error('[ROOM:rate:3000] Aguarde.');
      return { revision: 2, settings: { count } };
    },
  });
  const independent = createRoomSettingsSession({
    ...options,
    async send(count) { return { revision: 1, settings: { count } }; },
  });
  for (const session of [throttled, independent])
    session.resume({ revision: 0, settings: { count: 0 } });
  throttled.commit(9);
  independent.commit(2);
  await turn();
  assert.deepEqual(sent, [9]);
  assert.equal(throttled.pending, true);
  assert.equal(independent.confirmed.count, 2);
  assert.deepEqual(errors, ['Aguarde.']);
  assert.equal([...tasks.values()][0].delay, 3000);
  throttled.pause();
  assert.equal(tasks.size, 0);
  now = 1500;
  throttled.activate();
  const [[id, retry]] = tasks;
  assert.equal(retry.delay, 1500);
  now += 1500;
  tasks.delete(id);
  retry.fn();
  await turn();
  assert.deepEqual(sent, [9, 9]);
  assert.equal(throttled.confirmed.count, 9);
  assert.equal(throttled.pending, false);
});
