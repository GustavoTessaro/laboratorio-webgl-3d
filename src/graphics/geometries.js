import { GraphicValidationError } from '../i18n/validation.js';
import * as THREE from 'three';
import catalog from '../../backend/Laboratorio.Collaboration/Contracts/GeometryCatalog.json' with { type: 'json' };
import { createModelingGeometry, describeModelingGeometry } from './modeling-geometries.js';

export const GEOMETRY_BUDGET = { vertices: 8192, triangles: 8192 };
export { catalog as geometries };

const factories = {
  box: [THREE.BoxGeometry, 'BoxGeometry', 'width', 'height', 'depth', 'widthSegments', 'heightSegments', 'depthSegments'],
  sphere: [THREE.SphereGeometry, 'SphereGeometry', 'radius', 'widthSegments', 'heightSegments'],
  pyramid: [THREE.ConeGeometry, 'ConeGeometry', 'radius', 'height', 4],
  torus: [THREE.TorusGeometry, 'TorusGeometry', 'radius', 'tube', 'radialSegments', 'tubularSegments'],
  cylinder: [THREE.CylinderGeometry, 'CylinderGeometry', 'radiusTop', 'radiusBottom', 'height', 'radialSegments', 'heightSegments'],
  cone: [THREE.ConeGeometry, 'ConeGeometry', 'radius', 'height', 'radialSegments', 'heightSegments'],
  plane: [THREE.PlaneGeometry, 'PlaneGeometry', 'width', 'height', 'widthSegments', 'heightSegments'],
  capsule: [THREE.CapsuleGeometry, 'CapsuleGeometry', 'radius', 'length', 'capSegments', 'radialSegments', 'heightSegments'],
  tetrahedron: [THREE.TetrahedronGeometry, 'TetrahedronGeometry', 'radius', 'detail'],
  octahedron: [THREE.OctahedronGeometry, 'OctahedronGeometry', 'radius', 'detail'],
  dodecahedron: [THREE.DodecahedronGeometry, 'DodecahedronGeometry', 'radius', 'detail'],
  icosahedron: [THREE.IcosahedronGeometry, 'IcosahedronGeometry', 'radius', 'detail'],
  torusKnot: [THREE.TorusKnotGeometry, 'TorusKnotGeometry', 'radius', 'tube', 'tubularSegments', 'radialSegments', 'p', 'q'],
};

export function geometryConstructor({ type, parameters }) {
  const [Geometry, name, ...fields] = factories[type];
  return { Geometry, name, args: fields.map((key) => typeof key === 'number' ? key : parameters[key]) };
}

export function describeGeometry(type, overrides = null) {
  if (!Object.hasOwn(catalog, type)) throw new GraphicValidationError('validation.geometryInput', `Forma geométrica desconhecida: ${type}`);
  const { parameters: fields, modeling } = catalog[type];
  if (overrides !== null && (typeof overrides !== 'object' || Array.isArray(overrides))) {
    throw new GraphicValidationError('validation.geometryInput', 'Os parâmetros da geometria devem ser um objeto.');
  }
  for (const key of modeling ? [] : Object.keys(overrides ?? {})) {
    if (!Object.hasOwn(fields, key)) throw new GraphicValidationError('validation.geometryInput', `Parâmetro incompatível com a forma: ${key}`);
  }

  const parameters = {};
  const custom = {};
  for (const [key, [defaultValue, min, max, step]] of Object.entries(fields)) {
    const value = overrides && Object.hasOwn(overrides, key) ? overrides[key] : defaultValue;
    if (!Number.isFinite(value) || value < min || value > max || (step === 1 && !Number.isInteger(value))) {
      throw new GraphicValidationError('validation.geometryRange', `Valor inválido para ${key}. Use valores entre ${min} e ${max}.`, { min, max });
    }
    parameters[key] = value;
    if (value !== defaultValue) custom[key] = value;
  }
  const model = modeling && describeModelingGeometry(type, modeling, parameters, overrides, GEOMETRY_BUDGET);
  if (model) Object.assign(custom, model.pointOverrides);
  return {
    type, parameters, overrides: Object.keys(custom).length ? custom : null,
    halfSize: model?.halfSize ?? geometryHalfSize(type, parameters), model,
  };
}

function geometryHalfSize(type, p) {
  const radial = (radius, halfHeight = radius) => new THREE.Vector3(radius, halfHeight, radius);
  switch (type) {
    case 'box': return new THREE.Vector3(p.width / 2, p.height / 2, p.depth / 2);
    case 'plane': return new THREE.Vector3(p.width / 2, p.height / 2, 0);
    case 'pyramid':
    case 'cone': return radial(p.radius, p.height / 2);
    case 'cylinder': return radial(Math.max(p.radiusTop, p.radiusBottom), p.height / 2);
    case 'capsule': return radial(p.radius, p.length / 2 + p.radius);
    case 'torus': return new THREE.Vector3(p.radius + p.tube, p.radius + p.tube, p.tube);
    case 'torusKnot': return new THREE.Vector3(1.5 * p.radius + p.tube, 1.5 * p.radius + p.tube, p.radius / 2 + p.tube);
    default: return radial(p.radius);
  }
}

export function createGeometry(spec) {
  let geometry;
  if (spec.model) geometry = createModelingGeometry(spec);
  else {
    const { Geometry, args } = geometryConstructor(spec);
    geometry = new Geometry(...args);
  }
  const vertices = geometry.getAttribute('position').count;
  const triangles = (geometry.index?.count ?? vertices) / 3;
  if (vertices > GEOMETRY_BUDGET.vertices || triangles > GEOMETRY_BUDGET.triangles) {
    geometry.dispose();
    throw new GraphicValidationError('validation.meshBudget', 'A geometria ultrapassa o limite de vértices ou triângulos.');
  }
  return geometry;
}

export function sameGeometryParameters(first, second) {
  const keys = Object.keys(first ?? {});
  return keys.length === Object.keys(second ?? {}).length &&
    keys.every((key) => first[key] === second?.[key]);
}
