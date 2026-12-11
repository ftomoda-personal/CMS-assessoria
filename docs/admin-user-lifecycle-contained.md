# Ciclo de vida administrativo — RN-12 a RN-15

09/12/2026. **ADMIN_USER_LIFECYCLE = PARTIAL**.

RN-12 (exclusão lógica), RN-13 (reutilização condicionada de email), RN-14 (reativação administrativa) e RN-15 (cancelamento definitivo) expressamente aprovadas pelo proprietário. Implementadas em fonte a exclusão lógica e o cancelamento, com persistência terminal, proteção dos escritores existentes e projeções. RN-13 e a admissão efetiva de RN-14 continuam bloqueadas por incompatibilidades/dependências concretas abaixo; não se presume nova decisão de produto pendente nem se pede novamente aprovação das regras. Não há endpoint, binding ou integração operacional.

O anexo recebido termina no item 8, na palavra “Vinculação”. A intervenção respeitou as autorizações explícitas recebidas e todas as contenções vigentes, sem inferir autorização operacional de conteúdo não fornecido.

## Baseline e arquitetura

Branch staging/current-account, HEAD local e último remoto historicamente confirmado eed29ba76ddf6d94cc5b8ecb4258783c566696a6; índice vazio e 244 arquivos não rastreados anteriores. PUSH_EXECUTION=SUCCESS histórico; confirmação humana de último deployment Vercel em 16/11/2026 recebida, sem consulta remota nesta intervenção. Snapshot antes das alterações: /tmp/cms-user-lifecycle-baseline.json, com hashes dos rastreados e não rastreados, exclusões e conteúdo anterior do roadmap.

Arquivos novos:

- server/cms/adminUserLifecycle.ts — contrato privado estrito, currentAccount reutilizado, confirmação, alvo discriminado/perfil/versão e allowlist de resultado.
- server/cms/postgresAdminUserLifecycle.ts — PostgresConnector/Session existentes, runtime candidato cms_user_lifecycle_runtime, transação nova e reconhecimento de COMMIT/rollback. Nenhuma configuração ou conexão fornecida.
- supabase/migrations/20261209040000_admin_user_lifecycle.sql — migration incremental em fonte: terminais e recibos imutáveis, guardas dos escritores, projeções e coordenador privado.
- tests/admin-user-lifecycle.test.ts — testes sintéticos de fronteira/protocolo e assertions estáticas.
- supabase/tests/admin-user-lifecycle/qualification.sql — qualificação preparada.
- supabase/tests/admin-user-lifecycle/cancel-versus-edit.spec — concorrência preparada.
- Este documento; único arquivo existente alterado é acréscimo no roadmap.

Não modifica migrations históricas, UI, Spectra/Figma, ordenação da listagem ou desativação existente. Reutiliza parseCurrentAccount, editTarget, invitationUuid, registrationEmailKey, identidade PG e protocolo de sessão existentes. Nenhum segundo sistema de autenticação ou identidade.

## Estados terminais e RN-12

O schema anterior limita accounts.status a active/pending_invitation/disabled e mantém intenção original pending_invitation imutável. Em vez de remover constraints ou inventar status aceito por consumidores antigos, um overlay privado user_lifecycle_terminals identifica profile_id, identidade discriminada original, deleted/cancelled, estado anterior, versão, executor, operação, data e pendência externa. Perfil e UUIDs originais, conta, Auth, fotos e históricos permanecem.

Delete exige administrador ativo com membership atual sob locks, confirmação explícita, identidade alvo correspondente ao perfil, versão exata, conta previamente disabled e estado consistente. Própria conta é recusada no serviço e no SQL. Membership do alvo deve estar ausente e pelo menos um par administrador ativo/membership deve permanecer. Dados já terminais não são excluídos novamente nem restaurados. Pendências indeterminadas de foto/convite ou reconciliação bloqueiam delete. A transição incrementa versão e grava ledger/recibo no mesmo COMMIT.

