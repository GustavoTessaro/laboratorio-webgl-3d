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
| **V2.2-07 — Backend dos chats global e da sala · implementada** | V2.2-01 | Contratos, serviço de chat, hub, limites, diretório, DI e testes .NET. | Admissões distintas, contratos opcionais, envio autorizado, limites e histórico em memória. WebSockets, SSE e Long Polling exercitados em loopback. | Habilitação restrita a testes locais até a validação integrada. |
| **V2.2-08 — Interface dos chats e layout responsivo · implementada** | V2.2-07 | Sessão de chat, painel, descoberta de capacidade, colaboração, HTML, CSS e testes. | Abas, não lidas, envio, recolhimento e uso individual opcional validados em Chrome com SignalR real. Uma conexão ativa por aba e cinco larguras verificadas. | V2.2-09 concentra o endurecimento de reconexão, retenção e limites. |
| **V2.2-09 — Segurança, retenção e reconexão · implementada** | V2.2-07 e V2.2-08 | Contrato opcional de envio, serviço de histórico, filtro SignalR, cliente e testes de relógio controlado. | Deduplicação limitada à geração, fronteira de 24 horas, 101ª mensagem, fechamento concorrente, retomada e paginação verificados. Piloto local com três transportes. | Ativação depende de validação integrada e publicação coordenada. |
| **V2.2-09.1 — Auditoria técnica complementar · concluída** | V2.2-09 | Inventário de textos, controles, modelos, composição de pose e contratos. | Auditoria de leitura aprovada, com matrizes de controles e compatibilidade e critérios para expansão. | A V2.2-10 fica temporariamente suspensa. |
| **V2.2-09.1A — Consolidação documental · concluída** | V2.2-09.1 aprovada | PRD, TDD e plano V2.2. | Registrar decisões, ordem, critérios e contingência de demonstração. Conferir diff e status. | Preservar a base demonstrável e limitar a etapa aos documentos. |
| **V2.2-09.2A — Reorganização dos controles · implementada** | V2.2-09.1A | HTML, CSS, navegação, controles e inspetor. | Seis categorias, seleção persistente, seções exclusivas e rolagem por categoria. Validado em cinco larguras e duas sessões SignalR locais. | A V2.2-09.2B pode começar com as chaves estáveis já disponíveis. |
| **V2.2-09.2B — Infraestrutura i18n · implementada** | V2.2-09.2A | Catálogos locais, seletor, formatadores, códigos de erro e invalidação. | 62 chaves iniciais nos cinco idiomas. Troca em uso validada em Chrome e duas sessões SignalR locais. | A V2.2-09.2C pode avançar com o inventário pendente. |
| **V2.2-09.2C — Traduções completas · concluída no desenvolvimento** | V2.2-09.2B | Interface, backend voltado ao usuário, catálogos e os 13 tópicos existentes. | Paridade em pt-BR, en-US, es, fr e de. Evidências de marcação, validação gráfica, recuperação e colaboração no inventário de fechamento. O 14º tópico nasce localizado na V2.2-09.4B. | Revisão humana nativa e testes em dispositivos físicos, GPU física e leitores de tela ficam para validação manual posterior. |
| **V2.2-09.3A — Personalização básica dos modelos** | V2.2-09.2C | Registro de entidades, assets e controles de aparência. | Tint, opacidade e wireframe no modelo inteiro, restauração e duplicação com aparência independente. Testar duas instâncias, hierarquias e descarte. | P1 mutação de recursos compartilhados. Manter exercícios locais até a integração compartilhada. |
| **V2.2-09.3B — Materiais, texturas, shaders e inspetor** | V2.2-09.3A | Overrides, pools de recursos, cópia de propriedades e inspeção. | Validar todos os slots, malhas e UV antes de aplicar. Testar mapas originais, rollback, restauração, auxiliares, cópia, privacidade, memória e draw calls. | P1 descarte incorreto ou incompatibilidade parcial. Bloquear deslocamento até validar limites, seleção, sombras e colisão. |
| **V2.2-09.4A — Motor simplificado de gravidade** | V2.2-09.3B | Integrador, pose, limites e colisão local. | Testar passo de 1/120 s, subpassos, queda, colisão desligada, quique, repouso, suspensão, limites e custos sob carga. | P1 atravessamento de piso ou instabilidade. Comparar FPS e carga máxima sem operações de rede ou banco por quadro. |
| **V2.2-09.4B — Integração com controles e modelagem** | V2.2-09.4A | Movimento, gizmos, trajetórias, modelos, inspetor e ajuda. | Comandos locais, transição atômica, edição, cancelamento, rotatividade de seleção, exclusão, duplicação e ambientes. Validar novo tópico em cinco idiomas. | P1 pose física promovida à base. Exercitar fases diferentes, escalas, geometrias e leases. |
| **V2.2-09.4C — Colaboração, persistência e compatibilidade** | V2.2-09.3B e V2.2-09.4B | DTOs, validadores, hub, fila, EF Core, migrations, scripts e importação/exportação. | Integrar aparência pública e física juntos no protocolo 14 e schema 2. Validar importação schema 1, recusa de clientes incompatíveis, conflitos, reinício, SQLite e SQL Server, migration aditiva, preservação de dados e reexecução do script. | P1 perda de dados ou de campos por clientes mistos. Não distribuir contrato parcial. |
| **V2.2-10 — Testes integrados e estabilização** | V2.2-09.4C e etapas anteriores | Suítes JS, .NET, SignalR e navegador, com resultados registrados neste plano. | Preservar regressões V2.1.1, salas, arquivos, três transportes, chat e ajuda. Medir comportamento gráfico e recursos e executar builds e suítes completas. | P1 regressão gráfica, de estado ou de capacidade. Avançar com riscos críticos resolvidos e critérios de piloto definidos. |
| **V2.2-11 — Publicação e validação em produção** | V2.2-10 e autorização de publicação | Versão do pacote, script consolidado, workflow coordenado, manifesto, saúde e habilitação. | Preparar pacote 2.2.0, confirmar recuperação e migration aditiva, publicar pelo mesmo SHA e conferir protocolo 14, prontidão e dados públicos. Manter chat desativado até piloto autorizado. | P1 incompatibilidade ou perda de dados. Preservar infraestrutura gratuita e definir reversão compatível com o banco atualizado. |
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
| I1–I3 · Internacionalização | D7 | V2.2-09.2B, 09.2C, 09.4B, 10 | Troca dinâmica em cinco idiomas, fallback e valores canônicos estáveis, textos e caches atualizados. |
| N1–N3 · Navegação | D8 | V2.2-09.2A, 10 | Seis categorias, estados e foco preservados, inspetor suspenso quando oculto. |
| M1–M3 · Modelos | D9, D11 | V2.2-09.3A, 09.3B, 09.4C, 10 | Aplicação atômica, restauração, privacidade, descarte e convergência da aparência pública. |
| P1–P4 · Física | D10, D11 | V2.2-09.4A, 09.4B, 09.4C, 10 | Queda, colisão e repouso reproduzíveis, fase local, transformação base preservada e 14 tópicos. |
| L1–L3 · Compatibilidade e lançamento | D11 | V2.2-09.4C, 10, 11 | Importação legada, migration não destrutiva, atualização coordenada e demonstração local disponível. |

## Validação transversal

- Manter suíte JavaScript, build frontend, build .NET em Release e testes .NET. Usar bancos descartáveis e clientes independentes para SignalR. Nas regressões, cobrir a convergência dos descritores, limites, reconexão, isolamento, encerramento e exportação da iluminação confirmada.
- Exercitar desempenho local de prévias e chat sem saturação. Medir memória, latência de edição, CPU, tráfego e retenção. Na avaliação gráfica, distinguir renderização por software de GPU física. Não inferir capacidade do F1 a partir do piloto local.
- Preservar as evidências da base com protocolo 13, schema 1 e 11 migrations. Antes de publicar a expansão, verificar pacote 2.2.0, protocolo 14, schema 2, 12 migrations, leitura de schema 1 e recusa explícita de clientes incompatíveis.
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

### V2.2-07 — Backend dos chats

O hub existente aceita a capacidade opcional `chatVersion: 1` no status `GET /` quando `Chat__Enabled=true`. A configuração padrão desativa o chat. O protocolo obrigatório continua em 13. O backend aceita inscrições de chat na mesma conexão usada pela cena. A inscrição Global independe da prontidão do provedor e do banco. A inscrição Sala usa apenas a identidade interna associada à conexão pelo servidor. Encerramento, vencimento, saída e desconexão revogam as inscrições correspondentes. O descarte de um contexto gráfico ocioso preserva o chat enquanto a sala for válida.

| Operação | Contrato |
| --- | --- |
| `JoinGlobalChat(displayName, cursor)` | Nome de exibição informado pelo cliente e validado pelo servidor. Cursor nulo para primeira consulta. |
| `JoinRoomChat(cursor)` | Nome de exibição e identidade da sala obtidos da admissão gráfica. |
| `GetChatHistory(scope, subscriptionId, cursor)` | Página com geração, borda retida, maior sequência confirmada, referência UTC, truncamento, continuidade e token de inscrição. Para obter a próxima página, enviar como cursor a sequência do último item aplicado e a mesma geração. |
| `SendChatMessage({ scope, subscriptionId, messageId, text })` | Confirma ID, sequência e geração, com indicador de duplicata. O servidor atribui identidade de exibição, horário e expiração. |
| `LeaveChat(scope, subscriptionId)`, `LeaveRoom()` | Revogam a inscrição solicitada. A segunda operação também libera grupo gráfico, presença e leases. A inscrição global pode continuar dentro da cota exclusiva. |
| `ChatMessageReceived`, `ChatRetentionAdvanced`, `ChatChannelInvalidated` | Eventos com escopo, token de inscrição e carga tipada. Entrega direta e ordenada por inscrição, separada dos grupos gráficos. |

O escopo usa `0` (Global) ou `1` (Sala). Rejeições do chat usam códigos `[CHAT:...]`; admissionamento gráfico conserva os erros `[ROOM:...]`. A V2.2-08 deve registrar os handlers antes de se inscrever e conciliar a página e os eventos pela inscrição, geração e sequência. A maior sequência confirmada da borda informa o progresso do servidor. O cursor do cliente deve refletir a última sequência consumida. Nomes são nomes de exibição sem identidade verificada.

**Limites em vigor.** Cada canal guarda até 100 mensagens por 24 horas. O texto admite até 500 escalares Unicode e 2.000 bytes UTF-8. Entradas vazias, controles e marcas bidirecionais indevidas são rejeitados. As páginas admitem até 25 mensagens e um teto de 32 KiB com margem para o envelope. Há até 12 canais residentes, dois permanentes e capacidade para as dez temporárias padrão. A deduplicação mantém até 256 recibos leves por canal por até dez minutos e continua reconhecendo IDs que ainda pertencem ao histórico. Quando a mensagem e seu recibo já saíram, o cliente deve tratar o resultado como incerto e evitar reenvio automático. A limpeza usa um temporizador em memória agendado pelo próximo prazo e poda oportunista. Suspende o temporizador quando não há prazos. Mensagens, recibos e cursores se perdem após reinício. Nenhum dado do chat entra em SQL ou JSON de cena.

**Capacidade.** Envio por conexão com rajada de três e reposição de um a cada três segundos. Até 30 mensagens por canal e 120 por instância em janelas móveis de um minuto. Até seis inscrições ou consultas por conexão por minuto, com orçamento agregado adicional. Cada inscrição tolera até 16 entregas pendentes, com prazo de cinco segundos por envio. A recuperação de leitores lentos usa reconexão e cursor. Até cinco conexões exclusivas de chat, admitidas somente se sobrarem cinco vagas de transporte. Se a transição de cena para chat exclusivo exceder essa reserva, o servidor revoga Global com motivo `capacity`. A cota gráfica e as cinco vagas de participantes reservadas à sala pública continuam em vigor. A origem permanece sujeita aos controles de transporte existentes, sem banimento por IP.

**Validação.** Passaram 147 testes JavaScript, 93 testes .NET, build Vite, build .NET Release e `git diff --check`. As regressões adicionais usam SignalR WebSocket e SQLite descartável com relógio controlado. Foram exercitados chat desativado, caminho de um cliente protocolo 13 sem operações de chat, acesso sem admissão gráfica, isolamento entre Global, Pública e duas temporárias, retirada de permissões, envio e recuperação concorrentes, retomada, 101ª mensagem, cortes de expiração, exclusão automática da janela, colisão de IDs, reinício, fronteiras de Unicode e capacidade. O trecho Global de inscrição, envio e leitura do histórico não acionou comandos de leitura ou escrita nos interceptores de integração.

**Piloto reproduzível.** Executar `node scripts/chat-transport-smoke.mjs http://127.0.0.1:5080` contra o backend Release local com SQLite descartável, `Chat__Enabled=true` e as migrations locais aplicadas. O script altera iluminação na sala pública desse banco. O último ensaio usou três clientes, quatro mensagens e oito alterações de iluminação. Retenção observada de três mensagens no Global e uma na Sala.

| Transporte do remetente e canal | Confirmação (ms) | Entrega a todos os inscritos (ms) |
| --- | ---: | ---: |
| WebSockets · Global | 11,21 | 13,70 |
| SSE · Global | 1,96 | 2,39 |
| Long Polling · Global | 2,88 | 1,82 |
| SSE · Sala | 5,09 | 5,37 |

A confirmação da iluminação teve mediana de 5,73 ms sem envios simultâneos e 5,13 ms durante os envios, quatro amostras por condição. A diferença é inconclusiva em um ensaio curto e sujeito a aquecimento. O working set do processo foi de 81,3 para 100,8 MiB e a memória privada de 29,9 para 36,4 MiB entre a prontidão e o fim do piloto. Essas medidas incluem aquecimento do SignalR, colaboração gráfica e SQLite. Capacidade, caudas de latência e consumo no F1 seguem pendentes.

Arquivos principais em `backend/Laboratorio.Collaboration/`: `Contracts/ChatContracts.cs`, `Services/ChatService.cs`, `Hubs/LaboratoryHub.Chat.cs`, `Hubs/LaboratoryHub.cs`, `Hubs/RoomInvocationOrder.cs`, `Hubs/CollaborationLimits.cs`, `Services/RoomDirectory.cs`, `Services/RoomStateStore.cs`, `Services/TemporaryRoomLifecycle.cs` e `Program.cs`. Testes em `ChatIntegrationTests.cs`, `RoomIsolationTests.cs` e `CollaborationLimitsTests.cs`, mais o script de piloto. Schema JSON 1 e as 11 migrations preservados. A V2.2-08 pode integrar o cliente. Reconciliação de não lidas, calibração de capacidade e endurecimento continuam nas etapas previstas.

### V2.2-08 — Interface dos chats e layout responsivo

- A interface usa `chatVersion: 1` do status para exibir o controle. A descoberta faz uma consulta inicial e aproveita a consulta existente ao abrir a colaboração. A inscrição só ocorre por ação explícita. `CollaborationClient` coordena o transporte SignalR compartilhado pelo chat Global, criação e admissão gráfica. A saída da cena usa `LeaveRoom` quando o Global continua ativo, com serialização da saída e do próximo ingresso. O servidor mantém autoridade sobre cotas e admissões.
- O cliente mescla páginas e eventos por geração, sequência e inscrição. As 25 mensagens mais recentes carregadas são exibidas primeiro; mensagens anteriores retidas podem ser abertas mantendo a posição de leitura. O contador considera novas mensagens retidas e é atualizado conforme elas se tornam visíveis ou expiram. Eventos de outra inscrição são ignorados. O rascunho Global acompanha a aba. O rascunho Sala é descartado na troca ou encerramento. A expiração local usa a referência UTC do servidor, temporizador e revisão ao retomar a aba. A reconexão básica recupera o Global e recupera o chat da Sala após readmissão gráfica.
- Mensagens e nomes são inseridos como texto. A própria mensagem é identificada pelo UUID de envio da aba. Enter envia, Shift+Enter insere quebra, e Enter durante composição IME fica com o editor. Para suportar esse fluxo, o backend passou a aceitar LF em mensagens e conserva a rejeição de LF em nomes e dos demais caracteres de controle. O envio incerto mantém o rascunho e impede uma repetição com o mesmo texto enquanto o resultado permanecer incerto.
- O painel usa três colunas a partir de 1.000 px e uma gaveta nas larguras menores. Recolher restaura o espaço no desktop. O `ResizeObserver` existente recalcula o renderer e a câmera sobre o mesmo canvas. A gaveta usa o viewport visual, com botões de toque de pelo menos 44 px. A navegação usa abas acessíveis, Escape e restauração de foco.

