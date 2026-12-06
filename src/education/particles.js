import { PARTICLE_BUDGET, PARTICLE_TYPES, particleDefaults, particleRules } from '../graphics/particle-settings.js';
import { capture, importThree, literal, official, selectedFields, valueRows } from './example-values.js';

const effects = {
  fountain: ['Fonte', 'A fonte lança pontos para cima. A gravidade reduz a velocidade vertical até os pontos descerem.'],
  rain: ['Chuva', 'Os pontos caem a partir do emissor. O vento desloca o conjunto na direção X.'],
  snow: ['Neve', 'A queda mais lenta é acompanhada por uma oscilação lateral, controlada pela dispersão.'],
  galaxy: ['Galáxia', 'A distribuição radial e os braços formam um disco em rotação. A dispersão espalha os pontos.'],
};
const labels = {
  enabled: 'Ativo', count: 'Quantidade', color: 'Cor', size: 'Tamanho', opacity: 'Opacidade',
  speed: 'Velocidade', x: 'Emissor X', y: 'Emissor Y', z: 'Emissor Z', seed: 'Semente pseudoaleatória',
  area: 'Largura da área', dispersion: 'Dispersão', gravity: 'Gravidade', life: 'Tempo de vida',
  wind: 'Vento X', radius: 'Raio do disco', arms: 'Braços',
};
const units = {
  size: 'px', speed: 'unidades/s', x: 'unidades da cena', y: 'unidades da cena', z: 'unidades da cena',
  area: 'unidades da cena', gravity: 'unidades/s²', life: 's', wind: 'unidades/s', radius: 'unidades da cena',
};

function particleExample(config) {
  const movement = {
    fountain: [
      'const angulo = a * 2 * Math.PI;',
      'const vida = p.gravity > 0 ? Math.min(p.life, 2 * p.speed / p.gravity) : p.life;',
      'const idade = (tempo + b * vida) % vida;',
      'const r = (a - 0.5) * p.area + p.dispersion * p.speed * idade;',
      'pos.setXYZ(i, Math.cos(angulo) * r, p.speed * idade - p.gravity * idade ** 2 / 2, Math.sin(angulo) * r);',
    ],
    rain: [
      'const idade = (tempo + b * vida) % vida;',
      'pos.setXYZ(i, limitar((a - 0.5) * p.area + p.wind * idade), -p.speed * idade, z);',
    ],
    snow: [
      'const idade = (tempo + b * vida) % vida;',
      'const desvio = Math.sin(idade + a * 2 * Math.PI) * p.dispersion;',
      'pos.setXYZ(i, limitar((a - 0.5) * p.area + p.wind * idade + desvio), -p.speed * idade, z);',
    ],
    galaxy: [
      'const r = p.radius * Math.sqrt(a);',
      'const braco = Math.floor(b * p.arms) * 2 * Math.PI / p.arms;',
      'const angulo = braco + 3 * r / p.radius + tempo * p.speed * 0.35;',
      'pos.setXYZ(i, Math.cos(angulo) * r, (b - 0.5) * p.dispersion * p.radius, Math.sin(angulo) * r);',
    ],
  }[config.type];
  const falling = config.type === 'rain' || config.type === 'snow';
  return [
    importThree, '',
    `const p = ${JSON.stringify(config, null, 2)};`,
    'const geometria = new THREE.BufferGeometry();',
    'const pos = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3).setUsage(THREE.DynamicDrawUsage);',
    "geometria.setAttribute('position', pos);",
    'const material = new THREE.PointsMaterial({ color: p.color, size: p.size, sizeAttenuation: false,',
    `  opacity: p.opacity, transparent: true, depthWrite: false${config.type === 'galaxy' ? ', blending: THREE.AdditiveBlending' : ''} });`,
    'const pontos = new THREE.Points(geometria, material);',
    'pontos.position.set(p.x, p.y, p.z);',
    'pontos.visible = p.enabled;',
    'pontos.frustumCulled = false;',
    'let semente = p.seed;', 'function sortear() {',
    '  semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;',
    '  return semente / 2 ** 32;', '}',
    'const amostras = Float32Array.from({ length: p.count * 2 }, sortear);',
    ...(falling ? [
      'const vida = Math.min(p.life, Math.max(0.5, p.y) / p.speed);',
      'const limitar = (v) => v - p.area * Math.floor(v / p.area + 0.5);',
    ] : []),
    'let tempo = 0;', 'function atualizar(delta) {',
    '  tempo += delta;', '  for (let i = 0; i < p.count; i++) {',
    '    const a = amostras[2 * i], b = amostras[2 * i + 1];',
    ...(falling ? ['    const z = (b - 0.5) * p.area;'] : []),
    ...movement.map((line) => '    ' + line),
    '  }', '  pos.needsUpdate = true;', '}', 'atualizar(0);',
  ].join('\n');
}

export const particleTopic = {
  id: 'particles',
  read({ particle, confirmedParticle, particleDraft }) {
    const active = PARTICLE_TYPES.includes(particle?.type);
    const type = active ? particle.type : PARTICLE_TYPES[0];
    const defaults = particleDefaults(type);
    const keys = Object.keys(particleRules(type));
    const value = { type, ...selectedFields({ ...defaults, ...(active ? particle : null) }, keys) };
    const pending = confirmedParticle !== undefined && (confirmedParticle?.type !== type ||
      keys.some((key) => confirmedParticle[key] !== value[key]));
    return capture(value, !active ? 'Exemplo de referência' : particleDraft ? 'Prévia do efeito · valores em edição'
      : pending ? 'Alteração pendente · fora da cena confirmada'
      : confirmedParticle ? 'Efeito confirmado pela sala' : 'Configuração atual do efeito');
  },
  present({ value: { type, ...parameters }, source }) {
    const [name, description] = effects[type];
    return {
      title: `Partículas · ${name}`, source,
      details: [
        description,
        'BufferGeometry contém os dados. Um BufferAttribute com três componentes guarda a posição XYZ de cada partícula. Points desenha esses vértices com PointsMaterial.',
        `A semente reproduz a distribuição. A cada quadro, o delta avança o tempo e as posições alteradas seguem para a GPU. A atualização custa mais com mais pontos; há até ${PARTICLE_BUDGET.perEffect} por efeito e ${PARTICLE_BUDGET.total} por cena.`,
      ],
      values: valueRows(parameters, labels, { ...units, ...(type === 'galaxy' ? { speed: 'fator de rotação' } : {}) }),
      notes: 'O exemplo simplifica a distribuição e o movimento. O laboratório usa um sprite circular compartilhado, reutiliza buffers e limita uploads. Tempo e posições instantâneas não fazem parte da configuração persistida.',
      code: particleExample({ type, ...parameters }),
      links: [official('Points'), official('PointsMaterial'), official('BufferGeometry'), official('BufferAttribute')],
    };
  },
};
