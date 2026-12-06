export function createEducationContext(scene, {
  readRoomContext = () => ({}), getConfirmedEntity = () => undefined, getColorDraft = () => undefined,
} = {}) {
  return (id, scope) => {
    if (id === 'camera') return { camera: scene.getCameraState() };
    if (id === 'lighting' || id === 'particles' || id === 'scene') return readRoomContext(id, scope);
    const entity = scene.getSelectedEntity();
    if (id === 'models') return { entity, ...readRoomContext(id, scope) };
    const confirmed = getConfirmedEntity(entity?.id);
    if (id === 'transforms') return {
      entity, confirmed, base: entity ? scene.serializeEntity(entity.id) : null, space: scene.getTransformSpace(),
    };
    if (['materials', 'textures', 'shaders'].includes(id)) return { entity, confirmed, colorDraft: getColorDraft(entity) };
    return { entity, confirmed };
  };
}
