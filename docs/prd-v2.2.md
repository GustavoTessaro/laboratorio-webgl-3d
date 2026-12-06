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

## D · Internacionalização

| ID | Requisito e critério de aceite |
|---|---|
| I1 | Disponibilizar **pt-BR, en-US, es, fr e de**. Português brasileiro é o padrão e o fallback. O cabeçalho mostra a bandeira atual e o nome do idioma. O menu é operável por teclado, tem nomes acessíveis e devolve o foco ao fechar. |
| I2 | Trocar o idioma sem recarregar a página, usando catálogos locais e persistindo somente a preferência no navegador. Traduzir a interface inteira, inclusive controles dinâmicos, ambientes, estados, erros, diálogos, acessibilidade e os 14 tópicos educacionais da versão final. Usar `Intl` para apresentação de datas, números e plurais. |
| I3 | Preservar IDs, contratos, valores canônicos, nomes personalizados, nomes de arquivos, mensagens de chat e sintaxe JavaScript/GLSL. Localizar erros por códigos estáveis e parâmetros seguros. Atualizar caches e textos derivados na troca. Revisar a precisão técnica das traduções e registrar revisão humana nativa quando houver evidência de que foi realizada. |

## E · Navegação dos controles

| ID | Requisito e critério de aceite |
|---|---|
| N1 | Oferecer navegação fixa entre **Cena, Objeto, Ambiente, Movimento, Câmera e Inspetor**, com identificação persistente do objeto selecionado. Partículas ficam em Ambiente. Todos os controles existentes continuam acessíveis. |
| N2 | Manter uma seção principal expandida por categoria, com estado dos subgrupos e posição de rolagem próprios. Abrir o controle pertinente após ações explícitas, como criar uma forma avançada. Integrar a aparência das barras de rolagem ao tema e manter o foco visível. |
| N3 | Preservar elementos montados, listeners, editores gráficos, ajuda contextual, chat, canvas e responsividade. Suspender a amostragem desnecessária do inspetor quando oculto. |

## F · Personalização dos modelos importados

| ID | Requisito e critério de aceite |
|---|---|
| M1 | Personalizar o modelo inteiro com tint, opacidade, wireframe, substituição de materiais, texturas e parâmetros UV compatíveis e shaders compatíveis. Preservar a geometria e a hierarquia originais. Validar todas as malhas e aplicar ou rejeitar a operação integralmente, com explicação localizada. |
| M2 | Restaurar a aparência original, copiar e aplicar propriedades compatíveis, duplicar com aparência independente e ampliar a inspeção e os auxiliares compatíveis. Preservar transformações, animações e trajetórias atuais. Preparar a raiz para gravidade. Controles de geometria procedural ficam indisponíveis para modelos importados. |
| M3 | Preservar a privacidade de modelos particulares. As configurações dos modelos públicos são compartilhadas, persistentes e exportáveis. Shaders com deslocamento só podem ser disponibilizados para modelos após validar limites, seleção, sombras e colisão futura. |

## G · Gravidade e física

| ID | Requisito e critério de aceite |
|---|---|
| P1 | Gravidade ativável por objeto, desligada por padrão, em geometrias procedurais e modelos importados. Uma unidade da cena equivale a um metro. Intensidade de 0 a 30 m/s² no eixo global −Y, com padrão 9,81 m/s². Presets em m/s²: Lua 1,62, Marte 3,73, Terra 9,81, Netuno 11,27 e Júpiter 25,92. |
| P2 | Piso físico em Y=0, com colisão configurável e ativada por padrão, independente da visibilidade do piso e da grade. Colisão aproximada pelo volume envolvente, restituição entre 0 e 1, velocidade inicial nula, detecção de repouso e comandos locais de iniciar, pausar e reiniciar. Passo fixo inicial de 1/120 s, subpassos limitados, descarte do tempo acumulado durante suspensão e limites seguros de posição, velocidade e tempo. |
| P3 | Preservar a transformação base durante simulação, manipulação, prévias, confirmação e cancelamento. Manter a rotação automática compatível. A ativação de gravidade ou trajetória quando a outra estiver ativa exige uma transição explícita e atômica. |
| P4 | Compartilhar apenas configurações. Cada navegador simula sua própria pose, velocidade, fase e reprodução. Nenhuma operação SignalR ou SQL por quadro. Exportar a base e as configurações confirmadas. O novo tópico de física eleva o catálogo educacional a **14 tópicos**. |

O escopo da física se limita à gravidade e ao contato com o piso. Colisões entre objetos, empilhamento, forças externas e um motor completo de corpos rígidos ficam fora da V2.2.0.

## H · Compatibilidade e lançamento

| ID | Requisito e critério de aceite |
|---|---|
| L1 | A base validada até a V2.2-09 mantém protocolo **13**, schema JSON **1** e **11 migrations**. O alvo aprovado para a publicação coordenada é pacote **2.2.0**, protocolo **14**, schema JSON **2** e uma migration aditiva consolidada de aparência de modelos e física, totalizando **12 migrations**, salvo impedimento técnico devidamente justificado. |
| L2 | Clientes antigos devem receber sinalização de incompatibilidade antes de editar cenas compartilhadas do novo contrato. O novo importador aceita schema 1 com aparência original e gravidade desativada. Preservar dados, recibos históricos e infraestrutura gratuita da Azure. |
| L3 | Preservar uma versão funcional para a demonstração acadêmica de **11/12/2026**. Publicar frontend e backend pelo mesmo SHA somente após validação integrada e autorização específica. Incrementos ainda em validação ficam fora da publicação e da demonstração de referência. |

A V2.2-09.1A é exclusivamente documental. A V2.2-10 permanece temporariamente suspensa até a integração da expansão.
