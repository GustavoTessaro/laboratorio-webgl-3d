# TDD · Laboratório WebGL 3D V2.2.0

Desenho planejado sobre a V2.1.1. Os identificadores deste documento são usados na matriz do [plano](implementation-plan-v2.2.md). Regras de produto estão no [PRD](prd-v2.2.md). D1 a D6 preservam o desenho da base validada até a V2.2-09. D7 a D11 consolidam a expansão aprovada na V2.2-09.1A e orientam a implementação futura.

## D1 · Editor SVG e descritores

Criar `src/point-editor.js` para projeção, marcadores numerados, grade, eixos, seleção, reenquadramento e ampliação. Integrar aos controles existentes em [modeling-controls.js](../src/modeling-controls.js), [geometry-controls.js](../src/geometry-controls.js) e [trajectory-controls.js](../src/trajectory-controls.js). Instanciar uma visualização por editor. Ao ampliar, conservar seleção e rascunho. Manter campos numéricos utilizáveis por teclado e nomes acessíveis nos alvos gráficos.

No `pointerdown`, aceitar um ponteiro ativo, registrar alvo e coordenadas iniciais e chamar `setPointerCapture`. Converter `clientX/clientY` pela inversa de `getScreenCTM()`, considerando a inversão do eixo vertical e o espaço ocupado pelo SVG responsivo. Congelar o `viewBox` durante o arraste e cancelar se o sistema de coordenadas mudar de forma incompatível. Tratar `pointerup`, `pointercancel`, captura perdida, Escape, troca de seleção, desaparecimento da entidade e desmontagem. Aplicar `touch-action` somente à área interativa.

Em Revolução, preservar a interpretação raio–altura e a rotação em torno de Y. Em Extrusão, editar contorno XY e preservar profundidade, arredondamento e chanfro. Inserir no segmento selecionado, com o maior intervalo como alternativa. Reaplicar presets pelo caminho existente. Em trajetórias, projetar curva e polígono de controle no plano escolhido e manter a terceira coordenada. Resolver pontos coincidentes na projeção pela numeração e pela seleção nos campos. O plano do editor é local. A curva continua relativa à transformação base, e seu auxiliar 3D usa o caminho existente.

Usar `describeGeometry`, as regras de [modeling-geometries.js](../src/graphics/modeling-geometries.js) e [trajectory-settings.js](../src/graphics/trajectory-settings.js), e as validações espaciais do [registro de entidades](../src/graphics/entity-registry.js). Candidato inválido recebe indicação visível. Manter a última prévia válida durante o movimento e cancelar o gesto se a posição final for inválida. Confirmar a última posição do ponteiro, mesmo que uma atualização anterior ainda esteja agendada.

## D2 · Gestos, concorrência e desempenho

Adaptar [edit-gestures.js](../src/edit-gestures.js), [main.js](../src/main.js) e os caminhos de edição da cena para que cada editor cancele suas próprias prévias. Vincular entidade, descritor inicial e geração da sessão. Manter um gesto ativo por entidade. Iniciar prévia local enquanto o lease é solicitado e habilitar o envio remoto após a concessão. Coalescer a amostra mais recente, limitar atualização do SVG a uma por quadro e limitar separadamente a reconstrução 3D e a taxa de envio. Usar a atualização não final existente, sem SQL a cada movimento.

No fim, validar e emitir uma intenção `before/after` somente quando houver alteração válida. [EntityEditIntent.cs](../backend/Laboratorio.Collaboration/Services/EntityEditIntent.cs) mantém geometria e trajetória como grupos de conflito. Alterações independentes podem ser mescladas. Alterações concorrentes incompatíveis no mesmo grupo preservam o estado autoritativo e informam o conflito. Verificar também o ajuste de posição base já previsto pelas regras espaciais para certos commits geométricos.

Cancelar prévias programadas e liberar lease no término. Após perda de conexão antes do envio final, cancelar o gesto e restaurar o estado confirmado mais recente. Após envio ambíguo, usar a reconciliação existente. Invalidar callbacks de gestos antigos. Exportação e recuperação continuam lendo o estado confirmado, e poses transitórias ficam fora dos descritores.

