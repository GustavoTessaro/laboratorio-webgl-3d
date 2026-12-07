import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { advanceGravity, createPhysicsState, DEFAULT_PHYSICS, GRAVITY_PRESETS, normalizePhysics, PHYSICS_LIMITS } from '../src/graphics/gravity.js';
import { createEntityRegistry } from '../src/graphics/entity-registry.js';
import { bindTransformEditing } from '../src/graphics/scene-controls.js';
import { readLocalBounds } from '../src/graphics/visual-bounds.js';
import { createSceneExport } from '../src/scene-export.js';
import { catalogs } from '../src/i18n/catalogs.js';

const close = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);
const start = () => ({ ...createPhysicsState(), status: 'running' });
const settings = partial => normalizePhysics({ enabled: true, ...partial });

test('physics defaults, presets and strict validation', () => {
  assert.equal(normalizePhysics(), DEFAULT_PHYSICS);
  assert.deepEqual(DEFAULT_PHYSICS, { enabled: false, gravity: 9.81, restitution: 0.3, floor: true });
  assert.deepEqual(Object.values(GRAVITY_PRESETS), [1.62, 3.73, 9.81, 11.27, 25.92]);
  for (const gravity of [0, ...Object.values(GRAVITY_PRESETS), 30]) {
    const state = start();
    advanceGravity(settings({ gravity, floor: false }), state, PHYSICS_LIMITS.step, 5, 0);
    close(state.velocity, -gravity / 120);
  }
  for (const invalid of [{ gravity: -1 }, { gravity: 31 }, { gravity: Infinity }, { gravity: '9.81' },
    { restitution: NaN }, { restitution: 1.01 }, { floor: 1 }, { enabled: null }, { velocity: 3 }, [], 1]) {
    assert.throws(() => normalizePhysics(invalid), { key: 'physics.invalid' });
  }
  const keys = ['physics.invalid', 'physics.trajectory', 'physics.wave', 'physics.exportBlocked', 'physics.roomBlocked'];
  for (const key of keys) {
    for (const catalog of Object.values(catalogs)) assert.ok(catalog[key]?.trim());
  }
});

test('fixed-step free fall agrees across 30, 60 and 120 FPS and with the analytic solution', () => {
  for (const fps of [30, 60, 120]) {
    const state = start();
    for (let i = 0; i < fps; i++) assert.equal(advanceGravity(settings({ floor: false }), state, 1 / fps, 10, 0), 120 / fps);
    close(state.elapsed, 1);
    close(state.velocity, -9.81);
    close(state.offset, -4.945875);
    // Semi-implicit Euler adds half a step of displacement at t=1 s.
    close(state.offset, -9.81 / 2, 9.81 / 240 + 1e-8);
  }
});

test('floor crossing reflects high-speed impacts and zero restitution rests without penetration', () => {
  for (const restitution of [0, 1]) {
    const state = { ...start(), velocity: -30 };
    advanceGravity(settings({ restitution }), state, 1 / 120, 2.1, -2);
    assert.ok(2.1 + state.offset >= 2);
    close(state.velocity, restitution ? 30 : 0);
    assert.equal(state.status, restitution ? 'running' : 'resting');
    if (!restitution) {
      const snapshot = { ...state };
      for (let i = 0; i < 120; i++) advanceGravity(settings({ restitution }), state, 1 / 120, 2.1, -2);
      assert.deepEqual(state, snapshot);
    }
  }
});

test('suspension, capped substeps, floorless descent and finite safety stops', () => {
  const state = start();
  const config = settings({ gravity: 30, floor: false });
  assert.equal(advanceGravity(config, state, 20, 5, -1), 0);
  assert.equal(state.offset, 0);
  assert.equal(advanceGravity(config, state, 0.12, 5, -1), 8);
  assert.equal(state.accumulator, 0);
  while (state.status === 'running') advanceGravity(config, state, 1 / 30, 5, -1);
  assert.equal(state.offset + 5, PHYSICS_LIMITS.minY);
  assert.equal(state.status, 'limited');
  assert.equal(state.velocity, 0);
  const timed = { ...start(), elapsed: PHYSICS_LIMITS.duration - PHYSICS_LIMITS.step };
  advanceGravity(settings({ gravity: 0 }), timed, 1 / 120, 5, -1);
  assert.equal(timed.status, 'limited');
  const invalid = { ...start(), velocity: NaN };
  assert.equal(advanceGravity(config, invalid, 1 / 120, 5, -1), 0);
  assert.equal(invalid.status, 'limited');
  assert.equal(invalid.offset, 0);
});

