# TDD · Laboratório WebGL 3D V2.2.0

Desenho planejado sobre a V2.1.1. Os identificadores deste documento são usados na matriz do [plano](implementation-plan-v2.2.md). Regras de produto estão no [PRD](prd-v2.2.md). As decisões a seguir orientam a implementação futura.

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
