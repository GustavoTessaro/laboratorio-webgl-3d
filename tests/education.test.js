import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { i18n } from '../src/i18n/index.js';
import { locales } from '../src/i18n/catalogs.js';
import { shaderSources } from '../src/graphics/shader-sources.js';
import { shaderExample } from '../src/education/shaders.js';
import { createEducationCatalog, educationCatalog } from '../src/education/catalog.js';
import { bindEducationHelp, exampleTokens } from '../src/education/help-panel.js';
import { createGeometry, describeGeometry, geometries } from '../src/graphics/geometries.js';
import { encodeModelingPoints } from '../src/graphics/modeling-geometries.js';
import { createViewCamera } from '../src/graphics/view-camera.js';

test('the initial catalog resolves unique topics and covers all fifteen procedural generators', () => {
  const topic = educationCatalog.resolve('geometry');
  assert.equal(educationCatalog.resolve('__proto__'), null);
  assert.throws(() => createEducationCatalog([topic, topic]), /duplicado/);
  assert.equal(Object.keys(geometries).length, 15);
  for (const type of Object.keys(geometries)) {
    const spec = describeGeometry(type);
    const data = topic.read({ entity: { geometrySpec: spec } });
    const lesson = topic.present(data);
    const mesh = createGeometry(spec);
    assert.ok(lesson.code.includes(`new THREE.${mesh.type}(`), type);
    assert.deepEqual(topic.present(data), lesson);
    assert.ok(lesson.values.every(({ label }) => label), type);
    assert.ok(lesson.links.every(({ url }) => url.startsWith('https://threejs.org/docs/')));
    mesh.dispose();
  }
});

test('geometry examples follow selection, current segments and the draft or confirmed source', () => {
  const topic = educationCatalog.resolve('geometry');
  const base = describeGeometry('sphere', { radius: 0.7, widthSegments: 22 });
  const changed = describeGeometry('sphere', { radius: 1.2, widthSegments: 26 });
  const entity = { geometrySpec: base };
  const confirmed = { type: 'sphere', geometryParameters: base.overrides };
  const old = topic.read({ entity, confirmed });
  assert.match(topic.present(old).code, /SphereGeometry\(0\.7, 22,/);
  assert.equal(old.source, 'education.geometry.confirmed');
  entity.geometryPreview = { spec: changed };
  const preview = topic.read({ entity, confirmed });
  assert.match(topic.present(preview).code, /SphereGeometry\(1\.2, 26,/);
  assert.equal(preview.source, 'education.geometry.preview');
  assert.notEqual(old.key, preview.key);
  assert.match(topic.present(topic.read({ entity: { geometrySpec: describeGeometry('torus') } })).code, /TorusGeometry/);
  assert.equal(topic.read({ entity: { geometrySpec: changed }, confirmed }).source, 'education.geometry.pending');
});

test('all fourteen localized lessons change prose without changing URLs or executable examples', () => {
  const samples = [
    ['geometry', { entity: { geometrySpec: describeGeometry('pyramid') } }],
    ['transforms', {}],
    ['camera', { camera: { projection: 'perspective', fov: 50, aspect: 1.25, near: 0.1, far: 100,
      position: [1, 2, 3], target: [0, 0, 0] } }],
    ['models', { entity: { privateModel: true, name: 'do-not-display.glb' } }],
    ['inspection', {}],
    ['lighting', { lightingGroup: 'spot' }],
    ['materials', {}],
    ['materials', { entity: { model: {}, privateModel: true, name: 'do-not-display.glb',
      modelAppearance: { settings: { tint: '#8055ff', opacity: 0.65, transparent: true, wireframe: false } } } }],
    ['textures', {}],
    ['shaders', {}],
    ['particles', {}],
    ['animation', {}],
    ['trajectories', {}],
    ['physics', { entity: { name: 'do-not-display.glb', physics: { enabled: true, gravity: 3.73, restitution: 0.8, floor: false } } }],
    ['scene', { mode: 'public', environmentId: 'geometry-lab', objectCount: 3, effectCount: 0 }],
  ];
  const prior = i18n.locale;
  try {
    for (const [id, context] of samples) {
      const topic = educationCatalog.resolve(id);
      const state = topic.read(context);
      i18n.setLocale('pt-BR');
      const baseline = topic.present(state);
      const withoutComments = code => code.split('\n').filter(line => !line.startsWith('//')).join('\n');
      for (const locale of Object.keys(locales)) {
        i18n.setLocale(locale);
        const lesson = topic.present(state);
        assert.doesNotMatch(JSON.stringify(lesson), /do-not-display\.glb/);
        assert.deepEqual(lesson.links, baseline.links);
        assert.equal(withoutComments(lesson.code), withoutComments(baseline.code));
        for (const prose of [lesson.title, lesson.source, lesson.notes, ...lesson.details, ...lesson.values.map(row => row.label)]) {
          assert.ok(prose);
          assert.doesNotMatch(prose, /^(education|scene|particle|appearance|trajectory|shader|models|environment).[w.-]+$/);
        }
        if (locale !== 'pt-BR') assert.notDeepEqual(lesson.details, baseline.details);
        const checked = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: lesson.code, encoding: 'utf8' });
        assert.equal(checked.status, 0, checked.stderr);
      }
    }
  } finally {
    i18n.setLocale(prior);
  }
});