Não há DELETE físico no coordenador, mudança de email, anonimização ou limpeza Storage. Exclusão lógica não atende por si às obrigações de eliminação de dados pessoais; retenção, anonimização e descarte são políticas independentes.

## RN-15: cancelamento

Cancel admite intent:<UUID> ainda não vinculada ou account:<UUID> pending, perfil consistente e versão correspondente. Um intent já vinculado produz conflito de identidade; nunca é retargetado para a conta automaticamente. Não altera intenção original, estado histórico da conta, papel pretendido, email ou tentativas anteriores para simular cancelamento: grava terminalidade definitiva e invalida a versão.

Processamento externo em andamento pode coexistir com terminalidade CMS confirmada: externalReconciliationRequired=true preserva essa pendência. Um terminal CMS não afirma que um envio foi interrompido, que um link Supabase foi invalidado ou que o objeto externo não existe. Recibos/tentativas anteriores são preservados, inclusive estados processing/uncertain. Se a projeção/identidade for inconsistente, recusa sem confirmar o cancelamento.

## Guardas, consumidores e concorrência

Guardas BEFORE INSERT/UPDATE/DELETE nos objetos relevantes recusam writes relacionados a perfil terminal, verificando correlação antiga e nova em UPDATE: accounts, cms_admins, user_profiles, user_registration_intents, account_registration_links, admin_invitation_attempts, account_activation_receipts, profile_photo_attempts e user_edit_photo_attempts. Assim, comandos existentes de vínculo/ativação/convite/edição/foto continuam com suas precondições e não podem reabrir o cadastro. Resultado externo tardio pode falhar ao ser registrado e exigir reconciliação, mas não reativa nem cria membership.

Operações usam a mesma ordem líder de locks cms_admins/accounts SHARE ROW EXCLUSIVE NOWAIT, linha do executor e perfil FOR UPDATE NOWAIT. Escritores coordenados anteriores também começam pelas relações líderes. Conflito é explícito, sem retry. Como a conta terminal permanece disabled/pending, currentAccount e o leitor estudantil continuam recusando sua admissão pelos estados existentes. Os triggers impedem mudança posterior para active e criação de membership terminal por writers ordinários.

CREATE OR REPLACE incremental mantém a projeção individual mas devolve not-found para terminal; a listagem exclui explicitamente terminais antes de busca/contadores/página e ajusta a verificação global de vínculos para não tratar exclusão lógica como corrupção. Histórico não é removido nem convertido em novo status Inativo. Ordem, busca e paginação permanecem iguais. Auditoria/reconciliação usa os registros privados; não foi criado endpoint histórico.

Guardas exigem visibilidade completa das tabelas de perfil/terminal; RLS/FORCE RLS não é removida. Owner/ACL e interações de triggers/cascatas dependem de qualificação. Não há garantia dinâmica de ausência global de deadlocks ou cobertura de manutenção privilegiada que ignore/desabilite o protocolo. Writers históricos não integrados e protocolos de reserva legada continuam sujeitos aos findings anteriores; esta intervenção não os expõe operacionalmente.

## RN-13: impedimento técnico e avaliação contida

user_registration_intents.email_key é gerada, UNIQUE global e a intenção é imutável; accounts é identificada pelo UUID Auth, perfil tem vínculos únicos e Auth existente pode continuar associado ao email. Novo cadastro no mesmo contrato ainda retorna duplicate-email/auth-reconciliation-required, inclusive após terminalidade. Não se renomeiam emails, removem constraints, reutilizam UUIDs automaticamente ou criam identidades fictícias para contornar isso.

assess-email produz somente classificação privada (nonterminal, terminal, auth-unreconciled, inconsistent, unreserved), sempre reuse=blocked e reason=identity-and-cycle-contract-not-qualified. Não é liberação, identificação por email nem prova de ausência de reservas legadas. Mesmo unreserved deve passar pelo contrato existente de cadastro; a avaliação não reserva nem autoriza qualquer novo ciclo. Múltiplas contas com chave equivalente são tratadas como inconsistência, não selecionadas como identidade para vinculação.