| Cenário | Evidência local |
| --- | --- |
| Individual | Global com três navegadores independentes. O tráfego do participante exclusivo não continha ingressos gráficos. |
| Pública | Troca de mensagens de Sala, isolamento em relação ao Global e saída mantendo o mesmo transporte. |
| Temporárias | Duas salas independentes. Mensagens Sala isoladas e mensagens Global compartilhadas. Convites, troca de sala, encerramento e reconexão verificados. Após perda controlada, foi observado um único transporte ativo. |
| Histórico e teclado | 28 mensagens em uma temporária. O painel abriu 25 e revelou as anteriores mantendo a âncora de leitura. Anúncio de não lidas, Enter, Shift+Enter, evento de composição IME, Escape, foco e HTML literal verificados no Chrome. |
| Cena e ajuda | Mesmo elemento canvas antes e depois de expandir e recolher. Objeto de Revolução e seu editor disponíveis, com ajuda de câmera e exemplo LatheGeometry abertos junto ao chat. |
| Chat desativado | O botão permaneceu oculto. A sessão individual não abriu SignalR, e a sala pública continuou acessível. A ausência de `chatVersion` também é tratada como indisponibilidade pela descoberta. |

| Viewport (px) | Canvas aberto (px) | Canvas recolhido (px) |
| ---: | ---: | ---: |
| 320 | 282 | 282 |
| 390 | 337 | 337 |
| 768 | 426 | 426 |
| 1.024 | 349 | 579 |
| 1.920 | 784 | 1.102 |

Chrome headless com WebGL SwiftShader e SQLite descartável, sem rolagem horizontal nas cinco larguras. As imagens de 390 e 1.920 px foram capturadas fora do repositório. Dispositivos físicos, teclado virtual real, leitores de tela e GPU física seguem pendentes.

| Build (kB bruto/gzip) | V2.2-07 | V2.2-08 | Diferença |
| --- | ---: | ---: | ---: |
| JS principal | 897,06 / 254,33 | 912,39 / 259,75 | +15,33 / +5,42 |
| Colaboração sob demanda | 68,74 / 18,12 | 69,27 / 18,18 | +0,53 / +0,06 |
| CSS | 24,83 / 5,81 | 27,51 / 6,47 | +2,68 / +0,66 |
| HTML | 43,12 / 8,70 | 46,18 / 9,32 | +3,06 / +0,62 |
| GLTFLoader | 44,80 / 13,22 | 44,81 / 13,22 | +0,01 / 0 |

Passaram 153 testes JavaScript e 93 testes .NET, build Vite, build .NET Release e `git diff --check`. O relógio controlado cobre a fronteira de 24 horas sem reduzir a retenção real. Os testes também cobrem reconciliação de cursores, eventos obsoletos, 101ª mensagem, Unicode e confirmação incerta. Permanecem os avisos anteriores do Vite sobre tamanho de chunk e anotações PURE do SignalR.

Arquivos criados: `src/chat-session.js`, `src/chat-panel.js`, `src/collaboration-availability.js` e `tests/chat-session.test.js`. Integrações em `index.html`, `src/style.css`, `src/main.js`, `src/collaboration.js` e `tests/collaboration-recovery.test.js`. Ajuste de LF em `ChatService.cs` e `ChatIntegrationTests.cs`. A V2.2-09 pode seguir com o endurecimento de reconexão e retenção. O protocolo 13, o schema JSON 1 e as 11 migrations permanecem vigentes. A disponibilidade do chat em produção segue desativada.

### V2.2-09 — Segurança, retenção e reconexão dos chats

| Prioridade | Achado | Correção |
| --- | --- | --- |
| P1 | O envio podia voltar ao histórico depois do descarte do recibo. A ausência de vínculo com a geração permitia reprocessar uma operação antiga após reinício. | `SendChatMessage` agora exige a geração retornada na inscrição e UUIDv7. Um ID novo no servidor precisa ter menos de sete minutos, com até 15 segundos de tolerância para o futuro. Um recibo conhecido ou uma mensagem retida retorna a sequência anterior. Um ID vencido e desconhecido é recusado. |
| P1 | A confirmação ambígua do encerramento podia deixar o chat responder enquanto a persistência da sala estava incerta. | O filtro já valida admissão e vigência sob a ordem da sala. Inscrição, histórico e envio passam a esperar a recuperação da prontidão do contexto. O Global não depende desse contexto. |
| P2 | Uma página atrasada podia atrasar a referência de expiração, e lacunas entre eventos podiam ficar sem consulta de recuperação. O DOM recolhido podia conservar texto expirado. | A borda e o relógio de retenção avançam de forma monotônica. Uma lacuna inicia uma consulta limitada pelo cursor. Páginas, estados de leitura e eventos são reconciliados pela inscrição e pela geração. A limpeza atualiza o painel recolhido. |
| P2 | Uma revogação interrompida podia disparar nova inscrição Global. O esgotamento da recuperação da cena podia derrubar desnecessariamente o chat Global. | A intenção Global é cancelada antes de aguardar a revogação. A recuperação gráfica libera sua admissão e mantém o transporte se o Global ainda o utiliza. Respostas de envio de outra geração mantêm o estado incerto. |

**Contrato e limites.** A exigência de geração e UUIDv7 pertence ao contrato opcional do chat ainda em desenvolvimento. O frontend e o backend da V2.2 devem ser publicados juntos. Clientes V2.1.1 continuam no protocolo obrigatório 13 sem operações de chat. O schema JSON 1 e as 11 migrations foram preservados. O chat continua desativado por padrão. O servidor guarda recibos por até dez minutos e 256 IDs por canal. A janela admissível de um ID novo, somada à tolerância, cabe em oito rajadas de 30 e comporta no máximo 240 mensagens do canal antes de o ID vencer. O cliente reconcilia confirmações incertas pelo histórico e nunca cria automaticamente outro envio. Um reenvio explícito no contrato conserva operação e geração. A interface não realiza reenvio automático.

Foram mantidos cinco transportes exclusivos com cinco vagas reservadas na admissão, três mensagens de rajada por conexão e uma reposição a cada três segundos, 30 mensagens por canal e 120 por instância por minuto, seis inscrições ou consultas por conexão por minuto, 16 entregas pendentes por inscrição e até 25 itens e 32 KiB por página. As cotas de participantes gráficos e a reserva da sala pública continuam independentes. Os limites por origem continuam permitindo múltiplos alunos na mesma rede. Mensagens admitem 500 escalares Unicode e 2.000 bytes UTF-8, LF e texto português usual. Controles indevidos, Unicode inválido, texto vazio e marcas bidirecionais indevidas continuam rejeitados. Logs usam descrições sem o texto da mensagem. Históricos e deduplicação permanecem em memória.

| Cenário | Evidência obtida |
| --- | --- |
| Admissão e isolamento | SignalR/SQLite e Chrome exercitaram Global, Pública e duas temporárias. Uma conexão exclusiva não pôde editar a cena. Um token de outra sala falhou. O fechamento mantido por barreira SQL rejeitou envio e inscrição concorrentes na Sala, enquanto o Global seguiu disponível. |
| Retenção no servidor | Relógio controlado confirmou a 101ª mensagem, a fronteira exata de 24 horas e a retirada automática sem novas consultas. O histórico Global, a inscrição e o envio foram exercitados com interceptores que observaram zero comandos SQL no trecho. |
| Retenção no navegador | Testes de relógio confirmaram expiração offline, retomada após suspensão simulada, alteração visível da hora local, borda monotônica e descarte de páginas antigas. O frontend usa referência UTC e relógio monotônico, sem consulta periódica. Se o monotônico parar durante suspensão, uma discrepância positiva de mais de dois segundos aciona expiração conservadora. Uma correção manual positiva durante a suspensão é indistinguível de tempo adormecido e pode antecipar o descarte local. |
| Reconexão e geração | Chrome recuperou o Global e a temporária na mesma conexão compartilhada após queda do WebSocket. O piloto desconectou e reconectou clientes WebSocket, SSE e Long Polling e recuperou a mensagem perdida por cursor. Casos unitários confirmaram cancelamento de recuperação obsoleta, lacunas, histórico truncado, troca de geração e rascunhos por sala. |
| Confirmação ambígua | O teste SignalR esperou o observador receber a mensagem, fechou o remetente sem consumir sua confirmação e reenviou o mesmo ID após nova inscrição. O servidor devolveu a sequência original, e o histórico manteve uma só entrada. A remoção do recibo e a geração de outro processo rejeitaram reprocessamento. |
| Interface e compatibilidade | Chrome com WebGL SwiftShader confirmou 28 mensagens paginadas, âncora de leitura, HTML literal, composição IME simulada, ajuda e editor de Revolução, cinco larguras e fluxo com chat desativado. O caminho de cliente protocolo 13 sem chamadas de chat foi exercitado na integração. |
| Capacidade e estabilidade | Os testes cobriram cinco conexões exclusivas no mesmo endereço, reserva de transporte, rajadas, recuperação de vagas e cotas gráficas. Há um temporizador de retenção no serviço e um por sessão de frontend, com handlers removidos ao trocar transporte ou encerrar a sessão. Soak e medição de memória após expiração real de 24 horas seguem pendentes. |

**Piloto local controlado.** `node scripts/chat-transport-smoke.mjs http://127.0.0.1:5080 --pilot` usa um backend Release local e SQLite descartável. Alterações de iluminação confirmadas foram medidas isoladamente e junto do chat. A latência de distribuição termina quando o último destinatário inscrito recebe a mensagem.

| Medida | Amostras | P50 (ms) | P95 (ms) |
| --- | ---: | ---: | ---: |
| Confirmação de chat | 48 | 6,27 | 10,70 |
| Distribuição de chat | 48 | 6,24 | 13,13 |
| Distribuição por WebSockets | 20 | 8,10 | 13,13 |
| Distribuição por SSE | 20 | 5,40 | 12,53 |
| Distribuição por Long Polling | 8 | 3,04 | 3,66 |
| Edição gráfica sem chat simultâneo | 24 | 8,54 | 9,38 |
| Edição gráfica com chat simultâneo | 24 | 7,89 | 10,08 |

O piloto observou 24 mensagens retidas por canal no fim da amostra principal. A fronteira de 100 foi comprovada separadamente com relógio controlado. O working set ficou entre 112,6 e 124,2 MiB após aquecimento e foi de 117,2 MiB no último ponto. A memória privada ficou entre 41,8 e 48,8 MiB nesse intervalo e terminou em 40,9 MiB. As medidas incluem runtime, SignalR e SQLite. A amostra de Long Polling é pequena, a comparação de edição é descritiva e o piloto não estabelece capacidade para o App Service F1.

Passaram 159 testes JavaScript, 95 testes .NET, build Vite, build Release e `git diff --check`. `npm audit` e os dois projetos NuGet com dependências transitivas relataram zero vulnerabilidades conhecidas nas fontes consultadas. Arquivos de produção alterados: `ChatContracts.cs`, `RoomInvocationOrder.cs`, `ChatService.cs`, `src/chat-panel.js`, `src/chat-session.js`, `src/collaboration.js` e `src/main.js`. Regressões em `ChatIntegrationTests.cs`, `RoomIsolationTests.cs`, `tests/chat-session.test.js` e `tests/collaboration-recovery.test.js`. O piloto foi ampliado em `scripts/chat-transport-smoke.mjs`.

No encerramento da V2.2-09, a base estava apta a iniciar a estabilização do escopo anterior. A decisão posterior da V2.2-09.1 suspendeu a V2.2-10 até incorporar a expansão. Para publicação, ainda são necessárias a validação final integrada e a distribuição coordenada do contrato de chat. O comportamento em dispositivos suspensos reais, a estabilidade prolongada de memória e a capacidade da Azure seguem pendentes. Nenhum teste de carga externa foi realizado.

### V2.2-09.1A — Ordem, riscos e contingência

Ordem definitiva: **09.2A → 09.2B → 09.2C → 09.3A → 09.3B → 09.4A → 09.4B → 09.4C → 10 → 11 → 12**. Os novos controles e mensagens entram com chaves i18n desde sua criação. A 09.2A prepara os rótulos para a infraestrutura da 09.2B. Definir conjuntamente os campos de aparência e física antes de integrar persistência. Exercícios locais das etapas 09.3 e 09.4A–B precedem o corte compartilhado único da 09.4C. Ajustes internos de ordem podem antecipar a validação de contratos, mantendo a integração compartilhada indivisível e fora da distribuição até ficar compatível.

- **P1 · Dados e versão.** Comparar presença, conteúdo e contagem de entidades e recibos antes e depois em bancos descartáveis. Verificar script SQL Server idempotente, EF Core sem diferenças pendentes, snapshots, migração de arquivos, recibos ambíguos e incompatibilidade de clientes antigos. Qualquer impedimento à migration consolidada precisa de justificativa antes de mudar a proposta.
- **P1 · Instâncias e pose.** Exercitar compartilhamento e descarte de modelos em ciclos de duplicação, restauração, substituição e saída. Medir objetos gráficos, memórias aproximadas, draw calls, custo de física, P50/P95 de quadro e tráfego. Comparar a mesma cena e o mesmo ambiente entre a base e a expansão. Distinguir SwiftShader e GPU física. Usar relógio controlado para repouso, suspensão e estabilidade em 30, 60 e 120 FPS.
- **P2 · Interface e tradução.** Validar 320, 390, 768, 1.024 e 1.920 px, navegação por teclado, foco, textos longos, caches, anúncios e ajuda. Registrar hardware, dispositivos, métodos de revisão e limitações. Regressões incluem chat, reconexão, edição gráfica, isolamento de salas e privacidade dos particulares.
- **Apresentação de 11/12/2026.** Preservar uma revisão funcional conhecida, com build local verificado, cenas de demonstração compatíveis e roteiro ensaiado em modo individual. Manter essa revisão e os arquivos de cena disponíveis como contingência. Incluir incrementos na demonstração somente após validação do cenário. Se colaboração, migration, GPU ou infraestrutura estiverem indisponíveis, apresentar a base offline. O prazo acadêmico não autoriza publicar incrementos sem validação.

Esta consolidação altera somente os três documentos V2.2. As validações da expansão são previstas, e as evidências anteriores continuam registradas com as condições sob as quais foram obtidas.

### V2.2-09.2A — Navegação dos controles

As abas de duas linhas ficam fora da região rolável. Há uma única categoria visível, seleção persistente, foco visível, rótulos e ícones. O teclado usa setas, Home e End. Os grupos principais usam a exclusividade nativa de `details` por categoria. Os subgrupos permanecem montados e as posições de rolagem são restauradas por categoria. Rótulos novos têm chaves estáveis para a i18n. As barras de rolagem usam as cores do tema.

Somente a criação explícita de Revolução ou Extrusão aciona a abertura contextual de Objeto → Geometria, com foco no título da seção. A troca de categoria e o fechamento de uma seção principal usam os cancelamentos de prévia já existentes. A ajuda retorna o foco à aba ativa quando o acionador original está oculto. Avisos de expiração da sala e a ação de exportação permanecem fora da área rolável, acessíveis de qualquer categoria.

| Categoria | Controles |
| --- | --- |
| Cena | Lista, seleção, capacidade e adição de objetos. Arquivos JSON, modelos públicos e particulares, participantes, lotação, convites, prazo e gestão da sala. |
| Objeto | Duplicar, excluir, copiar e aplicar propriedades. Posicionamento, gizmos, coordenadas, geometria, Revolução e Extrusão, aparência, materiais, texturas, UV e shaders. |
| Ambiente | Presets e demonstrações, iluminação, sombras, piso, grade, auxiliares e partículas. |
| Movimento | Rotação automática, trajetórias e editores planares. |
| Câmera | Projeção, FOV, zoom, vistas, enquadramento, posição, alvo, eixos e restauração. |
| Inspetor | Geometria, hierarquia, limites, auxiliares, transformação base e visual, matrizes, métricas e histórico de quadros. |

| Viewport (px) | Canvas antes (px) | Canvas depois (px) | Extensão da rolagem dos controles antes → depois (px) |
| ---: | ---: | ---: | ---: |
| 320 | 282 × 305 | 267 × 305 | 649 → 16 |
| 390 | 337 × 301 | 337 × 301 | 660 → 12 |
| 768 | 427 × 585 | 427 × 585 | 619 → 0 |
| 1.024 | 580 × 581 | 580 × 581 | 580 → 0 |
| 1.920 | 1.102 × 577 | 1.102 × 577 | 580 → 0 |

