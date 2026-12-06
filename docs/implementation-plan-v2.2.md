# Plano de implementação · Laboratório WebGL 3D V2.2.0

Referências de trabalho: [PRD](prd-v2.2.md), [TDD](tdd-v2.2.md) e [histórico V2.1](implementation-plan-v2.1.md). A linha de base é a V2.1.1 publicada e validada no piloto V2.1-11F.2, com temporárias habilitadas. As etapas abaixo preservam as modalidades existentes e o uso individual offline. As validações previstas não representam testes executados.

## Etapas e condições para avançar

| Etapa e objetivo | Dependências | Arquivos e áreas previstos | Critérios de aceite e testes | Risco e condição para avançar |
|---|---|---|---|---|
| **V2.2-00 — Auditoria técnica inicial · concluída** | V2.1.1 e arquitetura vigente | Leitura dos controles, catálogos, hub, limites e publicação. | Inventário educacional, checkpoint de produção à época e proposta de chat aceitos. Revisão documental e consultas públicas de estado. | Confundir CI com publicação. Usar como linha de base o checkpoint posterior da V2.1-11F.2. |
| **V2.2-00.1 — Auditoria complementar · concluída** | V2.2-00 | Leitura dos editores, registro de entidades, gestos e ciclo de vida de salas. | Propostas de arraste SVG, projeção planar, leases e retenção aprovadas. Revisão dos caminhos de prévia, validação e descarte. | Alterar a semântica do editor ou do chat por antecipação. Avançar com decisões consolidadas. |
| **V2.2-01 — PRD, TDD e plano de implementação** | V2.2-00 e V2.2-00.1 aprovadas | Os três documentos V2.2 em `docs/`. | Conferir rastreabilidade, escopo e compatibilidade. Validar `git diff --check` e `git status --short`. | Ambiguidade entre regra aprovada e valor experimental. Avançar após revisão documental. |
| **V2.2-02 — Editor gráfico de Revolução e Extrusão · implementada** | V2.2-01 | Editor SVG, controles de geometria e modelagem, integração de modalidade, estilos e testes. | Arraste individual validado com mouse, toque emulado e teclado. Campos, escala, grade, ampliação, edição de pontos e presets exercitados. | P2 custo de reconstrução próximo dos limites. Custo de tráfego e prévias colaborativas continua para a V2.2-03. |
| **V2.2-03 — Editor de trajetórias e gestos colaborativos · implementada** | V2.2-02 | `trajectory-controls.js`, editor SVG, gestos, fila, registro de entidades, validação no servidor e testes. | XY, XZ e YZ preservam a terceira coordenada. Prévia limitada, lease e confirmação única para modelagem e trajetória verificadas localmente. | A V2.2-10 deve repetir as regressões integradas e ampliar a medição em dispositivos e cenas distintas. |
| **V2.2-04 — Componente de ajuda educacional · implementada** | V2.2-01 | `src/education/`, controles de geometria e câmera, painel de controles, HTML, estilos e testes. | Painel compartilhado com cópia, links oficiais e foco restaurado. Primeiros tópicos de geometria, transformações e câmera integrados e validados localmente. | P2 sobreposição em telas pequenas. O painel não modal mantém o tamanho do canvas e tem rolagem própria. A V2.2-05 pode ampliar o catálogo. |
| **V2.2-05 — Catálogo completo de exemplos Three.js · implementada** | V2.2-04 | Módulos por domínio em `src/education/`, referências gráficas compartilhadas e testes do catálogo. | 13 tópicos resolvidos. Variantes, parâmetros, unidades, URLs oficiais e seleção de dados verificados com Three.js r180. | P2 tamanho inicial do bundle e integração de estados futuros. Avançar com ligações aos controles e medição na V2.2-06. |
| **V2.2-06 — Integração da ajuda contextual nos controles** | V2.2-03 a V2.2-05 | Módulos de controles, catálogo, `main.js`, HTML e CSS. | Acesso em todos os grupos previstos. Testar mudança de seleção, controles contínuos, parâmetros atuais e modo individual. Verificar ausência de atualização por quadro. | P2 perda de espaço útil ou atualizações redundantes. Avançar após testes de responsividade e foco. |
| **V2.2-07 — Backend dos chats global e da sala** | V2.2-01 | Contratos e serviço de chat em `backend/Laboratorio.Collaboration/`, hub, limites, diretório, DI e testes .NET. | Admissões distintas, contratos opcionais, envio autorizado, limites e histórico em memória. Testar modo desativado e coexistência com cliente V2.1.1. Incluir desde esta etapa validação de texto, isolamento e retenção básica. | P1 vazamento ou consumo de vagas. Avançar com habilitação restrita ao ambiente de testes. |
| **V2.2-08 — Interface dos chats e layout responsivo** | V2.2-07 | `src/chat-session.js`, `src/chat-panel.js`, `collaboration.js`, `main.js`, HTML e CSS. | Abas, não lidas, envio, recolhimento e uso individual opcional com uma conexão por aba. Testar 320, 390, 768, 1024 e 1920 px, teclado e troca de sala. | P2 área de cena ou estado obsoleto. Avançar após verificar foco e ausência de conexões duplicadas. |
| **V2.2-09 — Segurança, retenção e reconexão** | V2.2-07 e V2.2-08 | Serviço de histórico, ciclo de vida de salas, limites, cliente de chat e testes com relógio controlado. | Completar expiração, pruning automático, deduplicação, cursores, não lidas e revogação. Testar 101ª mensagem, fronteira de 24 horas, fim da sala, reinício, entrega atrasada, spam e IP compartilhado. | P1 vazamento ou carga sobre a colaboração. Manter chat desativado até calibração de limites e aprovação integrada. |
| **V2.2-10 — Testes integrados e estabilização** | V2.2-02 a V2.2-09 | Suítes JS, .NET, SignalR e navegador, com resultados registrados neste plano. | Regressões V2.1.1, duas temporárias e sala pública, exportação e recuperação, três transportes e comparativo com e sem chat. Executar builds e suítes completas. | P1 regressão gráfica, de estado ou de capacidade. Avançar com riscos críticos resolvidos e critérios de piloto definidos. |
| **V2.2-11 — Publicação e validação em produção** | V2.2-10 e autorização de publicação | Workflow coordenado existente, manifesto, saúde e configuração de habilitação. | Publicar pelo mesmo SHA, conferir protocolo, prontidão e dados públicos. Começar com chat desativado e habilitar apenas para piloto controlado autorizado. Verificar isolamento, exportação, retenção observável e transportes. | P1 incompatibilidade ou competição por recursos. Desativar chat se houver falha crítica e preservar salas e dados existentes. Sem migrations novas. |
| **V2.2-12 — README definitivo** | V2.2-11 | `README.md` e referências para os documentos existentes. | Documentar uso, arquitetura, limites, retenção e resultados. Conferir comandos, links e compatibilidade com a revisão publicada. | P2 documentação divergente da produção. Encerrar após auditoria de conteúdo e revisão do diff. |

