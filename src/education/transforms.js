import { decimal, importThree, official } from './example-values.js';

const axes = ['x', 'y', 'z'];
const triple = (point, fallback, factor = 1) => axes.map((axis) => decimal((point?.[axis] ?? fallback) * factor));

export function transformExample({ position, degrees, scale }) {
  return [
    importThree, '', 'const objeto = new THREE.Object3D();',
    `objeto.position.set(${position.join(', ')});`,
    `const graus = [${degrees.join(', ')}];`,
    "objeto.rotation.set(...graus.map(THREE.MathUtils.degToRad), 'XYZ');",
    `objeto.scale.set(${scale.join(', ')});`,
    'objeto.updateMatrix();', 'objeto.updateMatrixWorld(true);',
    '', '// A matriz local equivale à composição T × R × S.',
    'const matriz = new THREE.Matrix4().compose(objeto.position, objeto.quaternion, objeto.scale);',
    'const origemGlobal = objeto.localToWorld(new THREE.Vector3(0, 0, 0));',
  ].join('\n');
}

export const transformsTopic = {
  id: 'transforms',
  read({ entity, base, space }) {
    const values = {
      position: triple(base?.position, 0),
      degrees: triple(base?.rotation, 0, 180 / Math.PI),
      scale: triple(base?.scale, 1),
    };
    const source = entity && base ? 'Transformação base · pose animada e prévias excluídas' : 'Exemplo de referência · selecione um objeto';
    const effectiveSpace = space?.effective === 'local' ? 'Locais' : 'Globais';
    return { key: JSON.stringify([values, source, effectiveSpace]), values, source, effectiveSpace };
  },
  present({ values, source, effectiveSpace }) {
    return {
      title: 'Translação, rotação e escala', source,
      details: [
        'A translação desloca o objeto, a rotação muda sua orientação e a escala multiplica suas dimensões. Os eixos locais acompanham o objeto e os globais seguem a cena.',
        'A matriz local T × R × S aplica escala, depois rotação e por fim translação a um ponto. Matrizes dos pais compõem a matriz global da hierarquia.',
      ],
      values: [
        { label: 'Posição XYZ', value: values.position.join(' · '), unit: 'unidades da cena' },
        { label: 'Rotação XYZ', value: values.degrees.join(' · '), unit: '° na interface → rad no Three.js' },
        { label: 'Escala XYZ', value: values.scale.join(' · '), unit: 'fatores sem unidade' },
        { label: 'Eixos do gizmo', value: effectiveSpace },
      ],
      notes: 'Este exemplo usa um objeto sem pai. O laboratório separa a transformação base dos deslocamentos temporários de gizmos e animações.',
      code: transformExample(values), links: [official('Object3D'), official('Matrix4'), official('Euler')],
    };
  },
};
