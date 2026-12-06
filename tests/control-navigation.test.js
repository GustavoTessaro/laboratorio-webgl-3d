import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bindControlNavigation } from '../src/control-navigation.js';

const distribution = {
  scene: ['data-add-object', 'data-entity-capacity', 'data-model-import', 'data-export-current-scene', 'data-import-scene', 'data-close-temporary-room'],
  object: ['data-duplicate-object', 'data-delete-object', 'data-copy-properties', 'data-apply-properties', 'data-transform-mode', 'data-geometry-panel', 'data-shader-panel', 'data-texture-mapping'],
  environment: ['data-environments', 'data-lighting-groups', 'data-particle-editor'],
  motion: ['data-toggle-rotation', 'data-trajectory-controls'],
  camera: ['id="camera-projection"', 'data-camera-view', 'data-camera-target', 'data-camera-axis', 'data-reset-camera'],
  inspector: ['data-inspector-geometry', 'data-inspector-overlay', 'data-inspector-matrices', 'data-inspector-performance'],
};

test('every group is mounted once in its category with native exclusive main sections and stable tab IDs', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const panels = [...html.matchAll(/data-control-panel="([^"]+)"([^>]*)>/g)];
  assert.deepEqual(panels.map(match => match[1]), Object.keys(distribution));
  assert.deepEqual(panels.filter(match => !match[2].includes('hidden')).map(match => match[1]), ['scene']);
  for (const [i, match] of panels.entries()) {
    const category = match[1];
    const panel = html.slice(match.index, panels[i + 1]?.index ?? html.indexOf('class="panel-footer"', match.index));
    assert.match(html, new RegExp(`id="controls-tab-${category}"[^>]*aria-controls="controls-${category}"`));
    for (const attr of distribution[category]) {
      const exact = new RegExp(`\\s${attr}(?=[\\s=>])`, 'g');
      const hits = [...panel.matchAll(exact)].length;
      assert.ok(hits > 0, attr);
      assert.equal([...html.matchAll(exact)].length, hits, attr);
    }
    const main = [...panel.matchAll(/<details[^>]+data-control-section[^>]*>/g)];
    assert.ok(main.length > 0);
    assert.equal(main.filter(([section]) => / open>/.test(section)).length, 1);
    for (const [section] of main) assert.match(section, new RegExp(`name="controls-${category}"`));
  }
});

test('category changes restore scroll, preserve nodes and focus contextual sections without adding listeners', () => {
  const navigation = new EventTarget();
  const root = new EventTarget();
  const scroller = { scrollTop: 0, getBoundingClientRect: () => ({ top: 0 }) };
  const tabs = [];
  const panels = [];
  let focused;
  for (const category of Object.keys(distribution)) {
    const tab = {
      dataset: { controlTab: category }, parentElement: navigation,
      attrs: { 'aria-selected': String(category === 'scene') },
      getAttribute(key) { return this.attrs[key]; },
      setAttribute(key, value) { this.attrs[key] = value; },
      closest() { return this; },
      focus() { focused = this; },
    };
    tabs.push(tab);
    panels.push({ dataset: { controlPanel: category }, hidden: category !== 'scene' });
  }
  const summary = { focus() { focused = this; }, getBoundingClientRect: () => ({ top: 40 }) };
  const geometry = { open: false, querySelector: () => summary };
  panels[1].querySelector = () => geometry;
  root.querySelector = () => scroller;
  root.querySelectorAll = (selector) => selector === '[data-control-tab]' ? tabs : panels;
  const changes = [];
  const lifetime = new AbortController();
  const controls = bindControlNavigation(root, { signal: lifetime.signal, onChange: category => changes.push(category) });
  const click = (index) => {
    const event = new Event('click');
    Object.defineProperty(event, 'target', { value: tabs[index] });
    navigation.dispatchEvent(event);
  };
  scroller.scrollTop = 76;
  controls.show('object', 'geometry');
  assert.equal(geometry.open, true);
  assert.equal(focused, summary);
  assert.equal(scroller.scrollTop, 40);
  scroller.scrollTop = 123;
  click(0);
  assert.equal(scroller.scrollTop, 76);
  click(1);
  assert.equal(scroller.scrollTop, 123);
  assert.deepEqual(panels.filter(panel => !panel.hidden), [panels[1]]);
  assert.equal(geometry.open, true);
  assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
  click(1);
  lifetime.abort();
  click(2);
  assert.deepEqual(changes, ['object', 'scene', 'object']);
});
