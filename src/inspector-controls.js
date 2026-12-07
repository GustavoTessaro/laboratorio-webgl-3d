import { i18n, t } from './i18n/index.js';
import { INSPECTOR_SAMPLE_LIMIT, matrixValue } from './graphics/inspection-data.js';
import { shaderParameters, shaderDisplacement } from './graphics/shader-settings.js';

const numeric = value => i18n.number(value, { maximumFractionDigits: 3 });
const matrixNumber = value => i18n.number(value, {
  minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: false,
});

const geometryLabels = {
  name: 'controls.category.object', type: 'controls.geometry', material: 'inspector.material',
  vertices: 'education.inspection.vertices', unique: 'inspector.unique', indices: 'education.inspection.indices',
  triangles: 'education.inspection.triangles', indexed: 'inspector.indexed',
  attributes: 'inspector.attributes', dimensions: 'inspector.dimensions', sphere: 'inspector.sphere',
  conservative: 'inspector.conservative', texture: 'inspector.texture', animation: 'education.topic.animation',
  shader: 'education.topic.shaders', uniforms: 'inspector.uniforms', deformation: 'inspector.deformation',
  hierarchy: 'inspector.hierarchy', localBox: 'inspector.localBox',
};
const poseLabels = {
  basePosition: 'inspector.basePosition', baseRotation: 'inspector.baseRotation', baseScale: 'inspector.baseScale',
  visualPosition: 'inspector.visualPosition', visualRotation: 'inspector.visualRotation', visualScale: 'inspector.visualScale',
  camera: 'inspector.projection',
  gravity: 'physics.gravity', physicsStatus: 'physics.status', offset: 'physics.offset',
  velocity: 'physics.velocity', lowerBound: 'physics.lowerBound',
};
const performanceKeys = ['fps', 'frame', 'calls', 'triangles', 'points', 'lines', 'geometries', 'textures', 'objects', 'particles', 'lights'];
const matrixKeys = ['base', 'local', 'world', 'view', 'projection'];

function display(node, value) {
  const text = typeof value === 'number' ? numeric(value) : value ?? '—';
  if (node.textContent !== text) node.textContent = text;
}

function readout(container, labels, captions) {
  const document = container.ownerDocument;
  return Object.fromEntries(Object.entries(labels).map(([key, label]) => {
    const term = document.createElement('dt');
    term.textContent = t(label);
    captions.push({ node: term, label });
    const value = document.createElement('dd');
    display(value, null);
    container.append(term, value);
    return [key, value];
  }));
}

function matrixTable(container, key, captions) {
  const table = container.ownerDocument.createElement('table');
  table.className = 'inspection-matrix';
  table.dataset.inspectorMatrix = key;
  const caption = table.createCaption();
  const label = `inspector.${key}`;
  caption.textContent = t(label);
  captions.push({ node: caption, label });
  const body = table.createTBody();
  const cells = [];
  for (let row = 0; row < 4; row += 1) {
    const line = body.insertRow();
    for (let column = 0; column < 4; column += 1) {
      const cell = line.insertCell();
      display(cell, null);
      cells.push(cell);
    }
  }
  container.append(table);
  return { table, cells, last: new Float64Array(16).fill(NaN) };
}

function renderMatrix({ table, cells, last }, matrix) {
  table.hidden = !matrix;
  if (!matrix) return;
  for (let i = 0; i < 16; i += 1) {
    const value = matrixValue(matrix, Math.floor(i / 4), i % 4);
    const rounded = Math.round(value * 1000) / 1000 || 0;
    if (last[i] === rounded) continue;
    last[i] = rounded;
    display(cells[i], matrixNumber(rounded));
  }
}

function drawHistory(canvas, history) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  if (!history.length) return;
  let span = 20;
  for (let i = 0; i < history.length; i += 1) span = Math.max(span, history.at(i));
  context.strokeStyle = '#91b2ff';
  context.lineWidth = 1.5;
  context.beginPath();
  for (let i = 0; i < history.length; i += 1) {
    const x = width - 2 - (history.length - 1 - i) * (width - 4) / 59;
    const y = height - 2 - history.at(i) / span * (height - 4);
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
}

