import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { HubConnectionBuilder, HttpTransportType, LogLevel } from '@microsoft/signalr';

const address = new URL(process.argv[2] ?? 'http://127.0.0.1:5080');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname), 'Use um backend local descartável.');
const status = await (await fetch(new URL('/', address))).json();
assert.equal(status.chatVersion, 1);
assert.equal(status.protocolVersion, 13);
const global = 0;
const room = 1;
const transports = ['WebSockets', 'ServerSentEvents', 'LongPolling'];
const clients = transports.map(transport => new HubConnectionBuilder()
  .withUrl(new URL('/hubs/laboratory', address).href, { transport: HttpTransportType[transport] })
  .configureLogging(LogLevel.None)
  .build());

const pending = new Map();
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
  await clients[0].invoke('JoinRoom', 'WebSockets', 13, [], []);
  await clients[1].invoke('JoinRoom', 'SSE', 13, [], []);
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
  for (let i = 0; i < 4; i++) await timeLighting(1 + i / 10, editsAlone);
  const send = async (sender, scope, subscriptions, receivers) => {
    const messageId = randomUUID();
    const delivery = awaitDelivery(messageId, receivers);
    try {
      const sent = await clients[sender].invoke('SendChatMessage', {
        scope, subscriptionId: subscriptions[sender].subscriptionId, messageId, text: 'Medição local'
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
  for (let i = 0; i < 4; i++) {
    const work = [timeLighting(1.5 + i / 10, editsWithChat)];
    work.push(i < 3 ? send(i, global, globals, [0, 1, 2]) : send(1, room, rooms, [0, 1]));
    await Promise.all(work);
  }
  const retained = await clients[2].invoke('GetChatHistory', global, globals[2].subscriptionId, null);
  const roomRetained = await clients[1].invoke('GetChatHistory', room, rooms[1].subscriptionId, null);
  assert.equal(retained.messages.length, 3);
  assert.equal(roomRetained.messages.length, 1);
  console.log(JSON.stringify({ latency, editsAlone, editsWithChat, globalRetained: retained.messages.length,
    roomRetained: roomRetained.messages.length }));
} finally {
  await Promise.allSettled(clients.map(client => client.stop()));
}
