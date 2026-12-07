import { MATERIAL_DEFAULTS, MATERIAL_RANGES, TEXTURE_TRANSFORM, textureCatalog } from './graphics/object-materials.js';
import { shaderCatalog, shaderParameters } from './graphics/shader-settings.js';
import { i18n, t } from './i18n/index.js';

export function bindAdvancedModelAppearance(container, signal, apply) {
  const document = container.ownerDocument;
  const translations = [];
  const fields = [];
  let firstShader;
  function field(parent, key, input, read, visible = () => true, set = value => ({ [key]: value })) {
    const label = document.createElement('label');
    label.className = 'geometry-field';
    const title = document.createElement('span');
    translations.push([title, key]);
    input.classList.toggle('geometry-select', input.tagName === 'SELECT');
    label.append(title, input);
    parent.append(label);
    input.addEventListener('change', () => apply(set(input.type === 'number' ? Number(input.value) : input.value)), { signal });
    fields.push({ label, input, read, visible });
  }

  function select(options) {
    const input = document.createElement('select');
    for (const [value, key] of Object.entries(options)) {
      const option = document.createElement('option');
      option.value = value;
      input.append(option);
      translations.push([option, key]);
      if (value === 'wave') option.disabled = true;
    }
    return input;
  }

  const kind = select({ original: 'modelAppearance.originalMode', basic: 'controls.basic', phong: 'controls.phong',
    standard: 'modelAppearance.standard', shader: 'controls.shader' });
  const read = name => settings => settings[name];
  field(container, 'controls.material', kind, read('kind'), undefined, value =>
    value === 'shader' ? { kind: value, shader: { id: firstShader }, textureId: null, ...TEXTURE_TRANSFORM } :
      { kind: value, shader: null });

  field(container, 'appearance.side', select({ front: 'modelAppearance.front', back: 'modelAppearance.back',
    double: 'modelAppearance.double' }), read('side'), settings => settings.kind !== 'original',
  value => ({ side: value }));

  function scalar(parent, label, bounds, readValue, visible, setter) {
    const input = document.createElement('input');
    input.type = bounds ? 'number' : 'color';
    if (bounds) [input.min, input.max, input.step] = bounds;
    field(parent, label, input, readValue, visible, setter);
    return input;
  }

  for (const [key, kinds] of Object.entries({
    shininess: ['phong'], specular: ['phong'], roughness: ['standard'], metalness: ['standard'],
    emissive: ['phong', 'standard'], emissiveIntensity: ['phong', 'standard'],
  })) {
    scalar(container, `appearance.${key}`, MATERIAL_RANGES[key], read(key),
      settings => kinds.includes(settings.kind), value => ({ [key]: value }));
  }

  field(container, 'modelAppearance.texture', select({ '': 'modelAppearance.originalMode',
    ...Object.fromEntries(Object.keys(textureCatalog).map(id => [id, `appearance.texture.${id}`])) }),
  settings => settings.textureId ?? '', settings => settings.kind !== 'shader',
  value => ({ textureId: value || null, ...TEXTURE_TRANSFORM }));
  for (const key of Object.keys(TEXTURE_TRANSFORM)) {
    scalar(container, `appearance.${key}`, MATERIAL_RANGES[key], read(key), settings => Boolean(settings.textureId),
      value => ({ [key]: value }));
  }
  function button(key, click) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'reset-appearance';
    translations.push([control, key]);
    control.addEventListener('click', click, { signal });
    container.append(control);
    return control;
  }
  const resetUV = button('modelAppearance.resetUV', () => apply(TEXTURE_TRANSFORM));
  field(container, 'controls.shader', select(Object.fromEntries(Object.keys(shaderCatalog).map(id => [id, `shader.${id}`]))),
    settings => settings.shader?.id, settings => settings.kind === 'shader', id => ({ shader: { id } }));
  const wave = document.createElement('p');
  wave.className = 'geometry-description';
  translations.push([wave, 'modelAppearance.waveBlocked']);
  container.append(wave);
  const maps = document.createElement('p');
  maps.className = 'geometry-description';
  translations.push([maps, 'modelAppearance.mapPolicy']);
  container.append(maps);
  let current;
  for (const [id, { fields: parameters }] of Object.entries(shaderCatalog)) {
    if (id === 'wave') continue;
    for (const [key, rule] of Object.entries(parameters)) {
      scalar(container, `shader.${key}`, Array.isArray(rule) ? rule.slice(1) : null,
        settings => settings.shader && shaderParameters(settings.shader)[key],
        settings => settings.shader?.id === id,
        value => ({ shader: { id, parameters: { ...current.shader.parameters, [key]: value } } }));
    }
  }
  function translate() {
    for (const [element, key] of translations) element.textContent = t(key);
  }
  translate();
  i18n.subscribe(translate, signal);
  return (value, defaultShader) => {
    firstShader = defaultShader;
    kind.querySelector('[value="shader"]').disabled = !firstShader;
    current = { ...MATERIAL_DEFAULTS, kind: 'original', ...value };
    for (const { label, input, read, visible } of fields) {
      label.hidden = !visible(current);
      if (!label.hidden) input.value = read(current);
    }
    resetUV.hidden = !current.textureId;
    maps.hidden = current.kind === 'original';
    wave.hidden = current.kind !== 'shader';
  };
}
