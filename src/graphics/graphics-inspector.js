import * as THREE from 'three';
import { inspectGeometry, INSPECTOR_SAMPLE_LIMIT } from './inspection-data.js';
import { createInspectionHelpers } from './inspection-helpers.js';

export const INSPECTOR_INTERVAL_MS = 200;
const HISTORY_LENGTH = 60;
const MODEL_HELPER_MESH_LIMIT = 16;

export function createFrameHistory() {
  const values = new Float64Array(HISTORY_LENGTH);
  let previous = null;
  let nextSample = -Infinity;
  let next = 0;
  let count = 0;
  let total = 0;

  function reset() {
    previous = null;
    nextSample = -Infinity;
    next = count = total = 0;
  }

  return {
    get length() { return count; },
    get frameMs() { return count ? values[(next + HISTORY_LENGTH - 1) % HISTORY_LENGTH] : null; },
    get fps() { return count ? 1000 * count / total : null; },
    at(index) { return values[(next + HISTORY_LENGTH - count + index) % HISTORY_LENGTH]; },
    record(now) {
      if (previous !== null) {
        const elapsed = now - previous;
        if (elapsed > 1000 || elapsed < 0) reset();
        else if (elapsed > 0) {
          if (count === HISTORY_LENGTH) total -= values[next];
          else count += 1;
          values[next] = elapsed;
          total += elapsed;
          next = (next + 1) % HISTORY_LENGTH;
        }
      }
      previous = now;
      if (now < nextSample) return false;
      nextSample = now + INSPECTOR_INTERVAL_MS;
      return true;
    },
    reset,
  };
}

export function readRendererCounters(info, result) {
  const render = info?.render;
  const memory = info?.memory;
  result.calls = render?.calls ?? null;
  result.triangles = render?.triangles ?? null;
  result.points = render?.points ?? null;
  result.lines = render?.lines ?? null;
  result.geometries = memory?.geometries ?? null;
  result.textures = memory?.textures ?? null;
  return result;
}

export function createGraphicsInspector(scene, {
  renderer, readBaseTransform, readPhysics, countObjects, countParticles, countLights,
  now = () => performance.now(),
}) {
  const helpers = createInspectionHelpers(scene);
  const history = createFrameHistory();
  const base = { position: new THREE.Vector3(), rotation: new THREE.Euler(), scale: new THREE.Vector3() };
  const baseMatrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const sample = { entity: null, facts: null, base: null, baseMatrix: null, camera: null, counters: {}, history };
  let entity;
  let open = false;
  let modelRoot;
  let modelParts = [];
  const activeOverlays = new Set();
  let onSample = () => {};

  function clearModelParts() {
    for (const part of modelParts) part.helpers.dispose();
    modelParts = [];
    modelRoot = null;
  }

  return {
    setOpen(value) {
      if (Boolean(value) === open) return;
      open = Boolean(value);
      helpers.setOpen(open);
      if (!open) clearModelParts();
      history.reset();
    },
    setOverlay(key, enabled) {
      helpers.setEnabled(key, enabled);
      if (enabled) activeOverlays.add(key);
      else activeOverlays.delete(key);
      for (const part of modelParts) part.helpers.setEnabled(key, enabled);
    },
    setSampleHandler(handler = () => {}) { onSample = handler; },
    beforeRender(selected) {
      if (!open) return;
      entity = selected;
      helpers.update(selected?.model ? null : selected?.mesh);
      const root = selected?.model && activeOverlays.size ? selected.mesh : null;
      if (root !== modelRoot) {
        clearModelParts();
        modelRoot = root;
        const meshes = [];
        root?.traverse(mesh => {
          if (mesh.isMesh && meshes.length < MODEL_HELPER_MESH_LIMIT) meshes.push(mesh);
        });
        const sampleLimit = Math.floor(INSPECTOR_SAMPLE_LIMIT / meshes.length);
        for (const mesh of meshes) {
          const part = createInspectionHelpers(scene, sampleLimit);
          part.setOpen(true);
          for (const key of activeOverlays) part.setEnabled(key, true);
          modelParts.push({ mesh, helpers: part });
        }
      }
      for (const part of modelParts) part.helpers.update(part.mesh);
    },
    afterRender(camera) {
      if (!open || !history.record(now())) return;
      const authored = entity && readBaseTransform(entity.id, base);
      sample.entity = entity ?? null;
      sample.facts = entity?.model?.facts ?? (entity ? inspectGeometry(entity.mesh.geometry) : null);
      sample.base = authored ? base : null;
      sample.physics = entity && readPhysics?.(entity.id);
      sample.baseMatrix = authored ? baseMatrix.compose(base.position, quaternion.setFromEuler(base.rotation), base.scale) : null;
      sample.camera = camera;
      readRendererCounters(renderer.info, sample.counters);
      sample.counters.objects = countObjects();
      sample.counters.particles = countParticles();
      sample.counters.lights = countLights();
      onSample(sample);
    },
    dispose() {
      open = false;
      clearModelParts();
      helpers.dispose();
      onSample = () => {};
    },
  };
}
