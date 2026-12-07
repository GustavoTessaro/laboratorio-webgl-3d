import { GraphicValidationError, validationMessage } from './i18n/validation.js';
import { i18n, t } from './i18n/index.js';
import * as THREE from 'three';
import { describeGeometry } from './graphics/geometries.js';
import { DEFAULT_LIGHTING, changeLighting, lightingCatalog } from './graphics/lighting-settings.js';
import { isCatalogModel, modelCatalog, validateModelBudget } from './graphics/model-settings.js';
import { MATERIAL_DEFAULTS, normalizeMaterialSettings, sameMaterialSettings } from './graphics/object-materials.js';
import { EMPTY_PARTICLES, changeParticles } from './graphics/particle-settings.js';
import { WORKSPACE_LIMIT, WORKSPACE_HEIGHT, BOUNDS_EPSILON } from './graphics/scene-assets.js';
import { materialHalfSize, shaderDisplacement } from './graphics/shader-settings.js';
import { normalizeTrajectory, trajectoryFits } from './graphics/trajectory-settings.js';
import { readExtendedEntity } from './graphics/extended-entity-settings.js';
import { MAX_ENTITIES } from './graphics/entity-capacity.js';
import { SCENE_FORMAT, SCENE_SCHEMA_VERSION } from './scene-export.js';

export const LOCAL_SCENE_BYTES = 1024 * 1024;
export const SHARED_SCENE_BYTES = 192 * 1024;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const axes = ['x', 'y', 'z'];
const trajectoryFields = ['enabled', 'type', 'duration', 'reverse', 'mode', 'plane', 'radius', 'radiusB',
  'height', 'turns', 'orient', 'points'];
const objectFields = ['id', 'name', 'type', 'color', 'materialMode', 'geometryParameters', 'materialSettings',
  'position', 'rotation', 'scale', 'animation', 'trajectory'];

function object(value, allowed, label, required = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some((key) => !allowed.includes(key)) ||
      required.some((key) => !Object.hasOwn(value, key))) {
    throw new Error(`Estrutura inválida em ${label}.`);
  }
  return value;
}

function vector(value) {
  object(value, axes, 'transformação ou ponto', axes);
  if (!axes.every((key) => Number.isFinite(value[key]))) throw new GraphicValidationError('validation.finiteCoordinates', 'Use somente coordenadas finitas.');
  return value;
}

function verifyBounds(entity, half, catalogModel) {
  const scaled = half.multiply(new THREE.Vector3(...axes.map((axis) => entity.scale[axis])));
  const rotation = new THREE.Euler(...axes.map((axis) => entity.rotation[axis]));
  const matrix = new THREE.Matrix4().makeRotationFromEuler(rotation).elements;
  const extents = new THREE.Vector3(...axes.map((_, index) =>
    Math.abs(matrix[index]) * scaled.x + Math.abs(matrix[index + 4]) * scaled.y +
    Math.abs(matrix[index + 8]) * scaled.z));
  const radius = scaled.length();
  const wave = shaderDisplacement(entity.materialSettings) > 0;
  const authored = entity.animation.enabled && (catalogModel || wave)
    ? new THREE.Vector3(radius, radius, radius) : extents;
  for (const axis of axes) {
    const minimum = axis === 'y' ? 0 : -WORKSPACE_LIMIT;
    const maximum = axis === 'y' ? WORKSPACE_HEIGHT : WORKSPACE_LIMIT;
    const center = entity.position[axis];
    if (center - authored[axis] < minimum - BOUNDS_EPSILON || center + authored[axis] > maximum + BOUNDS_EPSILON)
      throw new GraphicValidationError('validation.sceneBounds', 'A transformação ultrapassa os limites do cenário.');
  }
  if (!trajectoryFits(entity.trajectory, entity.position, extents,
    entity.animation.enabled || entity.trajectory?.orient ? radius : null))
    throw new GraphicValidationError('validation.pathBounds', 'A trajetória ultrapassa os limites do cenário.');
}

