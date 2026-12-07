import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { educationCatalog } from '../src/education/catalog.js';
import { exampleTokens } from '../src/education/help-panel.js';
import { environments } from '../src/graphics/environment-presets.js';
import { DEFAULT_LIGHTING } from '../src/graphics/lighting-settings.js';
import { modelCatalog, modelUrl } from '../src/graphics/model-settings.js';
import { textureCatalog, textureUrl } from '../src/graphics/object-materials.js';
import { particleDefaults, PARTICLE_TYPES } from '../src/graphics/particle-settings.js';
import { shaderCatalog } from '../src/graphics/shader-settings.js';
import { shaderSources } from '../src/graphics/shader-sources.js';
import { normalizeTrajectory, TRAJECTORY_TYPES } from '../src/graphics/trajectory-settings.js';
import { createViewCamera } from '../src/graphics/view-camera.js';

const lesson = (id, context = {}) => {
  const topic = educationCatalog.resolve(id);
  const snapshot = topic.read(context);
  return topic.present(snapshot);
};

test('all fourteen topics follow the presentation contract and use available Three.js r180 classes', () => {
  assert.equal(THREE.REVISION, '180');
  assert.equal(typeof GLTFLoader.prototype.parseAsync, 'function');
  const ids = ['geometry', 'transforms', 'camera', 'materials', 'textures', 'lighting', 'shaders',
    'particles', 'animation', 'trajectories', 'models', 'inspection', 'scene', 'physics'];
  for (const id of ids) {
    const context = { camera: createViewCamera().state() };
    const current = lesson(id, context);
    assert.deepEqual(lesson(id, context), current);
    assert.ok(current.title && current.source && current.notes && current.details.length && current.links.length, id);
    assert.equal(exampleTokens(current.code).map(({ text }) => text).join(''), current.code);
    assert.ok(current.links.every(({ url }) => url.startsWith('https://threejs.org/docs/pages/')));
    for (const [, api] of current.code.matchAll(/new THREE\.(\w+)/g)) {
      assert.equal(typeof THREE[api], 'function', api);
    }
    // Syntax check only. The examples are never executed.
    execFileSync(process.execPath, ['--check', '--input-type=module'], { input: current.code });
  }
});

test('material variants show only the parameters relevant to their lighting model', () => {
  const sample = (kind) => lesson('materials', {
    entity: {
      color: '#abc123', materialMode: 'wireframe',
      materialSettings: { kind, opacity: 0.4, side: 'double', roughness: 0.7, metalness: 0.3,
        shininess: 78, specular: '#123456', emissive: '#dddddd', shader: { id: 'hologram' } },
    },
  }).code;
  assert.match(sample('basic'), /MeshBasicMaterial/);
  assert.doesNotMatch(sample('basic'), /roughness|shininess|emissive/);
  assert.match(sample('phong'), /shininess: 78/);
  assert.match(sample('phong'), /specular: "#123456"/);
  assert.match(sample('standard'), /roughness: 0.7/);
  assert.match(sample('standard'), /metalness: 0.3/);
  assert.match(sample('standard'), /emissive: "#dddddd"/);
  assert.match(sample('standard'), /transparent: true[\s\S]+wireframe: true[\s\S]+THREE.DoubleSide/);
  assert.match(sample('shader'), /ShaderMaterial[\s\S]+depthWrite: false/);
});

test('the eight images use real public paths and current UV parameters', () => {
  assert.equal(Object.keys(textureCatalog).length, 8);
  for (const id of Object.keys(textureCatalog)) {
    const entity = { previewMaterialSettings: { textureId: id, repeatU: 2.3, offsetV: -0.25, textureRotation: 90 } };
    const { code, source } = lesson('textures', { entity });
    assert.ok(code.includes(JSON.stringify(textureUrl(id))));
    assert.ok(readFileSync(new URL(`../public${textureUrl(id)}`, import.meta.url)).length);
    assert.match(code, /repeat\.set\(2\.3, 1\)/);
    assert.match(code, /offset\.set\(0, -0\.25\)/);
    assert.match(code, /degToRad\(90\)|RepeatWrapping|SRGBColorSpace/);
    assert.match(source, /Prévia/);
  }
});

test('lighting resolves five native lights, receiver settings and confirmed versus draft values', () => {
  const names = { ambient: 'AmbientLight', hemisphere: 'HemisphereLight', directional: 'DirectionalLight',
    point: 'PointLight', spot: 'SpotLight' };
  for (const [lightingGroup, name] of Object.entries(names)) {
    const lighting = { ...DEFAULT_LIGHTING, [lightingGroup]: { ...DEFAULT_LIGHTING[lightingGroup], intensity: 2.34 } };
    const draft = lesson('lighting', {
      lightingGroup, lighting, confirmedLighting: DEFAULT_LIGHTING, lightingDraft: lightingGroup,
    });
    assert.match(draft.code, new RegExp(`THREE\\.${name}\\([^\\n]*2\\.34`));
    assert.match(draft.source, /Prévia/);
    assert.match(lesson('lighting', { lightingGroup, lighting, confirmedLighting: DEFAULT_LIGHTING }).source, /pendente/);
    assert.match(lesson('lighting', { lightingGroup, lighting, confirmedLighting: lighting }).source, /confirmada/);
  }
  const spot = lesson('lighting', { lightingGroup: 'spot', lighting: {
    spot: { angle: 36, penumbra: 0.45 }, environment: { shadowQuality: 'high' },
  } });
  assert.match(spot.code, /degToRad\(36\), 0\.45/);
  assert.match(spot.code, /shadow\.mapSize\.set/);
  assert.match(lesson('lighting', { lightingGroup: 'environment' }).code, /piso\.receiveShadow = true/);
});