function vector(value, factor = 1) {
  if (!value) return null;
  return `${numeric(value.x * factor)} · ${numeric(value.y * factor)} · ${numeric(value.z * factor)}`;
}

export function bindInspectorControls(root, inspector, signal) {
  const captions = [];
  const empty = root.querySelector('[data-inspector-empty]');
  const geometry = readout(root.querySelector('[data-inspector-geometry]'), geometryLabels, captions);
  const pose = readout(root.querySelector('[data-inspector-pose]'), poseLabels, captions);
  const performance = readout(root.querySelector('[data-inspector-performance]'), Object.fromEntries(performanceKeys.map(key => [key, `inspector.${key}`])), captions);
  const sampling = root.querySelector('[data-inspector-sampling]');
  const transforms = root.querySelector('[data-inspector-transforms]');
  const canvas = root.querySelector('[data-inspector-history]');
  const matrixArea = root.querySelector('[data-inspector-matrices]');
  const matrices = Object.fromEntries(matrixKeys.map(key => [key, matrixTable(matrixArea, key, captions)]));
  const overlays = root.querySelectorAll('[data-inspector-overlay]');
  for (const input of overlays) {
    input.addEventListener('change', () => inspector.setOverlay(input.dataset.inspectorOverlay, input.checked), { signal });
  }

  function updateGeometry(entity, facts) {
    const settings = entity?.previewMaterialSettings ?? entity?.materialSettings;
    const shader = settings?.kind === 'shader' ? settings.shader : null;
    const texture = shader ? null : settings?.textureId;
    const animation = entity?.animation;
    const motion = entity?.trajectoryPreview === undefined ? entity?.trajectoryMotion : entity.trajectoryPreview;
    display(geometry.name, entity?.name);
    const model = entity?.model;
    display(geometry.type, facts ? (model ? facts.type : `${t(`geometry.${entity.type}`)} · ${facts.type}`) : null);
    display(geometry.hierarchy, model ? t('inspector.meshList', { count: numeric(model.info.meshes),
      names: i18n.list(model.info.meshNames.slice(0, 6)) + (model.info.meshes > 6 ? '…' : '') }) : null);
    display(geometry.material, model ? t('modelAppearance.materialCount', {
      original: numeric(model.info.materials), current: numeric(entity.modelAppearance.materialCount),
    }) + ' · ' + t(entity.modelAppearance.settings ? 'modelAppearance.customized' : 'modelAppearance.original') : entity?.mesh.material.type);
    for (const key of ['vertices', 'unique', 'indices', 'triangles', 'attributes']) display(geometry[key], facts?.[key]);
    display(geometry.indexed, model ? t('modelAppearance.meshIndices', {
      indexed: numeric(facts.indexedMeshes), plain: numeric(facts.nonIndexedMeshes),
    }) : facts ? t(facts.indexed ? 'inspector.indexedYes' : 'inspector.indexedNo') : null);
    display(geometry.dimensions, vector(facts?.dimensions));
    display(geometry.sphere, facts?.sphereRadius);
    display(geometry.localBox, facts?.box ? `${vector(facts.box.min)} → ${vector(facts.box.max)}` : null);
    const halfSize = entity?.geometrySpec.halfSize;
    const displacement = shaderDisplacement(settings);
    display(geometry.conservative, vector(halfSize && { x: halfSize.x, y: halfSize.y + displacement, z: halfSize.z }, 2));
    const shaderName = shader && t(`shader.${shader.id}`);
    display(geometry.shader, shader && (entity.mesh.userData.shaderFallback ? t('inspector.shaderFallback', { name: shaderName }) : shaderName));
    display(geometry.uniforms, shader && [
      `${t('shader.colorA')} ${entity.color}`, `${t('appearance.opacity')} ${numeric(settings.opacity)}`,
      ...Object.entries(shaderParameters(shader)).map(([key, value]) =>
        `${t(`shader.${key}`)} ${typeof value === 'number' ? numeric(value) : value}`),
      ...(entity.mesh.material.userData.speed ? [`${t('inspector.phase')} ${numeric(entity.mesh.material.uniforms.uPhase.value)} rad`] : []),
    ].join(' · '));
    display(geometry.deformation, displacement
      ? t('shader.waveLimit')
      : null);
    const status = entity?.mesh.userData.textureStatus;
    const textureName = texture ? t(`appearance.texture.${texture}`) : t('appearance.texture.none');
    const textureReadout = texture && (status === 'error' || status === 'loading')
      ? t(status === 'error' ? 'inspector.assetFailed' : 'inspector.assetLoading', { name: textureName }) : textureName;
    display(geometry.texture, model ? t('inspector.originalTextures', { count: numeric(model.info.textures) }) : entity ? textureReadout : null);
    display(geometry.animation, animation ? (animation.enabled
      ? `${t(entity.editingTransform ? 'inspector.gizmoPause' : 'education.geometry.enabled')} · ${animation.axis.toUpperCase()} · ${numeric(animation.speed)}°/s`
      : t('inspector.rotationOff')) + (motion
        ? ` · Trajetória ${entity.editingTransform || motion.paused ? 'pausada' : 'ativa'}`
        : '') : null);
    display(sampling, model ? t('modelAppearance.modelSample') :
      t((facts?.vertices ?? 0) > INSPECTOR_SAMPLE_LIMIT ? 'inspector.sampled' : 'inspector.sample', {
        limit: numeric(INSPECTOR_SAMPLE_LIMIT), vertices: numeric(facts?.vertices ?? 0),
      }));
  }

  function updateTransforms({ entity, base, baseMatrix, camera, physics }) {
    if (!transforms.open) return;
    const degrees = 180 / Math.PI;
    display(pose.basePosition, vector(base?.position));
    display(pose.baseRotation, vector(base?.rotation, degrees));
    display(pose.baseScale, vector(base?.scale));
    display(pose.visualPosition, vector(entity?.mesh.position));
    display(pose.visualRotation, vector(entity?.mesh.rotation, degrees));
    display(pose.visualScale, vector(entity?.mesh.scale));
    const state = physics?.state;
    display(pose.gravity, physics ? `${numeric(physics.settings.gravity)} m/s²` : null);
    display(pose.physicsStatus, physics ? t(`physics.${state?.status ?? 'disabled'}`) : null);
    display(pose.offset, state ? i18n.unit(state.offset, 'meter', { maximumFractionDigits: 3 }) : null);
    display(pose.velocity, state ? `${numeric(state.velocity)} m/s` : null);
    display(pose.lowerBound, physics?.lowerBound == null ? null :
      i18n.unit(physics.lowerBound + entity.mesh.position.y, 'meter', { maximumFractionDigits: 3 }));
    display(pose.camera, t(camera.isOrthographicCamera ? 'controls.orthographic' : 'controls.perspective'));
    renderMatrix(matrices.base, baseMatrix);
    renderMatrix(matrices.local, entity?.mesh.matrix);
    renderMatrix(matrices.world, entity?.mesh.matrixWorld);
    renderMatrix(matrices.view, camera.matrixWorldInverse);
    renderMatrix(matrices.projection, camera.projectionMatrix);
  }

  inspector.setSampleHandler((sample) => {
    const { entity, facts, counters, history } = sample;
    empty.hidden = Boolean(entity);
    for (const input of overlays) {
      input.disabled = !entity || (!entity.model &&
        input.dataset.inspectorOverlay === 'normals' && !entity.mesh.geometry.hasAttribute('normal'));
    }
    updateGeometry(entity, facts);
    updateTransforms(sample);
    for (const [key, value] of Object.entries(counters)) display(performance[key], value);
    display(performance.fps, history.fps);
    display(performance.frame, history.frameMs);
    drawHistory(canvas, history);
  });
  i18n.subscribe(() => {
    for (const { node, label } of captions) node.textContent = t(label);
    for (const { last } of Object.values(matrices)) last.fill(NaN);
  }, signal);
  const category = root.closest('[data-control-panel]');
  const syncVisibility = () => inspector.setOpen(root.open && !category?.hidden);
  root.addEventListener('toggle', syncVisibility, { signal });
  signal.addEventListener('abort', () => {
    inspector.setOpen(false);
    inspector.setSampleHandler();
  }, { once: true });
  syncVisibility();
  return syncVisibility;
}