Medições em Chrome headless no Windows com SwiftShader, altura de viewport de 850 px e chat recolhido. A coluna de rolagem compara o painel inicial completo da base com a categoria Cena inicial. A 320 px, a remoção da largura mínima corrige um excedente horizontal de 15 px causado pela barra de rolagem vertical. A área do canvas passa a caber integralmente na página. No painel novo, seções longas continuam roláveis, com as abas fixas e restauração da posição. Nenhuma das cinco larguras exibiu rolagem horizontal no documento ou no painel.

| Saída Vite (kB bruto/gzip) | Antes | Depois | Diferença |
| --- | ---: | ---: | ---: |
| JS principal | 914,41 / 260,52 | 916,68 / 261,39 | +2,27 / +0,87 |
| Colaboração | 69,43 / 18,23 | 69,43 / 18,22 | 0 / −0,01 |
| CSS | 27,51 / 6,47 | 28,81 / 6,71 | +1,30 / +0,24 |
| HTML | 46,18 / 9,33 | 53,49 / 10,20 | +7,31 / +0,87 |
| GLTFLoader | 44,81 / 13,22 | 44,81 / 13,22 | 0 / 0 |

Em janelas de 1,5 s, o gráfico do inspetor foi redesenhado sete vezes enquanto ativo em ambas as revisões. A base fez oito redesenhos quando o inspetor permaneceu expandido fora da área visível do painel. A versão nova fez zero ao mudar para Câmera e retomou a amostragem ao voltar. Essa medição conta trabalho do inspetor e não estima ganho geral de FPS.

O ensaio em Chrome verificou a identidade do canvas, órbita, navegação por teclado, arrastes de quatro editores, subgrupos, rolagem, partículas, ajuda e restauração de foco. A categoria Cena abriu os diálogos de importação e exportação e carregou um GLB do catálogo. Em duas sessões com SignalR real e SQLite descartável, uma mudança de cor foi confirmada na outra sessão sem trocar sua categoria Ambiente. As sessões trocaram mensagens no Global e no chat da sala pública usando uma conexão ativa por sessão. O ensaio também gerou seis capturas desktop e exemplos móveis em 320 e 390 px fora do repositório.

Passaram 161 testes JavaScript e 95 testes .NET, os builds de produção e `git diff --check`. `git status --short` foi conferido. Os testes cobrem distribuição, restauração de rolagem, montagem, seleção, foco e suspensão das amostragens. Dispositivos físicos, leitores de tela e medições em GPU física seguem pendentes. Os avisos conhecidos do Vite foram preservados.

Arquivos de produção alterados neste incremento: `index.html`, `src/style.css`, `src/control-navigation.js`, `src/controls-panel.js`, `src/geometry-controls.js`, `src/education/help-panel.js`, `src/inspector-controls.js`, `src/graphics/graphics-inspector.js`, `src/main.js` e `src/room-ui.js`. Testes em `tests/control-navigation.test.js`, `controls-panel.test.js`, `education.test.js` e `graphics-inspector.test.js`. Pacote 2.1.1, protocolo 13, schema JSON 1 e 11 migrations preservados. O chat permanece desativado por padrão. A V2.2-09.2B pode começar.

### V2.2-09.2B — Infraestrutura de internacionalização

`src/i18n/index.js` oferece resolução semântica, interpolação nomeada, pluralização, formatadores `Intl` com cache por idioma e opções, assinatura de mudanças com cancelamento e persistência da chave `laboratorio-webgl-3d.locale`. O padrão e fallback são pt-BR. Valores inválidos e armazenamento indisponível têm tratamento local. `src/i18n/catalogs.js` reúne 62 chaves iniciais por domínio em pt-BR, en-US, es, fr e de. `src/i18n/interface.js` atualiza `lang`, título, folhas de texto e atributos declarativos. A atualização de estado dinâmico é inscrita por componente e ocorre na troca do idioma.

O seletor usa bandeiras SVG locais, abreviaturas, nomes nativos, marca visual e estado acessível. Setas, Home, End, Escape, clique fora e retorno de foco foram previstos na implementação. A ativação por mouse evita desfocar um campo que está sendo editado. O idioma não participa do protocolo, dos descritores, da autorização, da persistência de cenas ou da origem das mensagens.

| Domínio e módulos | Cobertura inicial e chaves | Pendências para a V2.2-09.2C | Caches, backend e dados canônicos |
| --- | --- | --- | --- |
| Estrutura, `index.html`, `main.js`, `style.css` | `shell.*` para título, marca, cabeçalho, idioma, rodapé e títulos iniciais | Metadescrições, dicas do canvas, rótulos de WebGL e instruções remanescentes | Atualizar texto e atributos na troca. URLs e IDs ficam literais. |
| Navegação e objetos, `controls-panel.js`, `control-navigation.js`, `geometry-controls.js`, `modeling-controls.js`, `scene-object-list.js` | `controls.*` para categorias, seleção, capacidade, adição e seções iniciais | Ações, validações, formas, presets, opções e labels dinâmicos dos SVGs | Atualizar nomes de catálogo por ID, rótulos e textos em cache. Preservar o nome real, o foco, a categoria, os gestos e a rolagem. |
| Câmera e inspetor, `camera-controls.js`, `inspector-controls.js` | Apresentação numérica da câmera por `Intl` | Projeções, eixos, ajuda de valores, métricas, gráficos e formatação do inspetor | Reformatar saídas. Inputs numéricos, matrizes e serialização mantêm os valores canônicos. |
| Aparência, movimento e ambiente, `material-controls.js`, `shader-controls.js`, `trajectory-controls.js`, `lighting-controls.js`, `particle-controls.js`, `environment-controls.js` e catálogos gráficos | Categorias localizadas pela navegação | Opções, unidades, tooltips, reportes, descrições de presets, erros e confirmações | Invalidar rótulos gerados e formatadores, preservar códigos de catálogo, UV, GLSL e descritores. Falhas de configuração compartilhada dependem de códigos autorizados pelo servidor. |
| Modelos e arquivos, `model-controls.js`, `graphics/model-settings.js`, `scene-import*.js`, `scene-export*.js` | Título de Arquivos da cena | Nomes de catálogo, descrições, estados de carga e importação, exportação, avisos e validações | Localizar catálogo por ID, sem traduzir nomes de arquivos, caminhos, URLs ou conteúdo exportado. |
| Colaboração, `main.js`, `room-ui.js`, `room-recovery.js`, `room-operation-result.js`, `collaboration.js`, `scene.js` | `room.*` para modos, estados gerais, título do diálogo e presença. `errors.*` no ingresso | Diálogo completo, ocupação, expiração, convites, confirmação, leases e operações | Invalidação das etiquetas no canvas com reuso da textura e do sprite. Nomes e códigos permanecem literais. Mapear detalhes estáveis para `HubException`, `LockResultDto.Reason`, falhas sem prefixo e demais chamadas que ainda exibem `error.message`. |
| Chat, `chat-panel.js`, `chat-session.js` | `chat.*` para abas, nomes acessíveis, campo, envio, contagem, não lidas e fechamento. Datas e horas exibidas por `Intl` | Inscrição, saída, vazio, retenção, truncamento e erros dinâmicos do chat | Atualizar horários nos nós existentes e preservar rascunhos, mensagens, autores e UTC do servidor. Reter código e parâmetros seguros da falha para tradução ao trocar de idioma. |
| Ajuda, `src/education/` | `education.*` para cabeçalho didático, fechar e copiar | Prosa, unidades, estados, notas e textos de links dos 13 tópicos. Geometrias, transformações, câmera, materiais, texturas, iluminação, shaders, partículas, animação, trajetórias, modelos, inspetor e cena | Localizar apresentação usando o mesmo catálogo de tópicos. Incluir idioma nas chaves de renderização dos conteúdos traduzidos. Preservar JavaScript, GLSL, URLs, dados de contexto e exemplos canônicos. Aplicar a estrutura ao futuro 14º tópico de física. |

O mapeamento inicial de erros ignora o detalhe livre de falhas desconhecidas de ingresso e preserva os analisadores de `[ROOM:…]` e `[CHAT:…]`. A localização dos demais caminhos deve manter a classificação e os prazos de espera e usar apenas parâmetros conhecidos. Não houve revisão humana nativa. O estágio cobre a infraestrutura e exemplos representativos, e a interface ainda contém trechos em português durante os outros idiomas.

**Validação local.** 165 testes JavaScript e 95 testes .NET passaram, assim como os builds Vite e Release. Os testes verificam fallback, armazenamento, assinatura com cancelamento, paridade das chaves, divergências de parâmetros, pluralização, números, datas, unidades, descritores e códigos de erro. Chrome headless com SwiftShader exercitou cinco idiomas, navegação por teclado e mouse e verificou ausência de rolagem horizontal em 320, 390, 768, 1.024 e 1.920 px. Em duas sessões com SignalR real e SQLite descartável, a troca preservou canvas, câmera, seleção, animação ativa, editor, categoria, seção, rolagem, ajuda e rascunho. Durante as cinco trocas foram observadas cinco atualizações no rótulo monitorado, zero invocações SignalR adicionais na sessão exercitada e conteúdo idêntico em `RoomEntities`. O foco do rascunho foi mantido durante a troca por mouse. Capturas desktop e móveis foram geradas fora do repositório.

| Saída Vite (kB bruto/gzip) | Antes | Depois | Diferença |
| --- | ---: | ---: | ---: |
| JS principal | 916,68 / 261,39 | 929,64 / 266,57 | +12,96 / +5,18 |
| CSS | 28,81 / 6,71 | 29,96 / 6,97 | +1,15 / +0,26 |
| HTML | 53,49 / 10,20 | 57,07 / 10,99 | +3,58 / +0,79 |
| Colaboração | 69,43 / 18,22 | 69,43 / 18,22 | 0 / 0 |
| GLTFLoader | 44,81 / 13,22 | 44,81 / 13,22 | 0 / 0 |

Arquivos criados: `src/i18n/index.js`, `src/i18n/catalogs.js`, `src/i18n/interface.js` e `tests/i18n.test.js`. Integrações em `index.html`, `src/style.css`, `src/main.js`, `src/scene.js`, `src/controls-panel.js`, `src/camera-controls.js`, `src/chat-panel.js` e `src/education/help-panel.js`. `git diff --check` passou; `git status --short` foi conferido. Pacote 2.1.1, protocolo 13, schema JSON 1, 11 migrations e chat desativado por padrão preservados. Testes em dispositivos físicos e leitores de tela permanecem pendentes. A V2.2-09.2C pode começar.

#### V2.2-09.2C · checkpoint de internacionalização

Os cinco catálogos têm **503 chaves por idioma**, contando a base da V2.2-09.2B. A paridade das chaves verifica o que entrou no catálogo. A cobertura da aplicação depende também de migrar os textos ainda escritos diretamente nos módulos.

| Domínio | Chaves por idioma | Cobertura deste checkpoint e lacunas |
| --- | ---: | --- |
| Estrutura | 8 | Cabeçalho e rodapé da etapa anterior. Restam instruções e mensagens gerais. |
| Controles | 129 | Rótulos estáticos das seis categorias, cores e modos de exibição, projeções, sete vistas e dicas dinâmicas da câmera. Restam textos explicativos e vários controles dinâmicos de aparência, partículas e inspetor. |
| Geometria | 42 | As 15 opções, seus grupos e parâmetros. A apresentação usa separadores locais e os inputs conservam valores canônicos. Restam dicas e erros geométricos. |
| Diálogos | 31 | Rótulos de entrada, origem da cena inicial, validações básicas e ações de importação, exportação e colaboração. Restam descrições, notificações e validações. |
| Ambientes | 25 | Nomes, descrições e objetivos dos sete ambientes. As opções mantêm os IDs e o estado de aplicação usa chaves. |
| Pontos | 27 | Revolução e Extrusão, dez presets e nomes acessíveis dos pontos, inclusive sobrepostos. |
| Trajetórias | 31 | Cinco tipos, propriedades, planos e instruções de Bézier e Catmull-Rom. Restam mensagens de validação geradas na edição. |
| Iluminação | 49 | Nomes, descrições e parâmetros das cinco luzes, piso, grade, sombras, auxiliares e respectivos exemplos educacionais. |
| Salas | 32 | Estados gerais, presença, entrada, capacidade, avisos de expiração, convites e confirmação de encerramento. Restam notificações de saída, operações pendentes, leases e caminhos de recuperação. |
| Chat | 24 | Abas, inscrição, edição, paginação, retenção, truncamento e vários erros. Restam caminhos complementares de UI e erro. |
| Ajuda | 93 | Botões dos 13 tópicos, feedback de cópia e conteúdo de Geometrias, Transformações, Câmera, Modelos 3D e Inspetor. Iluminação compartilha chaves do seu próprio domínio. Restam Materiais, Texturas, Shaders, Partículas, Animação, Trajetórias e Cena. |
| Erros | 12 | Resolução por códigos estáveis, com teste de fallback genérico para código desconhecido. Ainda faltam caminhos que repassam detalhes textuais do backend e erros locais. |

Os catálogos por domínio estão em `src/i18n/`. A marcação estática usa o vínculo da V2.2-09.2B em `index.html`. As atualizações de estado e de elementos existentes ficam nos módulos de câmera, ambiente, geometria, modelagem, trajetória, SVG de pontos, iluminação, colaboração e chat. O painel em `src/education/help-panel.js` considera o idioma e a chave do estado na invalidação. Comentários localizados foram inseridos nos próprios pontos de geração dos exemplos. Identificadores do Three.js e do GLSL, URLs oficiais, nomes personalizados, códigos, mensagens de usuários e descritores canônicos permanecem literais.

Foram acrescentados testes de inventário das geometrias, ambientes, presets e trajetórias, de tratamento dos erros conhecidos e de sintaxe de exemplos representativos dos seis tópicos localizados em cada idioma. A comparação de exemplos verifica que o código executável e as URLs continuam iguais. Um caso com modelo particular confirma que um nome de arquivo privado não entra na apresentação. A auditoria de referências estáticas foi estendida aos módulos em `src/`. A investigação de literais sem chave e a auditoria completa de chaves órfãs permanecem pendentes.

O bundle principal passou de **929,64 / 266,57 kB** para **1.012,06 / 295,22 kB** (bruto/gzip), um aumento de **82,42 / 28,65 kB**. HTML passou de **57,07 / 10,99 kB** para **62,63 / 11,78 kB**. CSS continua em **29,96 / 6,97 kB**. O aviso de chunk acima de 500 kB continua. A comparação do carregamento sob demanda deverá usar o catálogo completo.

**Validação local.** Passaram 170 testes JavaScript e 95 testes .NET, os builds Vite e Release e `git diff --check`. Chrome headless e SwiftShader passaram nas 25 combinações de pt-BR, en-US, es, fr e de com 320, 390, 768, 1.024 e 1.920 px. O ensaio navegou nas seis categorias, verificou rótulos de geometria, projeção, ambientes e iluminação e mediu ausência de rolagem horizontal na página no cenário exercitado.

Duas sessões independentes em sala pública com SignalR real e SQLite descartável confirmaram a propagação de um objeto de Revolução. Com rotação, câmera ortográfica, editor, ajuda e rascunho ativos, cinco mudanças de idioma preservaram a cena em memória, as linhas persistidas em `RoomEntities` e a mesma conexão, sem novas invocações SignalR observadas. Um ingresso direto por cliente SignalR usando um código inexistente retornou `[ROOM:validation]`. O mapeamento da falha real produziu mensagens nos cinco idiomas no navegador. Os demais erros, as salas temporárias, os quatro editores e os 13 tópicos ainda precisam da matriz ponta a ponta completa. Foram geradas dez capturas da ajuda de Revolução em 390 e 1.920 px no diretório `%TEMP%/lab-i18n-v2292c-screens`.

**Parecer.** A V2.2-09.2C continua aberta. A aprovação para a V2.2-09.3A depende de completar as traduções ainda pendentes e executar as regressões correspondentes. Não houve revisão humana por falantes nativos.

#### V2.2-09.2C · continuação do checkpoint

A extensão mantém a arquitetura da etapa anterior e resulta em **775 chaves em cada um dos cinco idiomas**. A contagem considera uma entrada por chave plural, independentemente do número de formas.

