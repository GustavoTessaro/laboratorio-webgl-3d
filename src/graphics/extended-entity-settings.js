import { DEFAULT_PHYSICS, normalizePhysics } from './gravity.js';
import { isCatalogModel } from './model-settings.js';
import { MATERIAL_DEFAULTS, normalizeMaterialSettings, sameMaterialSettings } from './object-materials.js';
import { GraphicValidationError } from '../i18n/validation.js';

export const originalModelAppearance = Object.freeze({ tint: '#ffffff', opacity: 1, transparent: false, wireframe: false });

export function samePhysics(a, b) {
  return Object.keys(DEFAULT_PHYSICS).every(key => (a?.[key] ?? DEFAULT_PHYSICS[key]) === (b?.[key] ?? DEFAULT_PHYSICS[key]));
}

export function sameModelAppearance(a, b) {
  if (!a || !b) return (a ?? null) === (b ?? null);
  return Object.keys(originalModelAppearance).every(key => a[key] === b[key]) &&
    sameMaterialSettings(a.material, b.material) && a.material?.kind === b.material?.kind;
}

export function normalizeModelAppearance(input) {
  if (input == null) return null;
  const invalid = () => new GraphicValidationError('modelAppearance.incompatible', 'Invalid model appearance.');
  if (typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => key !== 'material' && !Object.hasOwn(originalModelAppearance, key))) throw invalid();
  const { tint, opacity, transparent, wireframe, material } = { ...originalModelAppearance, ...input };
  if (typeof tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(tint) ||
      !Number.isFinite(opacity) || opacity < 0 || opacity > 1 ||
      typeof transparent !== 'boolean' || typeof wireframe !== 'boolean') throw invalid();
  let advanced;
  if (material != null) {
    if (typeof material !== 'object' || Array.isArray(material)) throw invalid();
    const kind = Object.hasOwn(material, 'kind') ? material.kind : MATERIAL_DEFAULTS.kind;
    if (material.shader?.id === 'wave')
      throw new GraphicValidationError('modelAppearance.waveBlocked', 'Vertex displacement is unsupported on models.');
    if (kind === 'shader' ? material.textureId != null : material.shader != null) throw invalid();
    const normalized = normalizeMaterialSettings({ ...material, kind: kind === 'original' ? 'standard' : kind });
    if (kind !== 'original' || normalized.textureId) {
      const keys = [
        ...(kind === 'original' ? [] : ['side']),
        ...(kind === 'phong' ? ['shininess', 'specular'] : []),
        ...(kind === 'standard' ? ['roughness', 'metalness'] : []),
        ...(['phong', 'standard'].includes(kind) ? ['emissive', 'emissiveIntensity'] : []),
        ...(normalized.textureId ? ['textureId', 'repeatU', 'repeatV', 'offsetU', 'offsetV', 'textureRotation'] : []),
        ...(kind === 'shader' ? ['shader'] : []),
      ];
      advanced = Object.freeze({ ...MATERIAL_DEFAULTS, kind,
        ...Object.fromEntries(keys.map(key => [key, normalized[key]])),
      });
    }
  }
  const value = { tint: tint.toLowerCase(), opacity, transparent, wireframe };
  if (advanced) return Object.freeze({ ...value, material: advanced });
  return Object.keys(value).every(key => value[key] === originalModelAppearance[key]) ? null : Object.freeze(value);
}

export function readExtendedEntity(entity) {
  if (entity.modelAppearance != null && !isCatalogModel(entity.type)) {
    throw new GraphicValidationError('modelAppearance.incompatible', 'Only catalog models support shared appearance.');
  }
  const physics = normalizePhysics(entity.physics);
  if (physics.enabled && entity.trajectory?.enabled) {
    throw new GraphicValidationError('physics.trajectory', 'Gravity and trajectory are mutually exclusive.');
  }
  if (physics.enabled && entity.materialSettings?.kind === 'shader' && entity.materialSettings.shader?.id === 'wave') {
    throw new GraphicValidationError('physics.wave', 'Gravity is incompatible with Vertex Wave.');
  }
  return { modelAppearance: normalizeModelAppearance(entity.modelAppearance), physics: physics === DEFAULT_PHYSICS ? null : physics };
}