## Matriz de rastreabilidade

| Requisito do PRD | Decisão do TDD | Etapas principais | Evidência de aceite |
|---|---|---|---|
| A1 · Arraste e visualização | D1 | V2.2-02, V2.2-10 | Mouse e toque alteram o ponto correto com escala estável. Grade, seleção, ampliação e reenquadramento funcionam. |
| A2 · Campos, malha e operações de pontos | D1, D2 | V2.2-02, V2.2-10 | Campos, SVG e 3D convergem. Inserção, remoção e preset respeitam validação e recursos substituídos são descartados. |
| A3 · Trajetórias planárias | D1, D2 | V2.2-03, V2.2-10 | Bézier e Catmull-Rom preservam a terceira coordenada, a transformação base e os parâmetros de animação. |
| A4 · Gesto colaborativo | D2 | V2.2-03, V2.2-10 | Lease, prévia sem SQL, uma confirmação por gesto efetivo e preservação de alterações independentes em duas sessões. |
| B1 · Componente acessível | D3 | V2.2-04, V2.2-06 | Fluxo completo por teclado, cópia, link oficial e foco restaurado. |
| B2 · Cobertura gráfica | D3 | V2.2-05, V2.2-06 | Cada domínio do inventário abre um tópico correspondente. |
| B3 · Exemplos e valores atuais | D3 | V2.2-05, V2.2-06, V2.2-10 | Trechos em texto, unidades corretas, atualização por mudanças relevantes e distinção entre prévia e base. |
| C1 · Painel e estados | D6 | V2.2-08 a V2.2-10 | Abas, estados e não lidas funcionam nas larguras planejadas, sem prejudicar o canvas. |
| C2 · Admissão e autoridade | D4, D6 | V2.2-07 a V2.2-10 | Um transporte por aba, global opcional e sala resolvida pelo servidor. Nome validado e horário UTC autoritativo. |
| C3 · Limites e retenção | D5 | V2.2-07, V2.2-09 a V2.2-11 | Fronteiras de 500 caracteres, 100 mensagens e 24 horas. Remoção sem recarga e descarte ao fim da sala, sem SQL adicional. |
| C4 · Reconexão e isolamento | D4 a D6 | V2.2-07 a V2.2-11 | Cursores retomados, janela truncada reconciliada, histórico anterior descartado após reinício e capacidade colaborativa protegida. |