SyntheticLifecycleReconciliation é somente um tipo documental/sintético, sem poder de autorização: nenhum comando aceita a evidência para liberar reutilização. UUIDs diferentes por si não provam ownership, desvinculação ou liveness Auth. Ausência/indeterminação de evidência bloqueia.

Preparação técnica necessária para frente futura: definir contrato versionado de ciclos que preserve a chave e identidade histórica, referências e proveniência; demonstrar reconciliação Auth suficiente para o novo ciclo, inclusive destino da identidade antiga, sem herdar perfil/membership/convite/ativação. A unicidade atual e o UUID de accounts impedem implementar isso como uma simples nova chamada de reserva. Não foi criado sistema de ciclos paralelo ou relaxada a identidade para aparentar RN-13 concluída. Não há viabilidade operacional demonstrada.

## RN-14: preparação persistente; admissão bloqueada

reactivate exige a mesma autorização/confirmacão/identidade/versão, conta disabled não terminal, papel válido e ausência de pendências. A projeção existente deve confirmar conta por ID/Auth/email e coerência de membership. Grava recibo admission-blocked/fresh-authentication-not-qualified, mantendo a versão e **sem** mudar status ou membership. Não é uma reativação efetiva nem sucesso de admissão.

Evidência concreta: currentAccount valida subject/issuer/audience/exp/getUser e conta/membership atuais, mas não qualifica auth_time, session_id ou uma prova de nova autenticação distinta de refresh anterior. Mudar disabled para active restauraria acesso a bearers anteriores ainda aceitos por esse contrato. Logout/ALS/revogação geracional anteriores também não equivalem por si a prova qualificada de nova autenticação Auth.

Por isso a transição efetiva fica bloqueada para todas as candidatas, mesmo com recibo sintético fornecido pelo cliente (campo recusado). Preserva papel; não admite convite antigo/reset/sessão isolada nem reativa pending/deleted/cancelled. A composição persistente de autorização/versão/preparação é reutilizável; ativação real depende de contrato de frescor/autenticação e integração Auth qualificados, sem fallback permissivo ou investigação ambiental nesta etapa.

## Fronteira de persistência, resultados e segurança

Input aceita somente ação e campos exatos. Transições exigem targetId discriminado, profileId, expectedVersion e confirmed=true; actor/operação vêm de dependências confiáveis. Email de avaliação é parâmetro normalizado com a regra ASCII existente de chave, sem reassociação ou SQL interpolado. Autorização persistente é reavaliada na operação. Avaliação de email tem rechecagem final do mesmo subject/admin antes da entrega; continua observação pontual, sem revogação instantânea/ALS.

Adapter requer sessão nova idle, identidade dedicada candidata sem super/bypass/memberships, RC READ ONLY na avaliação e READ WRITE na transição/preparação, timeout/search_path locais. Confirma resultado apenas após prova estrita +COMMIT/ReadyForQuery idle. SQL conhecido exige rollback reconhecido para recusa; transporte, ACK ausente ou duplicação de operação permanecem indeterminate com operação permitida. Sem retry, replay de recibo histórico, compensação ou fallback sintético.

Migration revoga funções/tabelas novas para PUBLIC/API/cms* e checa ACLs, sem GRANT, papel, policy ou uso de service_role como runtime. Não concede SELECT amplo Auth, não lê credenciais/metadata Auth e não cria conexão real. Futuro principal mínimo: schema USAGE e EXECUTE somente do coordenador, connector/TLS e owner/RLS/ACL qualificados. Resultado allowlist não expõe perfil completo, email, chaves Storage, tokens ou recibos internos.

## Evidências desta intervenção

