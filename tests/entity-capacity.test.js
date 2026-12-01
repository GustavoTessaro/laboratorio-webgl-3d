import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { prepareEnvironment } from '../src/graphics/environment-presets.js';
import { classifyRoomFailure } from '../src/room-operation-result.js';
import { createEntityRegistry } from '../src/graphics/entity-registry.js';

test('the hundredth selectable entity fits, while creation and duplication beyond it do not', () => {
  const registry = createEntityRegistry(new Scene());
  for (let index = 0; index < 99; index += 1) registry.createEntity('box');
  const last = registry.createEntity('box');
  assert.equal(registry.count(), 100);
  assert.throws(() => registry.createEntity('sphere'), /100/);
  assert.throws(() => registry.duplicateEntity(last.id), /100/);
  registry.removeEntity(last.id);
  registry.createEntity('sphere');
  assert.equal(registry.count(), 100);
});

test('confirmed legacy snapshots are preserved and only allow growth below capacity', () => {
  const registry = createEntityRegistry(new Scene());
  const state = registry.serializeEntity(registry.createEntity('box').id);
  const legacy = Array.from({ length: 101 }, () => ({ ...state, id: crypto.randomUUID() }));
  registry.replaceEntities(legacy);
  assert.equal(registry.count(), 101);
  assert.throws(() => registry.createEntity('box'), /100/);
  registry.removeEntity(legacy[0].id);
  assert.equal(registry.count(), 100);
  registry.applyEntityBatch([], true);
  assert.equal(registry.count(), 0);
});

test('confirmed entities and pending reservations constrain competing insertions and environment additions', async () => {
  const registry = createEntityRegistry(new Scene());
  for (let index = 0; index < 99; index += 1) registry.createEntity('box');
  registry.setReservedCapacity(() => 1);
  assert.throws(() => registry.createEntity('local-model'), /100/);
  assert.throws(() => registry.createEntity('model-beacon'), /100/);
  registry.setReservedCapacity(() => 0);
  const attempts = await Promise.allSettled([
    Promise.resolve().then(() => registry.createEntity('box')),
    Promise.resolve().then(() => registry.createEntity('box')),
  ]);
  assert.deepEqual(attempts.map(({ status }) => status), ['fulfilled', 'rejected']);
  assert.throws(() => prepareEnvironment('geometry-lab', 'add', {
    entities: registry.getEntities(), particles: {},
  }), /100/);
});

test('stable operation codes distinguish terminal rejection, conflicts and recoverable results', () => {
  for (const status of ['capacity', 'validation', 'conflict', 'protocol', 'transient', 'ambiguous']) {
    const result = classifyRoomFailure(new Error(`SignalR failed: [ROOM:${status}] detalhe`), false);
    assert.deepEqual(result, { status, message: 'detalhe', terminal: !['transient', 'ambiguous'].includes(status) });
  }
  assert.equal(classifyRoomFailure(new Error('unrecognized')).status, 'ambiguous');
  assert.equal(classifyRoomFailure(new Error('transport disconnected'), false).status, 'offline');
});
