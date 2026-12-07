import { Color } from 'three';
import { GraphicValidationError } from '../i18n/validation.js';

export const originalModelAppearance = Object.freeze({ tint: '#ffffff', opacity: 1, transparent: false, wireframe: false });

export function createModelAppearance(root) {
  const slots = [];
  root.traverse(mesh => {
    if (mesh.isMesh) slots.push({ mesh, original: mesh.material });
  });
  let owned = new Map();
  let settings = null;
  const materialList = original => Array.isArray(original) ? Array.from(original) : [original];
  const mixed = new Set(slots.flatMap(({ original }) => materialList(original))).size > 1;
  const supported = material => material?.isMaterial && material.color?.isColor &&
    Number.isFinite(material.opacity) && typeof material.transparent === 'boolean' && typeof material.wireframe === 'boolean';

  function compatible() {
    return slots.length > 0 && slots.every(({ original }) => {
      const materials = materialList(original);
      return materials.length > 0 && materials.every(supported);
    });
  }

  function release(copies) {
    for (const material of copies.values()) material.dispose();
  }

  function restore() {
    for (const { mesh, original } of slots) mesh.material = original;
    const previous = owned;
    owned = new Map();
    settings = null;
    release(previous);
  }

  function apply(value) {
    if (!value) { restore(); return; }
    const { tint, opacity, transparent, wireframe } = value;
    if (typeof tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(tint) ||
        !Number.isFinite(opacity) || opacity < 0 || opacity > 1 ||
        typeof transparent !== 'boolean' || typeof wireframe !== 'boolean' || !compatible()) {
      throw new GraphicValidationError('modelAppearance.incompatible', 'A configuração não é compatível com todos os materiais do modelo.');
    }
    if (tint.toLowerCase() === originalModelAppearance.tint && opacity === 1 && !transparent && !wireframe) {
      restore();
      return;
    }
    const color = new Color(tint);
    function configure(copies) {
      for (const [original, material] of copies) {
        material.color.copy(original.color).multiply(color);
        material.opacity = original.opacity * opacity;
        const blend = original.transparent || transparent || opacity < 1;
        const lines = original.wireframe || wireframe;
        if (material.transparent !== blend || material.wireframe !== lines) material.needsUpdate = true;
        material.transparent = blend;
        material.depthWrite = (transparent || opacity < 1) ? false : original.depthWrite;
        material.wireframe = lines;
      }
    }
    if (!owned.size) {
      const staged = new Map();
      const copy = original => {
        if (!staged.has(original)) staged.set(original, original.clone());
        return staged.get(original);
      };
      let replacements;
      try {
        replacements = slots.map(({ original }) => Array.isArray(original) ? original.map(copy) : copy(original));
        if (![...staged.values()].every(supported)) {
          throw new GraphicValidationError('modelAppearance.incompatible', 'A cópia do material é incompatível.');
        }
        configure(staged);
      } catch (error) {
        release(staged);
        throw error;
      }
      slots.forEach(({ mesh }, index) => { mesh.material = replacements[index]; });
      owned = staged;
    } else configure(owned);
    settings = Object.freeze({ tint, opacity, transparent, wireframe });
  }

  return {
    get settings() { return settings; },
    mixed,
    compatible, apply, restore,
  };
}
