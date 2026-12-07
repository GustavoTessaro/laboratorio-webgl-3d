import { t } from '../i18n/index.js';
import { DEFAULT_LIGHTING } from '../graphics/lighting-settings.js';
import { SHADOW_MAP_SIZES } from '../graphics/scene-lighting.js';
import { WORKSPACE_SIZE } from '../graphics/scene-assets.js';
import { capture, importThree, literal, official, selectedFields } from './example-values.js';

const lights = {
  ambient: ['AmbientLight', null],
  hemisphere: ['HemisphereLight', 'HemisphereLightHelper'],
  directional: ['DirectionalLight', 'DirectionalLightHelper'],
  point: ['PointLight', 'PointLightHelper'],
  spot: ['SpotLight', 'SpotLightHelper'],
};
const units = {
  x: 'education.spatial.units', y: 'education.spatial.units', z: 'education.spatial.units',
  targetX: 'education.spatial.units', targetY: 'education.spatial.units', targetZ: 'education.spatial.units',
  distance: 'lighting.lesson.range', angle: 'education.geometry.angle',
  penumbra: 'lighting.lesson.fraction', decay: 'lighting.lesson.exponent',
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
  if (helper) lines.push('', `// ${t('lighting.lesson.helper')}`, `const auxiliar = new THREE.${helper}(luz);`, 'cena.add(auxiliar);');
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
    const source = !lighting ? 'lighting.lesson.reference' : drafting ? 'lighting.lesson.preview'
      : pending ? 'lighting.lesson.pending'
      : confirmedLighting ? 'lighting.lesson.confirmed' : 'lighting.lesson.current';
    return capture({ group, config, environment, shadowSize }, source);
  },
  present({ value, source }) {
    const { group, config, environment, shadowSize } = value;
    const [name] = lights[group] ?? ['GridHelper'];
    return {
      title: t('lighting.lesson.title', { type: group === 'environment' ? t('lighting.environment') : name }), source: t(source),
      details: [
        t(`lighting.hint.${group}`),
        t('lighting.lesson.material'),
        t('lighting.lesson.shadow'),
      ],
      values: Object.entries({ ...config, ...(environment ? { ...environment, shadowSize } : {}) }).map(([key, value]) => ({
        label: t(key === 'shadowSize' ? 'lighting.lesson.shadowSize' : key.startsWith('target') ? `controls.${key}` : `lighting.${key}`),
        value: typeof value === 'boolean' ? t(value ? 'education.geometry.enabled' : 'education.geometry.disabled') :
          key === 'shadowQuality' ? t(`lighting.${value}`) : value,
        unit: key === 'shadowSize' ? 'px' : units[key] ? t(units[key]) : undefined,
      })),
      notes: t('lighting.lesson.notes'),
      code: lightingExample(value), links: [official(name), official('LightShadow'), official('CameraHelper')],
    };
  },
};
