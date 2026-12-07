import { validationMessage } from './i18n/validation.js';
import { bindLocalInput } from './edit-gestures.js';
import { DEFAULT_TRAJECTORY, MAX_CONTROL_POINTS, TRAJECTORY_TYPES } from './graphics/trajectory-settings.js';
import { createTrajectoryCurve } from './graphics/trajectory-motion.js';
import { createPointEditor } from './point-editor.js';
import { i18n, t } from './i18n/index.js';

const planes = { xy: 'XY', xz: 'XZ', yz: 'YZ' };

export function movePlanarPoint(point, plane, [first, second]) {
  return { ...point, [plane[0]]: first, [plane[1]]: second };
}

export function bindTrajectoryControls(root, scene, signal, {
  canDragPoints = () => true, beginPointEdit = () => null, onChange = () => {}, onPhysicsTransition = () => {},
} = {}) {
  const document = root.ownerDocument;
  const fields = root.querySelector('[data-trajectory-fields]');
  const status = root.querySelector('[data-trajectory-status]');
  const form = document.createElement('fieldset');
  const entries = [];
  const gestures = [];
  const points = [];
  const localized = [];
  let entity;
  let locked;
  let editing;
  let selectedPoint = 0;
  let sharedGesture;
  let drawnConfig;
  let drawnPlane;
  let drawnCurve;

  let validationError;
  function report(text = '', error) {
    validationError = error;
    status.textContent = error ? validationMessage(error) : text;
  }
  i18n.subscribe(() => {
    if (validationError) report('', validationError);
  }, signal);
  function bindText(node, key, values) {
    node.textContent = t(key, values);
    localized.push({ node, key, values });
  }
  function settings() { return entity?.trajectory ?? DEFAULT_TRAJECTORY; }

  function edit(change, preview = false, target = entity) {
    if (!target || locked) return;
    graphic.cancel();
    try {
      const next = { ...settings(), ...change };
      if (!preview && change.enabled && target.physics?.enabled) {
        if (document.defaultView.confirm(t('physics.replaceGravity')) &&
            scene.transitionToTrajectory(target.id, next)) onPhysicsTransition();
      } else scene.setTrajectory(target, next, preview);
      report('');
    } catch (error) {
      scene.cancelTrajectoryPreview(target);
      report('', error);
    }
    sync(entity, locked);
  }

  function field(parent, labelKey, options, literalLabel) {
    const row = document.createElement('label');
    row.className = 'geometry-field';
    const caption = document.createElement('span');
    if (labelKey) bindText(caption, labelKey);
    else caption.textContent = literalLabel;
    row.append(caption);
    const input = document.createElement(options.values || options.choices ? 'select' : 'input');
    input.className = options.checkbox ? '' : 'geometry-select';
    if (options.values || options.choices) {
      for (const value of options.choices ?? Object.keys(options.values)) {
        const option = document.createElement('option');
        option.value = value;
        if (options.choices) bindText(option, `trajectory.${value}`);
        else option.textContent = options.values[value];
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
  addField('enabled', 'trajectory.enabled', { checkbox: true });
  addField('type', 'trajectory.type', { choices: Object.keys(TRAJECTORY_TYPES) });
  addField('duration', 'trajectory.duration', { range: [0.5, 120, 0.1] });
  addField('reverse', 'trajectory.reverse', { checkbox: true });
  addField('mode', 'trajectory.mode', { choices: ['once', 'loop', 'pingpong'] });
  addField('orient', 'trajectory.orient', { checkbox: true });
  addField('plane', 'trajectory.plane', { values: planes }, analytical);
  addField('radius', 'trajectory.firstRadius', { range: [0.05, 8, 0.05] }, analytical);
  addField('radiusB', 'trajectory.secondRadius', { range: [0.05, 8, 0.05] }, ['ellipse']);
  addField('height', 'trajectory.height', { range: [-8, 8, 0.1] }, ['helix']);
  addField('turns', 'trajectory.turns', { range: [1, 8, 1] }, ['helix']);

  function button(parent, key, action, values) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'axis-option';
    if (key) bindText(control, key, values);
    control.addEventListener('click', action, { signal });
    parent.append(control);
    return control;
  }

  const editor = document.createElement('div');
  editor.className = 'modeling-editor trajectory-point-editor';
  const { input: projection } = field(editor, 'trajectory.editorPlane', { values: planes });
  const diagram = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const hint = document.createElement('p');
  hint.className = 'geometry-description';
  editor.append(hint, diagram);
  const actions = document.createElement('div');
  actions.className = 'point-editor-actions';
  editor.append(actions);
  form.append(editor);
  const graphic = createPointEditor(diagram, {
    label: t('trajectory.diagram'),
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
        report('', error);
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
  button(actions, 'points.reframe', graphic.reframe);
  const expand = button(actions, null, () => {
    graphic.cancel();
    const expanded = editor.classList.toggle('modeling-editor-expanded');
    expand.setAttribute('aria-expanded', String(expanded));
    translateExpand();
  });
  expand.setAttribute('aria-expanded', 'false');

  for (let index = 0; index < MAX_CONTROL_POINTS; index += 1) {
    const row = document.createElement('fieldset');
    const legend = document.createElement('legend');
    bindText(legend, 'points.point', { index: index + 1 });
    row.append(legend);
    const inputs = ['x', 'y', 'z'].map((axis) => {
      const { input } = field(row, null, { range: [-8, 8, 0.1] }, axis.toUpperCase());
      input.addEventListener('focus', () => {
        selectedPoint = index;
        sync(entity, locked);
      }, { signal });
      numberGesture(input, (value) => ({
        points: settings().points.map((point, i) => i === index ? { ...point, [axis]: value } : point),
      }));
      return input;
    });
    const remove = button(row, 'points.removePoint', () =>
      edit({ points: settings().points.filter((_, i) => i !== index) }), { index: index + 1 });
    points.push({ row, inputs, remove });
    form.append(row);
  }
  const add = button(form, 'trajectory.add', () => {
    const points = settings().points;
    const last = points.at(-1);
    const index = points.length - 1;
    const previous = points[index - 1];
    const midpoint = Object.fromEntries(['x', 'y', 'z'].map((axis) => [axis, (last[axis] + previous[axis]) / 2]));
    edit({ points: [...points.slice(0, -1), midpoint, last] });
  });
  button(form, 'trajectory.restore', () => {
    graphic.cancel();
    try {
      scene.setTrajectory(entity, null);
      report('');
    } catch (error) { report('', error); }
    sync(entity, locked);
  });
  fields.append(form);

  const local = document.createElement('fieldset');
  const legend = document.createElement('legend');
  bindText(legend, 'trajectory.playback');
  local.append(legend);
  for (const action of ['play', 'pause', 'restart']) {
    button(local, `trajectory.${action}`, () => scene.changeTrajectoryPlayback(action));
  }
  const { input: helper } = field(local, 'trajectory.helper', { checkbox: true });
  helper.addEventListener('change', () => scene.setTrajectoryHelper(helper.checked), { signal });
  const legendText = document.createElement('p');
  legendText.className = 'geometry-description';
  bindText(legendText, 'trajectory.direction');
  local.append(legendText);
  fields.append(local);

  function translateExpand() {
    expand.textContent = t(expand.getAttribute('aria-expanded') === 'true' ? 'points.collapse' : 'points.expand');
  }
  function translateHint(plane) {
    if (!Object.hasOwn(planes, plane)) return;
    const third = ['x', 'y', 'z'].find((axis) => !plane.includes(axis)).toUpperCase();
    const instruction = t('trajectory.drag', { plane: planes[plane], third });
    if (hint.textContent !== instruction) hint.textContent = instruction;
  }
  translateExpand();
  i18n.subscribe(() => {
    for (const { node, key, values } of localized) node.textContent = t(key, values);
    diagram.setAttribute('aria-label', t('trajectory.diagram'));
    translateExpand();
    translateHint(projection.value);
    if (!entity) report(t('trajectory.noSelection'));
  }, signal);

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
      report(next ? '' : t('trajectory.noSelection'));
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
    translateHint(plane);
    graphic.update(draft.points.map(project), drawnCurve, selectedPoint, true);
    if (fit) graphic.reframe();
  }

  return { sync, cancel, report };
}
