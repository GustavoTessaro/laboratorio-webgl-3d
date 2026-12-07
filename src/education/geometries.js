import { describeGeometry, geometries, geometryConstructor, sameGeometryParameters } from '../graphics/geometries.js';
import { t } from '../i18n/index.js';
import { decimal, importThree, official } from './example-values.js';

const reference = describeGeometry('box');

function parameterUnit(key) {
  if (key.endsWith('Angle')) return 'education.geometry.angle';
  if (key.endsWith('Segments')) return 'education.geometry.subdivisions';
  if (key === 'rounded' || key === 'bevelEnabled') return 'education.geometry.option';
  if (['detail', 'p', 'q'].includes(key)) return 'education.geometry.count';
  return 'education.spatial.units';
}

function pointArray(name, points) {
  const lines = [];
  for (let index = 0; index < points.length; index += 4) {
    lines.push(`  ${points.slice(index, index + 4).map((point) => `[${point.map(decimal).join(', ')}]`).join(', ')},`);
  }
  return [`const ${name} = [`, ...lines, '];'];
}

export function geometryExample(spec) {
  const { type, parameters: p, model } = spec;
  const lines = [importThree, ''];
  if (type === 'lathe') {
    lines.push(...pointArray('perfil', model.points),
      `const pontos = perfil.map(([raio, altura]) => new THREE.Vector2(raio, altura - ${decimal(model.center[1])}));`,
      'const geometria = new THREE.LatheGeometry(',
      `  pontos, ${p.radialSegments},`,
      `  THREE.MathUtils.degToRad(${p.startAngle}), THREE.MathUtils.degToRad(${p.sweepAngle}),`,
      ');');
  } else if (type === 'extrude') {
    const [x, y, z] = model.center.map(decimal);
    lines.push(...pointArray('pontos', model.points));
    if (p.rounded) {
      lines.push(`// ${t('education.geometry.roundedComment')}`,
        ...pointArray('contorno', model.outline));
    } else lines.push('const contorno = pontos;');
    lines.push('const forma = new THREE.Shape();',
      'contorno.forEach(([x, y], i) => {',
      `  if (i === 0) forma.moveTo(x - (${x}), y - (${y}));`,
      `  else forma.lineTo(x - (${x}), y - (${y}));`,
      '});',
      'forma.closePath();',
      'const geometria = new THREE.ExtrudeGeometry(forma, {',
      `  depth: ${p.depth}, steps: ${p.depthSegments}, curveSegments: ${p.curveSegments},`,
      `  bevelEnabled: ${Boolean(p.bevelEnabled)}, bevelThickness: ${p.bevelThickness},`,
      `  bevelSize: ${p.bevelSize}, bevelSegments: ${p.bevelSegments},`,
      `}).translate(0, 0, ${-z});`);
  } else {
    const { name, args } = geometryConstructor(spec);
    if (type === 'pyramid') lines.push(`// ${t('education.geometry.pyramidComment')}`);
    lines.push(`const geometria = new THREE.${name}(${args.join(', ')});`);
  }
  lines.push('', 'const malha = new THREE.Mesh(geometria, new THREE.MeshNormalMaterial());');
  return lines.join('\n');
}

export const geometryTopic = {
  id: 'geometry',
  read({ entity, confirmed }) {
    const spec = entity?.geometryPreview?.spec ?? entity?.geometrySpec;
    const available = !entity?.model && Object.hasOwn(geometries, spec?.type);
    const current = available ? spec : reference;
    let source = 'education.geometry.applied';
    if (!available) source = 'education.geometry.reference';
    else if (entity.geometryPreview) source = 'education.geometry.preview';
    else if (confirmed !== undefined) {
      source = confirmed?.type === current.type && sameGeometryParameters(confirmed.geometryParameters, current.overrides)
        ? 'education.geometry.confirmed' : 'education.geometry.pending';
    }
    return { key: JSON.stringify([current.type, current.overrides, source]), spec: current, source };
  },
  present({ spec, source }) {
    const { type, model, parameters } = spec;
    const name = model ? (type === 'lathe' ? 'LatheGeometry' : 'ExtrudeGeometry') : geometryConstructor(spec).name;
    const details = [
      t('education.geometry.vertices'),
      t('education.geometry.mesh'),
    ];
    if (type === 'lathe') details.push(t('education.geometry.lathe'));
    if (type === 'extrude') details.push(t('education.geometry.extrude'));
    const values = Object.entries(parameters).map(([key, value]) => ({
      label: t(`geometry.field.${key}`),
      value: parameterUnit(key) === 'education.geometry.option' ? t(value ? 'education.geometry.enabled' : 'education.geometry.disabled') : value,
      unit: t(parameterUnit(key)),
    }));
    if (model) values.push({
      label: type === 'lathe' ? t('education.geometry.profilePoints') : t('education.geometry.outlinePoints'),
      value: model.points.map((point) => `(${point.map(decimal).join(', ')})`).join(' · '),
      unit: t('education.spatial.units'),
    });
    return {
      title: t('education.geometry.title', { shape: t(`geometry.${type}`) }), source: t(source), details, values,
      notes: t('education.geometry.notes'),
      code: geometryExample(spec), links: [official(name), official('BufferGeometry'), ...(type === 'extrude' ? [official('Shape')] : [])],
    };
  },
};