| Domínio | Chaves por idioma | Cobertura acrescentada |
| --- | ---: | --- |
| Estrutura e interface | 8 + 22 | Mensagens WebGL, instruções do canvas, descrições de modelos e ações de cena. |
| Controles, geometria, ambientes, pontos, trajetórias e iluminação | 129 + 42 + 25 + 27 + 31 + 49 | Catálogos do checkpoint anterior preservados. Conteúdo de trajetória também usado pela ajuda. |
| Aparência, shaders e partículas | 50 + 34 + 36 | Propriedades, presets, descrições, métricas, leitura de parâmetros e mensagens representativas. Rótulos atualizados nos elementos montados. |
| Diálogos e arquivos | 31 + 17 | Importação e exportação, resumo pluralizado, estados de preparação, limites de tamanho, JSON corrompido ou incompatível. Validações sem código próprio recebem mensagem localizada genérica. |
| Modelos e inspetor | 12 + 51 | Catálogo por ID, carregamento, recuperação de particulares, estatísticas, matrizes, projeção, topologia e diagnósticos visuais. |
| Sala, chat, recuperação e erros | 32 + 24 + 15 + 12 | Saída com operações pendentes, aviso de encerramento, conflitos de bloqueio, recuperação e prazo de reenvio por frequência. Os códigos e as decisões de reenvio do protocolo 13 permanecem iguais. |
| Ajuda | 128 | Geometrias, Transformações, Câmera, Materiais, Texturas, Shaders, Iluminação, Partículas, Animação, Trajetórias, Modelos 3D, Inspetor e Cena têm conteúdo nos cinco idiomas. Cada tópico também usa chaves dos domínios pertinentes. |

Os novos catálogos estão em `src/i18n/`. Foram atualizados `index.html`, os módulos de educação em `src/education/`, os controles de materiais, shaders, partículas, modelos e inspeção, os diálogos de cena, o importador, `main.js`, `room-ui.js` e `local-mode-exit.js`. `src/graphics/entity-registry.js` fornece o código estável da falha de limites de ondulação. Os testes educacionais foram ampliados em `tests/education.test.js` e `tests/education-integration.test.js`.

A validação educacional gera 65 exemplos representativos, um por tópico e idioma. Ela verifica a sintaxe JavaScript, os links oficiais e a igualdade do código executável após excluir os comentários didáticos localizados. No Chrome headless, o ensaio abriu os 13 painéis nas cinco larguras em cada idioma e exercitou a mudança contextual na cena compartilhada. O ensaio de salas temporárias criou uma sala descartável, ingressou com outro navegador, enviou mensagem no chat da sala, propagou um objeto, alternou os idiomas, reconectou o convidado, saiu voluntariamente e encerrou pelo criador. Uma falha real de ingresso com código inexistente foi mapeada nos cinco idiomas a partir de `[ROOM:validation]`. Capturas fora do repositório em `%TEMP%/lab-i18n-v2292c-final-screens`.

Identificadores e nomes técnicos, APIs JavaScript/GLSL, nomes personalizados e históricos, arquivos, URLs, mensagens do chat, códigos de convite e valores canônicos continuam literais. A calibração dos bundles pode considerar divisão por idioma quando a cobertura restante estiver definida. Esta execução manteve os catálogos locais junto ao aplicativo para disponibilidade imediata e uso offline. A revisão foi técnica.

| Saída Vite | Checkpoint anterior | Continuação | Diferença |
| --- | ---: | ---: | ---: |
| JavaScript principal | 1.012,06 kB | 1.076,10 kB | +64,04 kB |
| JavaScript principal, gzip | 295,22 kB | 315,83 kB | +20,61 kB |
| HTML, bruto/gzip | 62,63 / 11,78 kB | 63,36 / 11,92 kB | +0,73 / +0,14 kB |
| CSS, bruto/gzip | 29,96 / 6,97 kB | 29,96 / 6,97 kB | 0 / 0 kB |

Passaram **170 testes JavaScript**, **95 testes .NET**, os builds Vite e Release e `git diff --check`. A primeira tentativa do build Release coincidiu com o processo SignalR do ensaio e encontrou a DLL bloqueada no Windows. O build e a suíte passaram após o encerramento do processo. `git status --short` foi conferido.

O ensaio individual complementar mudou o idioma com os editores de Revolução, Extrusão, Bézier e Catmull-Rom montados e preservou os elementos SVG. Exercitou material Standard, textura de madeira, shader quadriculado, falha real de limites da ondulação, adição de partículas e carregamento de um modelo público e outro particular. O nome do particular permaneceu literal. O teste importou um JSON válido, trocou o idioma com o diálogo aberto e transferiu a cena por exportação. A leitura do arquivo baixado confirmou o identificador de formato, o schema 1 e a cena vazia escolhida para o ensaio.

**Parecer da continuação.** A V2.2-09.2C permanece aberta. Ainda há textos explicativos e atributos de acessibilidade em `index.html`, validações específicas em módulos gráficos e notificações de interação em `main.js`. A matriz comprova os painéis educacionais e os fluxos descritos. Ela não cobre todos os fluxos em cada combinação de idioma e largura. Faltam cenários reais representativos de capacidade e persistência e uma auditoria completa de referências e literais. A V2.2-09.3A ainda depende desses critérios.

#### V2.2-09.2C · inventário de fechamento

| Origem e caminho | Texto ou falha inventariada | Correção e evidência |
| --- | --- | --- |
| `index.html` e `bindStaticTranslations` | Dicas do inspetor, rotação, trajetória, shaders e atributos de canvas, chat, controles e gráficos | Chaves `interface.*` ligadas ao DOM. Precisão do inspetor derivada de `POSITION_PRECISION`. Auditoria automatizada de texto e atributos e verificação da etiqueta do canvas em Chrome fr/de. |
| `geometry-controls.js`, `modeling-geometries.js`, `geometries.js` | Dicas por forma, contorno cruzado, pontos repetidos, eixo, chanfro, faixa e orçamento da malha | `interface.*Hint` e erros `validation.*` tipados. Chrome confirmou a mesma instância do editor ao retraduzir um perfil inválido em fr/de. Testes unitários confirmaram a chave nos cinco idiomas. |
| `controls-panel.js`, `delete-confirmation.js`, `scene-object-list.js` | Rotação, limite de objetos, duplicação, aplicação de propriedades, exclusão e presença | Localização do estado e das ações com formatação numérica e atualização pontual. Tooltips resolvidos por `room.presenceEditing` e `room.presenceLast`, com o nome literal. |
| `material-controls.js`, `shader-controls.js`, `object-materials.js`, `shader-settings.js`, `entity-registry.js` | Cor, textura, configuração e limites de deformação, retorno de cópia GLSL | Chaves por família de validação e atualização dos retornos. Os testes verificam os exemplos JavaScript e a presença exata das fontes GLSL dos seis presets nos cinco idiomas. |
| `lighting-controls.js`, `particle-controls.js`, `trajectory-controls.js` e validadores gráficos correspondentes | Parâmetros inválidos, limites de efeitos e partículas, alvo, eixo, alcance e trajetória | `validation.*` com parâmetros canônicos formatados na interface. Erros permanecem traduzíveis ao alternar idioma. |
| `gltf-validation.js`, `model-assets.js`, `model-settings.js` e `bindModelControls` | Formato, recursos, textura, dimensões, orçamento, capacidade e importação no modo colaborativo | Chaves de validação para as famílias de rejeição. Diagnósticos internos ficam separados. |
| `scene-import.js`, `bindImportDialog`, `bindSceneExportDialog` e `bindRoomDialog` | Geometria inválida, IDs duplicados, limites, preparação da cena inicial e retorno de download | Chaves e parâmetros seguros, retorno atualizado nos elementos existentes, nome de arquivo preservado. |
| `loadEnvironment`, `bindEnvironmentControls`, `createRoomSettingsSession` e `LaboratoryHub.UpdateLighting/UpdateParticles` | Permissão, sincronização, frequência, configuração inválida e indisponibilidade | Preservação de `[ROOM:…]` e dos diagnósticos históricos. Mensagens conhecidas de atualização passaram a incluir prefixos. SignalR local retornou `validation` para luz inválida e `transient` durante bloqueio de escrita SQLite, seguido de reingresso e nova gravação. |
| `chatError`, `showChatFailure` e formulário de chat | Geração, janela de envio, frequência e nome vazio | Chaves de recuperação e duração derivada do código. SignalR local confirmou rejeição de texto e frequência. A decisão anterior sobre confirmação incerta foi mantida. |
| `ObjectCapacityIsReportedThroughSignalRWithoutPreventingRejoin` e testes de isolamento e chat | Capacidade, admissão, leases e limites | Teste novo semeia o limite de objetos em SQLite e confirma `[ROOM:capacity]` e o reingresso. A suíte existente cobre reserva de participantes, limite de salas, leases e rejeições do chat. |

O catálogo inclui **865 chaves por idioma**. A auditoria separa exceções de produto e nomenclatura técnica, rótulos dos próprios idiomas, campos nativos do navegador, nomes e arquivos dos usuários, valores canônicos, identificadores de protocolo, texto de chat, URLs e GLSL. A cobertura de marcação e atributos usa uma lista explícita de controles dinâmicos responsáveis. Foram mantidas as evidências anteriores das 25 combinações de largura e idioma, dos 13 tópicos e da colaboração temporária.

**Validação de fechamento.** Passaram 174 testes JavaScript, 96 testes .NET, o build Vite, o build .NET Release e `git diff --check`. `git status --short` foi conferido. O ensaio direcionado com SignalR real e SQLite descartável observou `[ROOM:capacity]`, `[ROOM:validation]`, `[ROOM:conflict]`, `[ROOM:transient]`, `[CHAT:validation]` e `[CHAT:rate:<ms>]`. A falha de persistência foi induzida com bloqueio de escrita na conexão do teste. Depois de liberá-lo, o cliente retornou à sala e persistiu uma alteração de iluminação. Os códigos observados resolveram chaves em todos os idiomas. A duração parametrizada de frequência tem cobertura unitária. Chrome a 390 px confirmou o erro de Revolução atualizado em francês e alemão, sem trocar o SVG nem provocar rolagem horizontal. A suíte .NET verificou separadamente o limite de salas, a reserva de participantes, leases e a limitação do chat.

**Desempenho.** Os arquivos-fonte de catálogo somam 205.432 bytes. O JS principal passou de 1.076,10 para **1.110,75 kB**, e de 315,83 para **327,15 kB gzip**. Na V2.2-10, vale medir o custo de inicialização por idioma antes de decidir sobre a divisão dos catálogos. O carregamento permaneceu local e imediato.

**Parecer final.** A validação de desenvolvimento permite iniciar a V2.2-09.3A em execução posterior. A matriz usa ensaios direcionados e evidências acumuladas, sem afirmar que cada combinação de erro, idioma e resolução foi executada. As verificações manuais posteriores seguem registradas. Pacote 2.1.1, protocolo 13, schema JSON 1, 11 migrations e chat desativado por padrão foram preservados.

### V2.2-09.3A — Personalização básica dos modelos

**Concluída.** O catálogo e a importação particular convergem no registro de entidades. A aparência foi integrada nesse ponto e ao painel **Objeto → Aparência**. O objeto raiz, a hierarquia, as transformações e a malha original permanecem no fluxo existente. A cópia de aparência entre modelos aplica apenas tint, fator de opacidade, transparência e aramado. A duplicação mantém a aparência com clones independentes. Os dois tópicos educacionais afetados foram atualizados e os cinco catálogos têm 874 chaves cada.

| Materiais e recursos | Política |
| --- | --- |
| Slot único ou array de materiais | Toda a hierarquia precisa oferecer cor, opacidade, transparência e aramado antes de habilitar os controles. Slots vazios e materiais sem essas propriedades tornam o modelo incompatível. |
| Materiais compatíveis, como Standard ou Basic | A tonalidade multiplica a cor original, e a opacidade multiplica a opacidade original. As opções de transparência e aramado preservam propriedades equivalentes do original quando desativadas. |
| Geometrias, texturas e mapas | As referências continuam compartilhadas pelo mecanismo de assets. Os materiais só são clonados na primeira alteração. Os mesmos clones são reutilizados durante os ajustes. |
| Restauração, duplicação e descarte | A restauração recoloca referências originais por mesh e descarta exclusivamente os clones da instância. A duplicação cria clones próprios. A exclusão restaura antes de liberar a referência ao asset. |
| Colaboração e schema 1 | Uma personalização local de modelo público impede exportar ou iniciar colaboração até a restauração. O aviso preserva a cena local. Modelos particulares continuam locais e são listados para exclusão explícita da exportação. Os controles ficam indisponíveis nas salas. |

**Arquivos.** Novos módulos em `src/graphics/model-appearance.js`, `src/model-appearance-controls.js` e `src/i18n/model-appearance-texts.js`. Integração em `index.html`, `src/style.css`, `src/controls-panel.js`, `src/graphics/entity-registry.js`, `src/main.js`, `src/i18n/catalogs.js`, `src/scene-export.js` e nos diálogos de importação e exportação. Conteúdo revisto em `src/education/materials.js` e `src/education/models.js`. Regressões em `tests/model-appearance.test.js`, `tests/controls-panel.test.js`, `tests/education.test.js` e `tests/model-import.test.js`.

**Validação.** 178 testes JavaScript, incluindo 70 exemplos educacionais verificados, e 96 testes .NET aprovados. Builds do frontend e do backend Release aprovados. O JS principal passou de 1.110,75 para 1.121,75 kB e de 327,15 para 330,48 kB gzip. O Chrome headless com SwiftShader exercitou os três modelos públicos e um GLB particular com quatro meshes e quatro materiais. Validou personalização, restauração, duplicação independente, exclusão, reimportação, integração com gizmo por eventos, animação, trajetória e ajuda. Status localizado e ausência de rolagem horizontal foram verificados em 320 px (de), 390 px (fr), 768 px (es), 1.024 px (en-US) e 1.920 px (pt-BR).

**Integração e recursos.** Duas sessões independentes, SignalR real e SQLite descartável confirmaram colaboração na sala pública após restaurar a aparência, com controles restritos e sem a nova propriedade nas invocações observadas. A tentativa anterior foi bloqueada no cliente sem chamadas de ingresso. Em oito ciclos de personalização, restauração, duplicação e exclusão após aquecimento, os contadores permaneceram em 29 geometrias, uma textura e seis programas. A identidade original dos materiais foi recuperada em cada ciclo. Capturas locais fora do Git foram geradas para os estados original, personalizado, aramado, duplicado e restaurado.

**Limites e próximo passo.** A medição curta em SwiftShader precisa ser complementada por uso prolongado e GPU física. A V2.2-09.3B pode começar. A integração compartilhada das novas propriedades permanece prevista para a V2.2-09.4C.

### V2.2-09.3B — Personalização avançada dos modelos

**Concluída.** O controlador de aparência local estende a 09.3A. Valida a hierarquia e prepara materiais e texturas antes de alterar os slots. O painel usa os catálogos de material, textura e shader existentes. Os cinco idiomas têm 891 chaves cada. Os tópicos de Modelos, Materiais, Texturas, Shaders e Inspetor foram atualizados.

| Modo | Compatibilidade e transição |
| --- | --- |
| Original | Mantém o tipo e as propriedades de cada material. Tint e opacidade atuam sobre a cor e a opacidade originais. A restauração recoloca as referências originais por mesh e por slot. |
| Basic | Cor, opacidade, transparência, aramado e lado. Preserva mapas de cor, alfa, oclusão, luz e especular quando oferecidos pelo material de destino e com UV compatível. |
| Phong | Acrescenta brilho, especular e emissão. Mapas passam pelo mesmo teste de propriedade do destino e canal UV, incluindo normal, bump e emissivo quando compatíveis. |
| Standard | Acrescenta rugosidade, metalicidade e emissão, com retenção dos mapas correspondentes quando compatíveis. |
| Texturas de catálogo | As oito texturas substituem apenas o mapa de cor. Todas as malhas precisam de UV. Remover a textura recupera o mapa compatível original. Repetição, deslocamento e rotação são locais à variante. |
| Gradiente, Quadriculado e Lava | Exigem UV em todas as malhas. Na transição para shader, o mapa personalizado e seus ajustes UV são limpos. Uniforms reaproveitam o catálogo existente. |
| Fresnel e Holograma | Exigem normais em todas as malhas. Os shaders compatíveis trabalham sem mapas ou sombras. A preparação compila antes de publicar os materiais. |
| Onda de vértices | Indisponível em modelos. A deformação exigiria atualizar limites espaciais, seleção, gizmos, sombras e colisão. As geometrias procedurais conservam seu fluxo. |

**Recursos.** Os originais e mapas compatíveis permanecem com o asset. Cada instância possui seus materiais de override e sua variante de textura. Alterações UV reaproveitam a variante. A troca, restauração e exclusão liberam somente recursos próprios. O orçamento soma a variante aos mapas originais, que continuam disponíveis para restauração. Permanecem os limites de seis modelos, oito texturas e 2.097.152 pixels por modelo e 6.291.456 pixels por cena. A hierarquia é indexada no controlador e os auxiliares montam sua lista ao trocar de modelo, com até 16 meshes e 512 amostras no total por tipo de auxiliar amostrado.