Descartar a malha provisória substituída ou abandonada e reaproveitar a última malha quando corresponder ao commit. Medir reconstruções por segundo, P95 de quadro e estabilização dos recursos WebGL com modelos densos e observadores remotos. Reusar o gerador atual para manter equivalência entre prévia e confirmação.

## D3 · Ajuda educacional

Criar `src/education/help-panel.js` e catálogo por domínio em `src/education/`. Cada tópico tem ID estável, título, explicação em português brasileiro, unidade quando aplicável, URL oficial predefinida, leitor de valores e gerador puro do exemplo. Usar catálogos e descritores existentes. Separar conceito, trecho didático e particularidades da implementação. Exemplos de particularidades incluem graus contra radianos, curva amostrada por comprimento de arco, pose animada contra transformação base e deformação de vértices na GPU.

Um componente trata abertura, cópia, mensagens e restauração de foco. Renderizar trechos como texto e usar links do catálogo. Atualizar somente o tópico aberto quando a seleção ou os valores relevantes mudarem. Identificar valores de prévia quando exibidos. Não executar código nem introduzir trabalho a cada quadro. Manter `main.js` como ponto de ligação, com conteúdo nos módulos de domínio.

## D4 · Admissão e contratos de chat

Reutilizar uma conexão por aba. Separar os estados transporte conectado, chat global inscrito e cena compartilhada pronta. Uma inscrição global é explícita e opcional. Uma conexão exclusiva de chat ocupa vaga de transporte, mas preserva as vagas de participantes e não carrega snapshots, leases ou presença de cena. Adaptar o encerramento de transportes não admitidos para reconhecer inscrição válida de chat. Sair da cena deve liberar grupo, presença e leases pelo mesmo caminho lógico da desconexão. Manter o transporte quando o usuário continuar inscrito no global.

| Operação proposta | Autorização e resultado |
|---|---|
| `JoinGlobalChat(displayName, cursor?)` | Validar nome e capacidade. Inscrever no Global e retornar uma página de histórico com metadados de retomada, sem hidratar cena ou consultar SQL. |
| `JoinRoomChat(cursor?)` | Resolver sala pela admissão da conexão e verificar vigência. Inscrever no canal dessa identidade interna. |
| `GetChatHistory(scope, cursor)` | Retornar página limitada mediante inscrição e autorização atuais. |
| `SendChatMessage({ scope, messageId, text })` | Validar inscrição, limites e ID. Resolver sala no servidor. Usar nome validado da sessão e carimbar horário UTC. Retornar confirmação ou rejeição estruturada. |
| `LeaveChat(scope)` e `LeaveRoom()` | Remover inscrição. A saída da sala revoga também a inscrição Sala e preserva Global se solicitado. |
| `ChatMessageReceived`, `ChatRetentionAdvanced`, `ChatChannelInvalidated` | Entregar mensagem, avanço da borda de retenção e invalidação de canal, respectivamente. Associar eventos à geração e inscrição para descartar entregas obsoletas. |

Adicionar capacidade opcional `chatVersion: 1` ao status público quando habilitado. Começar com chat desativado por configuração, incluindo as operações no servidor. Preservar contratos obrigatórios do protocolo 13 e testar clientes V2.1.1. Se for necessária semântica obrigatória incompatível, registrar a evidência e solicitar avaliação antes de mudar a versão. Integrar [LaboratoryHub.cs](../backend/Laboratorio.Collaboration/Hubs/LaboratoryHub.cs), [CollaborationLimits.cs](../backend/Laboratorio.Collaboration/Hubs/CollaborationLimits.cs), [RoomDirectory.cs](../backend/Laboratorio.Collaboration/Services/RoomDirectory.cs), DI e ciclo de vida da sala. Grupo SignalR entrega eventos. A associação servidor–conexão autoriza cada leitura e envio.

## D5 · Retenção, reconexão e capacidade