function validateEntity(input, schema) {
  const keys = schema === 1 ? objectFields : [...objectFields, 'modelAppearance', 'physics'];
  object(input, keys, 'objeto', objectFields);
  const { id, name, type, color, materialMode, animation, position, rotation, scale } = input;
  if (typeof id !== 'string' || !uuid.test(id) || typeof name !== 'string' || !name.trim() || name.length > 64 ||
      typeof type !== 'string' || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color) ||
      !['solid', 'wireframe'].includes(materialMode)) throw new Error('Objeto com identificação ou aparência inválida.');
  vector(position); vector(rotation); vector(scale);
  if (axes.some((axis) => scale[axis] < .2 || scale[axis] > 3)) throw new GraphicValidationError('validation.geometryRange', 'A escala deve ficar entre 0,2 e 3.', { min: 0.2, max: 3 });
  object(animation, ['enabled', 'axis', 'speed'], 'animação', ['enabled', 'axis', 'speed']);
  if (typeof animation.enabled !== 'boolean' || !axes.includes(animation.axis) ||
      !Number.isFinite(animation.speed) || animation.speed < 0 || animation.speed > 360)
    throw new Error('Animação inválida.');
  if (input.trajectory !== null) {
    object(input.trajectory, trajectoryFields, 'trajetória');
    if (input.trajectory.points != null) {
      if (!Array.isArray(input.trajectory.points) || input.trajectory.points.length > 8)
        throw new GraphicValidationError('validation.pathSettings', 'Pontos da trajetória inválidos.');
      input.trajectory.points.forEach(vector);
    }
  }
  const trajectory = normalizeTrajectory(input.trajectory);
  if (input.materialSettings !== null) object(input.materialSettings, Object.keys(MATERIAL_DEFAULTS), 'material');
  const material = normalizeMaterialSettings(input.materialSettings);
  const catalogModel = isCatalogModel(type);
  if (catalogModel && (input.geometryParameters !== null || materialMode !== 'solid' || !sameMaterialSettings(material, null)))
    throw new GraphicValidationError('validation.modelAppearance', 'Modelos de catálogo preservam a aparência original.');
  const spec = catalogModel ? null : describeGeometry(type, input.geometryParameters);
  const half = catalogModel ? new THREE.Vector3(...modelCatalog[type].halfSize) :
    materialHalfSize(spec.halfSize, material, new THREE.Vector3());
  const entity = {
    id: id.toLowerCase(), name, type, color: color.toLowerCase(), materialMode, position, rotation, scale, animation,
    trajectory, geometryParameters: spec?.overrides ?? null,
    materialSettings: sameMaterialSettings(material, null) ? null : material,
    ...readExtendedEntity({ ...input, trajectory, materialSettings: material }),
  };
  verifyBounds(entity, half.clone(), catalogModel);
  return entity;
}

export function parseSceneDocument(raw) {
  object(raw, ['format', 'schemaVersion', 'scene'], 'arquivo', ['format', 'schemaVersion', 'scene']);
  if (raw.format !== SCENE_FORMAT || ![1, SCENE_SCHEMA_VERSION].includes(raw.schemaVersion))
    throw new SceneFileError('files.incompatible');
  const { objects, lighting, particles } = object(raw.scene, ['objects', 'lighting', 'particles'], 'cena',
    ['objects', 'lighting', 'particles']);
  if (!Array.isArray(objects) || objects.length > MAX_ENTITIES) throw new GraphicValidationError('validation.objectLimit', `A cena aceita até ${MAX_ENTITIES} objetos.`, { limit: MAX_ENTITIES });
  if (!Array.isArray(particles) || particles.length > 4) throw new GraphicValidationError('validation.effectLimit', 'A cena aceita até quatro efeitos de partículas.', { limit: 4 });
  const entities = objects.map(item => validateEntity(item, raw.schemaVersion));
  if (new Set(entities.map(({ id }) => id)).size !== entities.length) throw new GraphicValidationError('validation.duplicateIds', 'Há objetos com IDs duplicados.');
  validateModelBudget(entities.filter(({ type }) => isCatalogModel(type)).map(({ type, modelAppearance }) => ({
    ...modelCatalog[type], pixels: modelCatalog[type].pixels + (modelAppearance?.material?.textureId ? 512 * 512 : 0),
  })));
  object(lighting, Object.keys(lightingCatalog), 'iluminação');
  let lights = DEFAULT_LIGHTING;
  for (const [group, patch] of Object.entries(lighting)) {
    object(patch, Object.keys(lightingCatalog[group]), group);
    lights = changeLighting(lights, group, patch);
  }
  let effects = EMPTY_PARTICLES;
  for (const effect of particles) {
    if (!effect || typeof effect !== 'object' || Array.isArray(effect) || typeof effect.id !== 'string' ||
        !uuid.test(effect.id)) throw new Error('ID de partículas inválido.');
    const { id, ...patch } = effect;
    const key = id.toLowerCase();
    if (Object.hasOwn(effects, key)) throw new GraphicValidationError('validation.duplicateIds', 'Há efeitos com IDs duplicados.');
    effects = changeParticles(effects, { operation: 'add', id: key, patch });
  }
  return { entities, lighting: lights, particles: effects };
}

class SceneFileError extends Error {
  constructor(key, values) {
    super(t(key, values));
    this.key = key;
    this.values = values;
  }
}

export function sceneFileMessage(error) {
  return error instanceof SceneFileError ? t(error.key, error.values)
    : error instanceof GraphicValidationError ? validationMessage(error) : t('files.invalidScene');
}

export async function readSceneFile(file) {
  if (!file || file.size > LOCAL_SCENE_BYTES) throw new SceneFileError('files.localLimit', { limit: LOCAL_SCENE_BYTES / 1048576 });
  let raw;
  try { raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())); }
  catch { throw new SceneFileError('files.corrupt'); }
  return { raw, snapshot: parseSceneDocument(raw) };
}

export function checkSharedSceneSize(document) {
  if (new TextEncoder().encode(JSON.stringify(document)).length > SHARED_SCENE_BYTES)
    throw new SceneFileError('files.sharedLimit', { limit: SHARED_SCENE_BYTES / 1024 });
}

export function sceneSummary({ entities, particles }) {
  const count = Object.keys(particles).length;
  return t('files.summary', {
    objects: t('files.objects', { count: entities.length, number: i18n.number(entities.length) }),
    effects: t('files.effects', { count, number: i18n.number(count) }),
  });
}