test('all localized shader examples embed unchanged GLSL sources', () => {
  const prior = i18n.locale;
  try {
    for (const locale of Object.keys(locales)) {
      i18n.setLocale(locale);
      for (const [id, { vertexShader, fragmentShader }] of Object.entries(shaderSources)) {
        const code = shaderExample({ id }, { color: '#ffffff', opacity: 1, transparent: false, wireframe: false, side: 'FrontSide' });
        assert.ok(code.includes(vertexShader), `${locale} ${id} vertex source`);
        assert.ok(code.includes(fragmentShader), `${locale} ${id} fragment source`);
      }
    }
  } finally {
    i18n.setLocale(prior);
  }
});

test('modeling examples show authored points, angles in radians and the current extrusion options', () => {
  const topic = educationCatalog.resolve('geometry');
  const make = (type, points, parameters) => topic.present(topic.read({
    entity: { geometrySpec: describeGeometry(type, { ...encodeModelingPoints(points), ...parameters }) },
  }));
  const lathe = make('lathe', [[0.15, -1], [0.8, 1]], { startAngle: 90, sweepAngle: 180 });
  assert.match(lathe.code, /\[0\.15, -1\], \[0\.8, 1\]/);
  assert.match(lathe.code, /degToRad\(90\), THREE.MathUtils.degToRad\(180\)/);
  const extrude = make('extrude', [[-0.8, -0.6], [1, -0.6], [1, 1], [-0.8, 1]], {
    rounded: 1, bevelEnabled: 1, bevelSize: 0.005, depth: 1.2, depthSegments: 3,
  });
  assert.match(extrude.code, /\[-0\.8, -0\.6\]/);
  assert.match(extrude.code, /const contorno = \[/);
  assert.match(extrude.code, /depth: 1\.2, steps: 3/);
  assert.match(extrude.code, /bevelEnabled: true/);
});

test('transform and camera examples preserve units and ignore irrelevant state', () => {
  const transforms = educationCatalog.resolve('transforms');
  const state = { entity: { mesh: { position: { x: 999 } } }, base: { rotation: { x: Math.PI / 2 } } };
  const lesson = transforms.present(transforms.read(state));
  assert.match(lesson.code, /graus = \[90, 0, 0\]/);
  assert.doesNotMatch(lesson.code, /999/);
  assert.match(lesson.code, /Matrix4\(\).compose/);
  const cameras = educationCatalog.resolve('camera');
  const stateCamera = createViewCamera();
  stateCamera.resize(900, 450);
  const camera = stateCamera.state();
  const perspective = cameras.read({ camera });
  assert.match(cameras.present(perspective).code, /PerspectiveCamera\(50, 2, 0\.1, 600\)/);
  assert.equal(cameras.read({ camera: { ...camera, zoom: 4 } }).key, perspective.key);
  const orthographic = cameras.present(cameras.read({ camera: { ...camera, projection: 'orthographic', zoom: 2 } }));
  assert.match(orthographic.code, /new THREE.OrthographicCamera/);
  assert.match(orthographic.code, /camera.zoom = 2/);
});

class Element extends EventTarget {
  dataset = {};
  attributes = new Map();
  children = [];
  text = '';
  open = false;
  renders = 0;
  get textContent() { return this.text + this.children.map((node) => node.textContent).join(''); }
  set textContent(value) { this.text = String(value); this.children = []; }
  replaceChildren(...children) { this.text = ''; this.children = children; this.renders++; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  focus() { this.ownerDocument.activeElement = this; }
  show() { this.open = true; }
  close() { this.open = false; }
}

test('one help panel renders text safely, deduplicates refreshes, copies and restores focus', async () => {
  const elements = new Map();
  const document = { createElement: () => Object.assign(new Element(), { ownerDocument: document }) };
  document.createTextNode = (textContent) => ({ textContent });
  const dialog = document.createElement('dialog');
  dialog.querySelector = (query) => {
    if (!elements.has(query)) elements.set(query, document.createElement('span'));
    return elements.get(query);
  };
  const trigger = document.createElement('button');
  trigger.dataset.educationTopic = 'demo';
  let hidden = false;
  trigger.closest = (selector) => selector === '[hidden]' ? (hidden ? trigger : null) : trigger;
  const fallback = document.createElement('button');
  const triggerRoot = new EventTarget();
  triggerRoot.querySelectorAll = () => [trigger];
  let n = 1;
  let readCount = 0;
  const copy = [];
  const source = '<img src=x onerror=alert(1)>\nconst x = 42;';
  assert.equal(exampleTokens(source).map(({ text }) => text).join(''), source);
  const catalog = createEducationCatalog([{
    id: 'demo',
    read: () => { readCount++; return { key: n, n }; },
    present: ({ n }) => ({
      title: 'Demonstração', source: 'Prévia', details: [source], values: [],
      notes: 'Texto', code: source + n, links: [{ label: 'Inseguro', url: 'javascript:alert(1)' }],
    }),
  }]);
  const lifetime = new AbortController();
  const panel = bindEducationHelp(dialog, triggerRoot, {
    readContext: () => ({}), signal: lifetime.signal, catalog, copyText: async (code) => { copy.push(code); },
    focusFallback: () => fallback.focus(),
  });
  panel.refresh();
  assert.equal(readCount, 0);
  const click = new Event('click');
  Object.defineProperty(click, 'target', { value: trigger });
  triggerRoot.dispatchEvent(click);
  assert.equal(dialog.open, true);
  assert.equal(document.activeElement, dialog.querySelector('[data-education-title]'));
  const code = dialog.querySelector('code');
  assert.equal(code.textContent, source + '1');
  assert.equal(dialog.querySelector('[data-education-links]').children.length, 0);
  panel.refresh('camera');
  assert.equal(readCount, 1);
  panel.refresh();
  assert.equal(code.renders, 1);
  n = 2;
  panel.refresh();
  assert.equal(code.renders, 2);
  dialog.querySelector('[data-education-copy]').dispatchEvent(new Event('click'));
  await Promise.resolve();
  assert.deepEqual(copy, [source + '2']);
  assert.equal(dialog.querySelector('[data-education-feedback]').textContent, 'Código copiado.');
  dialog.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));
  assert.equal(dialog.open, false);
  assert.equal(document.activeElement, trigger);
  assert.equal(trigger.attributes.get('aria-expanded'), 'false');
  triggerRoot.dispatchEvent(click);
  hidden = true;
  dialog.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));
  assert.equal(document.activeElement, fallback);
  lifetime.abort();
});
