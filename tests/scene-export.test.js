import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createSceneExport, normalizeSceneFilename, SCENE_FORMAT } from '../src/scene-export.js';
import { geometries, describeGeometry } from '../src/graphics/geometries.js';
import { modelCatalog } from '../src/graphics/model-settings.js';
import { createEntityRegistry } from '../src/graphics/entity-registry.js';
import { DEFAULT_LIGHTING } from '../src/graphics/lighting-settings.js';
import { particleDefaults } from '../src/graphics/particle-settings.js';
import { normalizeTrajectory } from '../src/graphics/trajectory-settings.js';

const id = '11111111-1111-1111-1111-111111111111';
const pose = {
  position: { x: 0, y: 4, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
};
const entity = (type) => ({ id, name: type, type, color: '#abcdef', materialMode: 'solid',
  ...structuredClone(pose), animation: { enabled: false, axis: 'y', speed: 1 } });
const source = (entities = []) => ({ entities, lighting: DEFAULT_LIGHTING, particles: {} });

test('scene format represents a valid empty scene and all fifteen procedural shapes plus catalog models', () => {
  const empty = createSceneExport(source());
  assert.equal(empty.format, SCENE_FORMAT);
  assert.equal(empty.schemaVersion, 2);
  assert.deepEqual(empty.scene.objects, []);
  assert.deepEqual(empty.scene.particles, []);

  const types = Object.keys(geometries);
  const models = Object.keys(modelCatalog);
  assert.equal(types.length, 15);
  const filled = createSceneExport(source([...types, ...models].map(entity)));
  assert.deepEqual(filled.scene.objects.map((item) => item.type), [...types, ...models]);
  for (const object of filled.scene.objects.slice(0, 15)) {
    const spec = describeGeometry(object.type, object.geometryParameters);
    assert.deepEqual(spec.parameters, describeGeometry(object.type).parameters);
  }
  assert.ok(filled.scene.objects.slice(15).every((object) => object.geometryParameters === null));
});

test('export captures material, catalog texture, shader, modeling, motion, lighting and particle settings', () => {
  const shape = {
    ...entity('extrude'), geometryParameters: { depth: 1, pointCount: 3,
      x0: -10000, y0: -10000, x1: 10000, y1: -10000, x2: 0, y2: 12000 },
    materialSettings: { kind: 'shader', textureId: 'wood', repeatU: 3,
      shader: { id: 'wave', parameters: { amplitude: 0.2 } } },
    animation: { enabled: true, axis: 'z', speed: 2 },
    trajectory: normalizeTrajectory({ enabled: true, type: 'bezier' }),
  };
  const lighting = structuredClone(DEFAULT_LIGHTING);
  lighting.environment.gridVisible = false;
  const effect = { ...particleDefaults('fountain'), seed: 725 };
  const input = { entities: [shape], lighting, particles: { [id]: effect } };
  const before = structuredClone(input);
  const data = createSceneExport(input);
  const [result] = data.scene.objects;
  assert.equal(result.geometryParameters.pointCount, 3);
  assert.equal(result.geometryParameters.y2, 12000);
  assert.equal(result.materialSettings.textureId, 'wood');
  assert.equal(result.materialSettings.repeatU, 3);
  assert.deepEqual(result.materialSettings.shader, shape.materialSettings.shader);
  assert.deepEqual(result.animation, shape.animation);
  assert.deepEqual(result.trajectory, shape.trajectory);
  assert.equal(data.scene.lighting.environment.gridVisible, false);
  assert.deepEqual(data.scene.particles, [{ id, ...effect }]);
  assert.deepEqual(input, before);
  result.position.x = 1;
  assert.equal(shape.position.x, 0);
  assert.equal(JSON.stringify(createSceneExport(input)), JSON.stringify(createSceneExport(input)));
});

test('an explicit allowlist excludes private models and metadata even in nested descriptors', () => {
  const confidential = 'confidential_DO_NOT_EXPORT';
  const privateName = 'Modelo particular';
  const box = entity('box');
  const input = source([{
    ...box, geometryParameters: { width: 2, receipt: confidential }, lastEditor: confidential,
    participantId: confidential, revision: confidential, position: { ...box.position, preview: confidential },
    materialSettings: { kind: 'shader', textureId: confidential, credential: confidential, shader: {
      id: 'gradient', parameters: { direction: 45, credential: confidential },
    } },
    trajectory: { ...normalizeTrajectory({ type: 'catmull' }), queuedOperations: confidential },
  }, { ...entity('local-model'), name: privateName }]);
  input.lighting = { ...DEFAULT_LIGHTING, revision: confidential,
    ambient: { ...DEFAULT_LIGHTING.ambient, roomId: confidential } };
  input.particles[id] = { ...particleDefaults('rain'), operationId: confidential };
  Object.assign(input, { roomId: confidential, code: confidential, invitation: confidential,
    participants: [confidential], locks: [confidential], connectionId: confidential });
  const json = JSON.stringify(createSceneExport(input));
  assert.equal(json.includes(confidential), false);
  assert.equal(json.includes(privateName), false);
  assert.equal(JSON.parse(json).scene.objects.length, 1);
});

test('animated preview and visual pose stay outside the captured base transform', () => {
  const registry = createEntityRegistry(new THREE.Scene());
  const moving = registry.createEntity('box', { x: 0, y: 4, z: 0 });
  registry.setTrajectory(moving, { enabled: true, radius: 1.5 });
  const before = registry.serializeEntity(moving.id);
  registry.updateAnimations(0.2);
  assert.notDeepEqual(moving.mesh.position.toArray(), Object.values(before.position));
  const [saved] = createSceneExport(source(registry.getSharedEntities())).scene.objects;
  assert.deepEqual(saved.position, before.position);
  assert.deepEqual(saved.rotation, before.rotation);
  registry.dispose();
});

test('export filenames normalize extensions, separators, accents and reserved names', () => {
  assert.equal(normalizeSceneFilename('../Cena Ágil.JSON.json'), 'Cena-Agil.json');
  assert.equal(normalizeSceneFilename('CON'), 'cena-CON.json');
  assert.equal(normalizeSceneFilename('   '), 'laboratorio-webgl-3d.json');
  assert.equal(normalizeSceneFilename('a'.repeat(200)).length, 85);
});
