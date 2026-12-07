import { t, i18n } from '../i18n/index.js';
import { INSPECTOR_INTERVAL_MS } from '../graphics/graphics-inspector.js';
import { PRIVATE_MODEL } from '../graphics/model-settings.js';
import { capture, importThree, official } from './example-values.js';

export const inspectionTopic = {
  id: 'inspection',
  read({ entity }) {
    // Imported hierarchies can have multiple geometries; keep their metadata outside this example.
    const geometry = !entity?.model && !entity?.privateModel && entity?.type !== PRIVATE_MODEL ? entity?.mesh?.geometry : null;
    const vertices = geometry?.getAttribute('position')?.count;
    return capture(vertices === undefined ? null : {
      vertices, indices: geometry.index?.count ?? 0,
      triangles: (geometry.index?.count ?? vertices) / 3,
    }, vertices === undefined ? 'education.inspection.reference' : 'education.inspection.visible');
  },
  present({ value, source }) {
    return {
      title: t('education.inspection.title'),
      source: t(source),
      details: [
        t('education.inspection.geometry'),
        t('education.inspection.matrices'),
        t('modelAppearance.modelSample'),
        t('education.inspection.performance', { interval: i18n.unit(INSPECTOR_INTERVAL_MS, 'millisecond') }),
      ],
      values: value ? [{ label: t('education.inspection.vertices'), value: value.vertices }, { label: t('education.inspection.indices'), value: value.indices },
        { label: t('education.inspection.triangles'), value: value.triangles }] : [],
      notes: t('education.inspection.notes'),
      code: [
        importThree, '', 'function inspecionar(mesh, camera, renderer) {',
        '  const g = mesh.geometry;',
        "  const vertices = g.getAttribute('position').count;",
        '  const indices = g.getIndex()?.count ?? 0;',
        '  mesh.updateWorldMatrix(true, false);',
        '  camera.updateMatrixWorld(true);',
        '  const caixa = new THREE.Box3().setFromObject(mesh);',
        '  return { vertices, indices, triangulos: (indices || vertices) / 3,',
        "    normais: g.getAttribute('normal'), caixa,",
        '    local: mesh.matrix, global: mesh.matrixWorld,',
        '    visualizacao: camera.matrixWorldInverse, projecao: camera.projectionMatrix,',
        '    desenho: renderer.info.render, memoria: renderer.info.memory };',
        '}', '', 'function mostrarArestas(mesh) {',
        '  const linhas = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),',
        '    new THREE.LineBasicMaterial());',
        '  mesh.add(linhas);',
        '  return () => { linhas.removeFromParent(); linhas.geometry.dispose(); linhas.material.dispose(); };',
        '}', '', `// ${t('education.inspection.comment')}`,
        'function quadrosPorSegundo(intervaloMs) { return intervaloMs > 0 ? 1000 / intervaloMs : 0; }',
      ].join('\n'),
      links: [official('BufferGeometry'), official('EdgesGeometry'), official('Box3'), official('WebGLRenderer')],
    };
  },
};
