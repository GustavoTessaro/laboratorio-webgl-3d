import { MATERIAL_DEFAULTS, SOLID_MATERIAL } from '../graphics/object-materials.js';
import { PRIVATE_MODEL } from '../graphics/model-settings.js';

export const materialSides = { front: 'FrontSide', back: 'BackSide', double: 'DoubleSide' };

export function readMaterial(entity) {
  const available = Boolean(entity && !entity.model && !entity.privateModel && entity.type !== PRIVATE_MODEL);
  const preview = available ? entity.previewMaterialSettings : null;
  const settings = { ...MATERIAL_DEFAULTS, ...(available ? preview ?? entity.materialSettings : null) };
  const color = available && /^#[0-9a-f]{6}$/i.test(entity.color) ? entity.color : SOLID_MATERIAL.color;
  return {
    settings, color, wireframe: available && entity.materialMode === 'wireframe',
    source: preview ? 'Prévia do material · valores em edição' : available ? 'Material aplicado ao objeto' : 'Exemplo de referência',
  };
}
