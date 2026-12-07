import { t } from '../i18n/index.js';
import { decimal, importThree, official } from './example-values.js';

export function cameraExample(view) {
  const { projection, fov, zoom, aspect, near, far, frustum, position, target } = view;
  const perspective = projection === 'perspective';
  return [
    importThree, '',
    perspective
      ? `const camera = new THREE.PerspectiveCamera(${fov}, ${aspect}, ${near}, ${far});`
      : `const camera = new THREE.OrthographicCamera(${[...frustum, near, far].join(', ')});`,
    ...(perspective ? [] : [`camera.zoom = ${zoom};`]),
    `camera.position.set(${position.join(', ')});`,
    `camera.lookAt(${target.join(', ')});`,
    'camera.updateProjectionMatrix();',
    '',
    `// ${t('education.camera.comment')}`,
    'function centroDoObjeto(objeto) {',
    '  return new THREE.Box3().setFromObject(objeto).getCenter(new THREE.Vector3());',
    '}',
  ].join('\n');
}

export const cameraTopic = {
  id: 'camera',
  read({ camera }) {
    if (!camera) return null;
    const { projection, fov, zoom, aspect, near, far, frustum, position, target } = camera;
    const parameters = projection === 'perspective' ? { fov, aspect: decimal(aspect) }
      : { zoom: decimal(zoom), frustum: frustum.map(decimal) };
    const value = {
      projection, ...parameters, near, far,
      position: position.map(decimal), target: target.map(decimal),
    };
    return { key: JSON.stringify(value), value };
  },
  present({ value }) {
    const perspective = value.projection === 'perspective';
    return {
      title: t('education.camera.title', { projection: t(perspective ? 'education.camera.perspective' : 'education.camera.orthographic') }),
      source: t('education.camera.current'),
      details: [
        perspective
          ? t('education.camera.perspectiveDetail') : t('education.camera.orthographicDetail'),
        t('education.camera.direction'),
        t('education.camera.framing'),
      ],
      values: [
        perspective ? { label: t('education.camera.fov'), value: value.fov, unit: '°' }
          : { label: 'Zoom', value: value.zoom, unit: '×' },
        { label: t('education.spatial.position'), value: value.position.join(' · '), unit: t('education.spatial.units') },
        { label: t('education.spatial.target'), value: value.target.join(' · '), unit: t('education.spatial.units') },
        { label: t('education.camera.clipping'), value: `${value.near} · ${value.far}`, unit: t('education.spatial.units') },
      ],
      notes: t('education.camera.notes'),
      code: cameraExample(value),
      links: [official(perspective ? 'PerspectiveCamera' : 'OrthographicCamera'), official('Box3')],
    };
  },
};
