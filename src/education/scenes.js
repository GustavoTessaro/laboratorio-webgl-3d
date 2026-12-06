import { environments } from '../graphics/environment-presets.js';
import { WORKSPACE_SIZE } from '../graphics/scene-assets.js';
import { SCENE_FORMAT, SCENE_SCHEMA_VERSION } from '../scene-export.js';
import { capture, importThree, literal, official } from './example-values.js';

export const sceneTopic = {
  id: 'scene',
  read({ environmentId, mode, objectCount, effectCount }) {
    const environment = environments.find(({ id }) => id === environmentId);
    return capture({ id: environment?.id, mode, objectCount, effectCount },
      environment ? 'Ambiente público selecionado' : 'Arquivos de cena e composição');
  },
  present({ value, source }) {
    const preset = environments.find(({ id }) => id === value.id);
    const points = preset?.objects.map(({ position }) => [position.x, position.y, position.z]) ?? [[0, 1, 0], [2, 1, 0]];
    const grid = preset?.lighting?.environment?.gridVisible ?? true;
    return {
      title: preset ? `Cena · ${preset.name}` : 'Cena · Ambientes, objetos e arquivos JSON',
      source,
      details: [
        preset?.objective ?? 'THREE.Scene é a raiz que reúne objetos, luzes e auxiliares de referência.',
        'Adicionar e remover objetos altera a hierarquia. Clonar uma malha permite mudar sua transformação independentemente, mas geometria e material podem continuar compartilhados.',
        `Os ambientes disponíveis são ${environments.map(({ name }) => name).join(', ')}. O laboratório prepara a cena antes de acrescentar ou substituir objetos para poder validar recursos e limites.`,
        'A cena individual fica no navegador. Na sala, o servidor confirma as alterações compartilhadas. Uma prévia é temporária. A exportação colaborativa usa o estado confirmado e importa e exporta descritores do laboratório em JSON, sem dados da sala ou modelos particulares.',
      ],
      values: [
        ...(value.mode ? [{ label: 'Modo atual', value: value.mode }, { label: 'Objetos na cena', value: value.objectCount },
          { label: 'Efeitos na cena', value: value.effectCount }] : []),
        ...(preset ? [{ label: 'Objetos do ambiente', value: preset.objects.length },
          { label: 'Efeitos de partículas', value: preset.particles?.length ?? 0 }] : []),
        { label: 'Formato dos arquivos do laboratório', value: SCENE_FORMAT },
        { label: 'Versão do schema JSON', value: SCENE_SCHEMA_VERSION },
      ],
      notes: 'As caixas do exemplo indicam posições numa composição. Ambientes, validação JSON, confirmação colaborativa e persistência são recursos do laboratório. Os arquivos de cena não são o formato de THREE.ObjectLoader.',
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
        '// O validador e os descritores públicos pertencem à aplicação.',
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
