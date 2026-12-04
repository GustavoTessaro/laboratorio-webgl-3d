import { describeGeometry, geometries, geometryConstructor, sameGeometryParameters } from '../graphics/geometries.js';
import { geometryLabels } from '../graphics/geometry-labels.js';
import { decimal, importThree, official } from './example-values.js';

const reference = describeGeometry('box');

function parameterUnit(key) {
  if (key.endsWith('Angle')) return '° na interface → rad no construtor';
  if (key.endsWith('Segments')) return 'subdivisões';
  if (key === 'rounded' || key === 'bevelEnabled') return 'opção';
  if (['detail', 'p', 'q'].includes(key)) return 'contagem inteira';
  return 'unidades da cena';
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
      lines.push('// Contorno amostrado a partir dos pontos editáveis com cantos arredondados.',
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
    if (type === 'pyramid') lines.push('// Quatro segmentos radiais produzem a base da pirâmide.');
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
    let source = 'Valores da geometria aplicada';
    if (!available) source = 'Exemplo de referência · selecione uma geometria procedural';
    else if (entity.geometryPreview) source = 'Prévia · valores em edição';
    else if (confirmed !== undefined) {
      source = confirmed?.type === current.type && sameGeometryParameters(confirmed.geometryParameters, current.overrides)
        ? 'Valores confirmados pela sala' : 'Valores locais · aguardando confirmação da sala';
    }
    return { key: JSON.stringify([current.type, current.overrides, source]), spec: current, source };
  },
  present({ spec, source }) {
    const { type, model, parameters } = spec;
    const name = model ? (type === 'lathe' ? 'LatheGeometry' : 'ExtrudeGeometry') : geometryConstructor(spec).name;
    const details = [
      'Uma geometria armazena posições de vértices e pode usar índices para indicar como eles formam faces triangulares.',
      'Uma malha associa geometria e material. Mais subdivisões aumentam a quantidade de triângulos e podem suavizar a silhueta.',
    ];
    if (type === 'lathe') details.push('Cada ponto descreve raio e altura. A revolução gira esse perfil em torno do eixo Y.');
    if (type === 'extrude') details.push('Um contorno fechado em XY é prolongado em Z. O chanfro suaviza as bordas e o arredondamento modifica o contorno.');
    const values = Object.entries(parameters).map(([key, value]) => ({
      label: geometryLabels[key], value: parameterUnit(key) === 'opção' ? (value ? 'Ativada' : 'Desativada') : value,
      unit: parameterUnit(key),
    }));
    if (model) values.push({
      label: type === 'lathe' ? 'Pontos (raio, altura)' : 'Pontos (X, Y)',
      value: model.points.map((point) => `(${point.map(decimal).join(', ')})`).join(' · '),
      unit: 'unidades da cena',
    });
    return {
      title: `Geometria · ${geometries[type].name}`, source, details, values,
      notes: 'O exemplo usa um material de normais para visualizar a forma. O laboratório mantém a aparência escolhida, valida os limites da cena e descarta malhas substituídas.',
      code: geometryExample(spec), links: [official(name), official('BufferGeometry'), ...(type === 'extrude' ? [official('Shape')] : [])],
    };
  },
};
