import assert from 'node:assert/strict';
import test from 'node:test';
import { createPointEditor, fitPointView, pointFromScreen } from '../src/point-editor.js';

test('point projection accounts for SVG offsets, scales and the inverted vertical axis', () => {
  const inverse = { a: 0.25, b: 0, c: 0, d: 0.5, e: -15, f: -10 };
  assert.deepEqual(pointFromScreen(inverse, 68, 16), [2, 2]);
  const [left, top, width, height] = fitPointView([[2, -5], [3, 1]], true);
  assert.ok(left < 0 && left + width > 3);
  assert.ok(top < -1 && top + height > 5);
});

function setup() {
  const frames = new Map();
  const document = new EventTarget();
  class Element extends EventTarget {
    ownerDocument = document;
    children = [];
    attributes = new Map();
    dataset = {};
    style = {};
    classList = { toggle() {} };
    append(...children) { this.children.push(...children); }
    setAttribute(key, value) { this.attributes.set(key, value); }
    focus() {}
    setPointerCapture(id) { this.captured = id; }
    hasPointerCapture(id) { return this.captured === id; }
    releasePointerCapture() { this.captured = null; }
    getScreenCTM() {
      const matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
      return { ...matrix, inverse: () => matrix };
    }
  }
  document.createElementNS = () => new Element();
  let nextFrame = 0;
  document.defaultView = {
    requestAnimationFrame(callback) { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  const svg = new Element();
  const lifetime = new AbortController();
  const calls = [];
  let enabled = true;
  const original = [[0, 0], [1, 1]];
  const editor = createPointEditor(svg, {
    label: 'Perfil', canDrag: () => enabled, signal: lifetime.signal,
    onSelect: (index) => calls.push(['select', index]), onEditFields() {},
    onEdit(index, point, preview) {
      calls.push(['edit', index, point, preview]);
      if (point[0] < 0) return false;
      const points = [original[0], point];
      editor.update(points, points, index);
      return true;
    },
    onCancel(keepMessage) {
      calls.push(['cancel', Boolean(keepMessage)]);
      editor.update(original, original, 1);
    },
  });
  editor.update(original, original, 0);
  const handle = svg.children.at(-1).children[1];
  function emit(type, x, y) {
    const event = Object.assign(new Event(type, { cancelable: true }), { clientX: x, clientY: y, pointerId: 1, button: 0 });
    Object.defineProperty(event, 'target', { value: { closest: () => handle } });
    svg.dispatchEvent(event);
  }
  return {
    svg, editor, lifetime, calls, emit, frames,
    disable() { enabled = false; },
    tick(time) {
      const pending = [...frames.values()];
      frames.clear();
      pending.forEach((callback) => callback(time));
    },
  };
}

test('drag coalesces samples, preserves the viewport and commits the final pointer position once', () => {
  const { svg, editor, calls, emit, frames, tick } = setup();
  const before = svg.attributes.get('viewBox');
  emit('pointerdown', 1, -1);
  emit('pointermove', 2, -1);
  emit('pointermove', 3, -1);
  assert.equal(frames.size, 1);
  tick(30);
  editor.reframe();
  assert.equal(svg.attributes.get('viewBox'), before);
  emit('pointermove', 4, -1);
  emit('pointerup', 5, -1);
  assert.deepEqual(calls, [['select', 1], ['edit', 1, [3, 1], true], ['edit', 1, [5, 1], false]]);
  assert.equal(frames.size, 0);
  assert.equal(svg.captured, null);
  editor.reframe();
  assert.notEqual(svg.attributes.get('viewBox'), before);
});

test('invalid drops and pointer cancellation do not commit, and shared mode only selects', () => {
  const { editor, calls, emit, frames, lifetime, disable } = setup();
  emit('pointerdown', 1, -1);
  emit('pointerup', -1, -1);
  assert.deepEqual(calls.slice(-2), [['edit', 1, [-1, 1], false], ['cancel', true]]);
  emit('pointerdown', 1, -1);
  emit('pointermove', 2, -1);
  emit('lostpointercapture');
  assert.deepEqual(calls.at(-1), ['cancel', false]);
  assert.equal(frames.size, 0);
  emit('pointerdown', 1, -1);
  emit('pointercancel');
  assert.deepEqual(calls.at(-1), ['cancel', false]);
  disable();
  emit('pointerdown', 1, -1);
  emit('pointerup', 2, -1);
  assert.deepEqual(calls.at(-1), ['select', 1]);
  lifetime.abort();
});

test('selection change and dismantling cancel pending preview frames', () => {
  const { editor, calls, emit, frames, lifetime } = setup();
  emit('pointerdown', 1, -1);
  emit('pointermove', 2, -1);
  editor.cancel();
  assert.equal(frames.size, 0);
  emit('pointerdown', 1, -1);
  emit('pointermove', 2, -1);
  lifetime.abort();
  assert.equal(frames.size, 0);
  assert.deepEqual(calls.filter(([kind]) => kind !== 'select'), [['cancel', false], ['cancel', false]]);
});