**Inspetor.** Totais da hierarquia para meshes, materiais distintos na instância, vértices, triângulos e índices, com contagens de meshes indexados e não indexados. Inclui união dos atributos, caixa normalizada, dimensões, matrizes e estado da aparência. Arestas, vértices, normais, caixas e esferas acompanham as matrizes dos meshes. Os auxiliares de modelos são descartados ao ocultar o inspetor e as amostragens são suspensas. A seleção e os limites continuam baseados no asset estático normalizado. A física deve usar esse volume na raiz e considerar a pose, escala e rotação, mantendo a Onda indisponível até validar um volume conservador e as demais interações.

**Arquivos.** `src/model-advanced-appearance-controls.js` foi criado. Integração em `index.html`, `src/model-appearance-controls.js`, `src/controls-panel.js`, `src/scene.js` e `src/i18n/model-appearance-texts.js`. Módulos gráficos alterados em `src/graphics/` incluem `model-appearance.js`, `model-assets.js`, `object-materials.js`, `entity-registry.js`, `graphics-inspector.js`, `inspection-data.js` e `inspection-helpers.js`. Também foram atualizados `src/inspector-controls.js`, cinco módulos educacionais e as suítes de aparência e inspetor.

**Evidências.** 182 testes JavaScript, 96 testes .NET e os dois builds aprovados. O Chrome headless com SwiftShader exercitou os três modelos do catálogo, um arquivo particular com quatro meshes e quatro materiais, os três tipos substitutos, as oito texturas, repetição UV, os cinco shaders permitidos e os cinco auxiliares. Verificou idioma e dimensões em 320 (de), 390 (fr), 768 (es), 1.024 (en-US) e 1.920 px (pt-BR), além de gizmo por eventos, animação, trajetória, restauração, duplicação e exclusão. Incompatibilidade de atributos e falhas de carregamento e compilação foram exercitadas em regressões determinísticas. As capturas estão fora do repositório.

**Medições.** O JS principal passou de 1.121,75 para 1.135,25 kB e de 330,48 para 335,04 kB gzip. Em oito ciclos com textura, shader, restauração, duplicação e exclusão, o renderer retornou a 29 geometrias, uma textura e seis programas. O registro voltou aos mesmos 12 materiais de instância e o teste de inspetor confirmou descarte ao ocultar. Foram observados 20 auxiliares ao ativar os cinco tipos no Farol. Os números são de uma amostra curta local, sem GPU física.

**Parecer.** A 09.4A pode começar. A aparência permanece local. Duas sessões com SignalR real e SQLite descartável confirmaram a sala pública após a restauração. A proteção de exportação e ingresso bloqueou um override avançado e as invocações observadas ficaram livres do descritor local. Protocolo 13, schema JSON 1, 11 migrations, versão 2.1.1 e chat desativado por padrão foram preservados.

### V2.2-09.4A — Motor simplificado de gravidade e piso

**Concluída.** O integrador em `src/graphics/gravity.js` recebe configuração, estado transitório, tempo e limite inferior projetado. O registro em `src/graphics/entity-registry.js` mantém a base canônica separada e compõe a orientação animada com o deslocamento em −Y global. A configuração parte desativada, com Terra (9,81 m/s²), piso ligado e restituição 0,3. O valor 0,3 produz um rebote perceptível com dissipação rápida. Lua, Marte, Netuno e Júpiter usam 1,62, 3,73, 11,27 e 25,92 m/s². Uma unidade equivale a um metro.

| Aspecto | Implementação e limites |
| --- | --- |
| Passo | Euler semi-implícito com `v ← v − g × h` e `y ← y + v × h`, com `h = 1/120 s`. O loop existente fornece o delta bruto à física e mantém o delta anterior limitado para a animação. |
| Tempo | Até oito subpassos por quadro. O excedente é descartado. Deltas a partir de 250 ms são tratados como interrupção. A mudança de visibilidade limpa a fração acumulada. |
| Piso | A projeção da caixa local usa a linha Y da matriz da pose. O integrador detecta o cruzamento de Y=0 pelo limite inferior, resolve o contato e aplica `v ← −e × v` no restante do passo. Com dissipação, rebotes abaixo de 0,25 m/s entram em repouso. Um objeto em repouso acompanha a correção de contato e desperta se sua orientação liberar espaço. |
| Limites de execução | Velocidade vertical limitada a ±30 m/s, posição vertical da raiz entre −20 e 20 m e duração acumulada de até 120 s. A execução para de forma controlada nesses limites. O piso e a grade visuais são independentes da colisão. |
| Projeção e edição | A caixa da geometria ou do ativo normalizado fica em cache. A projeção escalar é recalculada quando mudam a caixa, a escala ou a orientação. Usa um volume aproximado, inclusive para caixas que envolvam espaços vazios em modelos. Onda de vértices é incompatível com gravidade. |
| Gestos e transições | O registro suspende o avanço em manipulações e prévias. O gizmo calcula a diferença a partir da pose inicial e aplica o delta à base. A confirmação de uma base diferente inicia o estado com velocidade zero. Cancelamento mantém o estado compatível. A duplicação copia a configuração e parte da base. |
| Serialização | A configuração e o estado físico ficam fora dos descritores do protocolo 13. Ao detectar configuração local, o laboratório bloqueia exportação schema 1 e admissão colaborativa com mensagem localizada. As mensagens novas têm paridade nos cinco idiomas, com 896 chaves por catálogo. |

**API disponível para 09.4B.** `readPhysics(id)` lê configuração e uma cópia do estado. `setPhysics(id, configuração)` altera a configuração. `setPhysics(id, configuração, { replaceTrajectory: true })` confirma a transição de trajetória para gravidade. `transitionToTrajectory(id, configuração)` faz a transição oposta. `physicsCommand(id, 'play' | 'pause' | 'reset')` inicia, retoma, pausa ou restaura à base. A API retorna falso quando a operação é inaplicável e lança erro localizado para incompatibilidades de configuração. Os controles, a ajuda e a integração compartilhada pertencem às subetapas seguintes.

**Arquivos.** Novos módulos `src/graphics/gravity.js`, `src/i18n/physics-texts.js` e `tests/gravity.test.js`. Integração em `src/graphics/entity-registry.js`, `src/graphics/visual-bounds.js`, `src/scene.js` e `src/i18n/catalogs.js`. Guardas de interoperabilidade em `src/main.js`, `src/scene-export.js`, `src/scene-export-dialog.js` e `src/scene-import-dialog.js`.

**Validação numérica.** Após um segundo a 30, 60 e 120 FPS, velocidade de −9,81 m/s e deslocamento de −4,945875 m nos três casos. A diferença para os −4,905 m da solução analítica é 0,040875 m, conforme o erro de deslocamento de meio passo do Euler semi-implícito. Testes também cobriram presets e limites de entrada, impacto a 30 m/s, restituição zero e um, repouso, suspensão, queda sem piso, limite de duração, cancelamento de gizmo, duplicação, exclusão, configurações incompatíveis e preservação da base. Total de 189 testes JavaScript e 96 .NET aprovados. Builds de produção aprovados.

**Navegador e desempenho.** O ensaio temporário fora do repositório usou Chrome headless com SwiftShader. Caixa, Revolução, Extrusão, Farol, Pórtico, Satélite e um GLB particular com quatro meshes alcançaram repouso com limite inferior em Y=0 e base canônica intacta. Os limites locais foram reutilizados. Uma sessão local confirmou o bloqueio de exportação e ingresso com física configurada e entrou depois na sala pública com SignalR real e SQLite descartável, sem descritor físico nas invocações observadas.

| Cena de 100 objetos, 120 quadros por cenário | Física desligada | Física em execução |
| --- | ---: | ---: |
| Atualização de animação e física, P50 | ≤ 0,10 ms | 0,20 ms |
| Atualização de animação e física, P95 | 0,10 ms | 0,40 ms |
| Intervalo entre quadros, P95 | 18,10 ms | 17,50 ms |
| Subpassos agregados por quadro, média / máximo | 0 / 0 | 182,93 / 294 |

Foram usados 100 objetos configurados a 0 m/s² para manter a carga durante a janela, com integração e projeção ativas nos objetos acima do piso. As diferenças de tempo de quadro não demonstram ganho de desempenho. Em oito ciclos de restauração e reprodução, os contadores permaneceram em 114 geometrias, uma textura e quatro programas. As medições são curtas, feitas em renderização por software. O bundle principal passou de 1.135,25 para 1.144,16 kB e de 335,04 para 337,81 kB gzip.

**Parecer.** A 09.4B pode começar. O motor usa uma caixa delimitadora e um piso horizontal, com aproximação do contato durante a rotação. A validação externa em GPU física e a integração dos controles e da ajuda continuam nas etapas seguintes. Pacote 2.1.1, protocolo 13, schema JSON 1, 11 migrations e chat desativado por padrão foram preservados.

### V2.2-09.4B — Controles, inspetor e conteúdo de física

**Concluída.** Em **Movimento → Física e gravidade**, o painel expõe os presets, os campos numéricos e sliders, a colisão e os comandos do motor existente. A seção usa a exclusividade nativa da categoria e mantém os editores anteriores montados. Seleção, navegação e idioma preservam a execução. Alterar a configuração volta à base em estado Pronto. Restaurar zera deslocamento e velocidade e conserva as configurações. Remover restaura os padrões e libera a exportação ou admissão quando não houver outras restrições locais.

| Fluxo | Decisão |
| --- | --- |
| Presets e valores | Os valores vêm de `GRAVITY_PRESETS`. A correspondência é numérica e os controles mantêm valores canônicos. A apresentação usa `Intl`. Netuno e Júpiter são referências no nível de 1 bar. |
| Reprodução | Disponibilidade deriva do estado real. Pronto inicia, Pausada retoma, Em execução e Em repouso permitem pausa. Limite atingido permite restauração. Um observador de 200 ms atualiza a seção visível e escreve texto somente quando o estado muda. |
| Trajetória e rotação | A confirmação precede a transição atômica em ambos os sentidos. Cancelar preserva o modo atual. Animação de rotação permanece ativa com física. A Onda tem indicação localizada de incompatibilidade. |
| Transformação, modelagem e cópia | Campos em **Objeto → Posicionamento → Transformação base** editam posição, rotação em graus e escala no modo individual. Gizmos e prévias reutilizam o congelamento da 09.4A. A cópia reproduz configurações compatíveis sem copiar fase, velocidade ou deslocamento. Uma aplicação com textura pendente revalida a entidade antes de concluir. |
| Inspetor | A seção de transformações mostra base, pose visual, deslocamento, velocidade, gravidade, estado e limite inferior global. A amostragem mantém 200 ms, suspende-se quando oculta e reutiliza as matrizes existentes. |
| Educação | O 14º tópico explica aceleração, Euler semi-implícito, passo fixo, colisão aproximada, restituição, repouso e diferenças entre base e pose. Usa configurações reais e um exemplo de caixa com acumulador, sem incluir nomes particulares. Os cinco catálogos têm 940 chaves cada. |

**Arquivos.** Criados `src/physics-controls.js`, `src/base-transform-fields.js`, `src/education/physics.js` e `tests/physics-controls.test.js`. Integrados `index.html`, `src/controls-panel.js`, `src/trajectory-controls.js`, `src/scene.js`, `src/inspector-controls.js`, os registros em `src/education/catalog.js` e `src/i18n/catalogs.js` e as traduções em `src/i18n/physics-texts.js`. Alterações pontuais em `src/graphics/entity-registry.js`, `src/graphics/graphics-inspector.js` e `src/graphics/model-appearance.js`. Regressões adicionais nas suítes de educação e Inspetor.

**Resultados.** 192 testes JavaScript e 96 testes .NET aprovados. Builds de produção aprovados. Chrome com SwiftShader exercitou os cinco presets, configuração personalizada, rejeição de valor acima do limite, restituição zero e um, piso ligado e desligado, pausa, retomada, restauração e repouso. Exercitou confirmações aceitas e recusadas nos dois sentidos, geometria convencional, Revolução, Extrusão, os três modelos públicos e um GLB particular personalizado e com animação de rotação. O ensaio confirmou congelamento e cancelamento por eventos do gizmo, edição de escala e troca de geometria. As larguras 320, 390, 768, 1.024 e 1.920 px foram verificadas em de, fr, es, en-US e pt-BR, respectivamente. A ajuda permaneceu disponível durante a troca de idioma e a execução.

**Colaboração.** Duas sessões independentes com SignalR real e SQLite descartável ingressaram na sala pública após remover as configurações locais. O navegador verificou o bloqueio de exportação e de ingresso antes disso. As invocações observadas não levaram propriedades físicas. Pacote 2.1.1, protocolo 13, schema JSON 1, 11 migrations e chat desativado por padrão foram preservados.

**Desempenho local.** Com 100 objetos configurados e 120 quadros por cenário, o P95 da atualização física e de animação foi 0,60 ms com os controles abertos e 0,50 ms com o Inspetor aberto, ante 0,40 ms na amostra da 09.4A. O observador dos controles mediu no máximo 0,10 ms. O Inspetor aberto registrou P95 de 0,50 ms incluindo os quadros sem amostra e máximo observado de 1,30 ms. Os P95 de intervalo entre quadros foram 36,70 ms e 55,10 ms ante 17,50 ms na 09.4A. Câmera, resolução e carga de renderização dos ensaios diferiram. Essa comparação não isola o custo WebGL ou demonstra capacidade em GPU física. O bundle passou de 1.144,16 para 1.162,94 kB e de 337,81 para 344,14 kB gzip.

**Parecer.** A 09.4C pode começar. A interface numérica de transformação e toda a configuração física continuam locais. As capturas de controles, objetos em simulação, ajuda e Inspetor ficaram fora do repositório. Testes físicos em GPU, dispositivos e leitores de tela seguem para a validação integrada.

### V2.2-09.4C — Aparência e física compartilhadas

**Concluída.** Protocolo 14, schema JSON 2 e 12 migrations no código. Pacote 2.1.1 e chat desativado por padrão. O manifesto da publicação coordenada exige mesmo SHA, protocolo 14 e schema 2 no frontend e no backend. A publicação deve interromper o escritor antigo antes da migration e ativar o frontend depois da prontidão do backend compatível.

| Caminho | Regra |
| --- | --- |
| `EntityDto.ModelAppearance` | Override opcional para modelos do catálogo. Valida cor, opacidade, tipos, referências e intervalos. Onda de vértices permanece indisponível. Os 12 primitivos dos três GLBs do catálogo têm UV e normais com tipos e contagens verificadas. Mapas e variantes mantêm isolamento. Cada textura de catálogo tem 512 × 512 px e entra no orçamento existente. |
| `EntityDto.Physics` | Configuração opcional com gravidade, habilitação, restituição e piso. Ausência representa 9,81 m/s², 0,3, piso ligado e gravidade desativada. O backend rejeita valores não finitos, gravidade ativa com trajetória ou com Onda de vértices. Estado de execução e pose transitória permanecem no navegador. |
| Intenções e concorrência | Aparência do modelo tem grupo próprio. Trajetória e gravidade compartilham grupo para transições atômicas. O servidor valida novamente a mesclagem contra as dependências com materiais, geometria e base. Alterações confirmadas independentes mantêm seus grupos. Prévias de gizmo e de pontos reaproveitam os leases existentes e não alteram aparência ou gravidade. |
| Inicialização e reconciliação | Ingresso, importação e nova configuração iniciam em Pronto na base, com velocidade zero. Snapshots repetidos, reconexão à mesma sala e edições alheias à base, geometria e configuração preservam a fase física compatível. A saída recupera a cena confirmada e cancela carregamentos de aparência que ainda estavam pendentes. |
| Arquivos e criação | Exporta schema 2, com base e descritores confirmados nas salas. Importa schemas 1 e 2, valida campos e prepara recursos em uma cena provisória antes de trocar a cena. A criação a partir da cena atual ou de JSON usa a mesma normalização. As antigas exigências de restaurar o modelo ou remover a física antes de exportar e ingressar foram removidas. Modelos particulares, credenciais, participantes e chat ficam fora. |
| Idempotência | Campos opcionais ausentes permanecem omitidos na serialização canônica, preservando a entrada dos hashes históricos. Descritores configurados integram os hashes de criação de entidade e de seed. Reenvio equivalente retorna a operação anterior e um seed divergente é rejeitado. Recibos de ambientes continuam a usar a identificação do comando e do catálogo. |

