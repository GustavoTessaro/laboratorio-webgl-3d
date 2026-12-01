import { Box3, Quaternion, Vector3 } from 'three';
import { shaderDisplacement } from './shader-settings.js';

export function createVisualBoundsReader() {
  const cache = new WeakMap();
  return function readVisualBounds(entity) {
    // Entity roots are direct children of the static scene. Imported child hierarchies are immutable.
    const { mesh } = entity;
    let entry = cache.get(mesh);
    if (!entry) {
      entry = { box: new Box3(), position: new Vector3(), rotation: new Quaternion(), scale: new Vector3(), revision: 0 };
      cache.set(mesh, entry);
    }
    const displacement = shaderDisplacement(entity.previewMaterialSettings ?? entity.materialSettings);
    if (!entry.revision || entry.geometry !== mesh.geometry || entry.displacement !== displacement ||
        !entry.position.equals(mesh.position) || !entry.rotation.equals(mesh.quaternion) || !entry.scale.equals(mesh.scale)) {
      entry.box.setFromObject(mesh);
      entry.position.copy(mesh.position);
      entry.rotation.copy(mesh.quaternion);
      entry.scale.copy(mesh.scale);
      entry.geometry = mesh.geometry;
      entry.displacement = displacement;
      entry.revision += 1;
    }
    return entry;
  };
}
