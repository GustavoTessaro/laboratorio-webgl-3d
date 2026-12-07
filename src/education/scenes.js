import { i18n, t } from '../i18n/index.js';
import { environments } from '../graphics/environment-presets.js';
import { WORKSPACE_SIZE } from '../graphics/scene-assets.js';
import { SCENE_FORMAT, SCENE_SCHEMA_VERSION } from '../scene-export.js';
import { capture, importThree, literal, official } from './example-values.js';

export const sceneTopic = {
  id: 'scene',
  read({ environmentId, mode, objectCount, effectCount }) {
    const environment = environments.find(({ id }) => id === environmentId);
    return capture({ id: environment?.id, mode, objectCount, effectCount },
      environment ? 'education.scene.presetSource' : 'education.scene.filesSource');
  },
  present({ value, source }) {
    const preset = environments.find(({ id }) => id === value.id);
    const points = preset?.objects.map(({ position }) => [position.x, position.y, position.z]) ?? [[0, 1, 0], [2, 1, 0]];
    const grid = preset?.lighting?.environment?.gridVisible ?? true;
    return {
      title: preset ? t('education.scene.title', { name: t(`environment.${preset.id}.name`) }) : t('education.scene.filesTitle'),
      source: t(source),
      details: [
        preset ? t(`environment.${preset.id}.objective`) : t('education.scene.root'),
        t('education.scene.hierarchy'),
        t('education.scene.presets', { names: i18n.list(environments.map(({ id }) => t(`environment.${id}.name`))) }),
        t('education.scene.shared'),
      ],
      values: [
        ...(value.mode ? [{ label: t('education.scene.mode'), value: t(`room.${value.mode}`) }, { label: t('education.scene.objects'), value: value.objectCount },
          { label: t('education.scene.effects'), value: value.effectCount }] : []),
        ...(preset ? [{ label: t('education.scene.presetObjects'), value: preset.objects.length },
          { label: t('education.scene.presetEffects'), value: preset.particles?.length ?? 0 }] : []),
        { label: t('education.scene.format'), value: SCENE_FORMAT },
        { label: t('education.scene.schema'), value: SCENE_SCHEMA_VERSION },
      ],
      notes: [t('education.scene.notes'), t('physics.sharedConfiguration')].join(' '),
      code: [
        importThree, '', 'let cena = new THREE.Scene();',
        `const grade = new THREE.GridHelper(${WORKSPACE_SIZE}, 40);`,
        `grade.visible = ${grid};`, 'cena.add(grade, new THREE.AxesHelper(2));',
        '', 'const prototipo = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial());',
        `const posicoes = ${literal(points)};`,
        'for (const posicao of posicoes) {',
        '  const objeto = prototipo.clone();',
        '  objeto.position.set(...posicao);',
        '  cena.add(objeto);',
        '}',
        'function remover(objeto) { cena.remove(objeto); }',
        'function substituir(cenaPreparada) { cena = cenaPreparada; }',
        '',
        `// ${t('education.scene.comment')}`,
        'async function lerArquivo(arquivo, validar) {',
        '  const documento = JSON.parse(await arquivo.text());',
        '  return validar(documento);',
        '}',
        'function exportar(descritoresPublicosValidados) {',
        `  const documento = { format: ${literal(SCENE_FORMAT)}, schemaVersion: ${SCENE_SCHEMA_VERSION},`,
        '    scene: descritoresPublicosValidados };',
        "  return new Blob([JSON.stringify(documento, null, 2)], { type: 'application/json' });",
        '}',
      ].join('\n'),
      links: [official('Scene'), official('Object3D'), official('GridHelper'), official('AxesHelper')],
    };
  },
};
