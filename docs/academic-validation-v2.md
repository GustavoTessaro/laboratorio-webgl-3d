# Validação acadêmica · Laboratório WebGL 3D V2.0

Revisão V2-16 em 02/12/2026. O enunciado original não foi localizado no repositório nem entre os arquivos de referência próximos ao workspace. A revisão usa os critérios transcritos no [PRD](prd-v2.md) e no [plano](implementation-plan-v2.md), com matrizes explicitadas como um critério separado nesta auditoria. A entrega funcional está prevista para 04/12/2026 e a apresentação para 11/12/2026.

**Resultado da revisão.** Os onze itens solicitados têm implementação identificável. A matriz distingue evidência de código, testes e demonstração proposta. Ensaios de Chrome headless mencionados no plano pertencem às etapas indicadas no histórico. Os passos da demonstração abaixo ainda precisam de ensaio manual.

## Matriz de atendimento

| Requisito | Situação e funcionalidade | Código e evidência | Como demonstrar e limites |
|---|---|---|---|
| Cena tridimensional em Three.js | Atendido tecnicamente. Cena WebGL com objetos, câmera, grade e ambiente. | [createScene e render](../src/scene.js#L19) criam a cena e o renderer, redimensionam e desenham. [Ciclo de vida](../tests/scene-lifecycle.test.js) cobre renderização e descarte. | Abrir a cena local e orbitar o cubo. A execução gráfica exige suporte a WebGL. |
| Geometrias tridimensionais | Atendido tecnicamente. Malhas primitivas, parametrizáveis e personalizadas. | [describeGeometry e createGeometry](../src/graphics/geometries.js#L24), [testes de formas](../tests/geometries.test.js) e [modelagem](../tests/modeling-geometries.test.js). | Criar cubo e esfera e alterar dimensões ou segmentos. Os limites restringem subdivisões e dimensões. O plano é uma superfície inserida no espaço 3D. |
| Translação, rotação e escala | Atendido tecnicamente. Gizmo com modos de transformação e limites espaciais. | [bindTransformEditing](../src/graphics/scene-controls.js#L39), [testes de gizmo](../tests/transform-controls-selection.test.js) e [limites](../tests/scene-bounds.test.js). | Mover, girar e escalar uma forma rotacionada. A escala segue os eixos locais do TransformControls. |
| Matrizes de transformação | Atendido tecnicamente. Inspetor mostra a base, matriz local visual, matriz global e matrizes da câmera. | [createGraphicsInspector e compose](../src/graphics/graphics-inspector.js#L60), [matrixValue](../src/graphics/inspection-data.js#L43) e [testes de matrizes](../tests/graphics-inspector.test.js). | Comparar a base e a matriz visual durante uma rotação. A interface amostra valores a cada 200 ms. A leitura respeita a organização interna column-major. |
| Câmeras e projeções | Atendido tecnicamente. Perspectiva, ortográfica, vistas e foco. | [createViewCamera e setProjection](../src/graphics/view-camera.js#L24), [testes de câmera](../tests/view-camera.test.js). | Alternar a projeção mantendo o alvo e comparar a variação aparente com a profundidade. FOV e zoom são limitados. |
| Materiais, cores e transparência | Atendido tecnicamente. Basic, Phong, Standard e ShaderMaterial com controles contextuais. | [normalizeMaterialSettings e createMaterialController](../src/graphics/object-materials.js#L29), [testes de materiais](../tests/object-materials.test.js). | Alterar cor e opacidade e comparar Basic e Standard. A ordem de desenho pode afetar superfícies transparentes sobrepostas. |
| Iluminação | Atendido tecnicamente. Cinco luzes configuráveis, plano receptor e sombras. | [createSceneLighting e apply](../src/graphics/scene-lighting.js#L17), [testes de luz e sombras](../tests/scene-lighting.test.js). | Alterar intensidade e posição da luz direcional e observar a sombra em um objeto Standard sobre o piso. Basic é independente das luzes. |
| Texturas de imagem | Atendido tecnicamente. Mapas locais com transformações UV. | [createTexturePool e updateMap](../src/graphics/object-materials.js#L60), [testes de textura](../tests/object-materials.test.js) e [ativos](texture-assets.md). | Aplicar madeira ou quadriculado UV e alterar a repetição. A cor base modula o mapa. |
| Animações e render loop | Atendido tecnicamente. Rotação automática e trajetórias integradas ao loop. | [render e setAnimationLoop](../src/scene.js#L482), [advanceTrajectory e createTrajectoryPose](../src/graphics/trajectory-motion.js#L68), [testes de trajetórias](../tests/trajectories.test.js) e [gestos](../tests/edit-gestures.test.js). | Ativar rotação, ajustar eixo e velocidade e arrastar o gizmo. Comparar a base com a pose animada. A fase é local e a cada quadro apenas o estado visual é atualizado. |
| Interatividade | Atendido tecnicamente. Seleção por raycasting ou lista, edição e controles de câmera e objeto. | [handlePointerUp](../src/scene.js#L237), [createControlsPanel](../src/controls-panel.js#L9), [testes do painel](../tests/controls-panel.test.js) e [fluxos de cena](../tests/scene-workflow.test.js). | Selecionar pela cena e pela lista, duplicar e editar. A verificação manual final de dispositivos e resoluções permanece pendente. |
| Organização e modularização | Atendido por inspeção direta. Orquestração, cena, controles, descritores e sessão têm pontos de entrada distintos. | [main.js](../src/main.js), [scene.js](../src/scene.js), [registro de entidades](../src/graphics/entity-registry.js) e [módulos gráficos](../src/graphics). | Explicar o fluxo de um gesto entre painel, registro e renderer. `main.js` e `scene.js` continuam sendo pontos de integração. |

## Recursos avançados e conceitos

| Recurso | Conceito demonstrado e referência |
|---|---|
| Geometrias parametrizáveis | Tesselação, topologia indexada e diferença entre dimensões da malha e escala do objeto. [Catálogo e fábricas](../src/graphics/geometries.js). |
| Materiais PBR | Influência de rugosidade e metalicidade na resposta à luz com Standard. [Materiais](../src/graphics/object-materials.js). |
| Iluminação e sombras | Tipos de fonte, alcance, atenuação, cone focal e mapa de sombras. [Iluminação](../src/graphics/scene-lighting.js). |
| Perspectiva e ortográfica | Projeção com profundidade aparente, frustum e enquadramento ortográfico. [Câmeras](../src/graphics/view-camera.js). |
| Coordenadas locais e globais | Bases de referência do objeto e da cena e efeito da orientação no gizmo. [Controles de cena](../src/graphics/scene-controls.js). |
| Partículas | Emissão, integração temporal, gravidade, dispersão e reciclagem em buffers de pontos. Fonte, chuva, neve e galáxia. [Sistema de partículas](../src/graphics/particle-system.js). |
| Inspetor | Leitura de atributos, índices, normais, volumes delimitadores e matrizes, com distinção entre geometria e estatísticas de renderização. [Inspetor](../src/graphics/graphics-inspector.js). |
| Curvas e trajetórias | Curvas paramétricas, interpolação Bézier e Catmull-Rom, comprimento de arco aproximado e orientação tangencial. [Movimento](../src/graphics/trajectory-motion.js). |
| Modelagem por revolução | Rotação de um perfil em torno do eixo Y para gerar uma superfície. [Modelagem](../src/graphics/modeling-geometries.js#L161). |
| Modelagem por extrusão | Conversão de contorno plano em volume com profundidade e chanfro. [Modelagem](../src/graphics/modeling-geometries.js#L161). |
| Ambientes predefinidos | Composição de cenas reproduzíveis a partir de descritores de objetos, iluminação e efeitos. [Presets](../src/graphics/environment-presets.js). |
| Shaders GLSL | Etapas de vértice e fragmento, uniforms, interpolação, padrões procedurais e deformação. [GLSL](../src/graphics/shader-sources.js) e [materiais de shader](../src/graphics/shader-materials.js). |
| Importação glTF/GLB | Hierarquia de nós, transformações internas, topologia, materiais e normalização por grupo raiz. [Carregador](../src/graphics/model-assets.js). |
| Colaboração em tempo real | Edição compartilhada e separação entre transformação base, pose calculada localmente e estado confirmado. É um recurso de integração em torno da cena. [Cliente](../src/collaboration.js) e [hub](../backend/Laboratorio.Collaboration/Hubs/LaboratoryHub.cs). |

## Critérios de avaliação

- **Qualidade visual.** Piso, sombras, enquadramento e texturas dão referências visuais para comparar os efeitos. A inspeção de código e os ensaios headless anteriores dão evidência técnica. A legibilidade e a fluidez no equipamento da apresentação ainda requerem avaliação visual.
- **Aplicação dos conceitos.** O inspetor permite relacionar a ação no gizmo a matrizes e coordenadas. A comparação de projeções e o mapa quadriculado tornam observáveis a profundidade aparente e o mapeamento UV.
- **Interatividade e animação.** O usuário seleciona, transforma e edita a cena enquanto a animação é calculada. As regressões cobrem a preservação da configuração animada e a separação da pose visual.
- **Recursos avançados.** A fonte é o exemplo principal. Demonstra emissão, gravidade e reciclagem em um caso fácil de explicar. A trajetória circular oferece uma alternativa didática.
- **Apresentação e domínio.** O roteiro liga cada interação a um conceito e a um ponto de entrada no código. O domínio na apresentação e a avaliação do professor permanecem em aberto.

## Roteiro proposto · 8 minutos, inteiramente local

Com as dependências instaladas, iniciar `npm run dev`, abrir a URL local informada pelo Vite e permanecer no modo individual. Os ativos da demonstração são servidos pelo projeto. Usar uma cena nova e manter um objeto selecionado antes de abrir o inspetor.

| Tempo | Ação e explicação |
|---|---|
| 0:00–0:45 | Orbitar a cena e selecionar o cubo. Apontar cena, câmera, renderer e raycasting. |
| 0:45–2:15 | Criar uma esfera ou cilindro. Alterar um segmento, depois aplicar translação, rotação e escala. Mostrar o efeito dos eixos locais e globais após a rotação. |
| 2:15–3:15 | Abrir o inspetor e apontar a matriz base, local e global. Alternar perspectiva e ortográfica e comparar as projeções com o mesmo alvo. |
| 3:15–4:45 | Aplicar textura de imagem a um objeto Standard. Ajustar repetição UV, opacidade e rugosidade. Ativar sombra direcional e apontar a projeção no piso receptor. |
| 4:45–6:00 | Ativar a rotação automática. Comparar a matriz base com a pose visual. Manipular o gizmo e mostrar a retomada da animação. |
| 6:00–7:30 | Ativar a fonte de partículas. Alterar gravidade ou dispersão e explicar emissão, recirculação e buffers de pontos. Como alternativa, demonstrar a trajetória circular e seu raio. |
| 7:30–8:00 | Abrir o ponto de entrada do loop ou a função da fonte. Explicar onde os parâmetros do painel chegam à cena. |

**Pontos de código para apresentar.** `createScene` e `render` em [scene.js](../src/scene.js), `describeGeometry` e `createGeometry` em [geometries.js](../src/graphics/geometries.js), `bindTransformEditing` em [scene-controls.js](../src/graphics/scene-controls.js), `createViewCamera` em [view-camera.js](../src/graphics/view-camera.js), `createMaterialController` em [object-materials.js](../src/graphics/object-materials.js), `createGraphicsInspector` em [graphics-inspector.js](../src/graphics/graphics-inspector.js) e `createParticleSystem` em [particle-system.js](../src/graphics/particle-system.js).

## Créditos, limitações e pendências

- Sete mapas de cor são do ambientCG, acervo mantido por Lennart Demes, sob CC0 1.0. Foram redimensionados para 512 × 512. O quadriculado UV é original do projeto. A tabela de origens e licenças está na [documentação das texturas](texture-assets.md).
- Os três GLBs de catálogo são originais do projeto e distribuídos sob CC0 1.0, com gerador incluído e sem atribuição exigida. A importação particular é local, estática e limitada a arquivos suportados com recursos autocontidos. Os detalhes estão na [documentação dos modelos](modelos-3d.md).
- Os shaders usam presets próprios. A ondulação altera a superfície na GPU e o inspetor e a seleção usam aproximações da geometria na CPU. A projeção de sombra incompatível fica desativada para esse efeito.
- Colaboração depende do backend. A demonstração principal funciona em modo individual. Capacidade real e publicação na Azure, GPU física, ensaio ao vivo e testes manuais finais permanecem pendentes. A V2-15G está adiada por decisão do usuário.
- Na V2-16 passaram 107 testes JavaScript, 72 testes .NET, build Vite e build .NET Release. O Vite manteve os avisos de anotações do SignalR e de tamanho do bundle. Estes resultados sustentam a revisão técnica. O roteiro é uma proposta de demonstração a ser ensaiada.

## Complemento V2.2 · evidências e roteiro acadêmico

A matriz acima continua como referência dos critérios transcritos do trabalho. A V2.2 acrescenta as evidências abaixo. A avaliação do professor e o ensaio presencial seguem como verificações manuais.

| Critério | Evidência adicional da V2.2 |
| --- | --- |
| Cena 3D, câmeras e interação | Navegação em seis categorias mantém o canvas e a câmera montados. As projeções, vistas e gizmos locais e globais têm regressões no frontend. |
| Geometrias e modelagem | Os 15 geradores têm testes. Revolução e Extrusão usam editor de pontos, e as curvas Bézier e Catmull-Rom têm projeções planárias. Nos três planos, a terceira coordenada de Catmull-Rom ficou intacta no ensaio colaborativo. |
| Transformações e matrizes | O Inspetor distingue a base editável da pose visual durante animação e queda. As matrizes local, global e da câmera mostram como a pose chega à tela. |
| Materiais, cores, luz e texturas | Materiais convencionais e GLSL, oito texturas, luzes e sombras são demonstráveis no canvas. Modelos públicos conservam hierarquia e mapas compatíveis na personalização. |
| Animações e recursos avançados | Partículas, trajetórias e física local permitem comparar animação por curva com integração de velocidade. A ajuda contextual apresenta 14 exemplos e os limites de cada técnica. |
| Organização modular | Editores, física, aparência, educação, i18n e transporte são módulos separados. O schema 2 exporta transformações base e configurações confirmadas. |

### Roteiro V2.2 · 10 minutos

| Tempo | Demonstração |
| --- | --- |
| 0:00–1:30 | Orbitar, selecionar uma esfera e alterar subdivisões. Em Revolução e Extrusão, arrastar um ponto e relacionar perfil ou contorno à malha resultante. |
| 1:30–3:00 | Mover e girar com o gizmo, comparar eixos globais e locais e inspecionar matriz base e matriz visual. Alternar perspectiva e ortográfica. |
| 3:00–4:30 | Comparar Basic e Standard com uma textura. Alterar repetição UV. Ajustar luz direcional e observar a sombra no piso. |
| 4:30–6:00 | Mostrar um padrão GLSL e a fonte de partículas. Editar uma trajetória em dois planos e explicar a coordenada preservada. |
| 6:00–7:30 | Carregar um modelo do catálogo, personalizar e restaurar a aparência. Demonstrar gravidade em outro objeto, comparando base, velocidade e pose no Inspetor. |
| 7:30–8:30 | Abrir ajuda de Física, comparar os parâmetros do exemplo com o painel e explicar o passo fixo e a colisão aproximada. |
| 8:30–10:00 | Se o backend estiver pronto, entrar com duas sessões para mostrar uma alteração confirmada e fases físicas independentes. No modo individual, usar esse tempo para exportar e reimportar o JSON, mantendo a explicação de base e pose. |

**Contingência local.** Preparar as dependências e uma cópia JSON schema 2 antes da apresentação. Executar `npm run dev`, abrir o endereço local e permanecer no modo individual. Ensaiar o roteiro com a internet indisponível e o servidor local ativo. Verificar a GPU e o leitor de tela separadamente conforme o plano de implementação.
