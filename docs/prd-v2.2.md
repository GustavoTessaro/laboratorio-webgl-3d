# PRD · Laboratório WebGL 3D V2.2.0

A V2.2.0 amplia a exploração de Computação Gráfica e a comunicação entre participantes. A referência de compatibilidade é a V2.1.1 publicada no SHA `16a29c94eec1a2ae15fae2b5ca264c0d019e4268`, com salas temporárias habilitadas após o piloto V2.1-11F.2. Permanecem disponíveis o modo individual sem backend, a sala pública, as temporárias e os fluxos de exportação, importação e recuperação. Ver [PRD da V2.1](prd-v2.1.md), [TDD da V2.2](tdd-v2.2.md) e [plano da V2.2](implementation-plan-v2.2.md).

## A · Modelagem gráfica interativa

| ID | Requisito e critério de aceite |
|---|---|
| A1 | Arrastar pontos de Revolução e Extrusão no SVG com mouse e toque. Exibir grade, eixos, numeração e seleção. O diagrama mantém a escala durante o gesto. O usuário pode ampliar o editor e reenquadrá-lo sem perder a seleção. |
| A2 | Manter os campos numéricos e sincronizá-los com o SVG e a prévia 3D. Inserir um ponto entre pontos existentes, remover um ponto e reaplicar uma forma predefinida. Respeitar os validadores existentes e explicar movimentos inválidos, incluindo interseções do contorno e violações do perfil de revolução. Preservar opções de profundidade, arredondamento e chanfro. |
| A3 | Editar os pontos de Bézier e Catmull-Rom nos planos XY, XZ e YZ. Preservar a terceira coordenada, manter os campos XYZ sincronizados e mostrar a curva em 3D. Preservar a transformação base e a animação ao editar pontos. |
| A4 | Nas salas, obter lease, limitar prévias remotas, cancelar com segurança e confirmar no máximo uma alteração válida por gesto. Cancelar ou rejeitar devolve ao estado confirmado adequado. Edições independentes de outros participantes são preservadas e conflitos recebem mensagem explícita. |

Desfazer/refazer e gizmos tridimensionais de pontos ficam fora do escopo obrigatório.

## B · Ajuda educacional contextual

| ID | Requisito e critério de aceite |
|---|---|
| B1 | Botões discretos junto a grupos e conceitos abrem um componente reutilizável com navegação por teclado, foco visível e restauração de foco. O código tem formatação legível, opção de cópia e link oficial. O fluxo funciona em desktop, dispositivos móveis e modo individual. |
| B2 | Cobrir todas as funcionalidades gráficas existentes. Os tópicos incluem geometrias, parâmetros e modelagem, transformações e matrizes, câmeras, vistas e eixos, materiais, texturas e UVs, GLSL, iluminação, sombras, piso e grade, partículas, animações, trajetórias, modelos, ambientes e inspetor. |
| B3 | Explicar conceitos e unidades em português brasileiro. Exemplos de JavaScript e Three.js usam valores relevantes do estado atual quando aplicável, distinguem prévia de estado base e se atualizam após mudanças relevantes. Identificar simplificações diante da implementação real. O código é apresentado somente como texto para leitura e cópia. |

## C · Comunicação em tempo real

| ID | Requisito e critério de aceite |
|---|---|
| C1 | Painel recolhível à esquerda, com canvas flexível ao centro e controles à direita. Em telas estreitas, usar painel acionável que devolve espaço e foco ao fechar. Abas **Global** e **Sala** mostram não lidas e os estados de conexão, envio, falha e reconexão. |
| C2 | O chat global é opcional e está disponível nos modos individual, público e temporário. Uma aba usa uma conexão SignalR com admissão de chat separada da admissão na cena. O nome de exibição dispensa cadastro e é validado pelo servidor, que determina o horário da mensagem. O chat da sala exige admissão naquela sala. |
| C3 | Reter uma mensagem por até 24 horas ou enquanto estiver entre as 100 mais recentes do canal, o que terminar primeiro. Limitar cada mensagem a 500 caracteres segundo a mesma regra no cliente e servidor. Aplicar limites de bytes, frequência, conexões e filas. Remover mensagens expiradas da interface sem recarga e descartar imediatamente o histórico de temporárias encerradas ou vencidas. |
| C4 | Reconciliar geração do histórico, sequência, cursor e não lidas após reconexão. Limitar deduplicação em memória. Após reinício, o histórico anterior deixa de estar disponível. Isolar salas, renderizar somente texto e preservar vagas para a colaboração. |

Histórico, conteúdo e deduplicação de chat ficam em memória. Mensagens ficam fora do Azure SQL, dos arquivos de cena e dos logs operacionais. O chat começa desativado por configuração até passar pelos critérios de validação. A infraestrutura gratuita existente deve ser mantida, sem novos serviços pagos ou keep-alive artificial. Os limites iniciais de engenharia estão no TDD e dependem de testes. O piloto reduzido da V2.1.1 não estabelece capacidade para uma turma inteira.

## Compatibilidade e lançamento

Preservar inicialmente o protocolo colaborativo **13**, o schema JSON **1** e as **11 migrations**. Uma incompatibilidade identificada na implementação deve ser demonstrada e encaminhada para avaliação antes de alterar o protocolo. Publicar somente após a validação integrada e autorização específica, com recuperação coordenada por SHA. As alterações desta etapa são exclusivamente documentais.
