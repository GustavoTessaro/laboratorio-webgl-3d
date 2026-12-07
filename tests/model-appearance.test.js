import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createModelAppearance, originalModelAppearance } from '../src/graphics/model-appearance.js';
import { createEntityRegistry } from '../src/graphics/entity-registry.js';
import { describeGeometry } from '../src/graphics/geometries.js';
import { catalogs } from '../src/i18n/catalogs.js';
import { auditCatalogs } from '../src/i18n/index.js';
import { createSceneExport } from '../src/scene-export.js';

const customized = { tint: '#8040ff', opacity: 0.5, transparent: false, wireframe: true };

test('basic model appearance preserves original materials and maps across scalar and array slots', () => {
  const map = new THREE.Texture();
  const a = new THREE.MeshStandardMaterial({ color: 0x80c040, map, opacity: 0.8, alphaTest: 0.2, roughness: 0.7 });
  const b = new THREE.MeshBasicMaterial({ opacity: 0.3, transparent: true });
  const geometry = new THREE.BoxGeometry();
  const root = new THREE.Group();
  const array = [a, b];
  const first = new THREE.Mesh(geometry, a);
  const second = new THREE.Mesh(geometry, array);
  root.add(first, second);
  const peer = root.clone(true);
  const appearance = createModelAppearance(root);
  assert.equal(appearance.mixed, true);
  appearance.apply(customized);
  const owned = first.material;
  assert.notEqual(owned, a);
  assert.equal(owned, second.material[0]);
  assert.equal(owned.map, map);
  assert.equal(owned.alphaTest, 0.2);
  assert.equal(owned.roughness, 0.7);
  assert.equal(owned.opacity, 0.4);
  assert.ok(owned.color.equals(a.color.clone().multiply(new THREE.Color(customized.tint))));
  assert.equal(owned.transparent, true);
  assert.equal(owned.depthWrite, false);
  assert.equal(second.material[1].wireframe, true);
  assert.equal(peer.children[0].material, a);
  assert.equal(peer.children[0].material.opacity, 0.8);
  assert.equal(first.geometry, geometry);
  appearance.apply({ ...customized, opacity: 1, transparent: true, wireframe: false });
  assert.equal(first.material, owned);
  assert.equal(first.material.transparent, true);
  assert.equal(first.material.wireframe, false);
  let disposals = 0;
  let mapDisposals = 0;
  owned.addEventListener('dispose', () => disposals++);
  map.addEventListener('dispose', () => mapDisposals++);
  appearance.restore();
  appearance.restore();
  assert.equal(disposals, 1);
  assert.equal(mapDisposals, 0);
  assert.equal(first.material, a);
  assert.equal(second.material, array);
  assert.equal(appearance.settings, null);
  for (const resource of [geometry, a, b, map]) resource.dispose();
});

test('an incompatible slot or failed clone leaves all mesh references unchanged', () => {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry();
  const original = new THREE.MeshStandardMaterial();
  const opaque = new THREE.MeshNormalMaterial();
  const first = new THREE.Mesh(geometry, original);
  const last = new THREE.Mesh(geometry, opaque);
  root.add(first, last);
  assert.throws(() => createModelAppearance(root).apply(customized), { key: 'modelAppearance.incompatible' });
  assert.equal(first.material, original);
  assert.equal(last.material, opaque);
  const failed = new THREE.MeshBasicMaterial();
  last.material = failed;
  const appearance = createModelAppearance(root);
  let disposed = 0;
  original.clone = () => {
    const material = new THREE.MeshStandardMaterial();
    material.addEventListener('dispose', () => disposed++);
    return material;
  };
  failed.clone = () => { throw new Error('test clone failure'); };
  assert.throws(() => appearance.apply(customized), /test clone failure/);
  assert.equal(disposed, 1);
  assert.equal(first.material, original);
  assert.equal(last.material, failed);
  assert.equal(appearance.settings, null);
  for (const resource of [geometry, original, opaque, failed]) resource.dispose();
});

test('model duplication and clipboard stay independent and local while preserving canonical data', () => {
  const scene = new THREE.Scene();
  const modelRoot = new THREE.Group();
  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial();
  modelRoot.add(new THREE.Mesh(geometry, material));
  let refs = 0;
  const asset = {
    name: 'Model', halfSize: describeGeometry('box').halfSize,
    info: { vertices: 24, triangles: 12, pixels: 0 },
    instantiate() { refs++; return modelRoot.clone(true); },
    release() { refs--; },
  };
  const registry = createEntityRegistry(scene, undefined, undefined, { get: () => asset });
  try {
    const original = registry.createEntity('model-arch', { x: 0, y: 3, z: 0 });
    const canonical = registry.serializeEntity(original.id);
    assert.equal(registry.setModelAppearance(original.id, customized), true);
    assert.deepEqual(registry.serializeEntity(original.id), canonical);
    assert.equal(registry.hasLocalPublicAppearance(), true);
    assert.throws(() => registry.getSharedEntities(), { key: 'modelAppearance.roomBlocked' });
    assert.throws(() => createSceneExport({ entities: [], localPublicAppearance: true }),
      { key: 'modelAppearance.exportBlocked' });
    assert.throws(() => registry.setPrivateModelsVisible(false), { key: 'modelAppearance.roomBlocked' });
    const duplicate = registry.duplicateEntity(original.id);
    assert.deepEqual(duplicate.modelAppearance.settings, customized);
    assert.notEqual(duplicate.mesh.children[0].material, original.mesh.children[0].material);
    assert.equal(duplicate.mesh.children[0].geometry, original.mesh.children[0].geometry);
    assert.equal(registry.setModelAppearance(duplicate.id, { ...customized, opacity: 0.75 }), true);
    assert.equal(original.mesh.children[0].material.opacity, 0.5);
    assert.equal(registry.copyEntityProperties(duplicate.id), true);
    assert.equal(registry.applyCopiedProperties(original.id), true);
    assert.equal(original.mesh.children[0].material.opacity, 0.75);
    assert.deepEqual(registry.serializeEntity(original.id), canonical);
    assert.equal(registry.setModelAppearance(original.id, null), true);
    assert.equal(registry.setModelAppearance(duplicate.id, originalModelAppearance), true);
    registry.setPrivateModelsVisible(false);
    assert.equal(registry.setModelAppearance(original.id, customized), false);
    assert.equal(registry.copyEntityProperties(original.id), false);
    assert.deepEqual(registry.getSharedEntities()[0], canonical);
    assert.equal(original.mesh.children[0].material, material);
  } finally {
    registry.dispose();
    assert.equal(refs, 0);
    geometry.dispose();
    material.dispose();
  }
});

test('every basic model appearance string resolves in the five catalogs', () => {
  const keys = Object.keys(catalogs['pt-BR']).filter(key => key.startsWith('modelAppearance.'));
  assert.equal(keys.length, 9);
  assert.deepEqual(auditCatalogs(catalogs, keys), []);
});
