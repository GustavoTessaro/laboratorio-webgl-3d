import { PRIVATE_MODEL, isCatalogModel, modelCatalog, modelLimits, modelUrl } from '../graphics/model-settings.js';
import { capture, importThree, literal, official } from './example-values.js';

export const modelTopic = {
  id: 'models',
  read({ entity, modelExample }) {
    if (entity?.privateModel || entity?.type === PRIVATE_MODEL) {
      return capture({ privateModel: true }, 'Modelo particular · somente neste navegador');
    }
    const current = isCatalogModel(entity?.type);
    const id = current ? entity.type : isCatalogModel(modelExample) ? modelExample : Object.keys(modelCatalog)[0];
    return capture({ id }, current ? 'Modelo público do catálogo aplicado à cena' : 'Exemplo público do catálogo');
  },
  present({ value, source }) {
    const entry = value.id ? modelCatalog[value.id] : null;
    const setup = entry
      ? [`const arquivo = await carregador.loadAsync(${literal(modelUrl(value.id))});`]
      : [
          '// Receba o ArrayBuffer de um GLB estático escolhido e validado localmente.',
          'async function carregarGLB(bytes) {',
          "  return carregador.parseAsync(bytes, '');",
          '}',
        ];
    const append = [
      '  const raiz = new THREE.Group();',
      '  raiz.add(arquivo.scene);',
      '  raiz.position.set(0, 1, 0);',
      '  cena.add(raiz);',
      '  return raiz;',
    ];
    return {
      title: entry ? `Modelos 3D · ${entry.name}` : 'Modelos 3D · Importação particular',
      source,
      details: [
        'glTF 2.0 descreve hierarquias, malhas e materiais. GLB empacota JSON e dados binários em um único contêiner. GLTFLoader carrega ou decodifica esses dados de forma assíncrona.',
        'Adicionar a hierarquia a um Group permite transformar a raiz sem apagar as transformações das malhas filhas.',
        'O laboratório aceita GLB e glTF estáticos autocontidos, com recursos embutidos e imagens PNG ou JPEG. Não aceita referências externas, Draco, extensões, esqueletos, morphs, câmeras próprias ou animações do arquivo.',
        `O catálogo contém ${Object.values(modelCatalog).map(({ name }) => name).join(', ')}. Arquivos particulares ficam no navegador e não entram no compartilhamento ou no JSON de cena.`,
      ],
      values: [
        ...(entry ? [{ label: 'Malhas', value: entry.meshes }, { label: 'Vértices', value: entry.vertices },
          { label: 'Triângulos', value: entry.triangles }] : []),
        { label: 'Tamanho máximo de um modelo particular', value: modelLimits.fileBytes / 1048576, unit: 'MiB' },
      ],
      notes: 'O trecho demonstra GLTFLoader com um recurso público conhecido ou bytes já validados. O laboratório ainda valida orçamentos, normaliza dimensões, restringe recursos e descarta o modelo ao removê-lo.',
      code: [
        importThree, "import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';", '',
        'const carregador = new GLTFLoader();', ...setup,
        'function inserir(cena, arquivo) {', ...append, '}',
        ...(entry ? ['const cena = new THREE.Scene();', 'inserir(cena, arquivo);'] : []),
      ].join('\n'),
      links: [official('GLTFLoader'), official('Group'), official('Object3D')],
    };
  },
};
