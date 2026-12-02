# TDD · Laboratório WebGL 3D V2.1

O modelo abaixo orienta a implementação. A V2.0 continua sendo a arquitetura em execução, descrita no [TDD histórico](tdd-v2.md). Os valores marcados como propostas dependem de ensaio e revisão.

## Contexto, contratos e autorização

Extrair do singleton [RoomStateStore](../backend/Laboratorio.Collaboration/Services/RoomStateStore.cs) um contexto por ID interno. Cada contexto contém estado confirmado, prévias, participantes, leases, revisões, fila ordenada e reconciliação. Separar prontidão global da persistência e prontidão da sala. Deduplicar hidratações concorrentes e descartar contextos sem participantes, operações ou reconciliação em curso. Preservar uma instância de backend como premissa inicial.

O [LaboratoryHub](../backend/Laboratorio.Collaboration/Hubs/LaboratoryHub.cs) resolve a associação conexão–sala no servidor. Ingresso admitido vincula a conexão ao grupo derivado do ID interno. Consultas, mutações, broadcasts, expiração de leases e reconciliação usam o mesmo contexto. Grupo SignalR é mecanismo de entrega. A autorização é aplicada em cada operação. Uma conexão tem uma associação ativa e a troca invalida a geração anterior.

Planejar protocolo **13** com criação, ingresso explícito público ou por código, retomada vinculada ao ID original e eventos de prazo e encerramento. Manter intacta a semântica de intenções, merge, conflitos, reenvio e confirmação autoritativa. No cliente, associar fila e hidratação a ID e geração de sessão. Ao trocar de sala, invalidar callbacks, downloads, prévias, leases e filas obsoletos. O modo individual permanece independente do hub. Publicar por SHA com backend verificado antes do frontend e recarga de clientes incompatíveis.

O servidor gera código de oito caracteres via CSPRNG, verifica unicidade e repete a geração em colisões. Proposta de convite via fragmento da URL para manter o código fora do caminho HTTP. Credencial de gerenciamento opaca e de alta entropia, entregue apenas na resposta privada de criação e guardada localmente por ID interno. O servidor guarda somente verificador e exige prova para substituição e encerramento. Evitar inclusão da credencial ou do código na telemetria. O armazenamento no navegador depende da segurança da origem e pode ser perdido ao limpar dados. Sem cadastro, o servidor não oferece recuperação por identidade civil. Um reenvio de criação deve ter identidade própria e devolver a sala original sem conceder a credencial a terceiros. Validar mecanismo de repetição seguro antes de habilitar a criação.

## Persistência e vigência

Adicionar metadados de tipo, nome, criação, prazo absoluto, referência de inatividade e verificadores de acesso por migration aditiva. Preservar ID e dados de `laboratorio-principal`, com tipo permanente explícito. Indexar seletor de acesso e vencimento. [RoomDbContext](../backend/Laboratorio.Collaboration/Data/RoomDbContext.cs) já usa chaves compostas para entidades e recibos de criação. Escopar recibos de ambientes por sala em estrutura aditiva e preservar os recibos históricos da pública mediante migração ou leitura de compatibilidade isolada. Chaves de operação e validações devem ficar no escopo da sala em escrita, leitura e reconciliação.

Usar relógio do servidor e UTC. Persistir `EmptySinceUtc` ao criar sala vazia e na transição de um para zero participantes, e limpar na admissão de zero para um. O prazo efetivo quando vazia é o menor entre o prazo absoluto e a marca de vacância mais duas horas. Quando ocupada, só o prazo absoluto se aplica. Após parada abrupta, conexões anteriores deixam de existir. Se o registro já estava vazio, manter a marca persistida. Se a marca era nula, usar o instante de recuperação como início conservador da vacância, persistido uma vez sob coordenação por sala. Assim, uma queda abrupta pode prolongar a janela de inatividade até duas horas após a recuperação. O prazo absoluto continua intacto. Testar corridas entre recuperação, admissão e limpeza. A transição de presença relevante para a vigência deve ser durável antes de o servidor anunciar o prazo correspondente.