**Migração.** `20261207075217_AddModelAppearanceAndPhysics` adiciona `ModelAppearanceJson` e `PhysicsJson` opcionais, com limites de 2.048 e 256 caracteres no modelo e no SQL Server. O downgrade é bloqueado para evitar descarte dos novos dados. EF Core passou sem mudanças pendentes em SQLite e em SQL Server. SQLite exercitou banco novo e upgrade com entidades e recibos históricos. O SQL Server Express executou o script consolidado duas vezes em bancos descartáveis com 0 e 11 migrations, registrou 12 em ambos e preservou o registro histórico e o recibo sem preencher os novos campos.

**Evidência integrada.** Duas sessões Chrome independentes com SignalR real exercitaram tint dos três modelos públicos, Phong com textura e UV e shader Fresnel. A configuração gravitacional convergiu e somente uma sessão iniciou a queda. Em SQLite, a amostra de 400 ms não mostrou nova invocação de edição, mudança no registro nem avanço de `PRAGMA data_version`. A suíte de integração confirmou criação a partir da cena atual pela interface, exportação e importação schema 2, duas temporárias criadas a partir de JSON, replay equivalente, rejeição de seed divergente, encerramento, saída com estado confirmado e recuperação após reinício. A sessão readmitida preservou o estado físico pausado. Global e Sala foram exercitados. Os três transportes (WebSockets, SSE e Long Polling) entregaram protocolo 14 e recusaram protocolo 13. Os cenários centrais também passaram no SQL Server Express com banco descartável. A interface foi verificada em 320, 390, 768, 1.024 e 1.920 px com os cinco idiomas.

**Medições locais.** Snapshots do piloto com três modelos tiveram 3.210–3.212 bytes. Uma cena representativa de 100 entidades, com seis modelos texturizados e física em todas, exportou 100.518 bytes, dentro dos 192 KiB de seed e do teto SignalR de 256 KiB. Doze confirmações por provedor, quatro por transporte, variaram de 7,07 a 10,64 ms no SQLite e 6,48 a 17,84 ms no SQL Server Express. A amostra é curta e não estima a capacidade do App Service F1. O bundle principal passou de 1.162,94 para 1.167,05 kB e de 344,14 para 345,32 kB gzip. O catálogo tem 942 chaves por idioma e 14 tópicos. A interface mantém, durante a admissão, apenas os recursos confirmados de textura do catálogo que precisou preparar para recuperação. O backend guarda descritores, não recursos gráficos.

**Arquivos.** Backend em `CollaborationContracts.cs`, `ExtendedEntitySettings.cs`, `EntityEditIntent.cs`, `RoomStateStore.cs`, `RoomPersistenceService.cs`, `SceneSeed.cs`, `ModelCatalog.cs`, `Program.cs`, `RoomDbContext.cs`, migration, snapshot EF e script consolidado. Frontend em `src/graphics/extended-entity-settings.js`, `entity-registry.js`, `model-appearance.js`, `object-materials.js`, `main.js`, `scene.js`, importação, exportação, controles, catálogos de texto e educação. O verificador de publicação, o smoke de transportes e as regressões JS e .NET foram atualizados.

**Parecer.** A V2.2-10 pode ser retomada. Foram aprovados 196 testes JavaScript, 99 testes .NET e os builds de produção. A estabilização deve ampliar a amostra de desempenho e a matriz de fluxos simultâneos, além de verificar dispositivos físicos e GPU física. A publicação e a autorização operacional de migração em produção permanecem na V2.2-11.

### V2.2-10 — Auditoria integrada e estabilização

O baseline local confirmou pacote 2.1.1, protocolo 14, schema 2 com leitura do schema 1, 12 migrations, 196 testes JS, 99 testes .NET e bundle principal de 1.167,05 kB, 345,32 kB gzip. O chat ficou habilitado exclusivamente nos processos de teste.

| Área | Evidência reexecutada e resultado |
| --- | --- |
| Gráficos | Suíte JS de 15 geometrias, dois modeladores, materiais, oito texturas, seis shaders, cinco luzes, quatro efeitos, cinco trajetórias, sete ambientes, câmera, gizmos, inspetor e limites. O Chrome integrado percorreu três modelos públicos e alterações de aparência, UV e shader. |
| Pontos compartilhados | Duas sessões Chrome com SignalR real e SQLite. Catmull-Rom recebeu prévia nos planos XY, XZ e YZ. O valor em SQL só mudou após soltar o ponteiro. Em cada plano, a terceira coordenada manteve o valor confirmado. Bézier, Revolução, Extrusão, toque emulado e teclas mantêm as regressões anteriores. |
| Leases e confirmação | Um cliente sem renovação manteve o editor remoto bloqueado. O navegador liberou a edição após a expiração real de 20 s e o registro SQL ficou intacto. Em um ensaio separado, o transporte do remetente descartou a confirmação final e encerrou o socket. Após readmissão, ambos os navegadores leram a duração persistida de 7 s. |
| Aparência, física e privacidade | O Chrome confirmou tint dos três modelos, Phong, textura, repetição UV, Fresnel, configuração física convergente e fase independente. A amostra exclusivamente física manteve o registro SQL, `PRAGMA data_version` e as contagens de invocações. A suíte revalidou presets, passos, colisão, incompatibilidades, isolamento gráfico e exclusão de modelos particulares no JSON. |
| Salas e arquivos | A suíte .NET cobre limites, direitos, encerramento, expiração, recuperação e idempotência. Chrome abriu a pública, criou temporária com a cena atual, exportou e importou schema 2, criou duas temporárias via seed JSON e reingressou após reinício. A nova regressão de textura indisponível verifica que a importação preserva a cena, a seleção e a fase física. |
| Chat | A suíte revalidou UUIDv7, retenção, paginação, reconexão, replays, isolamento, Unicode e ausência de SQL nas operações Global. Os ensaios Chrome usaram Global e Sala e exibiram conteúdo com marcação como texto. |
| Localização e interface | Cinco idiomas, 942 chaves por catálogo e 14 tópicos com regressões. Chrome inspecionou 320/de, 390/fr, 768/es, 1.024/en-US e 1.920/pt-BR no fluxo compartilhado. A suíte valida sintaxe dos exemplos, fontes GLSL, links e privacidade. |
| Persistência e interoperabilidade | SQLite iniciou com banco vazio e reexecutou as regressões de upgrade. SQL Server Express descartável reexecutou o script duas vezes em bancos com 0 e 11 migrations de origem, resultando em 12 e preservando entidade e recibo históricos. WebSockets, SSE e Long Polling aceitaram 14 e recusaram 13. Um binário histórico 13, compilado separadamente e ligado a SQLite descartável, recusou ingresso 14 e edição sem admissão. |
| Segurança e publicação | Auditorias npm e NuGet dos dois projetos com transitivas retornaram zero vulnerabilidades conhecidas nas fontes consultadas. As regressões de validação, privacidade, limites, autorização e idempotência passaram. A publicação permanece manual, pelo mesmo SHA, com a confirmação da migration e de prontidão antes da troca do frontend. |

**Triagem.** P3 corrigido em `RoomIsolationTests.cs`, no teste de criação e admissão cujo nome ainda anunciava protocolo 13. A regressão agora recusa os protocolos 12 e 13 e verifica a recusa de edição antes da admissão. A regressão de importação em `tests/extended-entity-settings.test.js` prova a preservação do estado quando a preparação da textura falha. Não foram confirmados defeitos P0 ou P1 nos caminhos exercitados. No primeiro ensaio sintético, uma prévia de Catmull-Rom não foi observada com um único evento de movimento. A repetição com eventos espaçados e espera pela atualização da sala observou as três prévias. O mesmo ensaio não estabelece um defeito reproduzível do produto.

**Bundle.** O código distribuído permaneceu em 1.167,05 kB, 345,32 kB gzip. Os fontes de i18n somam aproximadamente 239 kB e os fontes de educação, 61 kB antes da minificação. Os tamanhos de fonte não representam contribuições líquidas equivalentes ao chunk. P2 conhecido e sem bloqueio local: chunk acima do alerta do Vite. Carregamento sob demanda de idioma e de ajuda fica adiado. Uma mudança teria de preservar português como fallback, troca com estado ativo e recuperação offline. Os chunks separados atuais de SignalR e GLTFLoader foram mantidos.

**Estabilidade e medições.** Duas sessões Chrome headless com SwiftShader mantiveram colaboração, chat e uma simulação ativa por 73 s. Dos 2.547 quadros amostrados, o intervalo P50/P95 foi 25,5/44,7 ms e o P95 de atualização da cena foi 0,10 ms. Foram confirmados 24 ciclos de criação e exclusão pelos controles da interface e 12 mensagens. Os contadores voltaram a quatro geometrias, duas texturas, cinco programas e uma entidade. Um primeiro ensaio que chamou a exclusão do registro diretamente, antes da confirmação de criação, foi descartado e substituído pelo fluxo público de confirmação. O `data_version` mudou no piloto misto, que incluía operações duráveis. A janela separada somente de física permaneceu sem alterações. As latências de 12 confirmações em SQLite variaram de 6,77 a 12,30 ms. As 12 confirmações em SQL Server Express variaram de 59,63 a 119,23 ms com os outros ensaios locais ativos. Os snapshots observados tinham 3.210–3.212 bytes. As latências entre provedores não são comparáveis como benchmark controlado. O ensaio não mediu retenção de heap, listeners ou timers diretamente.

**Checklist manual pendente.**

- [ ] GPU física em desktop. Observar fluidez, sombras, seleção e descarte após alternar materiais, shaders e auxiliares.
- [ ] Dispositivos móveis reais. Conferir toque físico nos editores, zoom, canvas, chat, diálogos e retorno de foco.
- [ ] Teclado e leitor de tela reais. Verificar nome acessível, ordem do foco, anúncios e Escape.
- [ ] Revisão visual e humana das traduções. Verificar termos técnicos e textos extensos em todos os idiomas.
- [ ] Ensaiar a demonstração acadêmica e a contingência no modo individual com os ativos locais.
- [ ] Na futura janela Azure autorizada, verificar recuperação, prontidão, origens, migrations, identidade do SHA, comportamento dos três transportes e limites reais do plano F1.

O [roteiro e a matriz acadêmica](academic-validation-v2.md) distinguem cobertura técnica e demonstração pendente. O escopo da física continua limitado ao piso e o toque emulado não substitui o toque físico.

**Fechamento.** 197 testes JavaScript e 99 testes .NET aprovados, ambos os builds de produção concluídos, verificação EF sem alterações pendentes nos dois provedores e script idempotente reexecutado. As alterações estão restritas a `tests/extended-entity-settings.test.js`, `RoomIsolationTests.cs` e aos dois documentos de validação. A V2.2-11 pode começar mediante autorização de publicação. As verificações manuais e a janela operacional da Azure permanecem pendentes. O pacote permanece em 2.1.1, com protocolo 14, schema 2, 12 migrations e chat desativado por padrão.

### V2.2-11A — Preparação local da release 2.2.0

**Concluída localmente.** `package.json`, o pacote raiz no `package-lock.json` e `Laboratorio.Collaboration.csproj` passaram de 2.1.1 para 2.2.0. As versões das dependências foram preservadas. `Program.cs` informa o número da versão e mantém o SHA em um campo separado. O verificador em `.github/scripts/verify-release.mjs` gera e compara versão, revisão, protocolo e schema. `deploy-backend.yml` usa o SHA aprovado também no checkout da etapa que confere o artefato. A regressão está em `tests/release-verification.test.js`.

O deploy continua manual, serializado, restrito à execução autorizada em `main` e condicionado à confirmação explícita da migration esperada. A compilação exige o SHA completo e verifica a ancestralidade em relação ao commit do disparo. A etapa de publicação usa os artefatos desse build. O backend deve confirmar o mesmo SHA, versão, contratos, liveness e readiness antes do frontend. A CI de push e PR permanece separada. Os descritores de aparência e configuração física, o isolamento da fase física e a rejeição de clientes incompatíveis mantêm a semântica aprovada. As referências ao protocolo 13 e ao schema 1 nos testes e documentos históricos correspondem à retrocompatibilidade e ao histórico.

**Migration 12.** `20261207075217_AddModelAppearanceAndPhysics` executa `ALTER TABLE [RoomEntities] ADD [ModelAppearanceJson] nvarchar(2048) NULL, [PhysicsJson] nvarchar(256) NULL` no SQL Server e usa duas colunas `TEXT` opcionais em SQLite. O script idempotente inclui uma guarda pelo ID da migration e grava o recibo no histórico dentro da transação. Linhas antigas conservam os campos originais e recebem `NULL` nas duas colunas. As 11 migrations anteriores, o snapshot e o script consolidado foram preservados. O EF Core não detectou alterações pendentes em nenhum provedor. O script foi reexecutado em SQL Server Express descartável com 0 e 11 migrations de origem. O histórico real de produção continua a verificar.

**Validação local.** 197 testes JavaScript e 99 testes .NET passaram. Builds Vite e Release e empacotamento local via `dotnet publish` aprovados. O bundle principal permaneceu em 1.167,05 kB e 345,32 kB gzip. Os cinco idiomas e 14 tópicos foram preservados. O manifesto 2.2.0 foi aceito localmente. A conferência bloqueou divergências isoladas de versão, SHA, protocolo e schema. O pacote compilado retornou versão 2.2.0, protocolo 14, schema 2, liveness e readiness 200 em processo local com SQLite descartável e chat desativado. O SHA nesse ensaio foi um identificador de teste do HEAD usado com as alterações locais. O SHA de publicação deve ser estabelecido a partir do futuro commit aprovado.

| Etapa | Checklist e condição de avanço |
| --- | --- |
| V2.2-11B · Infraestrutura | Verificar em leitura os planos gratuitos, o histórico e o schema reais, as origens, os endpoints, as permissões de manutenção e a recuperação disponível. Preservar auto-pause, ausência de keep-alive, limites, salas temporárias e chat desativado por padrão. Confirmar que migrations automáticas estão desativadas em produção. |
| V2.2-11C · Recuperação | Definir linha de base UTC e registrar contagens e impressões digitais das entidades e recibos. Confirmar point-in-time e validar importação de uma cópia local protegida em SQL Server descartável. Interromper antes de alterar dados se a recuperação falhar. |
| V2.2-11D · Migration | Abrir janela controlada e impedir todas as gravações incompatíveis. Comparar novamente histórico e schema à linha de base. Aplicar somente as migrations pendentes do script aprovado. Confirmar 12 registros, as duas colunas opcionais, integridade e preservação das contagens e impressões digitais. Manter o escritor antigo impedido de voltar. |
| V2.2-11E · Publicação | Usar SHA aprovado de `main` com CI concluída, a migration efetivamente confirmada e o workflow manual. Instalar o backend novo, confirmar versão 2.2.0, SHA, protocolo 14, schema 2 e prontidão. Liberar o frontend só após essas verificações. |
| V2.2-11F · Validação | Conferir manifesto e negociação SignalR em sessão nova, preservar a sala pública, revalidar cliente incompatível e testar descritores num piloto controlado. Verificar o estado das temporárias e do chat conforme autorização e registrar o consumo observado. |

Se histórico, recuperação, bloqueio de escritores, migração, saúde ou artefatos não corresponderem ao esperado, manter a janela de manutenção e registrar o estado confirmado antes de qualquer nova tentativa. A recuperação deve usar correção compatível com o schema atualizado ou restauração protegida mediante autorização. Depois de gravar descritores novos, a volta ao backend anterior pode perder dados. Um downgrade destrutivo está fora do procedimento.

**Parecer.** A V2.2-11B pode começar em execução posterior. As condições reais da infraestrutura e a prontidão para publicação seguem pendentes dessa verificação.

### V2.2-11B — Diagnóstico da infraestrutura

