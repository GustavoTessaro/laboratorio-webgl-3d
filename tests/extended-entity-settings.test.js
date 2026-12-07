import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createSceneExport } from '../src/scene-export.js';
import { parseSceneDocument } from '../src/scene-import.js';
import { readExtendedEntity } from '../src/graphics/extended-entity-settings.js';
import { createEntityRegistry } from '../src/graphics/entity-registry.js';
import { Scene } from 'three';
import { modelCatalog } from '../src/graphics/model-settings.js';

test('scene 2 round-trips only confirmed extended descriptors and accepts historical schema 1', () => {
  const registry = createEntityRegistry(new Scene());
  const entity = registry.createEntity('box', { x: 0, y: 5, z: 0 });
  registry.setPhysics(entity.id, { enabled: true, gravity: 3.73 });
  registry.physicsCommand(entity.id, 'play');
  registry.updateAnimations(1 / 30);
  const snapshot = registry.serializeEntity(entity.id);
  const file = createSceneExport({ entities: [{ ...snapshot, velocity: -200, offset: -15 }], particles: {} });
  assert.equal(file.schemaVersion, 2);
  assert.equal(parseSceneDocument(file).entities[0].position.y, 5);
  assert.equal(parseSceneDocument(file).entities[0].physics.gravity, 3.73);
  assert.equal(JSON.stringify(file).includes('velocity'), false);
  file.schemaVersion = 1;
  const item = file.scene.objects[0];
  delete item.physics;
  delete item.modelAppearance;
  assert.equal(parseSceneDocument(file).entities[0].physics, null);
  file.schemaVersion = 3;
  assert.throws(() => parseSceneDocument(file), { key: 'files.incompatible' });
  registry.dispose();
});

test('extended descriptors reject private assets, unsupported shaders, and conflicting movement', () => {
  const appearance = { tint: '#AAaaFF', material: { kind: 'phong', textureId: 'wood', repeatU: 2 } };
  const shared = readExtendedEntity({ type: 'model-arch', modelAppearance: appearance });
  assert.equal(shared.modelAppearance.tint, '#aaaaff');
  assert.equal(shared.modelAppearance.material.repeatU, 2);
  assert.throws(() => readExtendedEntity({ type: 'local-model', modelAppearance: appearance }));
  for (const invalid of [
    { physics: { enabled: true }, trajectory: { enabled: true } },
    { physics: { enabled: true, velocity: 3 } },
    { physics: { restitution: NaN } },
    { modelAppearance: { material: { kind: 'shader', shader: { id: 'wave' } } } },
    { modelAppearance: { material: { kind: 'basic', textureId: 'https://example.invalid' } } },
  ]) assert.throws(() => readExtendedEntity({ type: 'model-arch', ...invalid }));
});

test('every public catalog primitive satisfies the room policy for UVs and normals', () => {
  for (const item of Object.values(modelCatalog)) {
    const glb = readFileSync(new URL(`../public/models/${item.file}`, import.meta.url));
    const document = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    for (const mesh of document.meshes) for (const primitive of mesh.primitives) {
      const { POSITION, NORMAL, TEXCOORD_0 } = primitive.attributes;
      const positions = document.accessors[POSITION];
      assert.equal(document.accessors[NORMAL]?.type, 'VEC3', item.file);
      assert.equal(document.accessors[NORMAL]?.count, positions.count, item.file);
      assert.equal(document.accessors[TEXCOORD_0]?.type, 'VEC2', item.file);
      assert.equal(document.accessors[TEXCOORD_0]?.count, positions.count, item.file);
    }
  }
});

test('applying repeated confirmed snapshots preserves the clock and independent edits merge visually', () => {
  const registry = createEntityRegistry(new Scene());
  const entity = registry.createEntity('box', { x: 0, y: 5, z: 0 });
  registry.setPhysics(entity.id, { enabled: true });
  registry.physicsCommand(entity.id, 'play');
  registry.updateAnimations(1 / 30);
  const state = registry.readPhysics(entity.id).state;
  const snapshot = registry.serializeEntity(entity.id);
  registry.reconcileEntities([{ ...snapshot, color: '#001122' }]);
  assert.deepEqual(registry.readPhysics(entity.id).state, state);
  registry.reconcileEntities([{ ...snapshot, physics: { ...snapshot.physics, gravity: 1.62 } }]);
  assert.equal(registry.readPhysics(entity.id).state.status, 'ready');
  assert.equal(registry.readPhysics(entity.id).state.offset, 0);
  registry.dispose();
});

test('a failed schema 2 model texture leaves the existing scene and its physical phase untouched', async () => {
  let released = 0;
  const registry = createEntityRegistry(new Scene(), {
    acquire(id, ready) {
      assert.equal(id, 'wood');
      queueMicrotask(() => ready(null));
      return () => { released++; };
    },
  });
  const entity = registry.createEntity('box', { x: 0, y: 5, z: 0 });
  registry.setPhysics(entity.id, { enabled: true });
  registry.physicsCommand(entity.id, 'play');
  registry.updateAnimations(1 / 30);
  const previous = registry.readPhysics(entity.id);
  const snapshot = registry.serializeEntity(entity.id);
  const replacement = { ...snapshot, id: crypto.randomUUID(), type: 'model-arch', geometryParameters: null,
    modelAppearance: { material: { kind: 'standard', textureId: 'wood' } } };
  await assert.rejects(registry.importEntities([replacement], new AbortController().signal));
  assert.equal(released, 1);
  assert.equal(registry.getSelectedEntity(), entity);
  assert.equal(registry.count(), 1);
  assert.deepEqual(registry.readPhysics(entity.id), previous);
  registry.dispose();
});