## Validação transversal

- Manter suíte JavaScript, build frontend, build .NET em Release e testes .NET. Usar bancos descartáveis e clientes independentes para SignalR. Nas regressões, cobrir a convergência dos descritores, limites, reconexão, isolamento, encerramento e exportação da iluminação confirmada.
- Exercitar desempenho local de prévias e chat sem saturação. Medir memória, latência de edição, CPU, tráfego e retenção. Na avaliação gráfica, distinguir renderização por software de GPU física. Não inferir capacidade do F1 a partir do piloto local.
- Antes de publicar, verificar protocolo 13, JSON 1, as 11 migrations existentes e cliente V2.1.1. Submeter qualquer incompatibilidade de protocolo à avaliação antes de introduzi-la.
- Durante a V2.2-01, preservar os documentos históricos e manter o trabalho restrito a estes três documentos. O README fica para a V2.2-12.

## Evidências da V2.2-02

- `src/point-editor.js` controla projeção SVG, seleção e ciclo de vida do arraste. `src/modeling-controls.js` integra campos, presets e operações de pontos. As alterações em `src/geometry-controls.js`, `src/controls-panel.js` e `src/main.js` preservam o caminho de validação e limitam o arraste ao modo individual. `src/style.css` define grade, marcadores e ampliação na mesma instância.
- O gesto mantém o enquadramento, coalesce amostras via `requestAnimationFrame` e aplica prévias com intervalo mínimo de 32 ms. A posição do evento final é validada separadamente. O registro reaproveita a malha quando a prévia coincide com a confirmação e descarta recursos substituídos.
- `tests/point-editor.test.js` cobre projeção, captura, cancelamentos, amostras e confirmação única. `tests/modeling-geometries.test.js` verifica última prévia válida, propriedades preservadas, descarte e ida e volta no JSON. Foram aprovados 128 testes JavaScript e 85 .NET. Os builds Vite e .NET Release passaram, com os avisos já conhecidos do Vite. `git diff --check` passou.
- Chrome headless com SwiftShader exercitou arraste de Revolução e Extrusão por mouse, toque emulado de Extrusão, Enter para acessar as coordenadas, Escape, soltura inválida, inserção, remoção, presets, reenquadramento, ampliação e atualização das dimensões da malha durante a prévia. As larguras de 320, 390, 768, 1024 e 1920 px foram verificadas quanto ao encaixe do editor e à rolagem horizontal. O ensaio incluiu a engrenagem de 24 pontos com 32 subdivisões de profundidade, um arraste de 24 amostras e 10 ciclos consecutivos. O contador do renderer voltou ao valor de referência de 6 geometrias após os ciclos. Sem medição de P95, GPU física ou prova de ausência de vazamento de memória.
- Em sala pública local com SQLite e SignalR real, o arraste ficou indisponível, uma alteração numérica foi observada no snapshot de outro cliente e o editor voltou a permitir arraste no modo individual. A edição gráfica de trajetórias e a coordenação de leases do novo editor continuam para a V2.2-03. Protocolo 13, schema JSON 1 e as 11 migrations permanecem intactos.

## Evidências da V2.2-03

