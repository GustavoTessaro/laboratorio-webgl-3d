import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import { shaderDisplacement } from './shader-settings.js';

export function readLocalBounds(entity) {
  if (entity.model?.facts?.box) return entity.model.facts.box;
  const geometry = entity.mesh.geometry;
  if (geometry) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    return geometry.boundingBox;
  }
  // Imported assets normally supply a normalized box. Cache a fallback for in-memory assets.
  const root = entity.mesh;
  let box = rootLocalBounds.get(root);
  if (!box) {
    box = new Box3();
    const part = new Box3();
    root.updateWorldMatrix(true, true);
    const inverse = new Matrix4().copy(root.matrixWorld).invert();
    const matrix = new Matrix4();
    root.traverse(node => {
      if (!node.isMesh) return;
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      matrix.multiplyMatrices(inverse, node.matrixWorld);
      box.union(part.copy(node.geometry.boundingBox).applyMatrix4(matrix));
    });
    rootLocalBounds.set(root, box);
  }
  return box;
}

const rootLocalBounds = new WeakMap();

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
    const physical = Boolean(entity.physics?.enabled);
    if (!entry.revision || entry.geometry !== mesh.geometry || entry.displacement !== displacement || entry.physical !== physical ||
        !entry.position.equals(mesh.position) || !entry.rotation.equals(mesh.quaternion) || !entry.scale.equals(mesh.scale)) {
      if (physical) {
        mesh.updateWorldMatrix(true, false);
        entry.box.copy(readLocalBounds(entity)).applyMatrix4(mesh.matrixWorld);
      } else entry.box.setFromObject(mesh);
      entry.position.copy(mesh.position);
      entry.rotation.copy(mesh.quaternion);
      entry.scale.copy(mesh.scale);
      entry.geometry = mesh.geometry;
      entry.physical = physical;
      entry.displacement = displacement;
      entry.revision += 1;
    }
    return entry;
  };
}
