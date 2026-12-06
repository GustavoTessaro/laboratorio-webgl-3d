import { DEFAULT_TRAJECTORY, TRAJECTORY_TYPES, normalizeTrajectory, sameTrajectory } from '../graphics/trajectory-settings.js';
import { capture, decimal, importThree, official, valueRows } from './example-values.js';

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
    const source = !animation ? 'Exemplo de referência' : preview !== undefined ? 'Prévia da velocidade de rotação'
      : confirmed === undefined ? 'Configuração da rotação'
      : Object.entries(value).every(([key, setting]) => confirmed?.animation?.[key] === setting)
        ? 'Rotação confirmada pela sala' : 'Valores locais · aguardando confirmação da sala';
    return capture(value, source);
  },
  present({ value, source }) {
    return {
      title: 'Animação · Render loop e rotação',
      source,
      details: [
        'O render loop desenha a cena a cada quadro. Multiplicar a velocidade pelo delta time, em segundos, mantém o giro proporcional ao tempo mesmo quando a taxa de quadros varia.',
        'A transformação base guarda posição, orientação e escala. A pose animada resulta da configuração e da fase desta sessão. Desativar a rotação volta à orientação base.',
      ],
      values: valueRows(value, { enabled: 'Rotação ativa', axis: 'Eixo local', speed: 'Velocidade' }, { speed: '°/s → rad/s' }),
      notes: 'O exemplo anima um objeto independente. O laboratório preserva a orientação base, limita o delta e combina o giro com a trajetória quando aplicável.',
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
    }) }, draft ? 'Prévia dos parâmetros da trajetória' : !active ? 'Exemplo de referência'
      : confirmed === undefined ? 'Configuração atual da trajetória'
        : confirmed && sameTrajectory(confirmed.trajectory, active)
          ? 'Trajetória confirmada pela sala' : 'Valores locais · aguardando confirmação da sala');
  },
  present({ value, source }) {
    const { type, points, ...config } = value;
    const labels = { enabled: 'Ativa', duration: 'Duração', reverse: 'Sentido invertido', mode: 'Reprodução',
      orient: 'Orientar pela tangente', plane: 'Plano', radius: 'Raio', radiusB: 'Segundo raio', height: 'Altura', turns: 'Voltas' };
    return {
      title: `Trajetórias · ${TRAJECTORY_TYPES[type]}`, source,
      details: [
        points ? 'Os pontos XYZ controlam a forma. Os pontos intermediários da Bézier puxam a curva; Catmull-Rom interpola os seus pontos de controle.'
          : 'Seno e cosseno descrevem o giro no plano escolhido. A elipse usa dois raios. A hélice soma um avanço no eixo perpendicular ao plano.',
        'O parâmetro t determina um ponto na curva. Comprimento de arco mede a distância percorrida. getPointAt usa essa distância para deixar o ritmo aproximadamente uniforme.',
        'A tangente indica a direção do percurso. A posição animada é um deslocamento em relação à posição base e não substitui os dados da cena.',
      ],
      values: [...valueRows(config, labels, { duration: 's', radius: 'unidades da cena', radiusB: 'unidades da cena', height: 'unidades da cena' }),
        ...(points?.map(({ x, y, z }, i) => ({ label: `Ponto ${i + 1} · XYZ`, value: [x, y, z].map(decimal).join(' · ') })) ?? [])],
      notes: 'O trecho mostra a curva e um atualizador local. O laboratório também valida limites, lida com tangentes degeneradas e combina orientação com rotação automática e prévias.',
      code: trajectoryExample(value), links: [official('Curve'), ...(type === 'bezier' ? [official('CubicBezierCurve3')]
        : type === 'catmull' ? [official('CatmullRomCurve3')] : [])],
    };
  },
};
