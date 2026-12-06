import { shaderCatalog, shaderLabels, shaderParameters } from '../graphics/shader-settings.js';
import { shaderSources } from '../graphics/shader-sources.js';
import { uniformName } from '../graphics/shader-materials.js';
import { capture, importThree, literal, official, valueRows } from './example-values.js';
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
    importThree, '', '// Fontes GLSL do preset do laboratório.',
    `const vertexShader = \`${vertexShader}\`;`,
    `const fragmentShader = \`${fragmentShader}\`;`,
    '', 'const material = new THREE.ShaderMaterial({',
    '  vertexShader, fragmentShader,',
    `  transparent: ${transparent}, depthWrite: ${!transparent}, wireframe: ${wireframe},`,
    `  side: THREE.${side},`, '  uniforms: {', ...uniforms, '  },', '});',
    ...(parameters.speed === undefined ? [] : [
      '', '// Chame durante a animação, passando o delta em segundos.',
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
    } }, active ? source : 'Exemplo de referência · selecione um shader procedural');
  },
  present({ value: { shader, options }, source }) {
    const { name, description } = shaderCatalog[shader.id];
    return {
      title: `Shaders · ${name}`, source,
      details: [
        description,
        'O Vertex Shader usa atributos como position, uv e normal. Ele calcula onde cada vértice aparece na tela. Valores enviados por varyings são interpolados até os fragmentos.',
        'O Fragment Shader calcula cor e transparência. Uniforms passam valores como cores, intensidade e fase do JavaScript ao programa na GPU.',
        'Os presets não recebem iluminação ou sombras da cena. A ondulação altera vértices na GPU, enquanto a seleção usa a geometria na CPU. Para evitar incompatibilidade, a malha deformada não projeta sombra e usa margem extra nos limites da cena.',
      ],
      values: valueRows({ colorA: options.color, opacity: options.opacity, ...shader.parameters },
        { colorA: 'Cor primária', opacity: 'Opacidade', ...shaderLabels },
        { amplitude: 'unidades da cena' }),
      notes: 'As fontes GLSL são as mesmas do preset, com um resumo didático da configuração Three.js. O laboratório mantém a fase local, aplica posições e diagnostica erros de compilação com fallback de material.',
      code: shaderExample(shader, options), links: [official('ShaderMaterial'), official('BufferAttribute')],
    };
  },
};