- **57 testes novos PASS**, zero falhas/skips.
- Rodada afetada: `node --test tests/admin-user-lifecycle.test.ts tests/admin-user-edit.test.ts tests/admin-user-list-reader.test.ts tests/admin-account-protection.test.ts tests/account-activation-and-admission.test.ts tests/admin-invitation-orchestration.test.ts`: **365 PASS =57 novos +308 relacionados**, zero falhas/skips, exit 0.
- `npm run typecheck`: PASS, exit 0.
- Typecheck estrito: `node_modules/.bin/tsc --ignoreConfig --noEmit --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --strict --skipLibCheck --types node --lib es2023,dom tests/admin-user-lifecycle.test.ts`: PASS, exit 0.
- `npm run lint`: PASS, exit 0, somente os dois avisos históricos no-control-regex. Whitespace do diff e novos arquivos conferido.
- Logs /tmp/cms-lifecycle-*-final.log; comandos/exit codes em /tmp/cms-lifecycle-validation.json. Resultados anteriores não somados como cobertura nova.

Testes sintéticos cobrem autoridade/estado, own account, confirmação, campos hostis/imutáveis, alvo discriminado, recebimento de terminal/cancel com pendência, reação bloqueada, avaliação de email sem release, proof inválido, falhas/timeout/sem retry, COMMIT/rollback/idle e sessão herdada. Mocks e assertions de fonte não demonstram transições SQL ou concorrência reais.

PREPARED / **NOT_EXECUTED**:

- qualification.sql: preservação de identidade/histórico, preparação de reativação sem admissão, exclusão terminal, recusa de replay/restauração/delete físico, diretório/editor, email bloqueado, cancelamento de intenção em processing, resultado tardio, cancelamento vinculado e prova antiga de ativação recusada, própria/última conta administrativa e ACLs. Fixtures sintéticas e rollback; INTO STRICT/EXISTS/IS DISTINCT FROM para obrigatórios.
- cancel-versus-edit.spec: um interleaving RC, cancelamento versus edição sob NOWAIT e escrita tardia recusada com histórico terminal existente. Sem hook de pausa em produção. Cenários de vínculo/ativação/foto são preparados na qualificação sequencial; cobertura concorrente adicional pode ser necessária antes de exposição.

Não foram executados SQL, parser PostgreSQL, migration, specs, Auth ou Storage. Nenhum ambiente foi preparado. Necessários para futura execução: base oficial descartável exclusiva, cadeia selecionada até ciclo de vida, owner/RLS/ACL e ICU qualificados, psql/isolationtester convencionais. Qualificações anteriores, inclusive seis interleavings da edição e 21 integrados, continuam NOT_EXECUTED e inalteradas.

## Classificação, limites e preservação

| Regra | Situação contida |
| --- | --- |
| RN-12 | Exclusão lógica implementada em fonte, sem execução PostgreSQL. |
| RN-13 | Classificação/contrato sintético preparados; novo ciclo bloqueado por identidade, unicidade e reconciliação não qualificadas. |
| RN-14 | Preparação persistente e guardas implementadas; mudança para active/admissão bloqueada por falta de prova de nova autenticação. |
| RN-15 | Cancelamento implementado em fonte, com defesa dos escritores e pendência externa explícita; sem execução PostgreSQL. |

Bloqueadores reais da completude são RN-13/RN-14 acima, não aprovações de produto ausentes. Gates operacionais médios: SQL/triggers/owner/RLS/ACL, concorrência/cascatas/writers históricos, observação temporal/Auth/ALS, disponibilidade/reconciliação externa, retenção/anonimização e desempenho da projeção. Nenhuma compatibilidade operacional ou invalidação de link Auth foi demonstrada. Não iniciar ciclos de remediação ambiental.

Preservados RN-01 a RN-15, ADMIN_USER_EDIT_REMEDIATION PASS e revisão/commits anteriores, findings históricos independentes, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários integrados NOT_EXECUTED, preparação ambiental e L-02F suspensas. Sem estágio, commit, push, remoto, serviços, dependências instaladas, grants, identidades, emails, buckets, Storage ou exclusão física. Proteções de deployment preservadas; o push anterior permanece encerrado.

