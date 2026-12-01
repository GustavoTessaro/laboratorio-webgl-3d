import test from 'node:test';
import assert from 'node:assert/strict';
import { HubConnectionState, TimeoutError } from '@microsoft/signalr';
import { COLLABORATION_PROTOCOL_VERSION } from '../src/collaboration-protocol.js';
import { CollaborationClient } from '../src/collaboration.js';
import { classifyJoinFailure } from '../src/room-recovery.js';
import { createRoomSettingsSession } from '../src/room-settings-session.js';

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
    if (method === 'JoinRoom') return this.replies.length ? this.replies.shift()() : snapshot;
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
