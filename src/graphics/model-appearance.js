import { Color, DoubleSide, BackSide, FrontSide, MathUtils } from 'three';
import { GraphicValidationError } from '../i18n/validation.js';
import { createConventionalMaterial, normalizeMaterialSettings, TEXTURE_TRANSFORM } from './object-materials.js';
import { advanceShaderTime, createPresetMaterial, updatePresetUniforms } from './shader-materials.js';
import { modelLimits } from './model-settings.js';

export const originalModelAppearance = Object.freeze({ tint: '#ffffff', opacity: 1, transparent: false, wireframe: false });
const materialList = original => Array.isArray(original) ? Array.from(original) : [original];
const supported = material => material?.isMaterial && material.color?.isColor &&
  Number.isFinite(material.opacity) && typeof material.transparent === 'boolean' && typeof material.wireframe === 'boolean';
const error = key => new GraphicValidationError(key, key);
const supportedMaps = ['map', 'alphaMap', 'aoMap', 'lightMap', 'emissiveMap', 'normalMap',
  'bumpMap', 'roughnessMap', 'metalnessMap', 'specularMap'];
const mapParameters = {
  aoMap: ['aoMapIntensity'], lightMap: ['lightMapIntensity'],
  normalMap: ['normalScale', 'normalMapType'], bumpMap: ['bumpScale'],
};

function hasAttribute(mesh, name, size) {
  const attribute = mesh.geometry.getAttribute(name);
  return attribute?.itemSize >= size && attribute.count === mesh.geometry.getAttribute('position')?.count;
}