Manter uma fila circular por canal com até **100 mensagens**. Validar o texto até **500 valores escalares Unicode**, rejeitar Unicode inválido e caracteres de controle inadequados. Aplicar a mesma regra no JavaScript e no .NET. O servidor atribui `createdAtUtc` e `expiresAtUtc = createdAtUtc + 24h`. Descartar pelo primeiro limite alcançado. Podar antes de leitura, inscrição e envio, e agendar limpeza em memória enquanto houver mensagens. Nenhuma sondagem externa, consulta SQL ou tarefa para prevenir pausa.

Ao vencer ou encerrar uma temporária, revogar a inscrição e eliminar seu histórico e seus IDs de deduplicação, mesmo que o contexto gráfico ainda esteja residente. Autorizar sob coordenação com o ciclo de vida para impedir que chamadas atrasadas recriem o canal. Diferenciar descarte de contexto ocioso e término lógico da sala. Um reinício descarta conteúdo e cursores do processo anterior. Nenhuma alteração a Azure SQL, schema JSON 1, 11 migrations ou exportações de cena. Registrar somente métricas agregadas, sem conteúdo de mensagens.

Referenciar cada histórico por geração, sequência e borda mínima retida. Entregar página com hora do servidor e indicar truncamento. Conciliar eventos recebidos enquanto a página chega pela sequência e descartar callbacks de outra inscrição. Na reconexão, recuperar Global se solicitado e só então recuperar o chat da sala após readmissão na identidade original. Troca de geração substitui a janela local. Usar IDs recentes para deduplicar a confirmação ambígua sem devolver ao histórico mensagens removidas. Fora dessa janela, informar a incerteza e evitar reenvio automático. O navegador remove expiradas usando o prazo e a referência de tempo do servidor, reaplica na retomada da aba e reconcilia remoções e contadores com o servidor após reconexão. Não lidas incluem somente mensagens retidas além do último cursor visto.

| Limite inicial de engenharia, sujeito a calibração | Proposta |
|---|---|
| Texto e página | Até 2.000 bytes UTF-8 de texto, 25 mensagens ou 32 KiB serializados por página. Preservar o limite SignalR existente de 256 KiB. |
| Conexões exclusivas de chat | Até 5 por instância e admitir essas conexões apenas se sobrarem pelo menos 5 das 40 vagas de transporte após sua admissão. Preservar o teto de 30 participantes e a reserva atual de 5 participantes da sala pública. Avaliar reserva real sob concorrência. |
| Frequência | Envio por conexão com rajada 3 e reposição de 1 por 3 s. Começar com teto agregado por canal de 30 mensagens/minuto e por instância de 120/minuto. Limitar inscrições e consulta de histórico a 6/minuto por conexão. Avaliar limitador por origem para reconexões repetidas, sem banimento permanente e com cenário de rede institucional compartilhada. |
| Deduplicação e filas | IDs recentes por canal com teto 256 e validade de até 10 minutos. A janela efetiva pode ser menor se o teto for alcançado. Até 10 envios pendentes no cliente, sem fila ilimitada ou repetição automática. Limitar também buffers de entrega e histórico durante reconexão. |

Os limites de 24 horas, 100 mensagens e 500 caracteres são obrigatórios. Os demais são propostas a testar. Medir fan-out, taxa de rejeição, memória, bytes e latência de edição em WebSockets, SSE e Long Polling. Os tetos internos não representam capacidade comprovada do App Service F1. Manter os recursos gratuitos já utilizados.

## D6 · Interface de comunicação

Criar `src/chat-session.js` para inscrição, cursores, estados, retenção local e envio, e `src/chat-panel.js` para interface. Integrar [collaboration.js](../src/collaboration.js), [index.html](../index.html) e [style.css](../src/style.css). Em desktop, usar painel recolhível à esquerda, canvas central flexível e controles à direita. Em larguras estreitas, usar gaveta ou painel sobreposto com restauração de foco e acesso ao campo com teclado virtual. Abas Global e Sala preservam estado apropriado ao contexto. Limpar rascunhos da Sala ao trocar ou perder sua admissão. Renderizar mensagens com `textContent`, sem HTML executável. Tratar alertas sem anunciar todo o histórico a leitores de tela.

## D7 · Internacionalização local

