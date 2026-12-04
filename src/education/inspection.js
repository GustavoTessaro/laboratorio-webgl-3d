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
    }, vertices === undefined ? 'Exemplo de referência' : 'Topologia da malha visível');
  },
  present({ value, source }) {
    return {
      title: 'Inspetor · Malha, matrizes e desempenho',
      source,
      details: [
        'BufferGeometry guarda atributos como positions, índices e normais. Com índices, um mesmo vértice pode participar de vários triângulos. Wireframe mostra as linhas dos triângulos; EdgesGeometry seleciona arestas conforme o ângulo entre as faces.',
        'Box3 calcula uma caixa alinhada aos eixos. A matriz local descreve a transformação em relação ao pai e a global inclui os ancestrais. A matriz de visualização é a inversa da transformação global da câmera; a de projeção transforma o espaço da câmera em coordenadas de recorte.',
        `FPS é uma taxa; tempo de quadro é um intervalo em milissegundos. renderer.info informa chamadas, triângulos renderizados e contadores de recursos. O inspetor resume amostras a cada ${INSPECTOR_INTERVAL_MS} ms quando está aberto.`,
      ],
      values: value ? [{ label: 'Vértices armazenados', value: value.vertices }, { label: 'Índices', value: value.indices },
        { label: 'Triângulos da malha', value: value.triangles }] : [],
      notes: 'A topologia exibida é uma leitura da malha, e os contadores variam entre quadros. Nenhum deles é salvo como configuração da cena. Ao remover auxiliares, descarte sua geometria e o material que lhes pertence.',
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
        '}', '', '// FPS aproximado para um intervalo de quadro em milissegundos.',
        'function quadrosPorSegundo(intervaloMs) { return intervaloMs > 0 ? 1000 / intervaloMs : 0; }',
      ].join('\n'),
      links: [official('BufferGeometry'), official('EdgesGeometry'), official('Box3'), official('WebGLRenderer')],
    };
  },
};
