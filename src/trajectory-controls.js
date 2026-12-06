import { bindLocalInput } from './edit-gestures.js';
import { DEFAULT_TRAJECTORY, MAX_CONTROL_POINTS, TRAJECTORY_TYPES } from './graphics/trajectory-settings.js';
import { createTrajectoryCurve } from './graphics/trajectory-motion.js';
import { createPointEditor } from './point-editor.js';

const planes = { xy: 'XY', xz: 'XZ', yz: 'YZ' };

export function movePlanarPoint(point, plane, [first, second]) {
  return { ...point, [plane[0]]: first, [plane[1]]: second };
}

export function bindTrajectoryControls(root, scene, signal, {
  canDragPoints = () => true, beginPointEdit = () => null, onChange = () => {},
} = {}) {
  const document = root.ownerDocument;
  const fields = root.querySelector('[data-trajectory-fields]');
  const status = root.querySelector('[data-trajectory-status]');
  const form = document.createElement('fieldset');
  const entries = [];
  const gestures = [];
  const points = [];
  let entity;
  let locked;
  let editing;
  let selectedPoint = 0;
  let sharedGesture;
  let drawnConfig;
  let drawnPlane;
  let drawnCurve;

  function report(message) { status.textContent = message; }
  function settings() { return entity?.trajectory ?? DEFAULT_TRAJECTORY; }

  function edit(change, preview = false, target = entity) {
    if (!target || locked) return;
    graphic.cancel();
    try {
      scene.setTrajectory(target, { ...settings(), ...change }, preview);
      report('');
    } catch (error) {
      scene.cancelTrajectoryPreview(target);
      report(error.message);
    }
    sync(entity, locked);
  }

  function field(parent, label, options) {
    const row = document.createElement('label');
    row.className = 'geometry-field';
    row.append(label);
    const input = document.createElement(options.values ? 'select' : 'input');
    input.className = options.checkbox ? '' : 'geometry-select';
    if (options.values) {
      for (const [value, name] of Object.entries(options.values)) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = name;
        input.append(option);
      }
    } else if (options.checkbox) {
      input.type = 'checkbox';
    } else {
      input.type = 'number';
      [input.min, input.max, input.step] = options.range;
    }
    row.append(input);
    parent.append(row);
    return { row, input };
  }

  function numberGesture(input, change) {
    gestures.push(bindLocalInput(input, {
      signal,
      getEntity: () => entity,
      preview(value, target) {
        editing = input;
        if (value !== '') edit(change(Number(value)), true, target);
        else {
          scene.cancelTrajectoryPreview(target);
          onChange();
        }
      },
      restore(target, willCommit) {
        editing = null;
        scene.cancelTrajectoryPreview(target);
        if (!willCommit) sync(entity, locked);
      },
      commit(value, target) {
        if (value === '') sync(entity, locked);
        else edit(change(Number(value)), false, target);
      },
    }));
  }

  function addField(key, label, options, types) {
    const { row, input } = field(form, label, options);
    entries.push({ key, row, input, types });
    if (options.range) numberGesture(input, (value) => ({ [key]: value }));
    else input.addEventListener('change', () => {
      const value = options.checkbox ? input.checked : input.value;
      edit(key === 'type' ? { type: value, points: null } : { [key]: value });
    }, { signal });
  }

  const analytical = ['circle', 'ellipse', 'helix'];
  addField('enabled', 'Ativar trajetória', { checkbox: true });
  addField('type', 'Tipo de percurso', { values: TRAJECTORY_TYPES });
  addField('duration', 'Duração (segundos)', { range: [0.5, 120, 0.1] });
  addField('reverse', 'Inverter sentido', { checkbox: true });
  addField('mode', 'Repetição', { values: { once: 'Uma vez', loop: 'Contínua', pingpong: 'Ida e volta' } });
  addField('orient', 'Orientar pela tangente', { checkbox: true });
  addField('plane', 'Plano', { values: { xy: 'XY', xz: 'XZ', yz: 'YZ' } }, analytical);
  addField('radius', 'Raio no primeiro eixo', { range: [0.05, 8, 0.05] }, analytical);
  addField('radiusB', 'Raio no segundo eixo', { range: [0.05, 8, 0.05] }, ['ellipse']);
  addField('height', 'Altura da hélice', { range: [-8, 8, 0.1] }, ['helix']);
  addField('turns', 'Voltas da hélice', { range: [1, 8, 1] }, ['helix']);

  function button(parent, text, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'axis-option';
    control.textContent = text;
    control.addEventListener('click', action, { signal });
    parent.append(control);
    return control;
  }

  const editor = document.createElement('div');
  editor.className = 'modeling-editor trajectory-point-editor';
  const { input: projection } = field(editor, 'Plano do editor de pontos', { values: planes });
  const diagram = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const hint = document.createElement('p');
  hint.className = 'geometry-description';
  editor.append(hint, diagram);
  const actions = document.createElement('div');
  actions.className = 'point-editor-actions';
  editor.append(actions);
  form.append(editor);
  const graphic = createPointEditor(diagram, {
    label: 'Projeção dos pontos de controle da trajetória',
    canDrag: () => Boolean(entity && !locked && !entity.editingTransform && canDragPoints()),
    onSelect(index) {
      selectedPoint = index;
      sync(entity, locked);
    },
    onEditFields(index) { points[index].inputs[0].focus(); },
    onStart() {
      const gesture = beginPointEdit(entity, () => graphic.cancel());
      if (gesture === false) return false;
      sharedGesture = gesture;
    },
    onEdit(index, coordinates, preview) {
      const config = settings();
      const next = { ...config, points: config.points.map((point, i) =>
        i === index ? movePlanarPoint(point, projection.value, coordinates) : point) };
      try {
        if (!scene.setTrajectory(entity, next, preview || Boolean(sharedGesture), true)) return false;
        if (sharedGesture) {
          const snapshot = { ...scene.serializeEntity(entity.id), trajectory: entity.trajectoryDraft };
          if (preview) sharedGesture.preview(snapshot);
          else {
            const gesture = sharedGesture;
            sharedGesture = null;
            scene.cancelTrajectoryPreview(entity);
            gesture.commit(snapshot);
          }
        }
        report('');
        sync(entity, locked);
        return true;
      } catch (error) {
        report(error.message);
        return false;
      }
    },
    onCancel(keepMessage) {
      if (entity) scene.cancelTrajectoryPreview(entity);
      const gesture = sharedGesture;
      sharedGesture = null;
      gesture?.cancel();
      if (!keepMessage) report('');
      sync(entity, locked);
    },
    signal,
  });
  projection.addEventListener('change', () => {
    graphic.cancel();
    sync(entity, locked);
    graphic.reframe();
  }, { signal });
  button(actions, 'Reenquadrar', graphic.reframe);
  const expand = button(actions, 'Ampliar editor', () => {
    graphic.cancel();
    const expanded = editor.classList.toggle('modeling-editor-expanded');
    expand.setAttribute('aria-expanded', String(expanded));
    expand.textContent = expanded ? 'Reduzir editor' : 'Ampliar editor';
  });
  expand.setAttribute('aria-expanded', 'false');

  for (let index = 0; index < MAX_CONTROL_POINTS; index += 1) {
    const row = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = `Ponto ${index + 1}`;
    row.append(legend);
    const inputs = ['x', 'y', 'z'].map((axis) => {
      const { input } = field(row, axis.toUpperCase(), { range: [-8, 8, 0.1] });
      input.addEventListener('focus', () => {
        selectedPoint = index;
        sync(entity, locked);
      }, { signal });
      numberGesture(input, (value) => ({
        points: settings().points.map((point, i) => i === index ? { ...point, [axis]: value } : point),
      }));
      return input;
    });
    const remove = button(row, 'Remover ponto', () =>
      edit({ points: settings().points.filter((_, i) => i !== index) }));
    points.push({ row, inputs, remove });
    form.append(row);
  }
  const add = button(form, 'Adicionar ponto', () => {
    const points = settings().points;
    const last = points.at(-1);
    const index = points.length - 1;
    const previous = points[index - 1];
    const midpoint = Object.fromEntries(['x', 'y', 'z'].map((axis) => [axis, (last[axis] + previous[axis]) / 2]));
    edit({ points: [...points.slice(0, -1), midpoint, last] });
  });
  button(form, 'Restaurar trajetória padrão', () => {
    graphic.cancel();
    try {
      scene.setTrajectory(entity, null);
      report('');
    } catch (error) { report(error.message); }
    sync(entity, locked);
  });
  fields.append(form);

  const local = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = 'Reprodução nesta sessão';
  local.append(legend);
  for (const [action, label] of Object.entries({ play: 'Reproduzir', pause: 'Pausar', restart: 'Reiniciar' })) {
    button(local, label, () => scene.changeTrajectoryPlayback(action));
  }
  const { input: helper } = field(local, 'Exibir percurso e pontos (verde: início, vermelho: fim)', { checkbox: true });
  helper.addEventListener('change', () => scene.setTrajectoryHelper(helper.checked), { signal });
  const legendText = document.createElement('p');
  legendText.className = 'geometry-description';
  legendText.textContent = 'A seta indica o sentido inicial. Em percursos fechados, início e fim coincidem.';
  local.append(legendText);
  fields.append(local);

  function cancel(id) {
    if (id === undefined || entity?.id === id) graphic.cancel();
    for (const gesture of gestures) {
      if (id === undefined || gesture.entity?.id === id) gesture.cancel();
    }
  }

  function sync(next, nextLocked) {
    if (entity !== next || (!locked && nextLocked)) {
      const old = entity;
      graphic.cancel();
      if (old !== next) drawnConfig = null;
      entity = next;
      locked = nextLocked;
      if (old) cancel(old.id);
      report(next ? '' : 'Selecione um objeto para configurar o percurso.');
    }
    entity = next;
    locked = nextLocked;
    if (!canDragPoints()) graphic.cancel();
    form.disabled = !entity || locked;
    local.disabled = !entity?.trajectory?.enabled;
    const config = settings();
    const draft = entity?.trajectoryDraft ?? config;
    for (const { key, row, input, types } of entries) {
      row.hidden = Boolean(types && !types.includes(config.type));
      if (input === editing) continue;
      if (input.type === 'checkbox') input.checked = config[key];
      else input.value = config[key];
    }
    for (const [index, { row, inputs, remove }] of points.entries()) {
      const point = draft.points?.[index];
      row.hidden = !point;
      remove.hidden = config.type !== 'catmull';
      remove.disabled = (config.points?.length ?? 0) <= 2;
      if (point) inputs.forEach((input, i) => { if (input !== editing) input.value = point[['x', 'y', 'z'][i]]; });
    }
    add.hidden = config.type !== 'catmull';
    add.disabled = (config.points?.length ?? 0) >= MAX_CONTROL_POINTS;
    editor.hidden = !draft.points;
    onChange();
    if (!draft.points) {
      drawnConfig = null;
      return;
    }
    selectedPoint = Math.min(selectedPoint, draft.points.length - 1);
    const plane = projection.value;
    const project = (point) => [point[plane[0]], point[plane[1]]];
    const fit = !drawnConfig || drawnConfig.type !== draft.type || drawnPlane !== plane;
    if (draft !== drawnConfig || plane !== drawnPlane) {
      const curve = entity.trajectoryPointMotion?.curve ?? createTrajectoryCurve(draft, false);
      drawnCurve = curve.getPoints(64).map(project);
      drawnConfig = draft;
      drawnPlane = plane;
    }
    const third = ['x', 'y', 'z'].find((axis) => !plane.includes(axis)).toUpperCase();
    const instruction = `Arraste um ponto para editar ${planes[plane]}. O eixo ${third} é preservado. Use Enter para abrir os campos. Números juntos indicam pontos sobrepostos.`;
    if (hint.textContent !== instruction) hint.textContent = instruction;
    graphic.update(draft.points.map(project), drawnCurve, selectedPoint, true);
    if (fit) graphic.reframe();
  }

  return { sync, cancel, report };
}