Usar catálogos locais por domínio com chaves semânticas, parâmetros nomeados e verificação de paridade para `pt-BR`, `en-US`, `es`, `fr` e `de`. Em caso de preferência inválida ou catálogo incompleto, usar `pt-BR`. Persistir somente o código de idioma no navegador. Atualizar o atributo `lang` do documento, título, texto, atributos acessíveis e formatadores `Intl` na troca. O cabeçalho mostra bandeira e nome do idioma e mantém foco e navegação por teclado no menu. Catálogos e revisões são locais, sem serviço de tradução.

Atualizar os elementos montados, incluindo diálogos abertos, status, contadores, dicas, ajuda, presets, validação, chat e SVG. Invalidar chaves de renderização de textos derivados, incluindo as etiquetas de presença desenhadas em canvas. Recriar formatadores por idioma e reformatar valores apresentados. Inputs numéricos, descritores, filtros, IDs, URLs, sintaxe JavaScript/GLSL e valores canônicos mantêm sua representação funcional. Nomes personalizados, nomes de arquivos, nomes históricos persistidos e mensagens do chat permanecem literais. Resolver nomes de catálogo pelo ID. Traduzir a prosa e os comentários didáticos preservando código válido e renderização segura.

Os classificadores de colaboração e chat mapeiam códigos estáveis a catálogos, com parâmetros nomeados permitidos e fallback localizado. Preservar a classificação de falha, o tempo de espera e os prefixos de erro existentes. Quando um código genérico não for suficiente, usar detalhe estruturado aditivo com identificador estável. Clientes anteriores conservam o comportamento existente. Evitar traduzir mensagens por comparação com texto de exceção e excluir valores internos, credenciais e detalhes brutos dos textos apresentados. Revisar sentido técnico, terminologia, gramática e interpolação. Evidências de revisão automatizada, técnica e humana devem ser identificadas separadamente.

## D8 · Navegação do painel de controles

| Categoria | Controles |
| --- | --- |
| Cena | Objetos, seleção e lotação, criação de primitivas e formas avançadas, modelos públicos e particulares, importação e exportação, participantes, sala, convites e gestão. Entrada e saída continuam no cabeçalho. |
| Objeto | Ações da seleção, duplicar, excluir, copiar e aplicar propriedades, gizmos, coordenadas locais e globais, geometria, Revolução e Extrusão, aparência, materiais, texturas, UV, shaders e restauração. |
| Ambiente | Presets, adição, substituição e enquadramento, iluminação e sombras, piso e grade, partículas e seus controles. |
| Movimento | Rotação, trajetórias, respectivos editores e gravidade. |
| Câmera | Projeções, FOV, zoom, posição, alvo, vistas, enquadramento, eixos e restauração. |
| Inspetor | Hierarquia, dados e auxiliares de geometria, transformação base e pose observada, matrizes, desempenho e histórico de quadros. |

Manter uma instância de cada grupo. A navegação fixa troca visibilidade sem remontar DOM ou registrar listeners novamente. Exibir a seleção de forma persistente. Controlar uma seção principal expandida por categoria e armazenar, durante a sessão, a categoria ativa, os subgrupos abertos e o deslocamento de rolagem de cada categoria. Acionar abertura contextual após ações explícitas, como criar Revolução ou Extrusão. Mudanças remotas atualizam os parâmetros sem deslocar a navegação. Preservar foco e estados dos editores, ajuda e chat. Suspender as amostragens do inspetor quando sua categoria não estiver visível. Manter barras de rolagem temáticas, acessibilidade, responsividade e o renderer existente.

## D9 · Aparência de modelos importados

Representar a aparência como override tipado da instância inteira. Inspecionar a hierarquia, materiais simples e arrays, grupos, atributos e UVs antes de aplicar a operação. Preparar recursos provisórios fora do estado confirmado. Se uma malha falhar, descartar a preparação e preservar a aparência anterior em todas as malhas. Informar a incompatibilidade por código localizado. Geometria original e parâmetros procedurais ficam fora do override.

