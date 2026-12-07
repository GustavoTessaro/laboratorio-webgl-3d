import { bindLocalModeExit } from '../src/local-mode-exit.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { bindDeleteConfirmation } from '../src/delete-confirmation.js';
import { bindSceneObjectList } from '../src/scene-object-list.js';

class Element extends EventTarget {
  children = [];
  dataset = {};
  attributes = new Map();
  textContent = '';
  title = '';

  constructor(document) {
    super();
    this.ownerDocument = document;
  }

  get firstElementChild() { return this.children[0] ?? null; }
  get nextElementSibling() { return this.parent?.children[this.parent.children.indexOf(this) + 1] ?? null; }
  getAttribute(key) { return this.attributes.get(key); }
  setAttribute(key, value) { this.attributes.set(key, value); }
  focus() { this.ownerDocument.activeElement = this; }
  append(child) { this.insertBefore(child, null); }
  insertBefore(child, next) {
    child.remove();
    const index = next ? this.children.indexOf(next) : this.children.length;
    this.children.splice(index, 0, child);
    child.parent = this;
  }

  remove() {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = undefined;
    const active = this.ownerDocument.activeElement;
    if (active === this || active?.parent === this) this.ownerDocument.activeElement = undefined;
  }
}

test('keyed list preserves button identity and focus, with a neighbor on removal and one click handler', () => {
  const document = { createElement: () => new Element(document) };
  const list = document.createElement();
  const fallback = document.createElement();
  const selected = [];
  const controller = new AbortController();
  const binding = bindSceneObjectList(list, {
    onSelect: (id) => selected.push(id),
    focusFallback: () => fallback.focus(),
  }, controller.signal);
  const a = { id: 'a', name: 'Cubo' };
  const b = { id: 'b', name: 'Esfera' };
  const unlocked = () => undefined;
  binding.render([a, b], unlocked, a.id);
  const first = list.firstElementChild.firstElementChild;
  first.focus();
  binding.render([{ ...a, name: 'Cubo renomeado', color: '#ff0000' }, b],
    (id) => id === a.id ? { participantName: 'Ana' } : undefined, a.id);
  assert.equal(document.activeElement, first);
  assert.equal(first.textContent, 'Cubo renomeado · Ana');
  assert.equal(first.getAttribute('aria-pressed'), 'true');
  binding.render([b, a], unlocked, a.id);
  assert.equal(document.activeElement, first);

  const click = new Event('click');
  Object.defineProperty(click, 'target', { value: { closest: () => first } });
  list.dispatchEvent(click);
  assert.deepEqual(selected, ['a']);
  binding.render([b], unlocked, undefined);
  assert.equal(document.activeElement.dataset.entityId, 'b');
  assert.equal(document.activeElement.getAttribute('aria-pressed'), 'false');
  binding.render([], unlocked, undefined);
  assert.equal(document.activeElement, fallback);
  controller.abort();
  list.dispatchEvent(click);
  assert.deepEqual(selected, ['a']);
});

test('deletion confirmation is safe by default and revalidates identity, existence and lock', () => {
  const document = { createElement: () => new Element(document) };
  const dialog = document.createElement();
  const form = document.createElement();
  const cancel = document.createElement();
  const name = document.createElement();
  dialog.querySelector = (selector) => new Map([
    ['form', form], ['[data-delete-entity-cancel]', cancel], ['[data-delete-entity-name]', name],
  ]).get(selector);
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => {
    dialog.open = false;
    dialog.dispatchEvent(new Event('close'));
  };
  let rejection;
  const sent = [];
  const messages = [];
  const restored = [];
  const entity = { id: 'box', name: '<Cubo>' };
  const confirmation = bindDeleteConfirmation(dialog, {
    validate: (id) => { assert.equal(id, entity.id); return rejection; },
    deleteEntity: (id) => sent.push(id),
    report: (message) => messages.push(typeof message === 'function' ? message() : message),
    restoreFocus: (id) => restored.push(id),
  }, new AbortController().signal);
  const submit = () => form.dispatchEvent(new Event('submit', { cancelable: true }));
  confirmation.open(entity);
  assert.equal(name.textContent, '<Cubo>');
  assert.equal(document.activeElement, cancel);
  cancel.dispatchEvent(new Event('click'));
  assert.deepEqual(sent, []);
  assert.deepEqual(restored, ['box']);

  for (const problem of ['Seleção mudou', 'Objeto bloqueado']) {
    rejection = problem;
    confirmation.open(entity);
    submit();
    assert.equal(messages.at(-1), problem);
  }
  confirmation.open(entity);
  confirmation.checkExists(() => false);
  assert.equal(dialog.open, false);
  assert.match(messages.at(-1), /removido/);
  assert.deepEqual(sent, []);

  rejection = undefined;
  confirmation.open(entity);
  submit();
  submit();
  assert.deepEqual(sent, ['box']);
});


test('local exit stays available across room connection states and warns once per attempted exit', () => {
  const header = new EventTarget();
  const dialogButton = new EventTarget();
  const dialog = { open: false };
  const confirmations = [];
  let accept = false;
  let leaves = 0;
  const exit = bindLocalModeExit(header, dialogButton, {
    dialog,
    hasPending: () => true,
    leave() { leaves += 1; dialog.open = false; },
    confirm(message) { confirmations.push(message); return accept; },
  }, new AbortController().signal);
  for (const status of ['connected', 'reconnecting', 'error']) {
    header.dataset = { state: status };
    exit.setRoomRequested(true);
    assert.equal(header.hidden, false);
    header.dispatchEvent(new Event('click'));
    assert.equal(leaves, 0);
    assert.equal(header.hidden, false);
  }
  accept = true;
  header.dispatchEvent(new Event('click'));
  header.dispatchEvent(new Event('click'));
  assert.equal(confirmations.length, 4);
  assert.match(confirmations.at(-1), /já enviadas ainda podem ser confirmadas/);
  assert.equal(leaves, 1);
  assert.equal(header.hidden, true);
  dialog.open = true;
  dialogButton.dispatchEvent(new Event('click'));
  assert.equal(leaves, 2);
  assert.equal(confirmations.length, 4);
});