Em 07/12/2026, `main` local e remota apontavam para `b3d91ade90d5e9548f6de9f061010f00795c786d`, com árvore limpa no início. O commit contém versão 2.2.0, protocolo 14, schema 2, 12 migrations e a última `20261207075217_AddModelAppearanceAndPhysics`. O [CI do candidato](https://github.com/GustavoTessaro/laboratorio-webgl-3d/actions/runs/47895933430) foi concluído com sucesso. O workflow coordenado está no candidato, exige disparo manual, ancestralidade em `main`, confirmação do ID de migration e usa um grupo de concorrência. Publica o frontend após conferir versão, SHA, protocolo, schema e prontidão do backend. A API de metadados dos segredos retornou HTTP 401 e a presença atual desses segredos ficou pendente.

| Recurso | Estado observado |
| --- | --- |
| Static Web Apps `laboratorio-webgl-3d` | Free, Central US. Manifesto público respondeu. |
| App Service `laboratorio-webgl-3d-api` | Running, Canada Central. Plano vinculado `ASP-ControleDeBarRecursos-9a1d`, F1, Ready. WebSockets habilitados, Always On desativado. CORS e `FrontendOrigins__0` correspondem ao frontend publicado. Sem estado QuotaExceeded observado. |
| Azure SQL `servidorwebgl/webgl-db` | Brazil South. Servidor Ready, rede pública habilitada com duas regras existentes. Banco Paused, General Purpose serverless Gen5, de 0,5 a 2 vCores, 32 GiB de tamanho máximo configurado. Auto-pause por inatividade de 60 minutos e ação AutoPause ao esgotar a oferta gratuita. |
| Backup SQL | Redundância local, retenção de sete dias e primeiro instante restaurável reportado como 30/11/2026 18:54 UTC. Recuperabilidade de uma cópia local continua pendente do ensaio. |
| Inventário adicional | Identidade gerenciada atribuída pelo usuário e banco de sistema `master`. O inventário do grupo não mostrou tier pago para os serviços auditados. Não houve auditoria de fatura. |

O manifesto e o backend público estavam no SHA `16a29c94eec1a2ae15fae2b5ca264c0d019e4268`, protocolo 13. O pacote desse commit identifica V2.1.1 e o backend anuncia schema 1 para seed. A raiz e a liveness responderam 200. A readiness respondeu 503 em duas consultas espaçadas. A negociação retornou 200 e anunciou WebSockets, SSE e Long Polling, com a origem esperada. A disponibilidade de uma sessão gráfica não foi inferida da negociação. Nenhuma sala foi ingressada.

**Configuração observada.** Ambiente Production, persistência SqlServer, registro de conexão `RoomDatabase` presente, migrations automáticas desativadas, temporárias e sua criação habilitadas e limite anunciado de dez participantes por temporária. O nome da configuração de chave foi encontrado. O endpoint não anunciou chat e não havia configuração explícita `Chat__Enabled`. Os limites de 30 participantes e 40 conexões são referências da aplicação, não medições. O F1 documenta até cinco WebSockets por instância, 60 minutos de CPU por dia e 1 GB de armazenamento. A API de uso indicou 1.796 ms de CPU e 59/820 bytes recebidos/enviados, com limites retornados como sentinelas e armazenamento reportado como 0/0. Esses dados não estabelecem saldo, uso real de disco ou capacidade simultânea. Não houve falhas de plano de controle retornadas nos últimos sete dias. Logs de inicialização em nível de aplicação ficaram sem confirmação. [Limites do App Service](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits#app-service-limits).

**Bloqueios.** Uma tentativa Entra com consulta somente leitura a `__EFMigrationsHistory` expirou no login TCP. A causa não foi isolada entre acesso de rede, firewall e disponibilidade do banco. As métricas consultadas de créditos SQL e armazenamento não forneceram amostras utilizáveis. Assim, saldo, histórico real, colunas, contagens, integridade, órfãos, salas existentes, sessões e operações pendentes seguem sem confirmação. As 11 migrations pertencem à evidência histórica da V2.1.1, não a uma consulta desta etapa. O estado Paused e o 503 não identificam por si sós a causa da indisponibilidade. O esgotamento da oferta pode deixar o banco indisponível até o mês seguinte, conforme a política configurada. Um banco restaurado não recebe a oferta gratuita automaticamente. [Oferta gratuita e recuperação](https://learn.microsoft.com/en-us/azure/azure-sql/database/free-tier-faq?view=azuresql).

**Parecer.** A V2.2-11C pode começar mediante autorização específica para diagnosticar acesso e validar backup. Antes de abrir a janela de atualização, estabelecer leitura autorizada, confirmar histórico e integridade e validar uma cópia local protegida em SQL Server descartável. Usar uma origem já autorizada. Qualquer regra temporária exige autorização posterior e remoção comprovada. Antes da V2.2-11D, confirmar possibilidade de bloquear o escritor antigo e aplicar somente a migration pendente comprovada. Na V2.2-11E, usar o SHA aprovado, confirmar segredos por metadados e exigir readiness 200 antes do frontend. Na V2.2-11F, preservar a sala pública e usar temporárias descartáveis com monitoramento de quotas. A investigação não alterou a infraestrutura, o firewall, a aplicação publicada ou o banco.
### V2.2-11C — Acesso SQL, backup protegido e recuperação

Em 07/12/2026, a V2.2-11C validou o acesso de leitura ao banco de produção `servidorwebgl/webgl-db` e a recuperação em SQL Server Express local. O candidato de publicação permanece `b3d91ade90d5e9548f6de9f061010f00795c786d`, com CI 47895933430 aprovado na V2.2-11B. O HEAD local desta execução foi `42e57abd23f3b3a7666f89b59ceb446803e59ec6`. A publicação continua condicionada à janela de manutenção.

| Verificação | Resultado |
| --- | --- |
| Rede e autenticação | O DNS resolveu o endpoint SQL e o TCP/1433 respondeu. As duas regras existentes não abrangiam diretamente o IP público da estação. Foi usada uma regra exclusiva com início e fim no mesmo IP. O token Entra foi transferido por entrada padrão e mantido em memória. A consulta autenticada abriu a conexão com intenção de leitura. |
| Disponibilidade | O banco passou de Paused a Resuming. A primeira tentativa com a regra em vigor recebeu SQL 40613. Uma tentativa posterior encontrou Online e executou a leitura. O timeout observado na V2.2-11B ocorreu sem o acesso direto posteriormente autorizado e sua causa isolada permanece indeterminada. |
| Readiness | O backend respondeu 503 durante Resuming. Na verificação final, após a exportação e a limpeza, o banco estava Online e liveness e readiness responderam HTTP 200. A sequência é compatível com retomada serverless. Logs em arquivo do aplicativo e do HTTP estavam desativados, então a exceção exata da readiness anterior não foi confirmada no backend. [Retomada do Azure SQL serverless](https://learn.microsoft.com/azure/azure-sql/database/serverless-tier-auto-pause-resume?view=azuresql). |
| Quota | A janela de uma hora de 07/12/2026 18:16 UTC retornou máximos independentes de 93.007 vCore-s restantes e 7.717 vCore-s consumidos. As amostras indicam saldo disponível no intervalo. Os dois máximos não são conciliáveis como saldo de um mesmo instante. Permanecem a oferta gratuita, a política AutoPause ao atingir a franquia e o auto-pause de 60 minutos. |
| Recuperação gerenciada | O Azure informou 30/11/2026 19:18:54 UTC como primeiro instante restaurável. A recuperação exercitada foi a importação do BACPAC no SQL Server Express local. |
| GitHub Actions | A chamada anteriormente anônima retornava 401. A consulta autenticada aos metadados existentes respondeu 200 e encontrou os quatro segredos exigidos pelo workflow, entre cinco registrados. A verificação confirmou presença por nome. |

**Inventário confirmado.** Foram encontradas seis tabelas em `dbo`. O histórico contém 11 migrations, da `20261016104024_InitialRoomPersistence` à `20261203031148_AddTemporaryRoomCreationSceneHash`. Na ordem, as intermediárias foram `20261126233514_AddGeometryParameters`, `20261126235231_AddMaterialSettings`, `20261127000611_AddRoomLighting`, `20261127004156_AddRoomParticles`, `20261127011417_AddEntityTrajectory`, `20261127174109_AddEnvironmentReceipts`, `20261201211751_AddEntityCreationReceipts`, `20261202200036_AddTemporaryRoomPersistence` e `20261203012249_AddTemporaryRoomClosure`. As colunas `RoomEntities.ModelAppearanceJson` e `RoomEntities.PhysicsJson` estão ausentes.

| Tabela ou evidência | Origem e recuperação |
| --- | --- |
| `__EFMigrationsHistory` | 11 registros. SHA-256 `A45FF060D3A3FE5FE0A3C556BBFCE748CFD67329BD73732DDC5A9428A8F1E2D7`. |
| `Rooms` | 2 registros, sendo 1 público e 1 temporário. SHA-256 `266424815F2ADAE868E1AA563D400B889CEF93A7FC23BCE0E989895E5F1C7019`. |
| `RoomEntities` | 2 registros. SHA-256 `814E26AA90EE71DFF29010D0938C0B4400019C96AAB6AB120EDA27A16F56C037`. |
| `EntityCreationReceipts`, `EnvironmentReceipts`, `RoomEnvironmentReceipts` | 0 registros em cada tabela. |
| Integridade e schema | Duas chaves estrangeiras habilitadas e confiáveis, de `RoomEntities` e `RoomEnvironmentReceipts` para `Rooms`. Nenhum órfão observado. SHA-256 da estrutura de colunas e restrições conferida `8199FD3952CA53EA3FF9EE26C4C89C32F8C0F3422154B4D83E025BCDB9D2E596`. |

Os hashes de dados usam registros JSON ordenados, com campos nulos incluídos e codificação UTF-8. As contagens e os hashes da origem antes e depois da exportação coincidiram com os da restauração. A existência de um registro temporário não estabelece se a sala estava ativa. Sessões conectadas, leases e operações pendentes não foram observados de forma conclusiva. O backend permaneceu disponível durante a cópia.

**Backup e recuperação.** Baseline UTC `2026-12-07T19:19:00.7577019Z`. DacFx 170.6.60 exportou o BACPAC para memória. O BACPAC e o manifesto ficaram em `%LOCALAPPDATA%\WebGL-Recovery-V22-104552a344`, nos arquivos `webgl-db.bacpac.dpapi` e `manifest.json.dpapi`. O diretório tem ACL restrita ao SID do usuário Windows atual e os arquivos usam DPAPI `CurrentUser`. A recuperação exige esse contexto de usuário Windows. SHA-256 do BACPAC em memória `BDE01241AFA356885B6BC0523E29EAEDB64AE90D976620913784411728EB6E63`. SHA-256 do artefato criptografado `8C8E614C1E4F4757AF7B2855CB32D15DB425A01D7F109D713CEF6536D32C889F`.

O BACPAC foi descriptografado em memória, importado em um banco local com nome único e validado por leitura. O banco de ensaio foi removido e a contagem residual de bancos com o prefixo desta execução foi zero. A inspeção do diretório encontrou os artefatos protegidos e zero arquivos BACPAC em claro. A listagem final do firewall confirmou a remoção de `webgl-v22-recovery-4cb58bc11932` e a presença das duas regras originais.

**Condições para a V2.2-11D.** Abrir uma janela autorizada, bloquear todas as origens escritoras antigas, confirmar que gravações em andamento terminaram e estabelecer nova linha de base. Gerar novo backup protegido e repetir a restauração local com igualdade de schema, histórico e dados antes de executar SQL de migration. Se houver divergência, escritor ativo ou falha de recuperação, interromper antes da migration. Com o histórico de 11 migrations e as duas colunas ainda ausentes, aplicar exclusivamente `20261207075217_AddModelAppearanceAndPhysics` do candidato aprovado. Conferir 12 registros e as duas colunas anuláveis, verificar os dados anteriores pela projeção prévia à migration e confirmar relacionamentos, contagens e ausência de órfãos. Manter o escritor protocolo 13 bloqueado até a entrada do backend compatível. Uma falha após a atualização exige correção compatível ou recuperação autorizada a partir do backup protegido, sem downgrade destrutivo. Preservar a oferta gratuita e consultar o saldo antes da janela.

**Parecer.** A V2.2-11C está concluída. A V2.2-11D pode ser aberta mediante autorização e execução dos controles de manutenção acima. O backup validado é uma cópia diagnóstica anterior ao bloqueio de escritores.

### V2.2-11D — Manutenção e migration 12 em produção

**Concluída em 07/12/2026.** A janela começou às `19:42:00 UTC`. Antes da parada, o App Service estava Running, liveness e readiness retornaram HTTP 200 e o backend anunciou o protocolo 13 e a revisão `16a29c94eec1a2ae15fae2b5ca264c0d019e4268` da V2.1.1. O manifesto público do frontend correspondia à mesma revisão. O ambiente era Production e `Persistence__ApplyMigrationsOnStartup=false`. O Azure SQL estava Online. A amostra de franquia conferida antes da migration mostrou 93.007 vCore-s restantes, agregação Maximum, referência 18:43 UTC. A oferta gratuita, o auto-pause de 60 minutos e a ação AutoPause por esgotamento foram preservados.

**Candidato.** A revisão aprovada permanece `b3d91ade90d5e9548f6de9f061010f00795c786d`, versão 2.2.0, protocolo 14, schema 2. [CI 47895933430](https://github.com/GustavoTessaro/laboratorio-webgl-3d/actions/runs/47895933430) confirmou sucesso para esse SHA. A `main` remota em `53606bf9df0d73fe71ddd97a0d1f86c42a2892d5` contém o candidato. Os dois commits posteriores mudaram apenas este documento. A consulta ao workflow coordenado encontrou zero execuções em andamento, enfileiradas, aguardando ou solicitadas antes da parada e antes da migration.

**Atividade e bloqueio.** O registro temporário expirou em `2026-12-05T11:35:39Z`. `ClosedAtUtc` está ausente e o registro foi preservado. Entre 19:30 e 19:38 UTC houve amostras por minuto com zero em `AppConnections` e na fila de requisições. A janela recente de requisições e upgrades HTTP 101 anterior à parada também não indicou atividade de aplicação. As métricas são de transporte e fila. O registro de participantes em memória não foi consultado diretamente. A leitura SQL não mostrou outras sessões visíveis ou solicitações. A parada foi confirmada por `Stopped` no App Service e HTTP 403 no endpoint público. Antes do backup e antes da migration, a consulta com `VIEW DATABASE STATE` confirmou ausência de outras solicitações de usuário em execução e de sessões em atividade ou com transação aberta no banco. [Métricas do App Service](https://learn.microsoft.com/azure/azure-monitor/reference/supported-metrics/microsoft-web-sites-metrics).

**Linha de base definitiva.** Às `19:42:23 UTC`, as seis tabelas, as 11 migrations históricas, as contagens e os hashes correspondiam ao inventário da V2.2-11C. A última migration era `20261203031148_AddTemporaryRoomCreationSceneHash` e as duas novas colunas estavam ausentes. Uma sala pública, um registro temporário, duas entidades, zero recibos nas três tabelas verificadas e zero órfãos. As duas chaves estrangeiras estavam habilitadas e confiáveis.

| Artefato ou verificação | Evidência |
| --- | --- |
| Backup definitivo anterior à migration | DacFx 170.6.60, BACPAC e manifesto protegidos por DPAPI `CurrentUser` e ACL restrita em `%LOCALAPPDATA%\WebGL-Maintenance-8666c5d16b5b`. O backup preliminar foi preservado. |
| SHA-256 do BACPAC | `45592C6D8EDD7D0849F87D7C21D39668D076AFEF7DA4A9E0A2E0CCB55B845F56` em memória. `DB576EA9F0DA7D94CC31479BC5ED678B221F040D7DD4D4A1F5856E2F74D7C661` no arquivo criptografado. |
| Recuperação e ensaio local | SQL Server Express descartável reproduziu o inventário, estrutura, contagens e hashes de produção antes da migration. A aplicação local da migration 12 preservou a projeção histórica. O EF Core confirmou ausência de mudanças pendentes no modelo SQL Server. O banco descartável foi removido, com zero bancos residuais do ensaio. |
| SQL executado | Somente o bloco transacional de `20261207075217_AddModelAppearanceAndPhysics` extraído de `backend/Laboratorio.Collaboration/Data/Scripts/RoomPersistence.idempotent.sql` no SHA aprovado. SHA-256 do arquivo local com o bloco `88B16AA9321198762D743582A283E69C96C96F4023C89E9D84DA44910EB6F40D`. |
| Resultado em produção | 12 migrations confirmadas diretamente, com os 11 IDs da V2.2-11C e a nova migration em último lugar. Histórico completo SHA-256 `5C0E77BA73E940939DCC3AA608808AA38FD0566222471ABCEEFC728356282C93`. Nenhuma migration do candidato está pendente. |
| Colunas e defaults | `RoomEntities.ModelAppearanceJson nvarchar(2048) NULL` e `RoomEntities.PhysicsJson nvarchar(256) NULL`. Ambas têm valor NULL nos dois registros existentes, correspondente a aparência original e física desativada. |
| Integridade após atualização | Seis tabelas, mesmas contagens, mesmas restrições, duas FKs habilitadas e confiáveis e zero órfãos. Excluindo apenas as duas novas colunas e o recibo da migration 12, todos os hashes históricos e o hash da estrutura permaneceram iguais. O inventário completo pós-migration coincidiu com o ensaio local. |

As regras de firewall temporárias de IP único foram removidas e as duas regras originais confirmadas em listagem final. Nenhum BACPAC em claro permaneceu no diretório protegido. O App Service F1 permanece parado e responde HTTP 403. O Static Web Apps Free continua servindo o manifesto antigo. Nenhum workflow foi disparado. As configurações permanentes de origem, salas temporárias, chat e migrations não foram alteradas.

**Parecer para V2.2-11E.** A publicação coordenada pode ser iniciada em execução autorizada, pelo SHA `b3d91ade90d5e9548f6de9f061010f00795c786d`, com a migration 12 confirmada. Manter o escritor antigo bloqueado. Confirmar versão 2.2.0, mesmo SHA, protocolo 14, schema 2, liveness, readiness e negociação do backend antes de validar o frontend publicado. Se a publicação falhar, manter a janela e usar recuperação compatível com o schema atualizado mediante autorização.

### V2.2-11E — Publicação coordenada da V2.2.0

**Concluída em 07/12/2026.** A janela de manutenção iniciada na V2.2-11D foi encerrada às **21:01:23 UTC**, horário do resultado definitivo do [workflow 47917171560](https://github.com/GustavoTessaro/laboratorio-webgl-3d/actions/runs/47917171560). Frontend e backend publicaram a versão **2.2.0**, SHA `b3d91ade90d5e9548f6de9f061010f00795c786d`, protocolo 14 e schema JSON 2. A importação do schema 1 permanece coberta pelas regressões do candidato.

**Pré-publicação.** A `main` remota em `ae9dd2caa3f09742359baf73f855fe4ebc2da9a0` contém o candidato e difere dele somente neste documento. O [CI 47895933430](https://github.com/GustavoTessaro/laboratorio-webgl-3d/actions/runs/47895933430) estava aprovado para o SHA candidato. Foram confirmados quatro segredos por metadados e zero publicações concorrentes. O App Service estava parado, o frontend ainda indicava `16a29c94eec1a2ae15fae2b5ca264c0d019e4268` com protocolo 13, e as migrations automáticas estavam desativadas. O histórico e a integridade verificados diretamente na V2.2-11D sustentaram a confirmação da migration. O disparo único utilizou `release_sha`, `migration_id=20261207075217_AddModelAppearanceAndPhysics` e `migrations_confirmed=true`. Versão, protocolo e schema foram derivados dos arquivos do candidato pelo verificador do workflow.

| Job ou etapa | Resultado UTC |
| --- | --- |
| `build` | Sucesso às 20:57:46. Checkout no SHA autorizado, suites JavaScript e .NET, build e empacotamento coordenados aprovados. Baseline do candidato de 197 testes JavaScript e 99 .NET. |
| Instalação do backend | OneDeploy concluído às 20:58:53 com o App Service ainda parado. A DLL instalada tinha versão de arquivo 2.2.0.0, metadado de revisão exato e SHA-256 igual ao da DLL no artefato do workflow, `66BFA644A35E70EA7EAA00A18872EDC7494B6C7F861496180E9D4E9512A47750`. O App Service foi iniciado explicitamente após essa conferência. |
| Validação do backend | Sucesso às 21:01:00. Houve readiness 503 durante a retomada do SQL serverless. Com o banco Online, a resposta passou a HTTP 200 e o workflow liberou o frontend. |
| Publicação e verificação do frontend | Sucesso às 21:01:18. O manifesto público e os metadados do backend confirmaram versão, SHA, protocolo e schema idênticos. O job `deploy` terminou com sucesso às 21:01:22. |

**Smoke test.** Liveness, readiness e negociação SignalR retornaram HTTP 200. CORS anunciou a origem publicada e a negociação apresentou WebSockets, SSE e Long Polling. Em WebSocket real, o protocolo 13 foi rejeitado pela verificação de versão. O protocolo 14 passou essa verificação e o servidor rejeitou um código de convite estruturalmente inválido antes da leitura de sala. Em Chrome headless com SwiftShader, o canvas carregou, um objeto exclusivamente local foi criado e sua posição base foi editada. Foram conferidos as seis categorias, os cinco idiomas, os controles de física e a abertura da ajuda educacional, com zero erros de carregamento ou exceções capturadas no ensaio. O teste não ingressou na sala pública, não criou temporárias e não gravou cenas.

**Persistência e configuração.** O App Service permaneceu Running na revisão nova e o SQL serverless ficou Online. A readiness é liberada após a verificação EF de migrations pendentes. Com aplicação automática desativada, o HTTP 200 confirma que o backend iniciou a persistência sem migrations pendentes. A referência direta das contagens, hashes e colunas é o inventário da V2.2-11D. A V2.2-11E não executou SQL de migration, não abriu firewall temporário e preservou o backup definitivo. Foram confirmados F1, Static Web Apps Free, oferta gratuita SQL, auto-pause de 60 minutos e AutoPause no esgotamento. Always On permanece desativado, WebSockets habilitados e a origem autorizada preservada. Temporárias e criação continuam habilitadas, com a configuração da chave existente presente. O backend anunciou `chatVersion: null`.

**Parecer para V2.2-11F.** A validação funcional controlada pode começar em execução autorizada. O smoke confirmou carregamento e contratos. Sincronização de cenas, os fluxos de salas temporárias e a operação efetiva por SSE e Long Polling pertencem à próxima etapa.

### V2.2-11F — Piloto funcional em produção

**Resultado parcial em 08/12/2026.** Frontend e backend permaneceram em 2.2.0, SHA `b3d91ade90d5e9548f6de9f061010f00795c786d`, protocolo 14 e schema 2. A liveness retornou 200 e a readiness retornou 503 durante a retomada do SQL. Com o SQL Online, liveness, readiness e negociação retornaram 200. App Service F1 Running com uso Normal, Static Web Apps Free e Azure SQL gratuito com auto-pause de 60 minutos e ação AutoPause ao esgotar a franquia. A consulta desta execução não retornou amostra utilizável de saldo em vCore-s. Não houve publicação concorrente nos estados consultados.

| Área | Evidência em produção e cobertura pendente |
| --- | --- |
| Individual e interface | Chrome headless com SwiftShader carregou canvas, seis categorias e ajuda. Validou criação de objetos convencionais, Revolução e Extrusão, os três GLB do catálogo, um GLB particular, adição de partículas, intensidade ambiente 1,25 e gravidade com preset Lua. A cena individual e os arquivos foram exercitados sem invocações SignalR. Faltam ensaios visuais de sombras, gizmos, inspetor e combinações de materiais, texturas e shaders na interface publicada. |
| Colaboração e permissões | Duas sessões independentes Chrome criaram sala a partir da cena atual, ingressaram por código, receberam a cena inicial, readmitiram o convidado após interrupção do WebSocket e saíram pelo encerramento do criador. Clientes SignalR adicionais criaram salas vazias e com seed JSON, verificaram isolamento, duplicação por criação de nova entidade, exclusão com lease, substituição de ambiente autorizada e rejeição do convidado sem credencial. A variante de ingresso por link foi validada apenas na geração e leitura do fragmento, sem admissão pelo fluxo da interface. |
| Transportes | WebSockets, Server-Sent Events e Long Polling efetivamente ingressaram como clientes protocolo 14 e saíram, cada um recebeu a alteração confirmada de posição enviada pelo criador no WebSocket. Os três rejeitaram convite com protocolo 13 pela regra de compatibilidade. |
| Aparência | Farol, Pórtico e Satélite receberam tonalidade e opacidade/transparência no ensaio de contrato, com evento remoto e configuração recuperada por novo ingresso. O seed JSON verificou wireframe, tonalidade e física. Permanecem pendentes a matriz Basic/Phong/Standard, texturas e UV, shaders, restauração de aparência e rejeições específicas pela interface em produção. |
| Física | Configuração Lua e piso confirmados no contrato dos três modelos. Em dois navegadores, a mesma configuração foi exibida e uma sessão permaneceu pausada enquanto a outra reproduziu. Em 1,1 s de simulação isolada não houve novas invocações de edição, ambiente, iluminação ou partículas. Sem escrituras SQL por quadro comprovadas nesta execução. Faltam os conflitos gravidade/trajetória, configurações personalizadas e recuperação da fase após reconexão. |
| Editores gráficos | Revolução e Extrusão foram criadas no navegador. Foi observada prévia e confirmação de edição numérica pelo contrato de posição. Permanecem pendentes os gestos gráficos colaborativos em Revolução, Extrusão, Bézier e Catmull-Rom, cancelamento, conflitos e exportação durante prévia. |
| Arquivos | A interface publicada baixou schema 2 com três modelos públicos, partículas e iluminação ambiente 1,25, excluiu o modelo particular e importou schemas 2 e 1. O seed schema 2 aceito em temporária continha aparência e física confirmadas e preservou a transformação base. O parser schema 1 confirmou defaults. Faltam a exportação pela interface durante simulação e a verificação do modelo privado durante transição real de sala. |
| Idiomas e ajuda | Os cinco idiomas foram alternados de 390 a 1.280 px com ajuda de física aberta e colaboração conectada. A ajuda representativa funcionou. Cobertura dos 14 tópicos nos ensaios anteriores permanece como evidência local. O piloto não realizou revisão humana nem testes em GPU ou dispositivos físicos. |
| Chat | `chatVersion: null` e ausência de configuração explícita `Chat__Enabled` observadas. O chat permaneceu desativado. Os cenários funcionais anteriores ainda não completaram o gate e a ausência de sessões de terceiros em toda a instância não foi estabelecida para uma reinicialização. Nenhuma configuração de chat foi alterada. |

**Consumo e integridade.** Seis confirmações medidas entre 788,6 e 822,8 ms e eventos recebidos pelo observador entre 789,6 e 822,9 ms, medidos desde o envio. Uma prévia chegou em 150,2 ms. A amostra agregada de cinco minutos do App Service registrou 9,276 s de CPU, 51 requisições, 74.900 bytes enviados e três HTTP 5xx, sem atribuição por operação. A amostra não caracteriza capacidade para turma. A cena pública observada por ingresso sem seed continha duas pirâmides, nas cores `#6c8cff` e `#21e47f`. O SHA-256 de entidades, iluminação e partículas na leitura inicial e nas leituras finais foi `315b7ee76fc86586a603d211825e032d93838751f060a7bb29088124a80f3ab0`. Nenhuma entidade pública foi editada. Nove salas de teste foram encerradas, oito pelo contrato e com reingresso recusado, uma pela interface com retorno dos dois navegadores. Clientes e processos Chrome do ensaio foram encerrados. Firewall preservado, migrations automáticas desativadas e nenhuma migration executada. O inventário direto das 12 migrations continua sendo a evidência da V2.2-11D. Esta etapa não abriu firewall para recontagem independente.

**Triagem e checklist.** Nenhum problema P0/P1 confirmado nos cenários aprovados. Os primeiros roteiros tentaram trocar de sala sem saída ou excluir sem lease e o backend recusou conforme os contratos. Os ensaios seguintes validaram as operações com os pré-requisitos corretos. A retomada SQL foi transitória. Permanecem pendentes GPU física, toque físico, leitor de tela e revisão humana das traduções. Os cenários funcionais pendentes estão discriminados na matriz acima.

**Parecer.** A versão publicada segue operacional nos fluxos comprovados. A V2.2-11F permanece aberta pelos itens funcionais não exercitados e o chat fica desativado. A V2.2-12 permanece pendente dessa conclusão.

### V2.2-11F.1 — Complementação do piloto em produção

**Resultado parcial em 08/12/2026.** Frontend e backend confirmaram 2.2.0, SHA `b3d91ade90d5e9548f6de9f061010f00795c786d`, protocolo 14 e schema 2. Liveness, readiness e negociação retornaram 200. App Service F1 Running com uso Normal, Static Web Apps Free, SQL Online na oferta gratuita com auto-pause de 60 minutos e AutoPause ao esgotar. Não foi obtida amostra utilizável de saldo SQL, memória ou conexões recentes para esta janela. Nenhuma publicação concorrente foi observada. A aplicação automática de migrations segue desativada.

| Lacuna da V2.2-11F | Evidência nova e situação |
| --- | --- |
| Criação por JSON e convite por link | A interface publicada criou uma temporária com sete objetos de um JSON schema 2. O link abriu a interface e preencheu o código no segundo navegador. A admissão pelo link não foi comprovada. As permissões, isolamento, criação vazia e substituição já foram validados na V2.2-11F pelo contrato. Preservação após fechamento com edições concorrentes continua pendente. |
| Quatro editores | Chrome enviou gestos reais de ponteiro aos quatro editores no modo individual. Os pontos alterados apareceram na exportação. Bézier e Catmull-Rom foram editados em XZ com preservação de Y. Permanecem pendentes as prévias remotas, confirmação e cancelamento colaborativos, exportação confirmada durante pendência e conflitos entre editores. |
| Aparência avançada | No frontend publicado, Farol Basic, Pórtico Phong e Satélite Standard aceitaram textura de madeira e restauraram a aparência original. No Satélite foi validado Fresnel e a opção Onda de vértices estava desabilitada. A matriz avançada compartilhada, UV, rejeição atômica, isolamento entre instâncias e recuperação após reconexão continuam pendentes. |
| Gravidade e trajetória | A interface exibiu confirmação e preservou o estado anterior no cancelamento nos dois sentidos. Após cada confirmação, o JSON refletiu exclusividade e a mesma posição base. A amostra individual de 15,5 s não produziu invocações SignalR e exportou a configuração física e a posição base preservadas. O ensaio anterior de 1,1 s continua sendo a evidência de fases independentes em dois navegadores. A amostra colaborativa mais longa, gravidade personalizada, conflitos e reconciliação após reconexão continuam pendentes. SQL por quadro permanece sem observabilidade em produção. |
| Demais fluxos | Continuam pendentes os ensaios visuais de sombras, gizmos e inspetor, a transição real de sala com modelo particular, e a matriz compartilhada de exportação durante simulação e prévia. A evidência de schema 1 e 2, cinco idiomas e dos três transportes da V2.2-11F foi reaproveitada. |
| Chat | `chatVersion: null`, sem override `Chat__Enabled`. `Program.cs` lê a seção `Chat`. A configuração ficou intacta. A validação funcional anterior à ativação está incompleta e uma leitura sem outros participantes na sala pública não estabelece ausência de sessões nas temporárias. |

**Impedimento operacional.** `TemporaryRooms.CreateAsync` retornou `[ROOM:capacity]` para um pedido normal de criação válido. Em `backend/Laboratorio.Collaboration/Services/TemporaryRooms.cs:109`, a capacidade conta todos os registros de salas temporárias. `TemporaryRoomCleanup.EligibleRooms` conserva recibos de criação encerrados até o prazo de segurança de 11 minutos e `RoomStorageCleanup.OnDatabaseActivity` limita a coleta oportunista a um lote de até cinco por intervalo de 15 minutos. Isso explica como salas encerradas ainda ocupam a capacidade, embora a composição atual da contagem não tenha sido consultada no SQL. O impacto observado foi a impossibilidade de abrir uma nova temporária para retomar os testes em duas sessões. Classificação P2 operacional na amostra, sem evidência de indisponibilidade persistente ou perda de dados. Aguardar a limpeza normal e validar uma única criação no início do próximo ensaio. Caso persista após a janela de coleta, investigar as contagens por estado e as falhas da coleta com leitura autorizada e preservar a janela de idempotência ao propor correção.

**Limpeza.** Os dois fluxos de criação pela interface foram seguidos pela ação de encerramento. O primeiro registrou o identificador e confirmou retorno ao modo individual. No segundo, a admissão excedeu o prazo do roteiro, o controle de encerramento apareceu durante a limpeza e o roteiro acionou o fechamento. Seu identificador e uma tentativa posterior de reingresso ficaram sem confirmação independente. A criação recusada por capacidade não forneceu uma sala. As sessões e os processos Chrome dos ensaios foram encerrados. As leituras públicas antes e depois mantiveram duas entidades e SHA-256 `315b7ee76fc86586a603d211825e032d93838751f060a7bb29088124a80f3ab0` para entidades, iluminação e partículas. Não houve operações em salas de terceiros, firewall temporário, migrations ou deploy.

**Janela para o chat.** Após as regressões compartilhadas, combinar uma janela comunicada aos participantes e obter autorização explícita para a breve interrupção do App Service se a ausência de sessões de terceiros continuar sem confirmação direta. Antes da alteração, fechar sessões próprias, verificar admissões, operações pendentes e franquia observável e conferir que nenhum workflow está ativo. Alterar exclusivamente `Chat__Enabled`, validar endpoints, isolamento e colaboração e remover o override para restaurar a configuração original se o piloto falhar. A publicação continua operacional nos cenários comprovados. A V2.2-11F segue aberta e a V2.2-12 ainda não pode ser iniciada.
