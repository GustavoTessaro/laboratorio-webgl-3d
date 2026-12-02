# Plano de implementação · Laboratório WebGL 3D V2.1

Os [requisitos](prd-v2.1.md) e o [desenho técnico](tdd-v2.1.md) orientam as etapas abaixo. A entrega funcional acadêmica está prevista para **04/12/2026**. A V2-15G continua adiada por decisão do usuário. A validação futura desta evolução deve registrar suas próprias evidências.

| Etapa e estado | Dependências | Aceite e testes automatizados | Risco e recuperação |
|---|---|---|---|
| **V2.1-00 · Auditoria técnica — concluída** | V2.0 | Inventário da sala fixa, schema, protocolos e riscos revisado e aprovado. | P0 vazamento entre salas identificado como bloqueio do lançamento. Evidência por leitura, com implementação ainda inexistente. |
| **V2.1-01 · Documentação e planejamento — registrada** | 00 | PRD, TDD e plano registram regras aprovadas, cotas, avisos, recuperação e decisões técnicas pendentes. Conferir escopo documental e Git. | P1 divergência entre produto e implementação futura. Ajustar os documentos antes de expandir escopo. |
| **V2.1-02 · Modelagem e persistência** | 01 | Migrations aditivas. Validar banco limpo e legado, dados e recibos da pública, idempotência SQL e modelo EF em SQLite e SQL Server descartáveis. | P0 perda de dado legado. Interromper o rollout se backfill falhar e recuperar por procedimento aprovado. Manter migrations aditivas e evitar rollback destrutivo. |
| **V2.1-03 · Isolamento das salas** | 02 | Testes com duas salas, IDs de entidade e operações iguais, broadcasts, bloqueios, ambiente, quotas e reconciliação sem interferência. Regressões do fluxo público. | P0 fuga de estado e gravação cruzada. Manter criação desabilitada e corrigir isolamento antes de avançar. |
| **V2.1-04 · Criação, ingresso e convites** | 03 | Fluxos fechados para testes com protocolo 13. Cobrir colisão, reenvio, prova de gerenciamento, capacidades concorrentes, reingresso no mesmo ID e ausência de credencial em dados públicos. | P0 ação de gerenciamento indevida. Rejeitar operação, preservar estado confirmado e bloquear habilitação. Proteger a sala pública e o modo local. |
| **V2.1-05 · Interface das salas** | 04 | Modalidades, link, mensagens e proteção de troca com pendências. Testar navegação, foco, cancelamento e callbacks tardios após troca. | P1 perda de contexto visual. Cancelar trabalho obsoleto e conservar a última cena confirmada acessível no modo individual. |
| **V2.1-06 · Expiração, avisos e limpeza automática** | 03–05, integração com 07 | Relógio controlado para 24 h, duas horas vazias, reinício, avisos 30/15/5/1, expiração e encerramento antecipado. Testar atomicidade, falha na limpeza e replay após exclusão. Aceite completo inclui botão de exportação funcional da 07. | P0 limpeza da pública ou ressurreição. Bloquear implantação se houver falha. Em falha de exclusão física, manter inacessibilidade lógica e repetir limpeza oportunista. |
| **V2.1-07 · Exportação de cenas** | 01 e descritores V2.0, integração com 05–06 | JSON versionado nos três modos e nos avisos. Testar transformação base, todos os descritores suportados, ausência de dados de sessão e aviso sobre modelos particulares. | P1 perda de trabalho por arquivo incompleto. Preservar a cópia confirmada local e oferecer nova tentativa. Manter criação pública bloqueada. |
| **V2.1-08 · Importação e recuperação** | 04, 07 | Ida e volta de cenas. Testar arquivo inválido, catálogos, orçamentos, falhas de recursos e criação transacional a partir de JSON. | P1 aplicação parcial. Validar integralmente, preservar cena anterior e descartar recursos preparados em caso de falha. |
| **V2.1-09 · Segurança, capacidade e armazenamento** | 03, 04, 06–08 | Testes de autorização, cotas globais e por sala, vaga pública, expiração de contadores, reenvios legados e carga local. Medir memória e escritas conforme TDD. | P1 saturação e crescimento de recibos. Reduzir admissão e limitar novas operações duráveis preservando consulta de recibos e modo individual. |
| **V2.1-10 · Testes integrados e regressões** | 02–09 | Builds e suítes completas, múltiplas sessões SignalR, reinício, troca e expiração com pendências. Repetir E-01, B-01, C-01/C-02/C-03, E-02 e E-04, além de gráficos, importação e sala pública. | P0 regressão crítica de isolamento ou perda de cena. Manter criação pública fechada até passar os critérios. |
| **V2.1-11 · Documentação e publicação** | 10 e aprovação de publicação | Documentar uso, credenciais e expiração. Confirmar migrations, SHA comum, prontidão, protocolo e procedimento de recuperação em ambiente descartável antes da publicação. | P1 frontend/backend incompatíveis. Bloquear frontend até backend pronto, orientar recarga e usar somente revisões compatíveis com o schema e os dados existentes. |

## Controle de lançamento

- [x] V2.1-00 aprovada.
- [x] Regras e arquitetura da V2.1-01 registradas nos três documentos.
- [ ] Preservação da sala pública, isolamento de dados e autorizações verificados nos dois provedores.
- [ ] Expiração, encerramento antecipado, avisos com exportação e retorno ao modo individual validados.
- [ ] Importação, limites, regressões, recuperação após reinício e publicação coordenada ensaiados.
- [ ] Habilitação pública de salas temporárias aprovada após as verificações acima.

Os fluxos de criação podem ser exercitados em ambiente controlado antes do lançamento. A opção pública permanece bloqueada até validar isolamento, expiração e exportação juntos. Se uma regressão surgir após habilitação, suspender novas salas temporárias. Preservar a saída e exportação das sessões existentes enquanto for seguro mantê-las, além do acesso individual. A sala pública requer caminho de recuperação próprio.

## Decisões técnicas pendentes

Validar os valores candidatos de frequência, importação, lotes e reserva de vagas. Definir mecanismo de ativação e recuperação após falha de adoção. Confirmar armazenamento de verificador, política de reenvio de criação e compatibilidade durante a transição de protocolo. Medir memória e carga SQL por sala antes de propor capacidade publicada. Evidências de SQLite, SQL Server local e SwiftShader devem permanecer identificadas como locais.