- O editor de pontos de Revolução e Extrusão foi habilitado também nas salas. O editor planar de Bézier e Catmull-Rom reutiliza o SVG, projeta a curva e o polígono de controle, indica sobreposições e mantém o plano como preferência local. Os campos numéricos e limites de cada curva foram preservados. O auxiliar 3D mostra o percurso da prévia sem gravar a pose animada.
- A gestão contínua identifica o cancelamento próprio de cada editor. Um gesto pode começar localmente enquanto aguarda o lease. Prévias compartilhadas usam um envio em voo por entidade e coalescem o valor mais recente em janelas de 100 ms. O marcador acompanha a animação do navegador e a reconstrução da prévia usa intervalo mínimo de 32 ms. O envio final usa a intenção original, sem promover prévias aos descritores confirmados. Se a conexão ou o lease forem perdidos antes de enviar a confirmação, o gesto é abandonado. Uma confirmação já enviada e ambígua entra na reconciliação existente.
- O servidor aceita prévias validadas da geometria modelada e dos pontos de spline usando o mesmo contrato `UpdateEntity`. Os testes SQLite com interceptor de commits confirmaram **zero commits SQL nas prévias**, um na alteração final, mesclagem com cor confirmada independentemente e rejeição do mesmo grupo alterado. Protocolo 13, schema JSON 1, pacote 2.1.1 e as 11 migrations foram preservados.
- Chrome headless com contextos independentes, SignalR real e SQLite descartável comprovou edição local de Bézier e Catmull-Rom nos três planos, preservação da terceira coordenada, estações de viewport em 320, 390, 768, 1024 e 1920 px e campos sincronizados. Na sala pública foram observadas prévias remotas de Revolução, Extrusão e Bézier, uma intenção final e exportação confirmada durante e após o arraste. Escape restaurou a forma confirmada. Nas temporárias, outro canal não recebeu prévias, um gesto prolongado renovou e liberou o lease e o encerramento recuperou a forma confirmada. Uma desconexão interrompeu o gesto e a soltura tardia após reconectar não enviou confirmação.

| Ensaio SwiftShader | Janela | Malhas reconstruídas/s (estimativa por descartes) | Prévias transmitidas/s | P95 do intervalo entre quadros | Geometrias do renderer antes/depois |
|---|---:|---:|---:|---:|---:|
| Perfil Garrafa em sala temporária | 2,65 s | 17,8 | 7,2 | 71,5 ms (49 amostras) | 4 / 4 |
| Engrenagem de 24 pontos, profundidade com 32 subdivisões, em outra execução | 2,93 s | 16,1 | 7,2 | 75,1 ms (48 amostras) | 4 / 4 |

- Os ensaios são amostras curtas em renderização por software, sem inferir desempenho em GPU física ou ausência de vazamento. Expiração de sala, revogação após envio ambíguo e toque físico não foram reencenados em navegador nesta etapa. A validação integrada da V2.2-10 deve incluir esses cenários e Catmull-Rom compartilhada nos três planos.
- Validação final com 132 testes JavaScript e 87 .NET aprovados, builds Vite e .NET Release concluídos e `git diff --check` sem erros. A próxima etapa é a V2.2-04, componente de ajuda educacional.

## Evidências da V2.2-04

