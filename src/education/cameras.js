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
    '// Centro de um objeto que pode servir de alvo para o enquadramento.',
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
      title: perspective ? 'Câmera · Projeção em perspectiva' : 'Câmera · Projeção ortográfica',
      source: 'Configuração atual da câmera',
      details: [
        perspective
          ? 'Na perspectiva, objetos distantes parecem menores. O campo de visão vertical (FOV) determina a abertura da câmera.'
          : 'Na ortográfica, a distância não altera o tamanho aparente. O zoom aumenta ou reduz a região visível.',
        'A posição define de onde se olha e o alvo define para onde se olha. As vistas frontal, traseira, superior, inferior, esquerda, direita e isométrica mudam a direção em torno do alvo.',
        'Enquadrar a seleção ou a cena ajusta a visão para acomodar seus limites.',
      ],
      values: [
        perspective ? { label: 'FOV vertical', value: value.fov, unit: '°' }
          : { label: 'Zoom', value: value.zoom, unit: '×' },
        { label: 'Posição XYZ', value: value.position.join(' · '), unit: 'unidades da cena' },
        { label: 'Alvo XYZ', value: value.target.join(' · '), unit: 'unidades da cena' },
        { label: 'Planos próximo e distante', value: `${value.near} · ${value.far}`, unit: 'unidades da cena' },
      ],
      notes: 'O trecho reproduz a projeção e a orientação atuais. O laboratório ajusta o enquadramento com limites, proporção da área de desenho e margem, por meio dos controles de órbita.',
      code: cameraExample(value),
      links: [official(perspective ? 'PerspectiveCamera' : 'OrthographicCamera'), official('Box3')],
    };
  },
};