test('all six shaders reuse the runtime GLSL verbatim and only relevant uniform values change the example', () => {
  assert.equal(Object.keys(shaderCatalog).length, 6);
  for (const id of Object.keys(shaderCatalog)) {
    const entity = { materialSettings: { kind: 'shader', shader: { id, parameters: { colorB: '#123456' } } } };
    const { code } = lesson('shaders', { entity });
    assert.ok(code.includes(shaderSources[id].vertexShader));
    assert.ok(code.includes(shaderSources[id].fragmentShader));
    assert.match(code, /uColorB: \{ value: new THREE.Color\("#123456"\)/);
    execFileSync(process.execPath, ['--check', '--input-type=module'], { input: code });
  }
  const topic = educationCatalog.resolve('shaders');
  const entity = { materialSettings: { kind: 'shader', shader: { id: 'gradient', parameters: { direction: 33 } } } };
  const snapshot = topic.read({ entity });
  assert.match(topic.present(snapshot).code, /uDirection: \{ value: THREE.MathUtils.degToRad\(33\)/);
  entity.mesh = { material: { uniforms: { uPhase: { value: 999 } } } };
  assert.equal(topic.read({ entity }).key, snapshot.key);
});

test('particles and trajectories use authored attributes and ignore the current phase', () => {
  assert.equal(PARTICLE_TYPES.length, 4);
  for (const type of PARTICLE_TYPES) {
    const particle = { ...particleDefaults(type), count: 121, seed: 98 };
    const topic = educationCatalog.resolve('particles');
    const first = topic.read({ particle });
    assert.equal(topic.read({ particle: { ...particle, elapsed: 100, positions: [98] } }).key, first.key);
    const { code } = topic.present(first);
    assert.match(code, /"count": 121/);
    assert.match(code, /"seed": 98/);
    assert.match(code, /Float32Array|PointsMaterial/);
    execFileSync(process.execPath, ['--check', '--input-type=module'], { input: code });
  }
  assert.equal(Object.keys(TRAJECTORY_TYPES).length, 5);
  for (const type of Object.keys(TRAJECTORY_TYPES)) {
    const trajectory = normalizeTrajectory({ type, plane: 'yz', enabled: true, orient: true });
    const topic = educationCatalog.resolve('trajectories');
    const entity = { trajectory };
    const first = topic.read({ entity });
    entity.trajectoryMotion = { elapsed: 102 };
    assert.equal(topic.read({ entity }).key, first.key);
    const { code } = topic.present(first);
    assert.match(code, /getPointAt\(u\)/);
    if (trajectory.points) {
      entity.trajectoryDraft = { ...trajectory, points: [{ x: 1.25, y: -0.5, z: 0.75 }, ...trajectory.points.slice(1)] };
      const draft = lesson('trajectories', { entity });
      assert.match(draft.source, /Prévia/);
      assert.match(draft.code, /new THREE.Vector3\(1.25, -0.5, 0.75\)/);
    } else assert.match(code, /ponto\.y = .*Math.cos/);
    execFileSync(process.execPath, ['--check', '--input-type=module'], { input: code });
  }
  assert.match(lesson('animation', { entity: { animation: { enabled: true, axis: 'z', speed: 30 }, previewRotationSpeed: 120 } }).code,
    /degToRad\(120\)/);
});

test('catalog models and environments use approved references and exclude private or session data', () => {
  assert.equal(Object.keys(modelCatalog).length, 3);
  for (const type of Object.keys(modelCatalog)) {
    const { code } = lesson('models', { entity: { type } });
    assert.ok(code.includes(JSON.stringify(modelUrl(type))));
    assert.ok(readFileSync(new URL(`../public${modelUrl(type)}`, import.meta.url)).length);
  }
  const secret = 'C:\\privado\\arquivo-secreto.glb';
  const context = { entity: { type: 'local-model', name: secret, url: secret, privateModel: true }, roomId: secret, metrics: { fps: 301 } };
  for (const id of ['models', 'materials', 'textures', 'inspection', 'scene']) {
    assert.ok(!JSON.stringify(lesson(id, context)).includes('arquivo-secreto'), id);
  }
  assert.match(lesson('models', context).code, /parseAsync\(bytes/);
  assert.equal(environments.length, 7);
  for (const { id, name } of environments) {
    const entry = lesson('scene', { environmentId: id, roomId: secret });
    assert.ok(entry.title.includes(name));
    assert.match(entry.code, /schemaVersion: 1/);
    assert.ok(!JSON.stringify(entry).includes('arquivo-secreto'));
  }
  const topic = educationCatalog.resolve('inspection');
  const entity = { mesh: { geometry: new THREE.BoxGeometry() } };
  assert.equal(topic.read({ entity, fps: 30 }).key, topic.read({ entity, fps: 60 }).key);
  entity.mesh.geometry.dispose();
});