- `src/education/` reúne o registro de tópicos, o painel reutilizável e os geradores puros de geometrias, transformações e câmeras. A ajuda cobre as 15 formas procedurais, usa os pontos atuais de Revolução e Extrusão e apresenta a transformação base e a projeção atual. Os exemplos declaram a revisão Three.js usada pelo projeto. O laboratório e a ajuda compartilham a ordem dos argumentos dos construtores convencionais e os nomes dos parâmetros.
- Os botões `</>` estão junto a Geometria do objeto, Posicionamento e Câmera e visualização. O painel não modal tem rolagem independente, realce de sintaxe por texto, cópia com feedback, links oficiais, fechamento por botão e Escape e restauração de foco. Os exemplos não são executados. A geometria identifica prévia, alteração local aguardando a sala e valores confirmados quando aplicável.
- A ajuda reage a mudanças dos controles, da seleção, do estado confirmado e da câmera. A chave do tópico elimina renderizações redundantes, inclusive sinais com os mesmos valores. A pose animada fica fora do exemplo de transformação base.
- Chrome headless com SwiftShader verificou abertura sem expandir a seção, atualização do raio da esfera, troca de objeto e forma, perfil de Revolução atualizado durante o arraste, cópia pela área de transferência, Escape com retorno de foco, reabertura por teclado, câmera e órbita com painel aberto. Foram verificadas as larguras de 320, 390, 768, 1024 e 1920 px, o tamanho do canvas com a ajuda aberta e fechada e zero alterações no DOM do código durante a amostra de animação do objeto. Duas sessões com SignalR real e SQLite descartável confirmaram a atualização do exemplo quando o outro participante alterou a esfera na sala pública local.
- Cinco testes novos cobrem resolução do catálogo, as 15 formas, geração determinística, seleção, prévias, parâmetros, unidades, modelagem personalizada, câmera, renderização segura, deduplicação, cópia e foco. Resultado total de 137 testes JavaScript e 87 .NET aprovados. Os builds Vite e .NET Release e `git diff --check` passaram. O Vite manteve os avisos conhecidos do SignalR e do tamanho do bundle.
- Sem validação em dispositivo físico ou com leitor de tela nesta etapa. A V2.2-05 amplia o catálogo. A V2.2-06 completa a integração nos demais controles. O pacote, o protocolo 13, o schema JSON 1 e as 11 migrations permanecem os mesmos.

## Evidências da V2.2-05

| Tópico | Cobertura validada |
|---|---|
| Geometria, transformações e câmera | Três tópicos da V2.2-04 preservados. Incluem 15 geometrias e duas projeções. |
| Materiais e texturas | Quatro tipos de material e oito imagens locais. Valores de PBR, Phong, transparência, lados, cor e transformações UV. |
| Iluminação | Cinco tipos de luz, parâmetros por grupo, piso, resolução e auxiliares. O leitor identifica o estado atual, confirmado ou pendente. |
| Shaders | Seis presets com fontes GLSL originais e valores preparados a partir dos descritores. O exemplo diferencia fontes do preset e configuração didática. |
| Partículas | Fonte, chuva, neve e galáxia com parâmetros do efeito, sementes e exemplos de buffers. |
| Animação e trajetórias | Giro por delta e cinco tipos de trajetória. Bézier e Catmull-Rom leem os pontos XYZ da configuração ou da prévia planar, sem capturar a fase. |
| Modelos | Três GLB públicos, carregamento assíncrono e limites do importador glTF/GLB. Nenhum nome, arquivo ou caminho particular incluído. |
| Inspetor | Topologia, matrizes, arestas, caixa, desempenho e descarte. FPS e contadores instantâneos do renderizador ficam fora da chave de atualização do trecho. |
| Cena | Sete ambientes, composição Three.js e distinção entre as APIs Three.js e o formato de cena JSON do laboratório. |

- Os dez novos tópicos foram exercitados no painel reutilizável em Chrome headless, com controles de teste temporários e contextos representativos. Passaram a troca dos dados de contexto, prévia de trajetória, preservação de GLSL literal, cópia, descarte do caminho particular e restauração de foco. Atualizações de fase com a mesma configuração não geraram mutações no código. A interface mantém os três botões da V2.2-04. A ligação dos novos tópicos ao estado vivo de cada controle é escopo da V2.2-06.
- Sete testes novos verificaram os 13 tópicos, as APIs instaladas no Three.js 0.180.0, sintaxe JavaScript sem execução dos trechos, catálogos, arquivos públicos, conversões, prévias, determinismo e privacidade. A validação final teve 144 testes JavaScript e 87 .NET aprovados. Os builds Vite e .NET Release passaram.
- O chunk principal do Vite foi de 893,28 kB (253,09 kB gzip), cerca de 30 kB a mais que a V2.2-04. Permaneceram os avisos conhecidos de anotações do SignalR e tamanho de chunk. A medição em dispositivos físicos e o custo da integração completa ficam para as etapas seguintes.
- Arquivos por domínio em `src/education/`, além do catálogo, formatação do painel e utilitários de valores. O runtime compartilha os nomes dos uniforms, os tamanhos de mapas de sombra e o resolvedor de URL de modelos com o catálogo. Pacote 2.1.1, protocolo 13, schema JSON 1 e 11 migrations preservados.


