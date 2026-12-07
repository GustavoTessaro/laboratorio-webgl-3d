import { t } from '../i18n/index.js';
import { DEFAULT_TRAJECTORY, normalizeTrajectory, sameTrajectory } from '../graphics/trajectory-settings.js';
import { capture, decimal, importThree, official, localizedRows } from './example-values.js';

export const animationTopic = {
  id: 'animation',
  read({ entity, confirmed }) {
    const animation = entity?.animation;
    const preview = entity?.previewRotationSpeed;
    const value = {
      enabled: animation?.enabled ?? true,
      axis: animation?.axis ?? 'y',
      speed: preview ?? animation?.speed ?? 90,
    };
    const source = !animation ? 'appearance.lesson.reference' : preview !== undefined ? 'education.animation.preview'
      : confirmed === undefined ? 'education.animation.current'
      : Object.entries(value).every(([key, setting]) => confirmed?.animation?.[key] === setting)
        ? 'education.animation.confirmed' : 'education.geometry.pending';
    return capture(value, source);
  },
  present({ value, source }) {
    return {
      title: t('education.animation.title'),
      source: t(source),
      details: [
        t('education.animation.loop'),
        t('education.animation.base'),
      ],
      values: localizedRows(value, key => t({ enabled: 'controls.autoRotate', axis: 'education.animation.axis', speed: 'particle.speed' }[key]), { speed: '?/s ? rad/s' }),
      notes: t('education.animation.notes'),
      code: [
        importThree, '',
        `const velocidade = THREE.MathUtils.degToRad(${value.speed});`,
        `const eixo = new THREE.Vector3(${[...'xyz'].map((axis) => Number(axis === value.axis)).join(', ')});`,
        'function animar(renderer, cena, camera, objeto) {',
        '  const base = objeto.quaternion.clone();',
        '  const giro = new THREE.Quaternion();',
        '  let anterior = performance.now(), fase = 0;',
        '  renderer.setAnimationLoop((agora) => {',
        '    const delta = (agora - anterior) / 1000;',
        '    anterior = agora;',
        `    if (${value.enabled}) fase = (fase + velocidade * delta) % (2 * Math.PI);`,
        '    objeto.quaternion.copy(base).multiply(giro.setFromAxisAngle(eixo, fase));',
        '    renderer.render(cena, camera);',
        '  });', '}',
      ].join('\n'),
      links: [official('WebGLRenderer'), official('Quaternion')],
    };
  },
};

function curveExample(config) {
  if (config.points) {
    const type = config.type === 'bezier' ? 'CubicBezierCurve3' : config.points.length === 2 ? 'LineCurve3' : 'CatmullRomCurve3';
    const args = type === 'CatmullRomCurve3' ? "pontos, false, 'catmullrom', 0.5" : '...pontos';
    return [
      'const pontos = [',
      ...config.points.map(({ x, y, z }) => `  new THREE.Vector3(${[x, y, z].map(decimal).join(', ')}),`),
      '];', `const curva = new THREE.${type}(${args});`,
    ];
  }
  const [first, second] = config.plane;
  const third = [...'xyz'].find((axis) => !config.plane.includes(axis));
  const radiusB = config.type === 'ellipse' ? config.radiusB : config.radius;
  return [
    'class Percurso extends THREE.Curve {',
    '  getPoint(t, ponto = new THREE.Vector3()) {',
    `    const angulo = 2 * Math.PI * t * ${config.turns ?? 1};`,
    `    ponto.${first} = ${config.radius} * Math.cos(angulo);`,
    `    ponto.${second} = ${radiusB} * Math.sin(angulo);`,
    `    ponto.${third} = ${config.type === 'helix' ? `${config.height} * t` : 0};`,
    '    return ponto;', '  }', '}', 'const curva = new Percurso();',
  ];
}

function trajectoryExample(config) {
  const cycle = config.mode === 'once' ? 'Math.min(bruto, 1)' : config.mode === 'pingpong' ? 'bruto % 2' : 'bruto % 1';
  return [
    importThree, '', ...curveExample(config), '',
    'function animarPercurso(objeto) {',
    '  const base = objeto.position.clone();',
    '  const rotacaoBase = objeto.quaternion.clone();',
    '  const frenteBase = new THREE.Vector3(0, 0, 1).applyQuaternion(rotacaoBase);',
    '  const alinhamento = new THREE.Quaternion();',
    '  let tempo = 0;',
    '  return (delta) => {',
    `    if (!${config.enabled}) return;`,
    '    tempo += delta;',
    `    const bruto = tempo / ${config.duration};`,
    `    const ciclo = ${cycle};`,
    "    const voltando = " + (config.mode === 'pingpong' ? 'ciclo >= 1' : 'false') + ';',
    '    const trecho = voltando ? 2 - ciclo : ciclo;',
    `    const u = ${config.reverse ? '1 - trecho' : 'trecho'};`,
    '    objeto.position.copy(base).add(curva.getPointAt(u));',
    ...(config.orient ? [
      '    const tangente = curva.getTangentAt(u);',
      `    if (voltando !== ${config.reverse}) tangente.negate();`,
      '    if (tangente.lengthSq() > 0) {',
      '      alinhamento.setFromUnitVectors(frenteBase, tangente);',
      '      objeto.quaternion.copy(rotacaoBase).premultiply(alinhamento);',
      '    }',
    ] : []),
    '  };', '}',
  ].join('\n');
}

export const trajectoryTopic = {
  id: 'trajectories',
  read({ entity, confirmed }) {
    const draft = entity?.trajectoryDraft;
    const active = draft ?? entity?.trajectory;
    const config = normalizeTrajectory(active ?? { ...DEFAULT_TRAJECTORY, enabled: true });
    const { enabled, type, duration, reverse, mode, orient, points, plane, radius, radiusB, height, turns } = config;
    return capture({ enabled, type, duration, reverse, mode, orient, ...(points ? { points } : {
      plane, radius, ...(type === 'ellipse' ? { radiusB } : {}), ...(type === 'helix' ? { height, turns } : {}),
    }) }, draft ? 'education.motion.preview' : !active ? 'appearance.lesson.reference'
      : confirmed === undefined ? 'education.motion.current'
        : confirmed && sameTrajectory(confirmed.trajectory, active)
          ? 'education.motion.confirmed' : 'education.geometry.pending');
  },
  present({ value, source }) {
    const { type, points, ...config } = value;
    const labels = { radius: 'firstRadius', radiusB: 'secondRadius' };
    return {
      title: t('education.motion.title', { name: t(`trajectory.${type}`) }), source: t(source),
      details: [
        points ? t('education.motion.points')
          : t('education.motion.analytic'),
        t('education.motion.arc'),
        t('education.motion.tangent'),
      ],
      values: [...localizedRows({ ...config, mode: t(`trajectory.${config.mode}`), ...(config.plane ? { plane: config.plane.toUpperCase() } : {}) },
        key => t(`trajectory.${labels[key] ?? key}`), {
          radius: t('education.spatial.units'), radiusB: t('education.spatial.units'), height: t('education.spatial.units'),
        }),
        ...(points?.map(({ x, y, z }, i) => ({ label: `${t('points.point', { index: i + 1 })} ? XYZ`, value: [x, y, z].map(decimal).join(' · ') })) ?? [])],
      notes: t('education.motion.notes'),
      code: trajectoryExample(value), links: [official('Curve'), ...(type === 'bezier' ? [official('CubicBezierCurve3')]
        : type === 'catmull' ? [official('CatmullRomCurve3')] : [])],
    };
  },
};
