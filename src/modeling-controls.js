import { bindLocalInput } from './edit-gestures.js';
import { encodeModelingPoints } from './graphics/modeling-geometries.js';
import { createPointEditor } from './point-editor.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createModelingControls(fields, entity, info, {
  edit, cancelPreview, getEntity, canDragPoints, beginPointEdit, serialize, clearMessage, signal,
}) {
  const document = fields.ownerDocument;
  const type = entity.type;
  const lathe = type === 'lathe';
  const wrapper = document.createElement('div');
  wrapper.className = 'modeling-editor';
  const diagram = document.createElementNS(SVG_NS, 'svg');
  const hint = document.createElement('p');
  hint.className = 'geometry-description';
  const actions = document.createElement('div');
  actions.className = 'point-editor-actions';
  function button(text, parent = actions) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'object-action';
    control.textContent = text;
    parent.append(control);
    return control;
  }
  const reframe = button('Reenquadrar');
  const expand = button('Ampliar editor');
  expand.setAttribute('aria-expanded', 'false');
  const removeSelected = button('Remover ponto selecionado');
  const label = document.createElement('label');
  label.className = 'geometry-field';
  label.append(lathe ? 'Perfil predefinido' : 'Forma predefinida');
  const presets = document.createElement('select');
  presets.className = 'geometry-select';
  const options = { '': { name: 'Selecione um modelo' }, ...info.presets };
  for (const [id, { name }] of Object.entries(options)) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = name;
    presets.append(option);
  }
  label.append(presets);

  const pointEditor = document.createElement('details');
  pointEditor.className = 'inspection-group';
  const pointTitle = document.createElement('summary');
  const pointsList = document.createElement('div');
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'object-action';
  add.textContent = 'Inserir entre pontos';
  actions.prepend(add, removeSelected);
  pointEditor.append(pointTitle, pointsList);
  wrapper.append(label, hint, diagram, actions, pointEditor);
  fields.append(wrapper);
  const rows = [];
  let disabled = false;
  let selected = 0;
  let hasSelectedPoint = false;
  let sharedGesture = null;
  const graphic = createPointEditor(diagram, {
    label: lathe ? 'Perfil em raio e altura, com eixo Y' : 'Contorno no plano XY',
    closed: !lathe,
    includeOriginX: lathe,
    canDrag,
    onSelect: select,
    onStart() {
      const gesture = beginPointEdit(entity, () => graphic.cancel());
      if (gesture === false) return false;
      sharedGesture = gesture;
    },
    onEdit(index, candidate, preview) {
      const points = entity.geometrySpec.model.points.map((point, i) => i === index ? candidate : point);
      const result = changePoints(points, preview || Boolean(sharedGesture), {}, true);
      if (!result || !sharedGesture) return result;
      const snapshot = {
        ...serialize(),
        geometryParameters: entity.geometryPreview?.spec.overrides ?? entity.geometrySpec.overrides,
      };
      if (preview) sharedGesture.preview(snapshot);
      else {
        const gesture = sharedGesture;
        sharedGesture = null;
        cancelPreview(entity);
        gesture.commit(snapshot);
        sync();
      }
      return true;
    },
    onCancel(keepMessage) {
      cancelPreview(entity);
      const gesture = sharedGesture;
      sharedGesture = null;
      gesture?.cancel();
      if (!keepMessage) clearMessage();
      sync();
    },
    onEditFields(index) {
      if (disabled) return;
      pointEditor.open = true;
      rows[index].inputs[0].focus();
    },
    signal,
  });

  function canDrag() {
    return !disabled && !entity.editingTransform && getEntity() === entity && canDragPoints();
  }

  function select(index) {
    selected = index;
    hasSelectedPoint = true;
    sync();
  }

  function sync() {
    if (entity.type !== type) return;
    const model = (entity.geometryPreview?.spec ?? entity.geometrySpec).model;
    selected = Math.min(selected, model.points.length - 1);
    pointTitle.textContent = `Editar pontos (${entity.geometrySpec.model.points.length}/${info.maxPoints})`;
    for (const [index, { row, inputs, remove, gestures }] of rows.entries()) {
      const point = model.points[index];
      row.hidden = !point;
      row.classList.toggle('point-row-selected', index === selected);
      if (!point) continue;
      inputs.forEach((input, axisIndex) => {
        input.disabled = disabled;
        if (!gestures[axisIndex].entity) input.value = String(point[axisIndex]);
      });
      remove.disabled = disabled || entity.geometrySpec.model.points.length <= (lathe ? 2 : 3);
    }
    presets.disabled = disabled;
    add.disabled = disabled || entity.geometrySpec.model.points.length >= info.maxPoints;
    removeSelected.disabled = disabled || entity.geometrySpec.model.points.length <= (lathe ? 2 : 3);
    const instruction = canDrag()
      ? 'Arraste um ponto ou pressione Enter sobre ele para abrir suas coordenadas.'
      : 'Use os campos numéricos quando disponíveis. Aguarde a conexão ou a liberação do objeto para arrastar.';
    if (hint.textContent !== instruction) hint.textContent = instruction;
    graphic.update(model.points, model.outline, selected);
  }

  function changePoints(points, preview = false, scalar = {}, fromDrag = false) {
    const parameters = { ...entity.geometrySpec.parameters, ...scalar, ...encodeModelingPoints(points) };
    const accepted = edit(entity, parameters, preview, fromDrag);
    sync();
    return accepted;
  }

  for (let index = 0; index < info.maxPoints; index += 1) {
    const row = document.createElement('fieldset');
    const title = document.createElement('legend');
    title.textContent = `Ponto ${index + 1}`;
    row.append(title);
    const gestures = [];
    const inputs = (lathe ? ['Raio', 'Altura'] : ['X', 'Y']).map((name, axisIndex) => {
      const coordinate = document.createElement('label');
      coordinate.append(name);
      const input = document.createElement('input');
      input.className = 'geometry-select';
      input.type = 'number';
      input.inputMode = 'decimal';
      input.min = String(lathe && axisIndex === 0 ? 0 : -info.coordinateLimit);
      input.max = String(info.coordinateLimit);
      input.step = '0.0001';
      input.addEventListener('focus', () => select(index), { signal });
      coordinate.append(input);
      row.append(coordinate);
      const change = (value, preview) => {
        const parsed = Number(value);
        if (value === '' || !Number.isFinite(parsed)) {
          cancelPreview(entity);
          sync();
          return;
        }
        const points = entity.geometrySpec.model.points.map((point, i) =>
          index === i ? point.map((v, axis) => axis === axisIndex ? parsed : v) : point);
        changePoints(points, preview);
      };
      gestures.push(bindLocalInput(input, {
        signal, getEntity,
        preview(value) { change(value, true); },
        restore(target, willCommit) {
          if (!willCommit) {
            cancelPreview(target);
            sync();
          }
        },
        commit(value) { change(value, false); },
      }));
      return input;
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'object-action';
    remove.textContent = 'Remover';
    remove.setAttribute('aria-label', `Remover ponto ${index + 1}`);
    remove.addEventListener('click', () => removePoint(index, remove), { signal });
    row.append(remove);
    rows.push({ row, inputs, remove, gestures });
    pointsList.append(row);
  }
  add.addEventListener('click', () => {
    const points = [...entity.geometrySpec.model.points];
    let best = -Infinity;
    let index = 0;
    for (let i = 0; i < points.length - (lathe ? 1 : 0); i += 1) {
      const [x, y] = points[i];
      const [nx, ny] = points[(i + 1) % points.length];
      const length = lathe ? ny - y : Math.hypot(nx - x, ny - y);
      if (length > best) {
        best = length;
        index = i;
      }
    }
    if (hasSelectedPoint) index = lathe ? Math.min(selected, points.length - 2) : selected;
    const next = points[(index + 1) % points.length];
    points.splice(index + 1, 0, points[index].map((value, i) => (value + next[i]) / 2));
    if (changePoints(points)) select(index + 1);
  }, { signal });
  presets.addEventListener('change', () => {
    const preset = info.presets[presets.value];
    if (!preset) return;
    if (changePoints(preset.points, false, lathe ? {} : { rounded: Number(Boolean(preset.rounded)) })) graphic.reframe();
    presets.value = '';
  }, { signal });

  function removePoint(index, trigger) {
    if (!changePoints(entity.geometrySpec.model.points.filter((_, i) => i !== index))) return;
    select(Math.min(index, entity.geometrySpec.model.points.length - 1));
    if (trigger.disabled || trigger.closest('[hidden]')) {
      if (trigger === removeSelected) reframe.focus();
      else rows[selected].inputs[0].focus();
    }
  }
  removeSelected.addEventListener('click', () => removePoint(selected, removeSelected), { signal });
  reframe.addEventListener('click', graphic.reframe, { signal });
  expand.addEventListener('click', () => {
    graphic.cancel();
    const expanded = wrapper.classList.toggle('modeling-editor-expanded');
    expand.setAttribute('aria-expanded', String(expanded));
    expand.textContent = expanded ? 'Reduzir editor' : 'Ampliar editor';
  }, { signal });

  return {
    sync(locked = disabled) {
      disabled = locked;
      if (!canDrag()) graphic.cancel();
      sync();
    },
    cancel(id) {
      if (id === undefined || id === entity.id) graphic.cancel();
      for (const { gestures } of rows) {
        for (const gesture of gestures) {
          if (id === undefined || gesture.entity?.id === id) gesture.cancel();
        }
      }
    },
    cancelDrag: graphic.cancel,
  };
}
