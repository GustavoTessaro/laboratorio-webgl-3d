import { t } from '../i18n/index.js';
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
    '', `// ${t('education.transforms.comment')}`,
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
    const source = entity && base ? 'education.transforms.base' : 'education.transforms.reference';
    const effectiveSpace = space?.effective === 'local' ? 'controls.local' : 'controls.world';
    return { key: JSON.stringify([values, source, effectiveSpace]), values, source, effectiveSpace };
  },
  present({ values, source, effectiveSpace }) {
    return {
      title: t('education.transforms.title'), source: t(source),
      details: [
        t('education.transforms.detail'),
        t('education.transforms.matrix'),
      ],
      values: [
        { label: t('education.spatial.position'), value: values.position.join(' · '), unit: t('education.spatial.units') },
        { label: t('education.spatial.rotation'), value: values.degrees.join(' · '), unit: t('education.spatial.rotationUnit') },
        { label: t('education.spatial.scale'), value: values.scale.join(' · '), unit: t('education.spatial.scaleUnit') },
        { label: t('education.transforms.axes'), value: t(effectiveSpace) },
      ],
      notes: t('education.transforms.notes'),
      code: transformExample(values), links: [official('Object3D'), official('Matrix4'), official('Euler')],
    };
  },
};
