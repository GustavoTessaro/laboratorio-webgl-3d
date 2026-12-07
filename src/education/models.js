import { t, i18n } from '../i18n/index.js';
import { PRIVATE_MODEL, isCatalogModel, modelCatalog, modelLimits, modelUrl } from '../graphics/model-settings.js';
import { capture, importThree, literal, official } from './example-values.js';

export const modelTopic = {
  id: 'models',
  read({ entity, modelExample }) {
    if (entity?.privateModel || entity?.type === PRIVATE_MODEL) {
      return capture({ privateModel: true }, 'education.models.private');
    }
    const current = isCatalogModel(entity?.type);
    const id = current ? entity.type : isCatalogModel(modelExample) ? modelExample : Object.keys(modelCatalog)[0];
    return capture({ id }, current ? 'education.models.applied' : 'education.models.example');
  },
  present({ value, source }) {
    const entry = value.id ? modelCatalog[value.id] : null;
    const setup = entry
      ? [`const arquivo = await carregador.loadAsync(${literal(modelUrl(value.id))});`]
      : [
          `// ${t('education.models.comment')}`,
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
      title: t('education.models.title', { example: entry ? t(`models.${value.id}`) : t('education.models.import') }),
      source: t(source),
      details: [
        t('education.models.format'),
        t('education.models.hierarchy'),
        t('modelAppearance.lesson'),
        t('modelAppearance.mapPolicy'),
        t('physics.sharedAppearance'),
        t('education.models.limits'),
        t('education.models.privacy', { examples: i18n.list(Object.keys(modelCatalog).map(id => t(`models.${id}`))) }),
      ],
      values: [
        ...(entry ? [{ label: t('education.models.meshes'), value: entry.meshes }, { label: t('controls.vertices'), value: entry.vertices },
          { label: t('education.models.triangles'), value: entry.triangles }] : []),
        { label: t('education.models.maxSize'), value: modelLimits.fileBytes / 1048576, unit: 'MiB' },
      ],
      notes: t('education.models.notes'),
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
