import { DEFAULT_LIGHTING } from '../graphics/lighting-settings.js';
import { SHADOW_MAP_SIZES } from '../graphics/scene-lighting.js';
import { WORKSPACE_SIZE } from '../graphics/scene-assets.js';
import { capture, importThree, literal, official, selectedFields, valueRows } from './example-values.js';

const lights = {
  ambient: ['AmbientLight', null, 'A luz ambiente acrescenta iluminação em todas as direções, sem posição ou sombra.'],
  hemisphere: ['HemisphereLight', 'HemisphereLightHelper', 'O eixo indicado pela posição separa as cores do céu e do chão.'],
  directional: ['DirectionalLight', 'DirectionalLightHelper', 'Raios paralelos seguem da posição para o alvo. A distância até o objeto não atenua essa luz.'],
  point: ['PointLight', 'PointLightHelper', 'A luz pontual se espalha em todas as direções. Para a sombra são renderizadas seis direções.'],
  spot: ['SpotLight', 'SpotLightHelper', 'A luz focal forma um cone em torno do alvo. O semiângulo abre o cone e a penumbra suaviza a borda.'],
};
const labels = {
  enabled: 'Luz ativa', color: 'Cor da luz', intensity: 'Intensidade', groundColor: 'Cor do chão refletido',
  x: 'Posição X', y: 'Posição Y', z: 'Posição Z', targetX: 'Alvo X', targetY: 'Alvo Y', targetZ: 'Alvo Z',
  distance: 'Alcance', decay: 'Decaimento', angle: 'Semiângulo', penumbra: 'Penumbra', castShadow: 'Projeta sombra',
  shadowQuality: 'Qualidade das sombras', floorVisible: 'Chão receptor', floorColor: 'Cor do chão', gridVisible: 'Grade',
  shadowSize: 'Resolução alvo por face',
};
const units = {
  x: 'unidades da cena', y: 'unidades da cena', z: 'unidades da cena', targetX: 'unidades da cena',
  targetY: 'unidades da cena', targetZ: 'unidades da cena', distance: 'unidades da cena (0 = sem alcance máximo)',
  angle: '° na interface → rad', penumbra: 'fração de 0 a 1', decay: 'expoente', shadowSize: 'px',
};

function floorExample(env) {
  return [
    `const piso = new THREE.Mesh(new THREE.PlaneGeometry(${WORKSPACE_SIZE}, ${WORKSPACE_SIZE}),`,
    `  new THREE.MeshStandardMaterial({ color: ${literal(env.floorColor)} }));`,
    'piso.rotation.x = -Math.PI / 2;',
    'piso.receiveShadow = true;',
    `piso.visible = ${env.floorVisible};`,
    `const grade = new THREE.GridHelper(${WORKSPACE_SIZE}, 40);`,
    `grade.visible = ${env.gridVisible};`,
    'cena.add(piso, grade);',
  ];
}

function lightingExample({ group, config, environment, shadowSize }) {
  const lines = [importThree, '', 'const cena = new THREE.Scene();'];
  if (group === 'environment') return [...lines, ...floorExample(config)].join('\n');
  const [name, helper] = lights[group];
  const args = [literal(config.color)];
  if (group === 'hemisphere') args.push(literal(config.groundColor));
  args.push(config.intensity);
  if ('distance' in config) args.push(config.distance);
  if (group === 'spot') args.push(`THREE.MathUtils.degToRad(${config.angle})`, config.penumbra);
  if ('decay' in config) args.push(config.decay);
  lines.push(`const luz = new THREE.${name}(${args.join(', ')});`, `luz.visible = ${config.enabled};`);
  if ('x' in config) lines.push(`luz.position.set(${config.x}, ${config.y}, ${config.z});`);
  if ('targetX' in config) {
    lines.push(`luz.target.position.set(${config.targetX}, ${config.targetY}, ${config.targetZ});`, 'cena.add(luz.target);');
  }
  lines.push('cena.add(luz);');
  if (shadowSize !== undefined) {
    lines.push(...floorExample(environment), '', 'function configurarSombra(renderer, objeto) {',
      '  renderer.shadowMap.enabled = true;', '  objeto.castShadow = true;',
      `  luz.castShadow = ${config.enabled && config.castShadow};`,
      `  const tamanho = Math.min(${shadowSize}, Math.floor(renderer.capabilities.maxTextureSize / ${group === 'point' ? 4 : 1}));`,
      '  luz.shadow.mapSize.set(tamanho, tamanho);', '}');
  }
  if (helper) lines.push('', '// Auxiliar opcional de visualização.', `const auxiliar = new THREE.${helper}(luz);`, 'cena.add(auxiliar);');
  return lines.join('\n');
}

export const lightingTopic = {
  id: 'lighting',
  read({ lighting, confirmedLighting, lightingGroup, lightingDraft }) {
    const group = Object.hasOwn(DEFAULT_LIGHTING, lightingGroup) ? lightingGroup : 'ambient';
    const options = (id, state) => selectedFields({ ...DEFAULT_LIGHTING[id], ...state?.[id] }, Object.keys(DEFAULT_LIGHTING[id]));
    const config = options(group, lighting);
    const hasShadow = Object.hasOwn(config, 'castShadow');
    const environment = hasShadow ? options('environment', lighting) : null;
    const shadowSize = hasShadow ? SHADOW_MAP_SIZES[environment.shadowQuality][group] : undefined;
    const differs = (id, value) => JSON.stringify(value) !== JSON.stringify(options(id, confirmedLighting));
    const pending = confirmedLighting && (differs(group, config) || (hasShadow && differs('environment', environment)));
    const drafting = lightingDraft === group || (hasShadow && lightingDraft === 'environment');
    const source = !lighting ? 'Exemplo de referência' : drafting ? 'Prévia da iluminação · valores em edição'
      : pending ? 'Alteração pendente · fora da cena confirmada'
      : confirmedLighting ? 'Iluminação confirmada pela sala' : 'Iluminação atual';
    return capture({ group, config, environment, shadowSize }, source);
  },
  present({ value, source }) {
    const { group, config, environment, shadowSize } = value;
    const [name, , description] = lights[group] ?? ['GridHelper', null, 'O chão recebe sombras e a grade fornece escala visual no plano de referência.'];
    return {
      title: `Iluminação · ${group === 'environment' ? 'Chão e sombras' : name}`, source,
      details: [
        description,
        'Basic e os shaders procedurais do laboratório não reagem às luzes. Phong e Standard combinam as luzes com as propriedades do material.',
        'Uma sombra exige suporte no renderizador, uma luz que projete sombra, um objeto que bloqueie a luz e uma superfície receptora. Mapas maiores detalham bordas, mas custam memória e renderização.',
      ],
      values: valueRows({ ...config, ...(environment ? { ...environment, shadowSize } : {}) }, labels, units),
      notes: 'A configuração é didática. O laboratório também ajusta a câmera da sombra e o viés para reduzir artefatos. Os auxiliares são só referências visuais locais.',
      code: lightingExample(value), links: [official(name), official('LightShadow'), official('CameraHelper')],
    };
  },
};
