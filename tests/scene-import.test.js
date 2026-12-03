import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createSceneExport } from '../src/scene-export.js';
import { checkSharedSceneSize, LOCAL_SCENE_BYTES, parseSceneDocument, readSceneFile } from '../src/scene-import.js';
import { geometries } from '../src/graphics/geometries.js';
import { createEntityRegistry } from '../src/graphics/entity-registry.js';
import { modelCatalog } from '../src/graphics/model-settings.js';
import { shaderCatalog } from '../src/graphics/shader-settings.js';
import { textureCatalog } from '../src/graphics/object-materials.js';
import { DEFAULT_LIGHTING } from '../src/graphics/lighting-settings.js';
import { PARTICLE_TYPES, particleDefaults } from '../src/graphics/particle-settings.js';
import { createParticleSystem } from '../src/graphics/particle-system.js';
import { normalizeTrajectory, TRAJECTORY_TYPES } from '../src/graphics/trajectory-settings.js';

const entity = (type = 'box') => ({
  id: crypto.randomUUID(), name: type, type, color: '#abcdef', materialMode: 'solid',
  position: { x: 0, y: 5, z: 0 }, rotation: { x: 0, y: 0.2, z: 0 }, scale: { x: 1, y: 1, z: 1 },
  animation: { enabled: true, axis: 'x', speed: 12 },
});
const documentFor = (entities = [], particles = {}) => createSceneExport({ entities, lighting: DEFAULT_LIGHTING, particles });

test('a staged particle replacement preserves the old phase until commit and restarts identical effects', () => {
  const scene = new THREE.Scene();
  const system = createParticleSystem(scene);
  const effects = { effect: particleDefaults('fountain') };
  system.apply(effects);
  const oldPoints = scene.children[0];
  const initial = oldPoints.geometry.attributes.position.array.slice();
  system.update(0.05);
  assert.notDeepEqual(oldPoints.geometry.attributes.position.array, initial);
  system.setPlaying('effect', false);
  system.prepareReplacement(effects).dispose();
  assert.equal(scene.children[0], oldPoints);
  assert.equal(system.isPlaying('effect'), false);
  const prepared = system.prepareReplacement(effects);
  prepared.commit();
  prepared.dispose();
  assert.equal(scene.children.length, 1);
  assert.deepEqual(scene.children[0].geometry.attributes.position.array, initial);
  assert.equal(system.isPlaying('effect'), true);
  system.dispose();
});

test('schema 1 round trips all graphics catalogs, including trajectories and seeds', async () => {
  const shapes = Object.keys(geometries).map(entity);
  const catalogModels = Object.keys(modelCatalog).map(entity);
  const materials = ['basic', 'phong', 'standard'];
  const textured = Object.keys(textureCatalog).map((textureId, i) => ({ ...entity(),
    materialSettings: { textureId, kind: materials[i % materials.length] },
  }));
  const shaders = Object.keys(shaderCatalog).map((id) => ({
    ...entity(), materialSettings: { kind: 'shader', shader: { id } },
  }));
  const paths = Object.keys(TRAJECTORY_TYPES).map((type) => ({
    ...entity(), trajectory: normalizeTrajectory({ type, enabled: true }),
  }));
  const particles = Object.fromEntries(PARTICLE_TYPES.map((type, i) =>
    [crypto.randomUUID(), { ...particleDefaults(type), seed: i + 100 }]));
  const before = documentFor([...shapes, ...catalogModels, ...textured, ...shaders, ...paths], particles);
  const loaded = await readSceneFile(new Blob([JSON.stringify(before)]));
  assert.deepEqual(createSceneExport(loaded.snapshot), before);
  assert.deepEqual(parseSceneDocument(documentFor()).entities, []);
  const max = documentFor(Array.from({ length: 100 }, () => entity()));
  assert.equal(parseSceneDocument(max).entities.length, 100);
  checkSharedSceneSize(max);
});

test('schema rejects corruption, invalid descriptors, untrusted properties, and excessive limits', async () => {
  const valid = documentFor([entity()]);
  for (const change of [
    (d) => { d.schemaVersion = 50; },
    (d) => { d.scene.objects.push(d.scene.objects[0]); },
    (d) => { d.scene.objects[0].position.x = Infinity; },
    (d) => { d.scene.objects[0].position.x = 99; },
    (d) => { d.scene.objects[0].type = 'local-model'; },
    (d) => { d.scene.objects[0].lastEditor = 'private'; },
    (d) => { d.scene.objects[0].materialSettings.textureId = 'https://example.test/image'; },
    (d) => { d.scene.objects[0].materialSettings.shader = { id: 'gradient', code: 'invalid' }; },
    (d) => { d.scene.objects[0].geometryParameters = JSON.parse('{"__proto__":{"polluted":true}}'); },
    (d) => { d.scene.objects = Array.from({ length: 101 }, () => d.scene.objects[0]); },
  ]) {
    const candidate = structuredClone(valid);
    change(candidate);
    assert.throws(() => parseSceneDocument(candidate));
  }
  assert.equal({}.polluted, undefined);
  await assert.rejects(readSceneFile(new Blob(['{'])), /corrompido/);
  await assert.rejects(readSceneFile(new Blob([' '.repeat(LOCAL_SCENE_BYTES + 1)])), /1 MiB/);
  assert.throws(() => checkSharedSceneSize({ value: 'x'.repeat(193 * 1024) }), /192 KiB/);
});

test('failed staging preserves original objects and success restarts the authored pose', async () => {
  const registry = createEntityRegistry(new THREE.Scene());
  const original = registry.createEntity('sphere', { x: 0, y: 4, z: 0 });
  const { entities } = parseSceneDocument(documentFor([entity(), entity('model-beacon')]));
  await assert.rejects(registry.importEntities(entities, new AbortController().signal), /disponível/);
  assert.equal(registry.getEntity(original.id), original);
  assert.equal(registry.getEntities().length, 1);
  await registry.importEntities(entities.slice(0, 1), new AbortController().signal);
  assert.equal(registry.getEntity(original.id), null);
  assert.deepEqual(registry.getSharedEntities()[0].position, entities[0].position);
  registry.dispose();
});