Serializar confirmação, admissão e encerramento. Para sala vencida ou encerrada, rejeitar com resultado terminal antes de consultar recibos. Uma confirmação em curso precisa ter ordem inequívoca em relação ao encerramento. Usar predicado temporal e exclusão explícita da sala pública na limpeza. Excluir sala, entidades e recibos numa transação e jamais criar temporárias pelo ingresso ou pelo reenvio. Inscrições e caches são desalojados após invalidar o contexto. A decisão lógica independe da remoção física. Executar limpeza oportunista em atividade SQL legítima, com orçamento e frequência máximos. Um temporizador de sala residente pode notificar clientes sem consultar SQL. Salas frias são avaliadas na próxima atividade e ao tentar ingressar.

## Avisos e modo individual

Enviar hora do servidor e prazo absoluto na entrada e recuperação. Derivar o contador local por relógio monotônico calibrado na hidratação. Usar um conjunto por ID interno e limiar para deduplicar avisos na mesma página. Ao reingressar, mostrar no máximo o aviso mais urgente aplicável e marcar os limiares anteriores como ultrapassados. O cronômetro funciona sem escritas SQL. A decisão de expiração do servidor prevalece. Se o cliente estiver desconectado, ao cruzar o prazo conhecido, preservar a cena e parar de reenviar.

Manter cópia separada da última cena confirmada disponível, com descritores e recursos preparados de forma reutilizável. Na expiração ou no encerramento antecipado, parar a sessão e suas filas, descartar prévias e oferecer a cópia no modo individual. Avisar se operações ficaram sem confirmação. Permitir exportar a cópia mesmo sem transporte. Uma mensagem terminal recebida após reconexão segue o mesmo fluxo. Exigir confirmação antes do encerramento antecipado e oferecer exportação ao criador antes de confirmar.

## JSON e orçamentos

Definir envelope com `format`, `schemaVersion` e conteúdo de cena por seleção explícita de campos. Serializar transformação base e configurações gráficas, incluindo IDs de catálogo. Descartar sessão, identidade de sala, credenciais, autoria de edição, recibos, fase temporal e modelos particulares. Aplicar validação estrutural, de catálogo, espacial e de orçamento antes de alocar recursos ou trocar a cena. Preparar recursos e só então trocar a cena local. Para criação compartilhada a partir de arquivo ou cena individual, repetir validação no servidor e criar metadados e conteúdo em uma única transação.

| Proposta para validação | Valor inicial candidato |
|---|---|
| Recibos em salas temporárias | 2.000 de criação e 200 de ambiente por sala. Consultar recibos existentes mesmo após atingir a cota. Bloquear novas operações que gerariam recibo em vez de eliminar recibos vigentes. |
| Criação de salas | 2 por conexão e 5 por origem a cada 10 min, com limite global candidato de 10 no mesmo intervalo. Considerar redes compartilhadas e usar origem como sinal complementar. |
| Tentativas de ingresso | 8 por conexão por minuto, 40 por origem e 120 globais, com recuo estruturado e espaço para reconexões legítimas. Contadores limitados e expiráveis. |
| Contextos residentes | Pública mais até 10 temporárias, com descarte de contextos vazios após cinco minutos quando seguro. |
| Importações | 512 KiB para arquivo local, 192 KiB para conteúdo compartilhado, sujeito ao tamanho real do envelope e ao limite de 256 KiB da mensagem SignalR. Impor os tetos da cena e limitar profundidade e strings. |
| Operações duráveis | Candidato de 120 alterações efetivas por minuto por temporária, além dos limites atuais por operação e orçamento global a medir. Prévias continuam fora do SQL. |
| Limpeza física | Até 5 salas por lote e intervalo mínimo candidato de 15 min, somente em atividade SQL legítima. Dados logicamente extintos ficam sem acesso mesmo se a remoção aguardar. |
| Reserva para a pública | Candidato de 5 vagas globais de participante reservadas à pública. Avaliar margem de transportes e separar admissão de participantes do limite de conexões. |

Medir memória marginal, CPUs, filas, escritas, armazenamento físico e volume de recibos por sala. Reutilizar SQLite e SQL Server e comparar em bancos descartáveis. Usar o [histórico V2.0 de infraestrutura](implementation-plan-v2.md#infraestrutura-gratuita-e-transportes) como referência de risco. Os resultados locais não garantem capacidade ou custo na Azure.