test('registry keeps gravity local and separate from the base, including pause, selection, reset and duplication', () => {
  const registry = createEntityRegistry(new THREE.Scene());
  const entity = registry.createEntity('box', { x: 0, y: 5, z: 0 });
  const other = registry.createEntity('sphere', { x: 3, y: 5, z: 0 });
  let changes = 0;
  registry.setMutationHandlers({ onChanged: () => changes++ });
  const authored = registry.serializeEntity(entity.id);
  assert.equal(registry.readPhysics(entity.id).settings.enabled, false);
  registry.setPhysics(entity.id, { enabled: true, gravity: 4 });
  registry.physicsCommand(entity.id, 'play');
  registry.selectEntity(other.id);
  for (let i = 0; i < 60; i++) registry.updateAnimations(1 / 60);
  assert.ok(entity.mesh.position.y < authored.position.y);
  const configured = registry.readPhysics(entity.id).settings;
  assert.deepEqual(registry.serializeEntity(entity.id), { ...authored, physics: configured });
  assert.equal(changes, 1);
  registry.physicsCommand(entity.id, 'pause');
  const paused = registry.readPhysics(entity.id);
  registry.updateAnimations(1 / 30);
  assert.deepEqual(registry.readPhysics(entity.id), paused);
  registry.physicsCommand(entity.id, 'play');
  registry.updateAnimations(1 / 120);
  assert.ok(registry.readPhysics(entity.id).state.velocity < paused.state.velocity);
  const duplicate = registry.duplicateEntity(entity.id);
  assert.deepEqual(registry.readPhysics(duplicate.id).settings, registry.readPhysics(entity.id).settings);
  assert.deepEqual(registry.readPhysics(duplicate.id).state, createPhysicsState());
  registry.physicsCommand(entity.id, 'reset');
  assert.equal(entity.mesh.position.y, authored.position.y);
  const document = createSceneExport({ entities: registry.getSharedEntities(), particles: {} });
  assert.deepEqual(document.scene.objects.find(item => item.id === entity.id).physics, configured);
  assert.equal(document.scene.objects.find(item => item.id === entity.id).position.y, authored.position.y);
  registry.removeEntity(entity.id);
  assert.equal(entity.physicsState, null);
  assert.equal(registry.readPhysics(entity.id), null);
  registry.removeEntity(duplicate.id);
  registry.setPrivateModelsVisible(false);
  const shared = registry.createEntity('box');
  assert.equal(registry.setPhysics(shared.id, { enabled: true }), true);
  registry.dispose();
});