**Política para mapas originais.** Preservar as referências originais por malha e por posição do array de materiais. Ao substituir um material, herdar apenas mapas com semântica e atributos suportados pelo material alvo. Mapas incompatíveis ficam inativos no override, continuam pertencendo ao ativo e voltam ao restaurar. Uma textura escolhida no laboratório substitui apenas o mapa de cor no override, sem destruir o mapa original. Aplicar tint sobre a cor base do modo selecionado, multiplicar a opacidade original ou substituta pelo fator da instância e usar wireframe como opção de exibição. Preservar transparência de recorte e outros recursos quando o material alvo os suportar. Se um mapa explicitamente solicitado ou um shader não puder operar em todas as malhas, rejeitar o override integralmente. Informar ao usuário sobre mapas originais inativos na troca de material.

Geometria, mapas imutáveis e materiais originais pertencem ao ativo. Clonar materiais sob demanda por instância. Para alterar UV, usar uma textura com transformação própria ou uma variante do pool com propriedade e contagem de referências explícitas. Preparação, cancelamento, exclusão, restauração, substituição de cena e falhas devem liberar somente recursos do override. Duplicar o descritor e reconstruir overrides independentes. Restauração reconecta referências originais, preservando as demais propriedades. Aplicar limites existentes de modelo, vértices, triângulos, materiais, texturas e pixels também à configuração efetiva. Considerar custo das variantes antes de confirmar; orçamentos novos dependem de medição na V2.2-09.3B.

Permitir cópia e colagem compatíveis, além de contagens, aparência efetiva e auxiliares compatíveis no inspetor. Limitar a amostragem dos auxiliares sem modificar a geometria. Preservar transformações, rotação automática e trajetórias. Modelos particulares seguem restritos ao navegador. Modelos públicos usam referências de catálogo validadas e somente o override é compartilhado. Shaders sem deslocamento ainda exigem validação de atributos e aparência; os que deslocam vértices ficam indisponíveis para modelos até existir validação de limites, seleção, sombras e colisão.

## D10 · Física local e integração com edição

Separar três estados por entidade: transformação base confirmada, configuração física e estado de execução local. A configuração opcional inclui ativação, intensidade, colisão com piso e restituição. Ausência equivale a gravidade desligada, intensidade padrão de 9,81 m/s² e colisão habilitada. A intensidade varia de 0 a 30 m/s², a restituição de 0 a 1 e a direção usa −Y global. A relação é um metro por unidade de cena. Os presets são Lua 1,62, Marte 3,73, Terra 9,81, Netuno 11,27 e Júpiter 25,92, em m/s². Os dois gigantes usam valores didáticos referidos ao nível de 1 bar. Uma nova execução começa com velocidade nula. O piso físico Y=0 independe da visibilidade do piso e da grade.

Compor a pose a partir da base, com deslocamento físico vertical e fase visual de rotação. Usar integração em passo fixo de 1/120 s, subpassos limitados e descarte de tempo acumulado em suspensão ou quadros longos. Limitar posição, velocidade, tempo de processamento por quadro e entradas a valores finitos. Calibrar e registrar constantes de segurança com ensaios de 0 e 30 m/s², restituição 0 e 1 e cargas no limite da cena. Na colisão, detectar cruzamento pelo limite inferior do volume envolvente, resolver contato no passo, corrigir penetração residual e aplicar restituição à velocidade vertical. Detectar repouso com tolerância e acordar se a forma ou orientação mudar o contato. Em Y=0 com colisão desligada, a execução pode cruzar o piso visual, com limite inferior seguro e parada controlada. Usar limites de malha ou da hierarquia normalizada em cache. Atualizar a projeção necessária sem percorrer a hierarquia inteira por quadro.