**Próxima intervenção única recomendada:** revisão técnica dirigida do incremento PARTIAL, especialmente guardas terminais e compatibilidade dos consumidores, mantendo os caminhos dependentes de RN-13/RN-14 bloqueados. Aguardar revisão antes de remediação, versionamento ou nova frente.


## Revisão técnica dirigida — 10/12/2026

`ADMIN_USER_LIFECYCLE_REVIEW = READY_FOR_CONTAINED_COMMIT`.
`ADMIN_USER_LIFECYCLE = PARTIAL` preservada. Nenhum finding CRITICAL/HIGH ou defeito material impeditivo identificado no recorte estático. Não há promoção de RN-13/RN-14 a operacionais nem aprovação dinâmica de PostgreSQL.

Revisados integralmente os sete arquivos novos, acréscimo específico do roadmap e dependências diretas dos escritores/consumidores. Nenhuma fonte, migration, teste ou qualificação foi modificada; nenhuma execução funcional, typecheck, lint, SQL, serviço ou consulta remota. Baseline local confirmado: staging/current-account, HEAD eed29ba76ddf6d94cc5b8ecb4258783c566696a6, índice vazio, 251 não rastreados (244 anteriores +sete do incremento); migrations rastreadas e proteção versionada intactas. Novo snapshot de integridade pré-alterações em /tmp/cms-lifecycle-review-before.json. Os snapshots/logs temporários citados na implementação anterior não estão disponíveis nesta sessão: 57/365 PASS e checks anteriores são evidências históricas reportadas, não reexecução ou releitura de logs comprovada nesta revisão. Os conteúdos do repositório foram inspecionados diretamente, inclusive os não rastreados.

### Resultados dos eixos A–J

| Eixo | Conclusão estática e limite |
| --- | --- |
| A — terminais | PK profile_id e UNIQUE operation_id, FK para perfil, recibos/terminais protegidos contra UPDATE/DELETE/TRUNCATE e referência canônica conferida sob lock. Dados originais permanecem; terminalidade não depende somente do serviço. Escrita direta pelo owner fora do contrato e manutenção que desabilite mecanismos não recebem garantia. |
| B — RN-12 | SQL exige executor ativo/membership atual, confirmação, perfil/alvo/versionamento, conta disabled, ausência de pendência e membership do alvo; própria conta bloqueada no serviço e SQL. Exige administrador elegível remanescente. Ledger+versão+recibo compartilham transação. Replay terminal é recusado, não recibo usado como autoridade. Não há restauração ou exclusão física no comando. |
| C — RN-13 | Todos os resultados mantêm reuse=blocked; não há associação por email nem criação de ciclo/Auth. UNIQUE email_key global, intenção imutável, accounts.user_id ligado a Auth e vínculos únicos sustentam o impedimento atual. Avaliação não é reserva, ownership ou prova de ausência de protocolo legado; precisão de fontes sobrepostas tem ressalva L01. |
| D — RN-14 | Caminho grava somente preparação admission-blocked; estado disabled e papel permanecem, sem membership. Terminais/pending/inconsistentes não são admitidos. currentAccount verifica subject/issuer/audience/exp/getUser e elegibilidade atual, sem contrato qualificado de auth_time/session_id/frescor versus refresh; recibo sintético não é aceito como bypass. Dependência legítima permanece bloqueada. |
| E — RN-15 | Intenção e conta pending são aceitas por identidade/versionamento correspondente. Guards em vínculo/tentativas/conta/membership/ativação impedem reabertura persistente. Cancelamento com tentativa processing/uncertain guarda pendência externa; não interrompe comprovadamente envio ou invalida link Auth. Resultado tardio pode exigir reconciliação, mas não torna o cadastro elegível. |
| F — escritores | Proteção é persistente para os DMLs listados na matriz abaixo; não foi demonstrada cobertura global de todo writer histórico. Protocolos antigos continuam sem binding e sujeitos às restrições de identidade anteriores. Resultado de erro em adapters antigos pode ser uncertain (L02), sem autorização permissiva. |
| G — transações | Coordenadores contidos compartilham locks líderes cms_admins/accounts; ciclo de vida trava executor e perfil, revalida e faz CAS. NOWAIT evita espera cíclica desses upgrades, mas row-only writers, cascatas e manutenção ainda exigem qualificação. RC, COMMIT+idle reconhecido, rollback explícito para recusas conhecidas; timeout/perda de ACK permanece indeterminado, sem retry/compensação. Não há prova de ausência global de deadlock. |
| H — projeções | Normal directory exclui terminais em base antes de canonical/search/count/filter/order/page; vínculos terminais são excluídos da checagem que esperaria sua presença em base. Demais contas/intenções sem perfil e memberships incoerentes continuam impeditivas. Editor recusa terminal canônico; ID antigo de intenção já vinculada pode produzir inconsistent em vez de not-found, mas não página editável. Sem deduplicação por email ou novo status visual. |
| I — segurança | Objetos novos privados, RLS habilitada, ACLs revogadas e pós-condição; SECURITY DEFINER com search_path vazio/objetos qualificados, gate de owner e visibilidade. FORCE RLS não é removida. Sem grants, runtime criado, service_role genérico ou SELECT Auth concedido ao runtime. Instalação/owner efetivos, permissões dos objetos anteriores e cascatas dependem do banco real. |
| J — evidências | Os 57 testes validam input/prova/autorização simulada e protocolo do adapter; respostas persistentes são mocks, não transições reais. SQL cobre cenários sequenciais, spec um único interleaving cancel/edit. Limitações e correção de escopo documental em L03. Permanecem NOT_EXECUTED. |

