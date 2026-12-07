import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { educationCatalog } from '../src/education/catalog.js';
import { createEducationContext } from '../src/education/control-context.js';
import { bindLightingControls } from '../src/lighting-controls.js';
import { DEFAULT_LIGHTING } from '../src/graphics/lighting-settings.js';
import { normalizeTrajectory } from '../src/graphics/trajectory-settings.js';

class Element extends EventTarget {
  children = [];
  dataset = {};
  attributes = new Map();
  append(...children) { this.children.push(...children); }
  setAttribute(key, value) { this.attributes.set(key, value); }
}

test('control headings and dynamic light groups give access to the fourteen registered topics', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const buttons = [...html.matchAll(/<button[^>]*data-education-topic="([^"]+)"[^>]*>/g)];
  const expected = [
    'animation', 'camera', 'geometry', 'inspection', 'lighting', 'materials', 'models',
    'particles', 'physics', 'scene', 'shaders', 'textures', 'trajectories', 'transforms',
  ];
  for (const [markup, id] of buttons) {
    assert.ok(educationCatalog.resolve(id));
    assert.match(markup, /aria-label="[^"]+"[^>]+title="[^"]+"/);
    assert.match(markup, /aria-controls="education-help"/);
  }
  assert.equal([...html.matchAll(/id="education-help"/g)].length, 1);
  const elements = new Map();
  const root = {
    ownerDocument: { createElement: () => new Element() },
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, new Element());
      return elements.get(selector);
    },
  };
  const lifetime = new AbortController();
  bindLightingControls(root, {}, () => {}, lifetime.signal);
  const lightButtons = root.querySelector('[data-lighting-groups]').children.map((wrapper) => wrapper.children[0]);
  assert.deepEqual(lightButtons.map(({ dataset }) => dataset.educationScope), Object.keys(DEFAULT_LIGHTING));
  assert.equal(new Set(lightButtons.map(({ title }) => title)).size, lightButtons.length);
  const ids = new Set([...buttons.map(([, id]) => id), ...lightButtons.map(({ dataset }) => dataset.educationTopic)]);
  assert.deepEqual([...ids].sort(), expected);
  lifetime.abort();
});

test('live context follows selection and removal, distinguishes appearance drafts and preserves private models', () => {
  const baseline = {
    id: 'sphere', color: '#123456', materialMode: 'solid',
    materialSettings: { kind: 'phong', textureId: 'wood', shininess: 42 },
  };
  let entity = { ...baseline };
  let authority = baseline;
  let colorDraft;
  const read = createEducationContext({ getSelectedEntity: () => entity }, {
    getConfirmedEntity: () => authority,
    getColorDraft: (selected) => selected ? colorDraft : undefined,
    readRoomContext: () => ({ modelExample: 'model-arch' }),
  });
  function present(id) {
    const topic = educationCatalog.resolve(id);
    return topic.present(topic.read(read(id)));
  }
  assert.match(present('materials').source, /confirmado/);
  entity.previewMaterialSettings = { ...baseline.materialSettings, shininess: 53 };
  colorDraft = '#fa7474';
  assert.match(present('materials').source, /Prévia/);
  assert.match(present('materials').code, /#fa7474/);
  assert.match(present('materials').code, /shininess: 53/);
  assert.match(present('textures').source, /confirmado/);
  entity.materialSettings = entity.previewMaterialSettings;
  entity.previewMaterialSettings = null;
  colorDraft = undefined;
  assert.match(present('materials').source, /aguardando confirmação/);
  authority = entity;
  assert.match(present('materials').source, /confirmado/);

  entity = { type: 'local-model', privateModel: true, name: 'privado.glb' };
  assert.match(present('models').source, /particular/);
  assert.doesNotMatch(present('models').code, /privado\.glb/);
  entity = null;
  assert.match(present('models').code, /arch\.glb/);
  assert.match(present('materials').source, /referência/);
});

test('context distinguishes room previews, pending settings, selection changes and simulated pose', () => {
  const trajectory = normalizeTrajectory({ enabled: true, type: 'catmull' });
  const entity = { id: 'box', trajectory, trajectoryMotion: { elapsed: 5 } };
  const baseline = { trajectory };
  let scopeSeen;
  const spot = { ...DEFAULT_LIGHTING.spot, angle: 42 };
  let lightingDraft = 'spot';
  let sceneScope = 'environment';
  const read = createEducationContext({ getSelectedEntity: () => entity }, {
    getConfirmedEntity: () => baseline,
    readRoomContext(id, scope) {
      scopeSeen = scope;
      if (id === 'lighting') return {
        lightingGroup: scope, lighting: { ...DEFAULT_LIGHTING, spot }, confirmedLighting: DEFAULT_LIGHTING, lightingDraft,
      };
      return { environmentId: sceneScope === 'environment' ? 'geometry-lab' : null, mode: 'temporary', objectCount: 2 };
    },
  });
  function state(id, scope) { return educationCatalog.resolve(id).read(read(id, scope)); }
  assert.equal(state('lighting', 'spot').source, 'lighting.lesson.preview');
  assert.equal(scopeSeen, 'spot');
  lightingDraft = undefined;
  assert.equal(state('lighting', 'spot').source, 'lighting.lesson.pending');
  const key = state('trajectories').key;
  entity.trajectoryMotion.elapsed = 99;
  assert.equal(state('trajectories').key, key);
  entity.trajectoryDraft = { ...trajectory, points: [{ x: 1, y: 2, z: 3 }, ...trajectory.points.slice(1)] };
  assert.equal(state('trajectories').source, 'education.motion.preview');
  assert.match(educationCatalog.resolve('trajectories').present(state('trajectories')).code, /Vector3\(1, 2, 3\)/);
  const preset = state('scene', 'environment');
  sceneScope = undefined;
  assert.notEqual(state('scene').key, preset.key);
});
