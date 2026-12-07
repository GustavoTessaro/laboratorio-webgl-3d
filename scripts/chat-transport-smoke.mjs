import assert from 'node:assert/strict';
import { HubConnectionBuilder, HttpTransportType, LogLevel } from '@microsoft/signalr';
import { createChatOperationId } from '../src/chat-session.js';
import { COLLABORATION_PROTOCOL_VERSION } from '../src/collaboration-protocol.js';

const address = new URL(process.argv[2] ?? 'http://127.0.0.1:5080');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname), 'Use um backend local descartável.');
const status = await (await fetch(new URL('/', address))).json();
assert.equal(status.chatVersion, 1);
assert.equal(status.protocolVersion, COLLABORATION_PROTOCOL_VERSION);
const global = 0;
const room = 1;
const pilot = process.argv.includes('--pilot');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const transports = ['WebSockets', 'ServerSentEvents', 'LongPolling'];
const clients = transports.map(transport => new HubConnectionBuilder()
  .withUrl(new URL('/hubs/laboratory', address).href, { transport: HttpTransportType[transport] })
  .configureLogging(LogLevel.None)
  .build());

const pending = new Map();
const stats = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = p => sorted[Math.ceil(sorted.length * p) - 1];
  return { count: sorted.length, p50: percentile(.5), p95: percentile(.95) };
};
function awaitDelivery(id, receivers) {
  let resolveDelivery;
  const promise = new Promise(resolve => { resolveDelivery = resolve; });
  const start = performance.now();
  const timeout = setTimeout(() => resolveDelivery(null), 5000);
  for (const index of receivers) {
    pending.set(`${index}:${id}`, () => {
      pending.delete(`${index}:${id}`);
      if (receivers.every(peer => !pending.has(`${peer}:${id}`))) {
        clearTimeout(timeout);
        resolveDelivery(performance.now() - start);
      }
    });
  }
  return { promise, start, cancel: () => clearTimeout(timeout) };
}

try {
  await Promise.all(clients.map(client => client.start()));
  clients.forEach((client, index) => client.on('ChatMessageReceived',
    event => pending.get(`${index}:${event.data.id}`)?.()));
  const globals = await Promise.all(clients.map((client, index) =>
    client.invoke('JoinGlobalChat', `Cliente ${index + 1}`, null)));
  await assert.rejects(clients[2].invoke('AcquireEditLock', 'not-admitted'), /ROOM:validation/);
  await clients[0].invoke('JoinRoom', 'WebSockets', COLLABORATION_PROTOCOL_VERSION, [], []);
  await clients[1].invoke('JoinRoom', 'SSE', COLLABORATION_PROTOCOL_VERSION, [], []);
  const rooms = await Promise.all(clients.slice(0, 2).map(client => client.invoke('JoinRoomChat', null)));
  const editsAlone = [];
  const editsWithChat = [];
  const latency = [];
  const timeLighting = async (intensity, samples) => {
    const start = performance.now();
    const confirmed = await clients[0].invoke('UpdateLighting', 'ambient', { intensity });
    assert.equal(confirmed.settings.ambient.intensity, intensity);
    samples.push(performance.now() - start);
  };
  // Warm EF, JSON serialization and the transports outside the measured samples.
  if (pilot) {
    await timeLighting(.85, []);
    await delay(1100);
  }
  const editCount = pilot ? 24 : 4;
  for (let i = 0; i < editCount; i++) {
    await timeLighting(i % 2 ? .9 : 1, editsAlone);
    if (pilot) await delay(1100);
  }
  const send = async (sender, scope, subscriptions, receivers) => {
    const messageId = createChatOperationId(Date.now());
    const delivery = awaitDelivery(messageId, receivers);
    try {
      const sent = await clients[sender].invoke('SendChatMessage', {
        scope, subscriptionId: subscriptions[sender].subscriptionId, messageId,
        generation: subscriptions[sender].boundary.generation, text: 'Medição local'
      });
      const ack = performance.now() - delivery.start;
      assert.equal(sent.id, messageId);
      const received = await delivery.promise;
      assert.ok(received !== null, 'Todos os inscritos devem receber a mensagem.');
      latency.push({ transport: transports[sender], scope, ack, received });
    } finally {
      delivery.cancel();
    }
  };
  for (let i = 0; i < editCount; i++) {
    const work = [timeLighting(i % 2 ? 1.25 : 1.5, editsWithChat)];
    if (pilot) {
      const sender = i % 3;
      work.push(send(sender, global, globals, [0, 1, 2]));
      work.push(send(sender === 2 ? i % 2 : 1 - sender, room, rooms, [0, 1]));
    } else work.push(i < 3 ? send(i, global, globals, [0, 1, 2]) : send(1, room, rooms, [0, 1]));
    await Promise.all(work);
    if (pilot) await delay(2550);
  }
  const retained = await clients[2].invoke('GetChatHistory', global, globals[2].subscriptionId, null);
  const roomRetained = await clients[1].invoke('GetChatHistory', room, rooms[1].subscriptionId, null);
  assert.equal(retained.messages.length, pilot ? editCount : 3);
  assert.equal(roomRetained.messages.length, pilot ? editCount : 1);
  if (pilot) {
    // Disconnect each client deliberately, reconnect on the same transport and recover a missed event by cursor.
    for (const [index, client] of clients.entries()) {
      const previous = await client.invoke('GetChatHistory', global, globals[index].subscriptionId, null);
      const cursor = { generation: previous.boundary.generation, sequence: previous.boundary.lastSequence };
      await client.stop();
      const peer = (index + 1) % clients.length;
      await send(peer, global, globals, [peer, (index + 2) % clients.length]);
      await client.start();
      globals[index] = await client.invoke('JoinGlobalChat', `Cliente ${index + 1}`, cursor);
      assert.equal(globals[index].truncated, false);
      assert.deepEqual(globals[index].messages.map(message => message.sequence), [cursor.sequence + 1]);
    }
  }
  const samples = pilot ? latency.slice(0, editCount * 2) : latency;
  console.log(JSON.stringify({
    confirmation: stats(samples.map(sample => sample.ack)),
    distribution: stats(samples.map(sample => sample.received)),
    transports: Object.fromEntries(transports.map(transport => {
      const selected = samples.filter(sample => sample.transport === transport);
      return [transport, { confirmation: stats(selected.map(sample => sample.ack)),
        distribution: stats(selected.map(sample => sample.received)) }];
    })),
    editsAlone: stats(editsAlone), editsWithChat: stats(editsWithChat),
    globalRetained: retained.messages.length, roomRetained: roomRetained.messages.length,
    recoveredTransports: pilot ? transports.length : 0,
  }));
} finally {
  await Promise.allSettled(clients.map(client => client.stop()));
}
