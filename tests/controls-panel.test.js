import assert from 'node:assert/strict';
import test from 'node:test';
import { createControlsPanel } from '../src/controls-panel.js';
import { describeGeometry } from '../src/graphics/geometries.js';

class Control extends EventTarget {
  attributes = new Map();
  dataset = {};
  disabled = false;
  children = [];
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name); }
  replaceChildren(...children) { this.children = children; }
  append(...children) { this.children.push(...children); }
}

test('the panel cancels a local color preview on a foreign lock and removes listeners on dispose', () => {
  const elements = new Map();
  const querySelector = (selector) => {
    if (!elements.has(selector)) elements.set(selector, new Control());
    return elements.get(selector);
  };
  querySelector('#scene-object-list').querySelectorAll = () => [];
  const ownerDocument = Object.assign(new EventTarget(), { createElement: () => new Control() });
  ownerDocument.createElementNS = () => Object.assign(new Control(), { ownerDocument });
  Object.assign(querySelector('[data-trajectory-controls]'), { querySelector, ownerDocument });
  let visualColor = '#6c8cff';
  const entity = {
    id: 'box',
    type: 'box',
    geometrySpec: describeGeometry('box'),
    color: '#6c8cff',
    materialMode: 'solid',
    animation: { enabled: true, axis: 'y', speed: 45 },
    mesh: { material: { color: { set(value) { visualColor = value; } } } },
  };
  const committed = [];
  let locked = false;
  let editable;
  const tab = Object.assign(new Control(), { parentElement: new Control() });
  tab.dataset.controlTab = 'scene';
  tab.setAttribute('aria-selected', 'true');
  const panel = createControlsPanel(Object.assign(new EventTarget(), {
    querySelector, querySelectorAll: (selector) => selector === '[data-control-tab]' ? [tab] : [], ownerDocument,
  }), {
    getSelectedEntity: () => entity,
    capacityUsed: () => 1,
    setSelectedEntityEditable(value) { editable = value; },
    setCameraChangeHandler() {},
    getTransformSpace: () => ({ preferred: 'world', effective: 'world', scaling: false }),
    hasCopiedProperties: () => false,
    canApplyCopiedProperties: () => false,
    setColor(value) { committed.push(value); },
  }, {
    isLocked: () => locked,
  });
  const input = querySelector('#custom-object-color');
  const preview = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  panel.syncSelectedEntity();
  assert.equal(querySelector('[data-control-selection]').textContent, 'Nenhum objeto');
  entity.name = 'Meu cubo';
  panel.syncSelectedEntity();
  assert.equal(querySelector('[data-control-selection]').textContent, 'Meu cubo');
  preview('#ff0000');
  assert.equal(visualColor, '#ff0000');
  locked = true;
  panel.syncSelectedEntity();
  assert.equal(visualColor, entity.color);
  assert.equal(editable, false);
  assert.equal(input.disabled, true);
  input.dispatchEvent(new Event('change'));
  assert.deepEqual(committed, []);

  locked = false;
  panel.syncSelectedEntity();
  preview('#00ff00');
  panel.dispose();
  assert.equal(visualColor, entity.color);
  preview('#ffffff');
  input.dispatchEvent(new Event('change'));
  assert.equal(visualColor, entity.color);
  assert.deepEqual(committed, []);
});
