import { describeGeometry, geometries } from './graphics/geometries.js';
import { lightingCatalog, DEFAULT_LIGHTING } from './graphics/lighting-settings.js';
import { encodeModelingPoints } from './graphics/modeling-geometries.js';
import { isCatalogModel, PRIVATE_MODEL } from './graphics/model-settings.js';
import { MATERIAL_DEFAULTS, textureCatalog } from './graphics/object-materials.js';
import { particleRules } from './graphics/particle-settings.js';
import { shaderCatalog } from './graphics/shader-settings.js';
import { GraphicValidationError } from './i18n/validation.js';

export const SCENE_FORMAT = 'laboratorio-webgl-3d-scene';
export const SCENE_SCHEMA_VERSION = 1;
const axes = ['x', 'y', 'z'];
const trajectoryKeys = ['enabled', 'type', 'duration', 'reverse', 'mode', 'plane', 'radius', 'radiusB',
  'height', 'turns', 'orient'];
const materialKeys = Object.keys(MATERIAL_DEFAULTS).filter((key) => key !== 'shader');

function fields(source, keys) {
  const result = {};
  for (const key of keys) {
    if (!source || !Object.hasOwn(source, key)) continue;
    const value = source[key];
    if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value))
      result[key] = value;
  }
  return result;
}

function geometry(entity) {
  if (isCatalogModel(entity.type)) return null;
  const catalog = geometries[entity.type];
  if (!Object.hasOwn(geometries, entity.type)) throw new Error('A cena contém uma geometria desconhecida.');
  const keys = Object.keys(catalog.parameters);
  if (catalog.modeling) {
    keys.push('pointCount');
    for (let index = 0; index < catalog.modeling.maxPoints; index++) keys.push(`x${index}`, `y${index}`);
  }
  const spec = describeGeometry(entity.type, fields(entity.geometryParameters, keys));
  return spec.model ? { ...spec.parameters, ...encodeModelingPoints(spec.model.points) } : spec.parameters;
}

function material(input) {
  const result = { ...fields(MATERIAL_DEFAULTS, materialKeys), ...fields(input, materialKeys) };
  if (!Object.hasOwn(textureCatalog, result.textureId)) result.textureId = null;
  const shader = input?.shader;
  result.shader = shader && Object.hasOwn(shaderCatalog, shader.id)
    ? { id: shader.id, parameters: fields(shader.parameters, Object.keys(shaderCatalog[shader.id].fields)) }
    : null;
  return result;
}

export function createSceneExport({ entities, lighting, particles, localPublicAppearance = false, localPhysics = false }) {
  if (localPhysics) {
    throw new GraphicValidationError('physics.exportBlocked', 'Schema 1 does not store gravity.');
  }
  if (localPublicAppearance) {
    throw new GraphicValidationError('modelAppearance.exportBlocked', 'Restaure a aparência original antes de exportar.');
  }
  return {
    format: SCENE_FORMAT,
    schemaVersion: SCENE_SCHEMA_VERSION,
    scene: {
      objects: entities.filter((entity) => !entity.privateModel && entity.type !== PRIVATE_MODEL).map((entity) => ({
        ...fields(entity, ['id', 'name', 'type', 'color', 'materialMode']),
        geometryParameters: geometry(entity),
        materialSettings: material(entity.materialSettings),
        position: fields(entity.position, axes),
        rotation: fields(entity.rotation, axes),
        scale: fields(entity.scale, axes),
        animation: fields(entity.animation, ['enabled', 'axis', 'speed']),
        trajectory: entity.trajectory ? {
          ...fields(entity.trajectory, trajectoryKeys),
          points: entity.trajectory.points?.map((point) => fields(point, axes)) ?? null,
        } : null,
      })),
      lighting: Object.fromEntries(Object.entries(lightingCatalog).map(([group, rules]) => [
        group, { ...DEFAULT_LIGHTING[group], ...fields(lighting?.[group], Object.keys(rules)) },
      ])),
      particles: Object.keys(particles).sort().map((id) => {
        const effect = particles[id];
        return { id, ...fields(effect, ['type', ...Object.keys(particleRules(effect.type))]) };
      }),
    },
  };
}

export function normalizeSceneFilename(name) {
  let stem = String(name ?? '').normalize('NFKD').replace(/\p{Mark}/gu, '').trim()
    .replace(/(?:\.json)+$/iu, '').replace(/[^\p{Letter}\p{Number}_-]+/gu, '-').slice(0, 80)
    .replace(/^-+|-+$/g, '');
  if (!stem) stem = 'laboratorio-webgl-3d';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)) stem = 'cena-' + stem;
  return stem + '.json';
}

export function downloadSceneExport(data, filename) {
  const file = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = normalizeSceneFilename(filename);
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    // Let the browser start reading before revoking the URL.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