### Matriz dirigida de escritores e consumidores

| Caminho | Defesa concreta | Alcance/bypass e qualificação |
| --- | --- | --- |
| Cadastro administrativo | UNIQUE email_key imutável; triggers da intenção/perfil | Novo ciclo continua bloqueado; o trigger não é reconciliação de email nem unifica reservas legadas. Não demonstrada unicidade entre todos os protocolos. |
| Reserva/reenvio/record/resolve/expire de convite | Trigger terminal em admin_invitation_attempts, correlação por registration_id; coordenador com locks líderes | INSERT/UPDATE terminal recusados; inspect anterior pode ler histórico. Reserva já confirmada pode preceder cancelamento e o dispatch externo ainda ocorrer; pending externo permanece, sem admissão. |
| Vinculação | Trigger do link e do perfil; mesma coordenação líder | A conta inserida antes de um link recusado participa da mesma transação: não deve persistir após recusa/rollback. Evidência dinâmica ainda necessária. |
| Ativação/admissão | Triggers de accounts/cms_admins/account_activation_receipts, além das precondições anteriores | Mesmo convite ainda válido externamente não pode fazer DML elegível terminal. CurrentAccount/catálogo negam pending/disabled; não consultam ledger diretamente e dependem dessa invariância. |
| Gestão de função/desativação | Trigger accounts/membership e contrato anterior que só aceita transição ativa | Terminal permanece disabled/pending; própria conta/último admin não são flexibilizados. Error mapping antigo tem L02. |
| Edição | Detail terminal recusado e triggers perfil/conta | Preflight histórico não autoriza write posterior. Read de dados históricos por auxiliares privados anteriores não é permissão para editar. |
| Foto inicial e substituição | Triggers de perfil, profile_photo_attempts e user_edit_photo_attempts; CAS | Reserva/put anteriores podem deixar objeto externo pendente; finish tardio não associa/reabre. Guardar estado de reconciliação; não prometer delete físico ou cancelamento do put. |
| Legado student_provisioning | DML que atinja conta/membership/perfil terminal encontra os triggers | Não foi acrescentada guarda de email à tabela opcional de operações legadas, nem auditoria de todo protocolo. Histórico de completed não é prova atual de elegibilidade. Nenhum binding legado liberado. |
| Diretório/editor/currentAccount/catálogo | Supressão explícita nos dois primeiros; status e membership nos demais | Sem status terminal novo na UI; ações/avisos/histórico administrativo exigirão composição futura, sem mudança de apresentação nesta revisão. |

