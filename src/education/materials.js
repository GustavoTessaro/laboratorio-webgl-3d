import { MATERIAL_DEFAULTS, textureCatalog, textureUrl } from '../graphics/object-materials.js';
import { capture, importThree, literal, official, selectedFields, valueRows } from './example-values.js';
import { shaderExample } from './shaders.js';
import { materialSides, readMaterial } from './material-context.js';

const kinds = {
  basic: ['MeshBasicMaterial', [], 'Basic combina cor e textura e não reage às luzes da cena.'],
  phong: ['MeshPhongMaterial', ['shininess', 'specular', 'emissive', 'emissiveIntensity'],
    'Phong calcula um brilho especular. Shininess maior concentra o reflexo e specular define sua cor.'],
  standard: ['MeshStandardMaterial', ['roughness', 'metalness', 'emissive', 'emissiveIntensity'],
    'Standard usa PBR. A rugosidade espalha o reflexo e a metalicidade muda a relação entre cor da superfície e reflexo.'],
  shader: ['ShaderMaterial', [], 'Os efeitos procedurais do laboratório calculam a cor em GLSL, independentemente das luzes.'],
};
const labels = {
  color: 'Cor', opacity: 'Opacidade', transparent: 'Transparência', side: 'Lado renderizado',
  wireframe: 'Armação de triângulos', roughness: 'Rugosidade', metalness: 'Metalicidade',
  shininess: 'Brilho especular', specular: 'Cor especular', emissive: 'Cor emissiva',
  emissiveIntensity: 'Intensidade emissiva',
};

export const materialTopic = {
  id: 'materials',
  read(context) {
    const { settings, color, wireframe, source } = readMaterial(context.entity, context);
    const kind = Object.hasOwn(kinds, settings.kind) ? settings.kind : MATERIAL_DEFAULTS.kind;
    const [, relevant] = kinds[kind];
    const shader = kind === 'shader' ? settings.shader : null;
    return capture({ kind, shader, properties: {
      color, opacity: settings.opacity, transparent: settings.transparent || settings.opacity < 1 || shader?.id === 'hologram',
      wireframe, side: materialSides[settings.side], ...selectedFields(settings, relevant),
    } }, source);
  },
  present({ value: { kind, shader, properties }, source }) {
    const [name, , description] = kinds[kind];
    const code = kind === 'shader' ? shaderExample(shader, properties) : [
      importThree, '', `const material = new THREE.${name}({`,
      ...Object.entries(properties).map(([key, value]) => `  ${key}: ${key === 'side' ? `THREE.${value}` : literal(value)},`),
      `  depthWrite: ${!properties.transparent},`, '});',
    ].join('\n');
    return {
      title: `Materiais · ${name}`, source,
      details: [
        description,
        'Opacidade vai de zero a um. A transparência mistura o objeto com o que está atrás. Wireframe mostra as arestas dos triângulos e a opção de lados decide quais faces são desenhadas.',
        'Os controles variam porque cada material usa um modelo de iluminação diferente. A emissão de Phong e Standard clareia a própria superfície sem iluminar objetos vizinhos.',
      ],
      values: valueRows(properties, labels),
      notes: 'O exemplo configura um material; o laboratório também controla o mapa de imagem, o descarte de recursos e a escrita de profundidade. Esta é desativada ao tornar o material transparente.',
      code, links: [official(name), official('Material')],
    };
  },
};

export const textureTopic = {
  id: 'textures',
  read(context) {
    const { settings, source } = readMaterial(context.entity, context, true);
    const applied = settings.kind !== 'shader' && Object.hasOwn(textureCatalog, settings.textureId);
    const id = applied ? settings.textureId : Object.keys(textureCatalog)[0];
    const fields = ['repeatU', 'repeatV', 'offsetU', 'offsetV', 'textureRotation'];
    return capture({ id, path: textureUrl(id), ...selectedFields(applied ? settings : MATERIAL_DEFAULTS, fields) },
      applied ? source : 'Exemplo de referência · sem mapa de imagem aplicado');
  },
  present({ value, source }) {
    const { id, path, repeatU, repeatV, offsetU, offsetV, textureRotation } = value;
    return {
      title: `Texturas UV · ${textureCatalog[id].name}`, source,
      details: [
        'As coordenadas U e V dizem onde a imagem é amostrada em cada vértice. A interpolação leva essa posição ao interior dos triângulos. Malhas sem UV precisam de um mapeamento antes de usar a imagem.',
        'RepeatWrapping repete a imagem fora do intervalo 0–1. É possível repetir e deslocar em cada eixo e girar em torno do centro. As imagens de cor usam sRGB; dados como mapas de normais têm outro tratamento.',
        `Catálogo disponível: ${Object.values(textureCatalog).map(({ name }) => name).join(', ')}.`,
      ],
      values: valueRows({ repeatU, repeatV, offsetU, offsetV, textureRotation }, {
        repeatU: 'Repetição U', repeatV: 'Repetição V', offsetU: 'Deslocamento U', offsetV: 'Deslocamento V',
        textureRotation: 'Rotação',
      }, { offsetU: 'unidades UV', offsetV: 'unidades UV', textureRotation: '° na interface → rad' }),
      notes: 'O caminho é público e aponta para a imagem do catálogo. O exemplo usa Standard e deixa o carregador padrão fazer a leitura; o laboratório compartilha imagens e gerencia cópias com transformações diferentes.',
      code: [
        importThree, '', `const textura = await new THREE.TextureLoader().loadAsync(${literal(path)});`,
        'textura.colorSpace = THREE.SRGBColorSpace;',
        'textura.wrapS = textura.wrapT = THREE.RepeatWrapping;',
        `textura.repeat.set(${repeatU}, ${repeatV});`, `textura.offset.set(${offsetU}, ${offsetV});`,
        'textura.center.set(0.5, 0.5);', `textura.rotation = THREE.MathUtils.degToRad(${textureRotation});`,
        'const material = new THREE.MeshStandardMaterial({ map: textura });',
      ].join('\n'),
      links: [official('TextureLoader'), official('Texture'), official('BufferGeometry')],
    };
  },
};