export function createModelAppearance(root, { pool, compile, checkPixels } = {}) {
  const slots = [];
  root.traverse(mesh => {
    if (mesh.isMesh) slots.push({ mesh, original: mesh.material, shadows: [mesh.castShadow, mesh.receiveShadow] });
  });
  const originals = new Set(slots.flatMap(({ original }) => materialList(original)));
  const mixed = originals.size > 1;
  const valid = slots.length > 0 && slots.every(({ original }) =>
    materialList(original).length > 0 && materialList(original).every(supported));
  let owned = new Map();
  let settings = null;
  let map = null;
  let releaseMap;
  let cancelLoad;
  let advancedSignature = '';
  let mapPixels = 0;
  const hasUV = slots.length > 0 && slots.every(({ mesh }) => hasAttribute(mesh, 'uv', 2));
  const hasNormals = slots.length > 0 && slots.every(({ mesh }) => hasAttribute(mesh, 'normal', 3));

  function release(copies) {
    for (const material of copies.values()) material.dispose();
  }

  function restore() {
    cancelLoad?.();
    for (const { mesh, original, shadows } of slots) {
      mesh.material = original;
      [mesh.castShadow, mesh.receiveShadow] = shadows;
    }
    release(owned);
    owned = new Map();
    releaseMap?.();
    releaseMap = undefined;
    map = null;
    mapPixels = 0;
    settings = null;
    advancedSignature = '';
  }

  function configure(copies, value, advanced, texture) {
    const color = new Color(value.tint);
    for (const [original, material] of copies) {
      const shader = advanced?.kind === 'shader';
      const replaced = Boolean(advanced);
      material.color.copy(replaced ? color : original.color);
      if (!replaced) material.color.multiply(color);
      material.opacity = (replaced ? 1 : original.opacity) * value.opacity;
      const forcedBlend = value.transparent || value.opacity < 1 || advanced?.shader?.id === 'hologram';
      const blend = original.transparent || forcedBlend;
      const lines = (!replaced && original.wireframe) || value.wireframe;
      if (material.transparent !== blend || material.wireframe !== lines) material.needsUpdate = true;
      material.transparent = Boolean(blend);
      material.depthWrite = !forcedBlend && original.depthWrite;
      material.wireframe = lines;
      if (shader) updatePresetUniforms(material, { ...advanced, opacity: material.opacity });
      if (texture) material.map = texture;
    }
  }

  function install(value, advanced, texture, cleanup) {
    const signature = advanced?.kind === 'shader'
      ? JSON.stringify([advanced.shader.id, advanced.side, value.transparent || value.opacity < 1])
      : JSON.stringify(advanced, (key, item) => Object.hasOwn(TEXTURE_TRANSFORM, key) ? undefined : item);
    const replacement = advanced?.kind === 'original' ? null : advanced;
    if (owned.size && signature === advancedSignature && texture === map) {
      configure(owned, value, replacement, texture);
    } else {
      const staged = new Map();
      const shader = advanced?.kind === 'shader';
      try {
        for (const original of originals) {
          const material = shader ? createPresetMaterial(advanced.shader.id) :
            advanced && advanced.kind !== 'original' ? createConventionalMaterial(advanced) : original.clone();
          staged.set(original, material);
          if (!supported(material)) throw error('modelAppearance.incompatible');
          if (shader) {
            material.side = { front: FrontSide, back: BackSide, double: DoubleSide }[advanced.side];
          } else if (advanced && advanced.kind !== 'original') {
            for (const key of supportedMaps) {
              const source = original[key];
              if (source && key in material && slots.every(({ mesh, original: sourceMaterial }) =>
                !materialList(sourceMaterial).includes(original) ||
                hasAttribute(mesh, source.channel ? `uv${source.channel}` : 'uv', 2))) {
                material[key] = source;
                for (const property of mapParameters[key] ?? []) {
                  if (material[property]?.isVector2) material[property].copy(original[property]);
                  else material[property] = original[property];
                }
              }
            }
            if (material.alphaMap || material.map) material.alphaTest = original.alphaTest;
          }
        }
        configure(staged, value, replacement, texture);
        const replacements = slots.map(({ mesh, original }) => ({
          mesh, material: Array.isArray(original) ? original.map(item => staged.get(item)) : staged.get(original),
        }));
        if (shader) {
          if (!compile) throw error('modelAppearance.shaderFailed');
          compile(replacements, advanced.shader.id);
        }
        for (const [index, { mesh, material }] of replacements.entries()) {
          mesh.material = material;
          mesh.castShadow = !shader && slots[index].shadows[0];
          mesh.receiveShadow = !shader && slots[index].shadows[1];
        }
      } catch (failure) {
        release(staged);
        throw failure;
      }
      release(owned);
      owned = staged;
      if (texture !== map) {
        releaseMap?.();
        releaseMap = cleanup;
        map = texture;
      }
      advancedSignature = signature;
    }
    settings = Object.freeze({ tint: value.tint, opacity: value.opacity, transparent: value.transparent,
      wireframe: value.wireframe, ...(value.material ? { material: advanced } : {}) });
  }

  function apply(value, inheritedMap, beforeTextureCommit) {
    cancelLoad?.();
    if (!value) { restore(); return; }
    const { tint, opacity, transparent, wireframe, material } = value;
    if (typeof tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(tint) ||
        !Number.isFinite(opacity) || opacity < 0 || opacity > 1 ||
        typeof transparent !== 'boolean' || typeof wireframe !== 'boolean' || !valid) {
      throw error('modelAppearance.incompatible');
    }
    const normalized = material && normalizeMaterialSettings({
      ...material, kind: material.kind === 'original' ? 'standard' : material.kind,
    });
    const advanced = normalized ? Object.freeze({ ...normalized,
      kind: material.kind, shader: normalized.kind === 'shader' ? normalized.shader : null }) : null;
    const shader = advanced?.shader?.id;
    if (shader === 'wave') throw error('modelAppearance.waveBlocked');
    if ((advanced?.textureId || ['gradient', 'checker', 'lava'].includes(shader)) && !hasUV)
      throw error('modelAppearance.uvRequired');
    if (['hologram', 'fresnel'].includes(shader) && !hasNormals)
      throw error('modelAppearance.normalRequired');
    if (shader && advanced.textureId) throw error('modelAppearance.incompatible');
    if ((!advanced || (advanced.kind === 'original' && !advanced.textureId)) &&
        tint.toLowerCase() === originalModelAppearance.tint && opacity === 1 && !transparent && !wireframe) {
      restore();
      return;
    }
    if (!advanced?.textureId) { install(value, advanced, null); return; }
    function use(texture, cleanup) {
      try {
        const textures = new Set([texture]);
        for (const original of originals) {
          for (const item of Object.values(original)) if (item?.isTexture) textures.add(item);
        }
        let pixels = 0;
        for (const item of textures) pixels += item.image.width * item.image.height;
        const { width, height } = texture.image;
        if (width > modelLimits.textureSide || height > modelLimits.textureSide ||
            textures.size > modelLimits.textures || pixels > modelLimits.pixels) throw error('validation.modelBudget');
        checkPixels?.(width * height);
        install(value, advanced, texture, cleanup);
        texture.repeat.set(advanced.repeatU, advanced.repeatV);
        texture.offset.set(advanced.offsetU, advanced.offsetV);
        texture.center.set(0.5, 0.5);
        texture.rotation = MathUtils.degToRad(advanced.textureRotation);
        if (texture.flipY) {
          texture.flipY = false;
          texture.needsUpdate = true;
        }
        mapPixels = width * height;
      } catch (failure) { cleanup?.(); throw failure; }
    }
    if (map && settings?.material?.textureId === advanced.textureId) {
      use(map);
      return;
    }
    if (inheritedMap) {
      const texture = inheritedMap.clone();
      use(texture, () => texture.dispose());
      return;
    }
    if (!pool) throw error('modelAppearance.textureFailed');
    return new Promise((resolve, reject) => {
      const cleanup = pool.acquire(advanced.textureId, texture => {
        cancelLoad = undefined;
        if (!texture) { cleanup(); reject(error('modelAppearance.textureFailed')); return; }
        try {
          if (beforeTextureCommit && !beforeTextureCommit()) {
            cleanup();
            resolve(false);
            return;
          }
          use(texture, cleanup);
          resolve(true);
        }
        catch (failure) { reject(failure); }
      });
      cancelLoad = () => { cancelLoad = undefined; cleanup(); resolve(false); };
    });
  }

  return {
    get settings() { return settings; },
    get pending() { return Boolean(cancelLoad); },
    get materialCount() { return owned.size || originals.size; },
    get texture() { return map; },
    get pixels() { return map ? mapPixels : 0; },
    get firstShader() { return hasUV ? 'gradient' : hasNormals ? 'fresnel' : null; },
    cancelPending() { cancelLoad?.(); },
    mixed,
    compatible: () => valid, apply, restore,
    updateTime(delta) { if (settings?.material?.shader) for (const item of owned.values()) advanceShaderTime(item, delta); },
  };
}
