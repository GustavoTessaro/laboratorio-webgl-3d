import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh } from 'three';
import { createVisualBoundsReader } from '../src/graphics/visual-bounds.js';
import { createRoomDelivery, prepareCatalogModels } from '../src/room-delivery.js';

test('visual bounds reuse an unchanged hierarchy and invalidate for visual pose, geometry and shader changes', () => {
  const scene = new Group();
  const mesh = new Mesh(new BoxGeometry());
  scene.add(mesh);
  const entity = { mesh };
  const read = createVisualBoundsReader();
  const bounds = read(entity);
  assert.equal(bounds.revision, 1);
  assert.equal(read(entity).revision, 1);
  mesh.position.x = 2;
  assert.equal(read(entity).box.min.x, 1.5);
  assert.equal(bounds.revision, 2);
  mesh.rotateY(Math.PI / 4);
  assert.ok(read(entity).box.max.x > 2.7);
  mesh.scale.y = 2;
  assert.equal(read(entity).box.max.y, 1);
  mesh.geometry.dispose();
  mesh.geometry = new BoxGeometry(2, 2, 2);
  assert.equal(read(entity).box.max.y, 2);
  entity.previewMaterialSettings = { kind: 'shader', shader: { id: 'wave', parameters: { amplitude: 0.2 } } };
  assert.equal(read(entity).revision, 6);
  entity.previewMaterialSettings = null;
  assert.equal(read(entity).revision, 7);
  mesh.geometry.dispose();
});

test('room delivery queues confirmations behind model loading and drops obsolete work on session reset', async () => {
  const applied = [];
  const errors = [];
  let finish;
  const delivery = createRoomDelivery({
    prepare: (event) => event === 'model' ? new Promise((resolve) => { finish = resolve; }) : undefined,
    apply: (event) => applied.push(event),
    onError: (error) => errors.push(error),
  });
  delivery.push('model');
  delivery.push('delete');
  assert.deepEqual(applied, []);
  finish();
  await delivery.drain();
  assert.deepEqual(applied, ['model', 'delete']);
  delivery.push('model');
  delivery.push('old');
  delivery.reset();
  delivery.push('snapshot');
  finish();
  await delivery.drain();
  assert.deepEqual(applied, ['model', 'delete', 'snapshot']);
  assert.deepEqual(errors, []);
});

test('catalog preparation loads only each missing required ID and lets obsolete setup stop waiting', async () => {
  const calls = [];
  const controller = new AbortController();
  let resolve;
  const library = {
    get: (id) => id === 'model-loaded',
    load(id) { calls.push(id); return new Promise((done) => { resolve = done; }); },
  };
  const isModel = (id) => id.startsWith('model-');
  const setup = prepareCatalogModels(['box','model-loaded','model-new','model-new'].map(type => ({ type })),
    library, isModel, controller.signal);
  assert.deepEqual(calls, ['model-new']);
  controller.abort();
  await assert.rejects(setup, { name: 'AbortError' });
  resolve();
  assert.equal(prepareCatalogModels([{ type: 'box' }], library, isModel, new AbortController().signal), undefined);
});

test('model failure stops ordered delivery so a fresh snapshot can recover it', async () => {
  const applied = [];
  const errors = [];
  const delivery = createRoomDelivery({
    prepare: (event) => event === 'bad' ? Promise.reject(new Error('asset unavailable')) : undefined,
    apply: (event) => applied.push(event),
    onError: (error) => errors.push(error.message),
  });
  delivery.push('bad');
  delivery.push('later');
  await assert.rejects(delivery.drain(), { name: 'AbortError' });
  assert.deepEqual(errors, ['asset unavailable']);
  assert.deepEqual(applied, []);
  delivery.reset();
  delivery.push('snapshot');
  assert.deepEqual(applied, ['snapshot']);
});