### V2.2-06 — Integração completa da ajuda contextual

- Os 13 tópicos do catálogo abrem pelo controle correspondente, usando um único painel não modal. Os botões ficam fora dos resumos expansíveis e compartilham um listener delegado. Materiais, texturas, shaders e trajetórias têm acessos próprios em seus grupos. Cena tem acesso em Ambientes e junto às ações de arquivo.
- O adaptador de contexto lê a seleção atual, as configurações de câmera, cena e inspetor e os estados de edição de objetos, luzes e partículas. A ajuda distingue valores individuais, prévios, pendentes e confirmados. Exemplos de transformação leem a base, e a renderização de código ignora fases de animação. Ao excluir um modelo particular, a ajuda atualiza o contexto sem divulgar o nome do arquivo.
- Arquivos de interface e contexto: `index.html`, `src/style.css`, `src/main.js`, `src/controls-panel.js`, módulos de controles de material, shader, iluminação, partículas, modelos, ambientes e trajetórias, e `src/room-settings-session.js`. Arquivos educacionais: `src/education/control-context.js`, `help-panel.js` e módulos de animação, iluminação, material, modelos, partículas, cenas e shaders. Regressões em `tests/education*.test.js`.

| Tópico | Ponto de acesso | Evidência em Chrome |
| --- | --- | --- |
| Geometrias | Geometria | Raio da esfera, pontos de Revolução e Extrusão, prévia e atualização confirmada de outra sessão. |
| Transformações | Transformação | Coordenadas locais e valores base. |
| Câmera | Câmera | FOV e órbita do canvas com o painel aberto. |
| Materiais | Aparência | Phong e brilho em prévia. |
| Texturas | Aparência, Textura | Mármore e rotação UV. |
| Shaders | Aparência, Shader | Tabuleiro e escala após troca de preset. |
| Iluminação | Cinco grupos de luz e ambiente de iluminação | Prévia ambiente e atualização confirmada de outra sessão. |
| Partículas | Partículas | Contexto ao alternar chuva e neve. |
| Animação | Animação | Velocidade em prévia e nenhuma mutação do bloco de código durante a amostra de animação com parâmetros estáveis. |
| Trajetórias | Trajetória | Arraste de pontos em Bézier e Catmull-Rom. |
| Modelos | Modelos 3D | Importação particular, ocultação do nome de arquivo e exclusão. |
| Inspetor | Inspetor | Contagens da geometria selecionada. |
| Cena | Ambientes e ações de importação/exportação | Substituição por ambiente vazio e explicação do schema junto às ações de arquivo. |

- Chrome headless com WebGL SwiftShader em 320, 390, 768, 1024 e 1920 px. Foram verificados o espaço do canvas, a ausência de rolagem horizontal da página, a rolagem do painel, a cópia, Escape e retorno de foco. Em duas sessões independentes com SignalR real e SQLite descartável, alterações confirmadas apareceram na ajuda da outra sessão na sala pública e na temporária. A saída e o encerramento da temporária atualizaram o contexto.
- 147 testes JavaScript e 87 testes .NET passaram. O build Vite foi concluído. O build Release do backend terminou com zero avisos e zero erros. `git diff --check` passou.

| Arquivo de build | V2.2-05 (kB bruto/gzip) | V2.2-06 (kB bruto/gzip) | Diferença (kB bruto/gzip) |
| --- | ---: | ---: | ---: |
| Chunk principal | 893,28 / 253,09 | 897,06 / 254,33 | +3,78 / +1,24 |
| CSS | 24,59 / 5,75 | 24,83 / 5,81 | +0,24 / +0,06 |
| HTML | 39,63 / 8,43 | 43,12 / 8,70 | +3,49 / +0,27 |
| GLTFLoader | 44,80 / 13,22 | 44,80 / 13,22 | 0 / 0 |
| SignalR, carregado sob demanda | 68,74 / 18,12 | 68,74 / 18,12 | 0 / 0 |

- O Vite continua indicando o tamanho do chunk principal e as anotações PURE do SignalR. O pilar educacional está integrado e a V2.2-07 pode iniciar. GPU física, dispositivos móveis reais e leitores de tela ficam para a V2.2-10.
