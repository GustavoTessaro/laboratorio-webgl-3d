import { i18n, t } from './i18n/index.js';

export function bindSceneObjectList(list, { onSelect, focusFallback }, signal) {
  const rows = new Map();
  const presence = new Map();
  const document = list.ownerDocument;

  function translateTitle(button, editor) {
    const title = editor ? t(editor.key, { name: editor.name }) : '';
    if (button.title !== title) button.title = title;
  }
  i18n.subscribe(() => {
    for (const [id, row] of rows) translateTitle(row.firstElementChild, presence.get(id));
  }, signal);

  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-entity-id]');
    if (button && rows.get(button.dataset.entityId)?.firstElementChild === button) {
      onSelect(button.dataset.entityId);
    }
  }, { signal });

  function focus(id) {
    const target = rows.get(id)?.firstElementChild ?? list.firstElementChild?.firstElementChild;
    if (target) target.focus();
    else focusFallback();
  }

  function select(id) {
    for (const [key, row] of rows) {
      const pressed = String(key === id);
      const button = row.firstElementChild;
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    }
  }

  function render(entities, getLock, selectedId) {
    const active = document.activeElement;
    const focusedRow = rows.get(active?.dataset.entityId);
    const inside = focusedRow?.firstElementChild === active && Boolean(focusedRow);
    const remaining = new Set(entities.map(({ id }) => id));
    const previousIndex = inside ? Array.from(list.children).indexOf(focusedRow) : -1;
    for (const [id, row] of rows) {
      if (remaining.has(id)) continue;
      row.remove();
      rows.delete(id);
      presence.delete(id);
    }

    let position = list.firstElementChild;
    for (const entity of entities) {
      let row = rows.get(entity.id);
      if (!row) {
        row = document.createElement('li');
        row.className = 'scene-object-item';
        const button = document.createElement('button');
        button.className = 'scene-object-option';
        button.type = 'button';
        button.dataset.entityId = entity.id;
        row.append(button);
        rows.set(entity.id, row);
      }
      if (row !== position) list.insertBefore(row, position);
      position = row.nextElementSibling;
      const button = row.firstElementChild;
      const lock = getLock(entity.id);
      const editor = lock ? { key: 'room.presenceEditing', name: lock.participantName } :
        entity.lastEditor ? { key: 'room.presenceLast', name: entity.lastEditor } : undefined;
      presence.set(entity.id, editor);
      const label = lock ? `${entity.name} · ${lock.participantName}` :
        entity.lastEditor ? `${entity.name} · ${entity.lastEditor}` : entity.name;
      if (button.textContent !== label) button.textContent = label;
      translateTitle(button, editor);
    }
    select(selectedId);
    if (inside) {
      if (!remaining.has(active.dataset.entityId)) {
        const neighbor = entities[Math.min(previousIndex, entities.length - 1)];
        focus(neighbor?.id);
      } else if (document.activeElement !== active) {
        active.focus({ preventScroll: true });
      }
    }
  }

  return { focus, render, select };
}
