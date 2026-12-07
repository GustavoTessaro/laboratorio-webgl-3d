import { t } from '../i18n/index.js';
import { shaderCatalog, shaderParameters } from '../graphics/shader-settings.js';
import { shaderSources } from '../graphics/shader-sources.js';
import { uniformName } from '../graphics/shader-materials.js';
import { capture, importThree, literal, official, localizedRows } from './example-values.js';
import { materialSides, readMaterial } from './material-context.js';

const reference = Object.keys(shaderCatalog)[0];

export function shaderExample(shader, { color, opacity, transparent, wireframe, side }) {
  const id = Object.hasOwn(shaderSources, shader?.id) ? shader.id : reference;
  const parameters = shaderParameters({ id, parameters: shader?.parameters });
  const { vertexShader, fragmentShader } = shaderSources[id];
  const uniforms = [
    `    uColorA: { value: new THREE.Color(${literal(color)}) },`,
    `    uColorB: { value: new THREE.Color(${literal(parameters.colorB)}) },`,
    `    uOpacity: { value: ${opacity} },`,
    '    uPhase: { value: 0 },',
  ];
  for (const [key, value] of Object.entries(parameters)) {
    if (key === 'colorB' || key === 'speed') continue;
    uniforms.push(`    ${uniformName(key)}: { value: ${key === 'direction' ? `THREE.MathUtils.degToRad(${value})` : value} },`);
  }
  return [
    importThree, '', `// ${t('shader.lesson.sourceComment')}`,
    `const vertexShader = \`${vertexShader}\`;`,
    `const fragmentShader = \`${fragmentShader}\`;`,
    '', 'const material = new THREE.ShaderMaterial({',
    '  vertexShader, fragmentShader,',
    `  transparent: ${transparent}, depthWrite: ${!transparent}, wireframe: ${wireframe},`,
    `  side: THREE.${side},`, '  uniforms: {', ...uniforms, '  },', '});',
    ...(parameters.speed === undefined ? [] : [
      '', `// ${t('shader.lesson.deltaComment')}`,
      'function atualizar(delta) {',
      '  const fase = material.uniforms.uPhase;',
      `  fase.value = (fase.value + ${parameters.speed} * delta) % (2 * Math.PI);`,
      '}',
    ]),
  ].join('\n');
}

export const shaderTopic = {
  id: 'shaders',
  read(context) {
    const { settings, color, wireframe, source } = readMaterial(context.entity, context);
    const active = settings.kind === 'shader' && Object.hasOwn(shaderCatalog, settings.shader?.id);
    const id = active ? settings.shader.id : reference;
    const parameters = shaderParameters({ id, parameters: active ? settings.shader.parameters : null });
    return capture({ shader: { id, parameters }, options: {
      color, wireframe, opacity: settings.opacity,
      transparent: settings.transparent || settings.opacity < 1 || id === 'hologram',
      side: materialSides[settings.side],
    } }, active ? source : 'shader.lesson.reference');
  },
  present({ value: { shader, options }, source }) {
    const name = t(`shader.${shader.id}`);
    return {
      title: t('shader.lesson.title', { name }), source: t(source),
      details: [
        t(`shader.hint.${shader.id}`),
        t('shader.lesson.vertex'),
        t('shader.lesson.fragment'),
        t('shader.lesson.limits'),
        t('modelAppearance.waveBlocked'),
      ],
      values: localizedRows({ colorA: options.color, opacity: options.opacity, ...shader.parameters },
        key => t(key === 'opacity' ? 'appearance.opacity' : `shader.${key}`),
        { amplitude: t('education.spatial.units') }),
      notes: t('shader.lesson.notes'),
      code: shaderExample(shader, options), links: [official('ShaderMaterial'), official('BufferAttribute')],
    };
  },
};
