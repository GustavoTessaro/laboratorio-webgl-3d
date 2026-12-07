import { MATERIAL_DEFAULTS, SOLID_MATERIAL, TEXTURE_TRANSFORM, sameMaterialSettings } from '../graphics/object-materials.js';
import { PRIVATE_MODEL } from '../graphics/model-settings.js';

export const materialSides = { front: 'FrontSide', back: 'BackSide', double: 'DoubleSide' };

const textureFields = ['kind', 'textureId', ...Object.keys(TEXTURE_TRANSFORM)];
const sameTexture = (first, second) => textureFields.every((key) =>
  (first?.[key] ?? MATERIAL_DEFAULTS[key]) === (second?.[key] ?? MATERIAL_DEFAULTS[key]));

export function readMaterial(entity, { colorDraft, confirmed } = {}, textureOnly = false) {
  const model = entity?.modelAppearance?.settings;
  if (model?.material) return {
    settings: { ...model.material, kind: model.material.kind === 'original' ? 'standard' : model.material.kind,
      opacity: model.opacity, transparent: model.transparent },
    color: model.tint, wireframe: model.wireframe, source: 'modelAppearance.customized',
  };
  const available = Boolean(entity && !entity.model && !entity.privateModel && entity.type !== PRIVATE_MODEL);
  const preview = available ? entity.previewMaterialSettings : null;
  const settings = { ...MATERIAL_DEFAULTS, ...(available ? preview ?? entity.materialSettings : null) };
  const inputColor = colorDraft ?? entity?.color;
  const color = available && /^#[0-9a-f]{6}$/i.test(inputColor) ? inputColor : SOLID_MATERIAL.color;
  const same = textureOnly ? sameTexture : sameMaterialSettings;
  let source = 'appearance.lesson.reference';
  if (available) {
    const drafting = (!textureOnly && colorDraft !== undefined) || (preview && !same(preview, entity.materialSettings));
    const changed = !confirmed || !same(settings, confirmed.materialSettings) ||
      (!textureOnly && (color !== confirmed.color || entity.materialMode !== confirmed.materialMode));
    source = drafting ? 'appearance.lesson.preview' : confirmed === undefined ? 'appearance.lesson.applied'
      : changed ? 'education.geometry.pending' : 'appearance.lesson.confirmed';
  }
  return {
    settings, color, wireframe: available && entity.materialMode === 'wireframe',
    source,
  };
}