Proteção não é afirmada para SQL privilegiado que insira ledger malformado, desabilite triggers, altere constraints ou mude owner/policies fora dos gates. Guardas por linha não são uma política geral para todos os TRUNCATE possíveis; proteções de FK/histórico anteriores e contenção de privilégios continuam necessárias. Não foram alteradas configurações para testar hipóteses.

### Findings novos, não impeditivos

**L01 — LOW: classificação de email não reconcilia todas as fontes sobrepostas.** Evidência: migration 20261209040000_admin_user_lifecycle.sql:271–279. Havendo uma intenção com a chave, o resultado dessa intenção permanece salvo; a conta Auth/CMS só é classificada quando classification é NULL (salvo contagem de mais de uma conta). Em um estado sobreposto de intenção terminal e uma conta vigente diferente com a mesma chave, pode ser retornado terminal sem assinalar a divergência. Isso não afirma que tal colisão existe na base; demonstra a lacuna de comparação em fonte, relevante aos protocolos históricos. Invariante: classificação não deve ser confundida com prova integral de identidade/ausência de cadastro vigente. Consequência: diagnóstico incompleto; reuse continua blocked, sem bypass de RN-13. **Não bloqueia commit contido**; impedir uso operacional da classificação como prova de reconciliação. Tratamento proporcional futuro: verificar coerência entre fontes e testar a colisão antes de qualquer utilização autorizativa; nenhuma alternativa de novo ciclo foi implementada/proposta nesta revisão.

**L02 — LOW: novas recusas terminais podem virar uncertain em adapters anteriores.** Evidência: migration:57/65 emite 22024; postgresAdminInvitationPersistence.ts:39 e postgresUserProfilePersistence.ts:40 não incluem esse código na lista de recusas com rollback reconhecido. Consequência: reserva/resultado tardio pode exigir reconciliação mesmo quando o servidor recusou o DML; isso é conservador e não libera estado, envio novo ou membership. Invariante: distinguir recusa conhecida de efeito não confirmado sem apagar efeito externo anterior. **Não bloqueia commit contido**; ajustar/testar o tratamento dos fluxos afetados antes de seu binding operacional, preservando a indeterminação real quando houver put/envio anterior. Não se sugere converter cegamente todos os casos em falha sem efeito externo.

**L03 — LOW: escopo fotográfico preparado foi superestimado no texto anterior.** Evidência: este documento:89 mencionava vínculo/ativação/foto na qualificação sequencial; qualification.sql:1–54 não contém reserva/finish fotográfico, e cancel-versus-edit.spec:21 cobre somente um interleaving. A descrição anterior de foto preparada deve ser lida com esta correção: vínculo/ativação estão no SQL, processamento fotográfico não. Mocks não substituem essa cobertura. **Não bloqueia commit contido**; bloqueia alegação de qualificação real do caminho. Tratamento proporcional antes de exposição: qualificar os riscos selecionados, sobretudo cancel versus finish de foto e cancel versus vínculo/ativação/reserva de convite, sem exigir campanha indiscriminada. Fonte dos testes/spec não foi alterada.

Nenhum CRITICAL/HIGH identificado. L01/L02/L03 não concedem privilégios nem alteram os bloqueios RN-13/RN-14. Dependências conhecidas de modelo/Auth não são tratadas como defeitos impeditivos da fonte contida.

### Qualidade das qualificações e limites restantes

