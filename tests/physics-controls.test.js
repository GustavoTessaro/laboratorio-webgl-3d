import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createEntityRegistry } from '../src/graphics/entity-registry.js';
import { gravityPreset, physicsPresentation } from '../src/physics-controls.js';
import { DEFAULT_PHYSICS, GRAVITY_PRESETS } from '../src/graphics/gravity.js';

test('the gravity controls present presets and only commands allowed by the engine state', () => {
  for (const [key, gravity] of Object.entries(GRAVITY_PRESETS)) assert.equal(gravityPreset(gravity), key);
  assert.equal(gravityPreset(3.5), 'custom');
  assert.deepEqual(physicsPresentation(DEFAULT_PHYSICS, null),
    { key: 'physics.disabled', play: false, pause: false, reset: false, resume: false });
  const config = { ...DEFAULT_PHYSICS, enabled: true };
  for (const [status, play, pause, reset, resume] of [
    ['ready', true, false, false, false], ['running', false, true, true, false],
    ['resting', false, true, true, false], ['paused', true, false, true, true],
    ['limited', false, false, true, false],
  ]) assert.deepEqual(physicsPresentation(config, { status }), { key: `physics.${status}`, play, pause, reset, resume });
  assert.equal(physicsPresentation(config, null, false).key, 'physics.local');
  assert.equal(physicsPresentation(config, null, true, true).key, 'physics.wave');
});

test('base field edits and property copying never copy physical displacement or velocity', () => {
  const scene = createEntityRegistry(new THREE.Scene());
  const origin = scene.createEntity('box', { x: -2, y: 6, z: 0 });
  const destination = scene.createEntity('box', { x: 2, y: 6, z: 0 });
  scene.setPhysics(origin.id, { enabled: true, gravity: GRAVITY_PRESETS.moon });
  scene.setPhysics(destination.id, { enabled: true, gravity: GRAVITY_PRESETS.jupiter });
  scene.physicsCommand(origin.id, 'play');
  scene.physicsCommand(destination.id, 'play');
  for (let frame = 0; frame < 20; frame++) scene.updateAnimations(1 / 60);
  assert.ok(scene.readPhysics(destination.id).state.offset < scene.readPhysics(origin.id).state.offset);
  scene.setBaseComponent(origin.id, 'position', 'y', 7);
  assert.equal(scene.serializeEntity(origin.id).position.y, 7);
  assert.equal(scene.readPhysics(origin.id).state.velocity, 0);
  scene.setBaseComponent(origin.id, 'scale', 'y', 2);
  const sample = scene.readPhysics(origin.id);
  assert.equal(sample.lowerBound, origin.mesh.geometry.boundingBox.min.y * 2);
  scene.updateAnimations(1 / 30);
  assert.ok(scene.readPhysics(origin.id).state.offset < 0);
  scene.copyEntityProperties(origin.id);
  assert.equal(scene.applyCopiedProperties(destination.id), true);
  assert.equal(scene.readPhysics(destination.id).settings.gravity, GRAVITY_PRESETS.moon);
  assert.equal(scene.readPhysics(destination.id).state.offset, 0);
  assert.equal(scene.readPhysics(destination.id).state.velocity, 0);
  assert.equal(scene.serializeEntity(destination.id).position.y, 6);
  scene.dispose();
});