test('projected contact follows dimensions, scale, rotation, geometry changes and cached model hierarchy', () => {
  const registry = createEntityRegistry(new THREE.Scene());
  const entity = registry.createEntity('box', { x: 0, y: 5, z: 0, scale: new THREE.Vector3(2, 1, 1),
    rotation: new THREE.Euler(0, 0, Math.PI / 2) });
  registry.setPhysics(entity.id, { enabled: true, restitution: 0 });
  registry.physicsCommand(entity.id, 'play');
  for (let i = 0; i < 180; i++) registry.updateAnimations(1 / 60);
  const rootBox = readLocalBounds(entity);
  const box = new THREE.Box3().setFromObject(entity.mesh);
  close(box.min.y, 0);
  const previousHeight = entity.mesh.position.y;
  registry.setGeometry(entity, 'sphere', { radius: 1.3 });
  assert.notEqual(readLocalBounds(entity), rootBox);
  assert.equal(registry.readPhysics(entity.id).state.velocity, 0);
  for (let i = 0; i < 180; i++) registry.updateAnimations(1 / 60);
  assert.notEqual(entity.mesh.position.y, previousHeight);
  close(box.setFromObject(entity.mesh).min.y, 0, 0.02);
  registry.setAnimation(entity, { enabled: true, axis: 'z' });
  for (let i = 0; i < 30; i++) registry.updateAnimations(1 / 60);
  assert.notEqual(entity.mesh.rotation.z, registry.serializeEntity(entity.id).rotation.z);

  let traversals = 0;
  const material = new THREE.MeshBasicMaterial();
  const geometry = new THREE.BoxGeometry();
  const group = new THREE.Group();
  for (const y of [-1, 1]) {
    const child = new THREE.Mesh(geometry, material);
    child.position.y = y;
    group.add(child);
  }
  const traverse = group.traverse.bind(group);
  group.traverse = callback => { traversals++; traverse(callback); };
  const asset = { halfSize: new THREE.Vector3(0.5, 1.5, 0.5), instantiate: () => group,
    info: { vertices: 48, triangles: 24, pixels: 0 }, release() {} };
  const model = registry.createEntity('local-model', { name: 'Local', x: 3, y: 5, z: 0, modelAsset: asset });
  registry.setPhysics(model.id, { enabled: true, restitution: 0 });
  registry.physicsCommand(model.id, 'play');
  for (let i = 0; i < 180; i++) registry.updateAnimations(1 / 60);
  close(model.mesh.position.y, 1.5);
  const warmed = traversals;
  registry.setAnimation(model, { enabled: true, axis: 'y' });
  for (let i = 0; i < 60; i++) registry.updateAnimations(1 / 60);
  assert.equal(traversals, warmed);
  registry.dispose();
  material.dispose();
  geometry.dispose();
});

test('transitions reject incompatible configurations atomically and gizmo cancellation preserves the running state', () => {
  const registry = createEntityRegistry(new THREE.Scene());
  const entity = registry.createEntity('box', { x: 0, y: 5, z: 0 });
  const trajectory = { enabled: true, type: 'circle' };
  registry.setTrajectory(entity, trajectory);
  assert.throws(() => registry.setPhysics(entity.id, { enabled: true }), { key: 'physics.trajectory' });
  registry.setPhysics(entity.id, { enabled: true }, { replaceTrajectory: true });
  assert.equal(entity.trajectory.enabled, false);
  assert.throws(() => registry.setTrajectory(entity, trajectory), { key: 'physics.trajectory' });
  assert.throws(() => registry.setMaterialSettings(entity, { kind: 'shader', shader: { id: 'wave' } }), { key: 'physics.wave' });
  const controls = Object.assign(new THREE.EventDispatcher(), { object: entity.mesh, mode: 'translate', space: 'world', axis: 'Y', pointerUp() {} });
  const editor = bindTransformEditing(controls, registry, {});
  registry.physicsCommand(entity.id, 'play');
  registry.updateAnimations(1 / 30);
  const before = registry.readPhysics(entity.id);
  const height = entity.mesh.position.y;
  controls.dispatchEvent({ type: 'dragging-changed', value: true });
  entity.mesh.position.y += 1;
  registry.updateAnimations(1 / 30);
  assert.deepEqual(registry.readPhysics(entity.id), before);
  editor.cancel();
  close(entity.mesh.position.y, height);
  controls.dispatchEvent({ type: 'dragging-changed', value: true });
  entity.mesh.position.y += 1;
  controls.dispatchEvent({ type: 'dragging-changed', value: false });
  close(registry.serializeEntity(entity.id).position.y, 6);
  close(entity.mesh.position.y, 6);
  assert.equal(registry.readPhysics(entity.id).state.velocity, 0);
  registry.setGeometry(entity, 'box', { width: 1.2 }, true);
  const previewState = registry.readPhysics(entity.id);
  registry.updateAnimations(1 / 30);
  assert.deepEqual(registry.readPhysics(entity.id), previewState);
  registry.cancelGeometryPreview(entity);
  assert.equal(registry.transitionToTrajectory(entity.id, trajectory), true);
  assert.equal(registry.readPhysics(entity.id).settings.enabled, false);
  assert.equal(entity.trajectory.enabled, true);
  editor.dispose();
  registry.dispose();
});