qualification.sql usa INTO STRICT, EXISTS e IS DISTINCT FROM nos checks principais; guards contra estado ativo/terminal e efeitos físicos são assertivos. Porém não cobre todos os negativos: alvo ativo diferente do executor, versão obsoleta no novo coordenador, reenvio após terminal, todos os papéis de ACL, revogação concorrente, corridas foto/vínculo e foto/terminal. before_profile é capturado sem posterior comparação integral. Isso limita a prova histórica, não demonstra por si perda de dados. Na spec, a presença do ledger/perfil é verificada após o conflito; o retorno de t_cancel é consumido sem validar todos os campos, e um interleaving não prova as demais corridas. Assertions da qualificação anterior do leitor não foram tocadas.

Autoridade e todos os DMLs exclusivamente PostgreSQL são examináveis em fonte; instalação efetiva dos triggers, snapshot de guardas em writers fora do RC coordenado, cascatas/ordens históricas, RLS/ACL, timeout/ReadyForQuery e desempenho seguem sem execução real. Janelas de Auth entre verificação e entrega persistem; não há revogação instantânea, prova de nova autenticação ou exactly-once. Recibos e ledger podem apoiar reconciliação futura, mas recuperação operacional, invalidade de link Auth e inspeção real de objetos não foram demonstradas.

RN-13 por domínio: **modelo/unicidade** (email_key global, intenção imutável e vínculos únicos); **Auth** (UUID/ownership/estado atual ainda retidos); **proveniência** (evidência sintética não qualificada e nova cadeia de convite/ativação ainda obrigatória); **concorrência** (assessment não reserva, não demonstra coordenação bidirecional com legado e não autoriza dois cadastros concorrentes). Não foi apresentada implementação alternativa.

RN-14 continua sem evidência qualificada de instante/origem de nova autenticação, sessão nova versus refresh, invalidação geracional das sessões anteriores e vínculo dessa prova à conta/versão atual. O recibo admission-blocked não satisfaz esses requisitos e não os contorna. Nenhuma investigação Auth ou mecanismo de sessão foi implementado.

### Conclusão e preservação

RN-12/RN-15 coerentes em fonte no escopo examinado; RN-13/RN-14 corretamente bloqueadas nas dependências reconhecidas. READY_FOR_CONTAINED_COMMIT significa somente ausência de defeito impeditivo identificado nesse recorte; manter ADMIN_USER_LIFECYCLE=PARTIAL, ACCESS_LOCAL_QUALIFICATION=BLOCKED, 21 integrados e todas as qualificações SQL/concorrentes NOT_EXECUTED, preparação ambiental e L-02F suspensas, RN-01 a RN-15 e findings históricos independentes.

Alteradas somente as seções de revisão deste documento e do roadmap. Fontes, migrations (inclusive históricas), testes, qualificações e 244 não rastreados anteriores preservados pelo snapshot desta revisão; índice vazio, branch/HEAD e proteção de deployment intactos. Nenhum teste, typecheck, lint, SQL, serviço, remoto, staging, commit ou push.

**Próxima intervenção única recomendada:** commit local seletivo do incremento PARTIAL, mediante revisão e autorização expressa, mantendo L01/L02/L03 e gates operacionais registrados; não iniciar RN-13/RN-14 operacionais ou outra frente automaticamente.


## Compatibilidade com Incremento 03 — 11/12/2026

O histórico acima registra o escopo daquela intervenção. [I-03 contido](account-activation-admission-and-reactivation-contained.md) acrescenta composição de ativação/consumo/recibo, membership retido, generation/época e admissão por sessão, além de reativação pendente de autenticação nova. Funções históricas UID-only incompatíveis recusam uso após a nova migration; não são fallback operacional. Verificação I-02 previamente persistida não é promovida implicitamente a prova I-03. Nenhum SQL/serviço/Auth real executado; qualificação dinâmica e fechamento de canais pendentes. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE PARTIAL, L03/I01-Q01 e demais findings preservados. Sem alteração das migrations históricas ou remediação independente.
