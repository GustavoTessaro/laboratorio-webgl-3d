import { i18n, t } from '../i18n/index.js';
import { MATERIAL_DEFAULTS, textureCatalog, textureUrl } from '../graphics/object-materials.js';
import { capture, importThree, literal, official, selectedFields, localizedRows } from './example-values.js';
import { shaderExample } from './shaders.js';
import { materialSides, readMaterial } from './material-context.js';

const kinds = {
  basic: ['MeshBasicMaterial', []],
  phong: ['MeshPhongMaterial', ['shininess', 'specular', 'emissive', 'emissiveIntensity'],],
  standard: ['MeshStandardMaterial', ['roughness', 'metalness', 'emissive', 'emissiveIntensity'],],
  shader: ['ShaderMaterial', []],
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
    const [name] = kinds[kind];
    const code = kind === 'shader' ? shaderExample(shader, properties) : [
      importThree, '', `const material = new THREE.${name}({`,
      ...Object.entries(properties).map(([key, value]) => `  ${key}: ${key === 'side' ? `THREE.${value}` : literal(value)},`),
      `  depthWrite: ${!properties.transparent},`, '});',
    ].join('\n');
    return {
      title: t('appearance.lesson.material', { type: name }), source: t(source),
      details: [
        t(`appearance.lesson.${kind}`),
        t('appearance.lesson.surface'),
        t('appearance.lesson.emission'),
      ],
      values: localizedRows(properties, key => t(`appearance.${key}`)),
      notes: t('appearance.lesson.materialNotes'),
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
      applied ? source : 'appearance.lesson.noTexture');
  },
  present({ value, source }) {
    const { id, path, repeatU, repeatV, offsetU, offsetV, textureRotation } = value;
    return {
      title: t('appearance.lesson.texture', { name: t(`appearance.texture.${id}`) }), source: t(source),
      details: [
        t('appearance.lesson.uv'),
        t('appearance.lesson.wrapping'),
        t('appearance.lesson.texturesAvailable', { names: i18n.list(Object.keys(textureCatalog).map(key => t(`appearance.texture.${key}`))) }),
      ],
      values: localizedRows({ repeatU, repeatV, offsetU, offsetV, textureRotation },
        key => t(`appearance.${key}`), {
          offsetU: t('appearance.uvUnits'), offsetV: t('appearance.uvUnits'), textureRotation: t('education.geometry.angle'),
        }),
      notes: t('appearance.lesson.textureNotes'),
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