| Evento | Tratamento |
| --- | --- |
| Gizmo, prévia local ou remota | Congelar a física durante a manipulação. Derivar a alteração do gesto da diferença na pose visual e aplicar à base. O lease continua protegendo a intenção. |
| Confirmação | Uma intenção por gesto válido. Se a base ou a configuração mudar, validar limites e iniciar a nova execução a partir da base com velocidade zero. |
| Cancelamento, rejeição ou perda de lease | Restaurar a base autoritativa e recompor a pose. Retomar o estado físico salvo somente se base, geometria e configuração ainda forem compatíveis. |
| Geometria, escala e orientação | Invalidar limites de contato. Preservar rotação automática como composição visual. Deformação por shader exige margem validada antes de participar da colisão. |
| Trajetória e gravidade | Validar exclusão mútua no frontend e backend. Pedir transição explícita e confirmar os dois estados na mesma intenção durável. |
| Duplicação e cópia | Copiar configuração compatível, sem velocidade, fase ou deslocamento. Duplicação parte da base da cópia. |
| Iniciar, pausar e reiniciar | Comandos locais. Reiniciar limpa o estado de execução e volta à base. Repouso não muda a configuração persistida. |
| Seleção, exclusão e ambiente | Seleção por si só não pausa. Exclusão e substituição descartam o estado de execução. Entidades novas começam na base. |
| Importação, exportação e inspetor | Arquivos usam base e configurações confirmadas. Inspetor apresenta base, pose visual e matrizes correspondentes. A ajuda de física é o 14º tópico. |

Velocidade, fase, posição física transitória, repouso e comandos de reprodução não entram no SignalR, SQL, recibos ou arquivos. Gerenciar recursos de física em memória local. Nenhuma operação SignalR ou SQL por quadro. Colisões entre entidades, empilhamento, forças externas e motor completo de corpos rígidos ficam fora da expansão.

## D11 · Contratos, migração e compatibilidade

A base validada usa o protocolo 13, schema 1 e 11 migrations. O alvo de lançamento da expansão é pacote 2.2.0, protocolo 14, schema JSON 2 e 12 migrations. Evoluir o descritor com campos opcionais tipados separados para `modelAppearance` e `physics`. Ausência dos campos mantém aparência original e gravidade desligada. Validar presença por tipo de entidade, faixas, enums, referências de catálogo, geometria, limites espaciais e exclusão mútua com trajetória. Aplicar a mesma semântica de validação no cliente e no servidor, inclusive em importação, duplicação, criação, substituição e seed de salas.

Tratar aparência de modelo como grupo próprio de concorrência. Tratar gravidade e trajetória como um grupo conjunto para a transição explícita e validar as dependências com escala, rotação, geometria e deslocamento por shader em todo descritor resultante. Usar intenções, leases, rejeição explícita de conflitos, confirmações idempotentes, snapshots e reconciliação existentes. Descartar mensagens tardias da sessão anterior. Prévia é transitória. Persistir somente configuração confirmada e transformação base. Protocolo 14 recusa participação gráfica de clientes incompatíveis antes de aceitarem operações, com mensagem localizada de atualização. A capacidade opcional de chat conserva suas regras.

Exportar schema 2. O importador novo aceita schema 1 e fornece aparência original e gravidade desligada. Validar o documento inteiro antes de reconstruir ou substituir a cena. Exportação individual usa configuração e base locais válidas. Exportação compartilhada usa somente a última cena confirmada disponível. Particulares e estado físico transitório ficam fora dos arquivos.

Planejar duas colunas opcionais e limitadas para aparência do modelo e física em uma migration consolidada aditiva, preservando as 11 anteriores. A alternativa em caso de impedimento técnico precisa de justificativa e revisão antes de alterar essa decisão. Validar bancos novos e legados em SQLite e SQL Server, comparar dados e recibos antes e depois, verificar integridade e EF Core, e gerar script idempotente com reexecução demonstrada. Não rotacionar identidades, apagar recibos ou recriar o banco.

Desenvolvimento e integração podem usar adaptações locais e cenários descartáveis nas etapas de modelos e física. A V2.2-09.4C integra **os dois contratos compartilhados de ponta a ponta**, incluindo validadores, hub, fila, persistência, importação, exportação e revisão de versão. Manter recursos compartilhados fora de builds distribuídos até essa integração. Na publicação coordenada, verificar recuperação e migrations antes de atualizar o backend, confirmar prontidão e protocolo 14, e publicar o frontend compatível pelo mesmo SHA. O pacote passa para 2.2.0 na preparação da publicação. Preservar os serviços gratuitos existentes e manter o chat desativado por padrão até piloto autorizado.
