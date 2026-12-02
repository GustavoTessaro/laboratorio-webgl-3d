# PRD · Laboratório WebGL 3D V2.1

A V2.1 acrescenta salas temporárias sem cadastro e arquivos de cena portáveis. A entrega funcional acadêmica está prevista para **04/12/2026**. Os testes manuais da V2.0 continuam adiados por decisão do usuário. O [PRD da V2.0](prd-v2.md) permanece como registro histórico.

## Modalidades e critérios de aceite

| Modalidade | Regra e critério |
|---|---|
| Individual | Criar, editar, importar e exportar cenas sem backend. Lotação ou indisponibilidade da colaboração mantém esse fluxo acessível. |
| Pública permanente | Preservar `laboratorio-principal`, regras de edição e dados existentes. A limpeza de temporárias jamais inclui essa sala. |
| Temporária | Qualquer usuário pode criar, nomear e compartilhar uma sala independente, respeitadas as cotas. Cada sala aceita ingresso com código ou link. Duas salas podem conter entidades com o mesmo ID sem compartilhar alterações. |

## Acesso e permissões

O servidor gera um código aleatório de oito caracteres com fonte criptográfica. O link leva o participante ao ingresso por código. A sala tem identidade interna imutável, jamais reutilizada. Todos os participantes admitidos podem editar objetos e exportar a cena. Somente o criador pode substituir integralmente a cena ou encerrá-la antecipadamente. Essa permissão vale também para substituição por ambiente.

A credencial de gerenciamento é distinta do código de ingresso, fica no navegador do criador e é validada pelo servidor. Credenciais ficam fora de logs, snapshots, broadcasts e arquivos de cena. Sem cadastro, perder a credencial ou trocar de navegador significa perder o gerenciamento se o navegador original já não estiver disponível. Qualquer pessoa com o código pode ingressar enquanto a sala estiver aberta e houver vaga.

## Vigência e continuidade do trabalho

- Cada temporária dura até **24 horas a partir da criação**, com expiração também após **duas horas consecutivas sem participantes**. Conexões admitidas impedem somente a expiração por inatividade. A vigência sobrevive ao reinício.
- O tempo restante fica sempre visível durante a sessão, com base no prazo autoritativo do servidor. Mostrar avisos aos **30, 15, 5 e 1 minuto**, com ação **Exportar JSON** para qualquer participante. Avisos mantêm a edição disponível e a reconexão não deve repetir nem enfileirar avisos vencidos.
- Ao expirar ou receber o encerramento do criador, a colaboração termina e o cliente volta automaticamente ao modo individual com a última cena confirmada que conseguiu preservar. O usuário pode editar, exportar ou criar outra sala a partir dela. A interface identifica alterações pendentes ou não confirmadas. A cópia em memória deixa de estar disponível ao fechar a página se o usuário não a exportar.
- A expiração bloqueia imediatamente ingressos e mutações. A remoção física usa transações, lotes limitados e atividade oportunista do banco. Reenvios jamais recriam uma sala extinta. O contador só lê o relógio local calibrado pelo servidor.

## Cotas iniciais configuráveis

| Recurso | Limite aprovado |
|---|---:|
| Salas temporárias existentes | 10 |
| Participantes por sala temporária | 10 |
| Participantes simultâneos globais | 30 |
| Conexões simultâneas globais | 40 |
| Entidades por sala | 100 |
| Efeitos de partículas por sala | 4 |
| Partículas por efeito | 5.000 |
| Partículas configuradas por sala | 12.000 |

Os limites globais de participantes e conexões incluem a sala pública. Salas temporárias vencidas ainda armazenadas ocupam vaga até a limpeza física. A política de reserva de vagas e os orçamentos adicionais propostos constam no [TDD](tdd-v2.1.md). Cotas de software não comprovam capacidade do plano gratuito da Azure. Ao faltar capacidade, informar o motivo e manter o modo individual disponível.

## Arquivos de cena

Exportar JSON nos três modos. Importar no modo individual. Criar uma sala temporária vazia, a partir da cena individual ou de um JSON válido. O formato é versionado independentemente do SignalR e preserva objetos, geometria, materiais, texturas, shaders, iluminação, partículas, configuração de animação, trajetórias e modelos de catálogo.

Participantes, credenciais, códigos, bloqueios, recibos e metadados operacionais ficam fora do arquivo. Modelos GLB/glTF particulares ficam excluídos nesta versão, com aviso explícito. A importação valida o arquivo integralmente e aplica a cena de forma atômica. Uma falha preserva a cena existente.

**Condição de lançamento.** Habilitar a criação pública de salas somente após comprovar isolamento, expiração, avisos, exportação e continuidade no modo individual. O [plano](implementation-plan-v2.1.md) define os bloqueios de publicação.
