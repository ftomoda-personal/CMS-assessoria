# Incremento 04 — fechamento dos canais e qualificação contida

11/12/2026. `ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION = IMPLEMENTED_CONTAINED`.
`ACCOUNT_ARCHITECTURE_SOURCE_CLOSURE = COMPLETE`, no catálogo conhecido em fonte, **sujeito à revisão técnica posterior**. Canais incompatíveis são efetivamente contidos na migration preparada, não funcionalidades operacionais entregues. Nenhuma migration foi aplicada; não se afirma contenção já instalada em qualquer ambiente.

`PRESENTATION_COMPLEMENT_READINESS = CONDITIONAL`.
`OPERATIONAL_INTEGRATION_READINESS = BLOCKED`.
`HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE`.

## Baseline e prontidão estrutural

CMS-assessoria; branch staging/current-account; HEAD ddc832cc2707054c4b1d1823c0a8190a99dbbb94; árvore 2175d4db2dec5354b42a8ce5490e5782207e3715; índice vazio; 244 não rastreados. Comparação integral com after.json persistente do push I-02/I-03: nomes/hashes dos 244, arquivos rastreados, exclusões e working tree iguais. Manifesto I-04 próprio criado antes de editar, fora do repositório/iCloud. Nenhum manifesto temporário antigo foi procurado ou reconstruído. A verificação manual do Vercel foi informada pelo proprietário; não houve consulta nesta intervenção.

Dependências finais I-03 recuperadas: fechar canais UID-only, qualificar owners/RLS/ACL, fechar fronteiras transacionais, contratos Auth/Storage e completar L03/I01-Q01. DA-01..04 fornecem contrato suficiente para preservar I-03 e conter os demais sem nova decisão de produto. Não se reabriu auditoria global ou viabilidade Auth. Não se implementou binding operacional disfarçado de fechamento de fonte.

## Fechamento dos consumidores

`CONSUMER_CHANNEL_CLOSURE = IMPLEMENTED_WITH_EXPLICIT_BLOCKS`.

| Consumidor/canal | Contrato e estado em fonte | Fronteira / evidência | Dependências e bloqueios |
|---|---|---|---|
| CurrentAccount | Compatível sem reescrita; SID validado + ciclo/generation/época | Snapshot privado I-03 e liveness/Auth do mesmo bearer; testes anteriores preservados | Binding/qualificação real pendentes; reader UID-only continua recusado |
| /api/cms, handler e preview | Compatíveis com contenção; único comando de leitura current-account | Não foram criadas rotas novas; projeção antiga não oferece admissão | Sem expansão do preview ou configuração; runtime antigo não torna o canal disponível |
| Guards de parceiros/ofertas | Adaptado: guarda antiga nunca retorna allowed nem capability de ator para write posterior | Validações negativas preservadas; mesmo administrador admitido recebe unavailable para encaminhamento legado | Necessita writer transacional session-aware e qualificação antes de integração |
| Cadastro administrativo | Exclusivamente sintético / owner-only | Funções privadas sem grants de runtime; cadastro continua administrativo | Não há endpoint nem autorregistro; futura adaptação por sessão antes de binding |
| Convites/reconciliação | Exclusivamente sintético / owner-only | I-02 conserva proveniência, escopo, indeterminação e RN-05 | Gateway/entrega e nova autoridade operacional não foram criados |
| Vinculação/ativação/admissão novas | Compatíveis I-03, sem reescrita | Administrador admitido para bind; autorização integral; captura/grant/prova/consumo/COMMIT na finalização | Provas e connectors sintéticos, sem runtime habilitado; RN-13/RN-14 não promovidas |
| Função/desativação/reativação/logout novos | Compatíveis I-03 | Revalidação transacional de ciclo/SID/época/generation/autoridade, própria conta/último administrador | Qualificação efetiva de concorrência e provedor pendente |
| Proteções administrativas antigas | Bloqueadas para runtime | Revogação de EXECUTE/schema/tabela/coluna; helpers UID-only I-03 recusam | Contratos históricos retidos para owner/qualificação, não substituem sessão atual |
| Perfil/foto e edição fotográfica | Exclusivamente sintéticos / owner-only | Sem Storage adapter operacional; I-04 fecha privilégios; L03 preparado nos contratos históricos aplicáveis | Finalização/efeito externo/ponteiro anterior preservados; sem exposição funcional nova |
| Leitor e edição administrativos | Bloqueados conservadoramente | Helpers de target/diretório/consistência incompatíveis continuam recusando; runtime sem ACL | Projeção por ciclo e writers precisam de binding qualificado; não se escolhe conta histórica por Auth UUID |
| Lifecycle | Owner-only histórico; novos comandos I-03 cobrem somente seu escopo próprio | Cancel/delete terminais mantidos e protegidos; sem grants de execução | Não se anuncia lifecycle completo; ADMIN_USER_LIFECYCLE PARTIAL |
| Catálogo estudantil | Compatível sem reescrita | SELECT único revalida sujeito/ciclo/SID/generation/época e disponibilidade/publicação | Todos os alunos admitidos veem todas as ofertas elegíveis; nenhuma segmentação; binding pendente |
| REST/tabelas públicas CMS | Bloqueados conservadoramente | Revogação de privilégios de tabela E coluna e policy restrictive false em accounts/cms_admins/partners/offers | Migration somente preparada; precisa qualificação efetiva do catálogo/roles |
| RPCs públicos CMS | Bloqueados conservadoramente | EXECUTE revogado em create/update account, oferta/disponibilidade e verificação de logo, incluindo overloads do catálogo | Nenhum RPC alternativo criado ou grant positivo |
| Storage partner-logos | Mutações bloqueadas, inclusive mudança de bucket antigo/novo e metadados do bucket | Triggers para objects e buckets não dependem de RLS, contendo o backend BYPASSRLS comum | Objetos/referências/public delivery originais preservados; leitura pública de logos não é dado cadastral privado nem canal de admissão |
| Revogação ALS | Compatível como veto, owner-only | Generation/tombstones não viram admissão; nenhuma segunda autoridade criada | Principals privados também sem acesso direto na nova migration; integração futura específica |
| Provisionamento histórico | Bloqueado para runtime / owner-only sintético | Todos os objetos cms_private privados; helpers antigos não concedem admissão | Scripts históricos não foram executados; não reaplicá-los para contornar I-04 |

`authorizationChannels.ts` documenta os estados e retorna somente negações; **não é um emissor de credenciais**. A alteração efetiva do guard está em administrativeOperationAuthority.ts. A contenção persistente está na migration, não na matriz textual. Funções owner-only continuam confiáveis para composição interna e qualificação sintética; isso não certifica todo coordenador histórico como session-aware.

## Prevenção de bypass em fonte

`SOURCE_BYPASS_PREVENTION = IMPLEMENTED_CONTAINED`.

Identificado e fechado o encaminhamento que transformava CurrentAccount inicial em allowed/actorUserId para posterior REST/RPC com checks de membership antigo. A guarda agora preserva unauthenticated/forbidden/unavailable e bloqueia esse encaminhamento mesmo no contraste de administrador ativo/admitido. Seu tipo não oferece resultado allowed. Não se simula revalidação transacional por uma segunda checagem inicial.

A migration nova cobre os objetos conhecidos do repositório: todos os objetos e funções cms_private, quatro tabelas públicas CMS e RPCs públicos pertinentes. Remove grants de PUBLIC e de todos os grantees não owners, inclusive grants por coluna, sequências e schema privado. Role reachability que alcance owner/superuser/CREATE recusa a preparação. Owners, RLS, FORCE RLS, dados e guardas existentes não são enfraquecidos. Uma policy restrictive false impede que uma policy permissiva anterior autorize REST por Auth UUID/membership ou que simples grant futuro de tabela reabra esse canal para papel sujeito a RLS.

Storage BYPASSRLS não é contido apenas por policies: triggers específicos negam INSERT/UPDATE/DELETE de objetos com bucket antigo ou novo partner-logos e do próprio bucket protegido. Não apagam nem movem dados, não alteram public delivery, limites ou referências, não limpam objetos órfãos. Buckets de perfil ainda não configurados não são ficticiamente qualificados; não existe binding Storage cadastral operacional nesta fonte.

Não há fallback de service_role. Owner/superuser real é fronteira administrativa confiável e pode alterar DDL; isso não é um principal de aplicação admitido. Configuração externa, novas funções fora do catálogo conhecido, roles e permissões reais exigem revisão/qualificação antes de qualquer binding. A migration recusa owners/visibilidade incompatíveis em vez de conceder permissões para fazê-la passar.

## Segurança persistente

`PERSISTENT_CHANNEL_SECURITY = PREPARED_NOT_EXECUTED`.

Migration incremental 20261211000000_account_authorization_channel_closure.sql; nenhuma migration histórica modificada. Transação única, locks líderes convencionais, gate comum I-03 e acesso TRIGGER a Storage previamente qualificado; revogações e policies são atômicas se futuramente executadas. Nenhum novo grant, papel, configuração, endpoint, senha, identidade Auth, admissão ou backfill. Em catálogo incompatível deve falhar integralmente; não há provisão automática.

Como consequência deliberada, mesmo adapters privados I-03/catálogo não recebem acesso de runtime nesta intervenção. Seus contratos em fonte são preservados e testáveis sinteticamente, mas qualquer principal real deve receber posteriormente um canal mínimo explicitamente qualificado e transacional; não restaurar permissões globais dos scripts antigos. Esse é bloqueio de integração, não entrega operacional.

Negócio de parceiros/ofertas permanece nas funções/triggers históricas: disponibilidade, associação, publicação, agendamento, cascatas e histórico não foram reescritos. Bloquear transporte legado não altera estados ou agendas existentes. Supressão de terminais antes de filtros/contagem/paginação permanece nos contratos de leitores; caminhos sem projeção de ciclo suficiente ficam indisponíveis em vez de usar email/deduplicação/fallback.

## L03 — fotografia

`L03 = REMEDIATED_IN_PREPARED_QUALIFICATION`. Nenhum defeito novo de produção foi confirmado que exigisse alterar foto, Storage ou lifecycle. A lacuna era a ausência da cobertura SQL/concorrente alegada no relatório antigo.

photo-fixtures.sql fornece somente fixtures/helpers owner-only sintéticos. A cadeia correta é **lifecycle → fixtures → I-01 → casos/specs**: I-01 contém o gate terminal precoce e a classificação L02 efetiva; I-02/I-03 não são fingidos como qualificados por este harness histórico. Os novos testes de catálogo I-04 cobrem separadamente a contenção atual dos canais privados. Não se executou nenhuma dessas cadeias.

photo-terminal.sql prepara reserva/finalização positiva, ponteiro anterior durante substituição, versão alterada, executor revogado e objeto armazenado sintético sem associação. Cancelamento pode terminalizar pending com efeito externo a reconciliar; reserve/finish tardios são recusados e snapshot de perfil/attempts/terminal deve permanecer igual. **Exclusão não pode ultrapassar foto pendente/indeterminada**: o contrato existente exige 55001. Os casos verificam essa recusa, finalizam legitimamente e somente então excluem, preservando ponteiro/histórico e negando resultado tardio.

Quatro specs independentes preparam reserve/cancel, finish/cancel, finish/delete e edit-finish/delete, com NOWAIT, recusas específicas e verificação de identidade/cardinalidade. Não existem locks de banco sobre chamada Storage. Reserva e finalização em specs são transações/steps distintos, e Stored é apenas ACK sintético. O objeto não associado/resultado indeterminado permanece a reconciliar; não se introduziu retry, exclusão física, compensação destrutiva ou recriação de perfil terminal.

## I01-Q01 — backfill

`I01-Q01 = REMEDIATED_IN_PREPARED_QUALIFICATION`.

O backfill.sql I-01 foi estendido **sem alterar a migration**. Agora inclui vínculo histórico real emitido pelo coordenador, recibo de ativação e fotografia confirmada, além de terminais/não terminais. Snapshots incluem perfis, contas, intenções, vínculos, memberships, terminais, recibos, fotos e tentativas, comparando conteúdo/cardinalidade e identidades. Não trata email como vínculo, não introduz admissão nem autenticação durante backfill. Recibos/provas sintéticos são criados antes da migration para testar preservação, não inventados por ela.

negative-backfill.py é um harness de qualificação preparado, não instrumento de diagnóstico executado. Cada caso usa banco local descartável próprio, cadeia pré-I-01 e fixtures owner-only; exige PGHOST local, nome cms_i04_*, ACK explícito, sem PG service/hostaddr. O operador futuro precisa confirmar identidade/isolamento do servidor; localhost sozinho não prova ausência de túnel. O harness não cria DB/serviço/role/grant e não modifica migrations.

Casos preparados: conta órfã (23514 e mensagem exata); duas posses vigentes no schema anterior, por fontes distintas permitidas antes de I-01 (23505/index exato); histórico legado não vazio, criado pela função real reserve_student_provisioning já previamente qualificada (P0001/mensagem exata). Não se cria tabela impostora nem se remove constraint para fabricar cenário. Falha de fixture/precondição nunca é tratada como erro esperado da migration.

O processo psql ON_ERROR_STOP executaria o arquivo histórico exato e fecharia a conexão ao erro, revertendo sua transação. O harness exige SQLSTATE/origem corretos e compara snapshots integrais de catálogo/constraints/funções e dados históricos antes/depois, inclusive legado quando presente. Constraint original deve continuar e registration_cycles deve continuar ausente. Não houve execução de processo psql, backfill ou PostgreSQL; somente AST Python do código do harness foi validada, sem importá-lo ou executá-lo.

## Qualificações consolidadas

`PREPARED_QUALIFICATIONS = COMPLEMENTED_NOT_EXECUTED`.

- I-01: positivo de backfill ampliado e três negativos preparados no novo harness. Posse concorrente de email, terminal/reserva e link/cancel existentes preservados.
- I-02: proveniência, reconciliação, supersessão, revogação e gate negativo de consumo preservados no escopo original. Sem nova interpretação de efeito externo como elegibilidade.
- I-03: **dois SQL e seis specs intactos/NOT_EXECUTED**; mantém composição positiva, autorização integral, falha I3F01, A/B/S1/S2, revogação do executor e consumo único.
- I-04: qualification.sql inspeciona ACLs efetivas de schema/tabela/coluna/função, quatro policies restrictive e triggers Storage objects/buckets; L03 acrescenta um SQL de casos, fixtures/helpers e quatro specs. Não se concedem privilégios de teste para alegar principal runtime qualificado.

Novos cenários somente para as lacunas selecionadas, sem duplicar as campanhas anteriores. Todas as qualificações persistentes continuam NOT_EXECUTED. Nenhuma evidência sintética demonstra atomicidade/rollback/concorrência real PostgreSQL ou atomicidade distribuída.

## Validação executada

**422 PASS =38 novos +384 relacionados**, zero FAIL/SKIP. Recorte: novos negativos de bypass/contrastes de autenticação, suíte CurrentAccount diretamente modificada, I-03 e fotografia/edição/lifecycle relacionados à composição/terminalidade e remediações anteriores. Não repetidos automaticamente os 699/327 anteriores. Contrastes positivos legitimamente autorizados permanecem no I-03, inclusive ativação/admissão/reativação, enquanto o forwarding legado tem bloqueio intencional.

```sh
node --test tests/channel-closure.test.ts tests/cms-current-account.test.ts tests/cycle-access.test.ts tests/user-profile-persistence.test.ts tests/admin-user-edit.test.ts tests/admin-user-lifecycle.test.ts
npm run typecheck
./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --types node --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --skipLibCheck --noUnusedLocals --noUnusedParameters tests/channel-closure.test.ts tests/cms-current-account.test.ts
npm run lint
git diff --check
```

Comandos finais exit 0; lint somente dois avisos históricos no-control-regex em studentProvisioning.ts:120 e postgresStudentProvisioning.ts:19. Verificação de trailing whitespace/EOF e conflitos inclui arquivos novos. AST de negative-backfill.py: exit 0, sem execução do harness. Primeira rodada de duas suítes: 79 PASS/0 FAIL/SKIP; não somada à final. Nenhuma reprodução de defeito preexistente em PostgreSQL alegada. Houve erro intermediário do comando estrito sem seleção explícita de tipos Node; corrigido com --types node usando dependência já instalada, sem alteração de dependências ou instalação. General/estrito finais passaram. Nenhuma falha final.

Logs temporários /tmp/cms-i04-{first-tests,final-tests,typecheck,strict,lint}.log não são qualificação de banco nem retenção permanente. Evidências persistentes contêm somente metadados/hashes, inventários, comandos e resultados; não copiam conteúdos de arquivos ou credenciais.

## Preservação das remediações anteriores

L01/L02/I02-M1/I02-M2/I03-M1/I03-L1 permanecem remediados em fonte; I03-L2 no artefato preparado; dinâmica pendente. Seus fontes/migrations e qualificações I-02/I-03 não foram alterados. I-03 e os testes de perfil/L02 foram incluídos como regressões relacionadas. Autorização integral por registro, conflito versus terminal, COMMIT indeterminado, reconciliação sem renovar desafio, conhecimento cumulativo/partial-effect/evidenceConflict, RN-05 e ausência de resend/retry/compensação preservados. Guards negativos novos não transformam recusa em ausência de efeito externo conhecido.

## Consolidação e pendências antes do release

`ARCHITECTURAL_CONSOLIDATION = COMPLETE_IN_SOURCE_WITH_BLOCKED_CHANNELS`, sujeito à revisão. Não se confirmou defeito material impeditivo no recorte; não se certificou catálogo/deployment externo. COMPLETE em fonte significa contratos coerentes e caminhos incompatíveis contidos, não funcionalidades operacionais completas. Owners confiáveis e código sintético não são um canal concedido ao usuário.

| Etapa | Prontidão / requisito remanescente |
|---|---|
| A — fechamento arquitetural em fonte | Concluído no recorte conhecido, sujeito à revisão técnica; inventário e negações explícitas |
| B — complementação da apresentação | CONDITIONAL: projetar estados indisponíveis/pendentes conforme contratos aprovados; não simular sucesso dos canais bloqueados; nenhuma UI alterada |
| C — integração operacional | BLOCKED: contrato/principal mínimo por canal, migração/ACLs/owners qualificados, substituição dos writers/projeções incompatíveis e autorização própria; nenhum grant/binding instalado |
| D — PostgreSQL/Auth/Storage dinâmicos | NOT_EXECUTED: provar triggers/ACL/RLS/FORCE RLS/owner, locks/CAS/COMMIT perdido, provedor/SID/grant/refresh/reset/MFA, links e fotos/efeitos tardios |
| E — integrada obrigatória | ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 cenários NOT_EXECUTED; preparação ambiental suspensa |
| F — qualificação final/release | BLOCKED até D/E e revisão/autorização explícitas; MVP não pronto para produção |

Contas existentes sem admissão não recebem backfill de sessão: necessitam nova autenticação qualificada por futuro binding, sem inventar evidência histórica. Não se impôs novo login obrigatório após convite ou regra de UX. Política operacional de TTL continua decisão pendente, distinta dos limites técnicos de contrato.

RN-01..15 e DA-01..04 intactas. RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; ADMIN_USER_LIFECYCLE PARTIAL. Preparação ambiental, F07 e L-02F não retomados. A execução das etapas B–F não foi iniciada. Nenhum remoto, credencial, Auth/Storage real, convite, SQL, serviço, instalação, grant/binding operacional, staging/commit/push ou deployment.

## Inventário candidato e integridade

O inventário abaixo é candidato a revisão, sem autorização de staging/commit. Roadmap contém hunks anteriores R2/exclusões, a preservar; selecionar futuramente somente os apêndices I-04. Documento local de validação é excluído e permanece intacto. Os dois documentos históricos de findings não foram editados: suas seções datadas permanecem histórico, e a atualização de classificação é consolidada aqui/roadmap/arquitetura.

Novos (12):

- `docs/account-authorization-channel-closure-and-qualification-contained.md`
- `server/cms/authorizationChannels.ts`
- `supabase/migrations/20261211000000_account_authorization_channel_closure.sql`
- `supabase/tests/channel-closure/negative-backfill.py`
- `supabase/tests/channel-closure/photo-edit-finish-delete.spec`
- `supabase/tests/channel-closure/photo-finish-cancel.spec`
- `supabase/tests/channel-closure/photo-finish-delete.spec`
- `supabase/tests/channel-closure/photo-fixtures.sql`
- `supabase/tests/channel-closure/photo-reserve-cancel.spec`
- `supabase/tests/channel-closure/photo-terminal.sql`
- `supabase/tests/channel-closure/qualification.sql`
- `tests/channel-closure.test.ts`

Modificados (5):

- `docs/auth-contract-feasibility-and-architecture.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`
- `server/cms/administrativeOperationAuthority.ts`
- `supabase/tests/registration-cycle-email-ownership/backfill.sql`
- `tests/cms-current-account.test.ts`

Total: **17 caminhos (12 novos/5 modificados)**. Inclui uma migration incremental nova, sem alterações das históricas. Nenhum dos 244 arquivos anteriores foi modificado.

Evidências persistentes: `/Users/fabianotomoda/.local/share/cms-integrity-evidence/2026-12-11-i04-46b3c695-3799-4f72-91db-555f72b891f3/`, com before.json/after.json/validation.json. Verificação final compara os 244 por nome/hash e as exclusões; HEAD/árvore/branch/índice vazio preservados. Documentos anteriores permanecem prefixos exatos e vercel.json igual ao HEAD, deployment da branch false. HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE, sem retroatividade anterior à baseline persistente aceita.

Próxima intervenção única recomendada: **revisão técnica dirigida do Incremento 04**, incluindo a migration de contenção e os harnesses preparados. Não iniciar apresentação, integração, ambiente, qualificação dinâmica ou release sem autorização expressa.


## Revisão técnica dirigida do Incremento 04 — 11/12/2026

`ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION_REVIEW = REMEDIATION_REQUIRED`.
`ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION = PARTIAL`.
`ACCOUNT_ARCHITECTURE_SOURCE_CLOSURE = PARTIAL`.
`PRESENTATION_COMPLEMENT_READINESS = CONDITIONAL`.
`OPERATIONAL_INTEGRATION_READINESS = BLOCKED`.

Classificações desta revisão substituem IMPLEMENTED_CONTAINED/COMPLETE do fechamento inicial acima, preservado como histórico. Dois MEDIUM requerem correção dirigida: alcance de TRUNCATE no catálogo Storage aceito pela migration e incompatibilidade de expectativas L03 com a cadeia histórica escolhida. Um LOW complementa a cobertura L03. Não se demonstrou inviabilidade das DA aprovadas, bypass HTTP instalado ou falha dinâmica de atomicidade; não se usou a ausência de execução PostgreSQL como defeito de fonte.

### Recorte, baseline e evidências anteriores

Relatório integral I-04, 17 candidatos e contratos históricos diretamente afetados examinados estaticamente. Branch staging/current-account; HEAD ddc832cc2707054c4b1d1823c0a8190a99dbbb94; árvore 2175d4db2dec5354b42a8ce5490e5782207e3715; índice vazio. Baseline persistente I-04 after.json/validation.json corresponde integralmente ao estado inicial desta revisão. Total 256 não rastreados =244 anteriores +12 I-04; inventário 17 =12 novos/5 modificados. R2, documento local de validação e exclusões presentes. Migrations históricas e vercel.json sem diff no HEAD; deployment da branch false. Não se consultou remoto ou Vercel.

Snapshot próprio desta revisão em `/Users/fabianotomoda/.local/share/cms-integrity-evidence/2026-12-11-i04-review-86e660be-a99a-442d-874b-8c93bb87b281/`: before.json e after.json, mais review.json com metadados do resultado. Evidências somente de hashes/metadados, sem cópia de fontes/credenciais. HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE preservado; não houve busca de temporários antigos.

### Eixo A — Fechamento dos canais

A matriz de consumidores é consistente para CurrentAccount/catálogo e comandos I-03 preservados, guards legados bloqueados e funções privadas owner-only. authorizationChannels.ts é inventário de negações, não mecanismo suficiente de segurança por si; o bloqueio efetivo do forwarding aparece na implementação da guarda e a contenção DB na migration. /api/cms mantém o único comando current-account, sem endpoints novos; os componentes administrativos sintéticos não foram conectados às rotas operacionais.

Não se identificou fallback novo por email, UUID, JWT ou membership nos caminhos novos examinados. Os contratos privados históricos continuam capazes de operar como owner para testes/composição confiável, sem exigir todos eles SID/época: isso é contenção de principal, não adaptação integral desses serviços. A revogação futura não pode ser desfeita por aplicação indiscriminada dos scripts antigos.

Ressalva material: o subconjunto Storage não trata TRUNCATE de um papel não-owner que já tenha essa permissão e passe pelo gate atual (I04-M1). Portanto, o alcance da afirmação COMPLETE precisa ser reduzido a PARTIAL até tratar o catálogo aceito. Nada nesta revisão confirma acesso real por esse caminho em um ambiente; todas as migrations novas continuam não aplicadas.

### Eixo B — Parceiros e ofertas

administrativeOperationAuthority.ts não retorna allowed/actorUserId para write posterior: inclusive o administrador inicialmente reconhecido recebe unavailable; negações de autenticação/função são preservadas. A alteração não inventa revalidação transacional com uma checagem inicial de CurrentAccount. REST/RPC conhecidos são contidos pela migration: schema/função/tabela/coluna, policies restrictive e ausência de grants novos. Não se identificou outro transporte operacional novo nos 17 caminhos que reabra essas funções.

Funções de negócio de disponibilidade, oferta, publicação/agendamento, desativação e cascatas não foram alteradas. Qualificações históricas Partners/Offers permanecem no escopo original e não passam a qualificar admissão I-03/I-04. Bloqueio de canal não altera dados, agenda ou histórico; também não entrega a funcionalidade operacional.

**Caminho futuro viável:** principal dedicado com mínimo EXECUTE numa entrada privada transacional, que extraia contexto verificado do backend e revalide ciclo/SID/generation/época/função antes dos efeitos sob locks. Reutilizar a persistência, constraints, triggers e regras de negócio existentes; ajustar a fronteira de autoridade dos RPCs que hoje dependem do membership nativo/auth.uid(). Um administrador de ciclo novo não deve ser obrigado a recuperar membership nativo de conta histórica. Não restaurar grants globais nem expor GUC/actor UUID ao cliente como autorização. Para catálogo, uma projeção privada SECURITY DEFINER estreita pode encapsular o SELECT já aprovado, com gate de sessão; não precisa remover policies de contenção para dar SELECT direto ao runtime. São dependências de integração autorizada futura, não motivo para reconstruir tabelas/ledger nem implementação realizada nesta revisão.

### Eixo C — Migration e segurança persistente

Revogações conhecidas incluem PUBLIC, grants por coluna, sequências, funções/overloads e grantees não-owners, com checagem de alcance de owner/superuser/CREATE. Dados, owners, RLS/FORCE RLS e regras de negócio são mantidos. Quatro policies restrictive false reforçam o bloqueio a papéis sujeitos a RLS; código com BYPASSRLS ainda necessita privilégio de tabela/função, revogado nos objetos CMS abrangidos. Gate incompatível deve recusar a transação, sem criar roles/grants para fazê-la passar. Triggers Storage cobrem I/U/D sobre objetos/buckets protegidos e movimentos old/new de bucket.

I04-M1 impede concluir que toda mutação relevante do Storage esteja contida para todos os catálogos que o gate aceita. Isso é distinto do poder administrativo de owner/superuser, já tratado como fronteira confiável. Não se constatou novo grant positivo ou fallback service_role.

A contenção ampla bloqueia inclusive principals de leitura/escrita legítimos futuros, deliberadamente. Existe caminho de integração sem reabrir acesso incompatível: wrappers privados session-aware com owner previamente qualificado e grants mínimos futuros, mantendo a policy de negação no acesso direto. FORCE RLS/owners efetivos, default ACL, funções fora deste catálogo, grants dependentes e comportamento real dos triggers precisam ser qualificados antes de aplicação. Triggers em metadados Storage não demonstram, por si, atomicidade do backend de arquivos/objetos físicos; não foi verificada ordem de efeitos do provedor. Não se afirma que o bucket remoto esteja protegido por DDL não aplicada.

### Eixo D — Composição dos quatro incrementos

Nenhum fonte ou migration I-01/I-02/I-03 foi alterado por esta revisão. A alteração I-04 não muda o vínculo por ciclo, claim de email, proveniência, autorização integral, ativação sem segunda aprovação, consumo/recibo, generation/época ou reativação pendente. Helpers I-03 de captura/finalização permanecem com o mesmo predicado integral; 22024/cycle-terminal e injeção I3F01 permanecem. Tombstones/generation legada continuam veto, sem se tornarem autorização por fallback.

Canais não adaptados ficam sem grants de runtime; os novos caminhos I-03 têm contrato transacional e COMMIT reconhecido. Isso não valida automaticamente toda função owner-only antiga nem resolve temporalidade/Auth real. Sessão de A/refresh não pode ser promovida a B pelos novos contratos examinados; múltiplas sessões são mantidas. Terminais continuam excluídos nos readers pertinentes antes da busca/contagem/paginação; o I-04 não introduziu deduplicação por email. Critérios do catálogo continuam iguais para todos os alunos ativos admitidos, com ofertas ativas/publicadas e disponibilidade do parceiro, sem segmentação.

L01/L02/I02-M1/I02-M2/I03-M1/I03-L1 em fonte e I03-L2 preparado preservados. A falha I04-M2 é do novo harness/descrição L03: não prova reintrodução de ativação terminal nem desfaz as correções L02 nos caminhos posteriores. RN-01..15 e DA-01..04 não foram alteradas.

### Eixo E — L03 e I01-Q01

`L03 = PARTIAL_IN_PREPARED_QUALIFICATION` nesta revisão. Há avanço concreto: fixtures owner-only, reserva/finalização positiva, ponteiro anterior, CAS, executor revogado e quatro interleavings. Exclusão enquanto foto pendente recusa 55001, respeitando estado representável; cancelamento de pending e exclusão posterior à resolução são distintos. Nenhuma limpeza ou retry/compensação foi adicionada.

Porém as expectativas terminais na cadeia lifecycle→fixtures→I-01 não correspondem à função de perfil instalada nessa cadeia (I04-M2), e não há cenário específico reserva versus exclusão, com alvo disabled sem foto pendente (I04-L1). Assim, ainda não é correto classificar a preparação inteira L03 como remediada. Ajustar a preparação não autoriza mudar uma migration histórica ou enfraquecer guards para fazer o teste passar.

`I01-Q01 = REMEDIATED_IN_PREPARED_QUALIFICATION` mantido no recorte preparado examinado, dinâmica pendente. O backfill positivo agora tem vínculo/recibo de ativação e foto não vazios emitidos pelos contratos históricos, com preservação de dados e cardinalidade. O harness negativo executaria a migration histórica exata em processo próprio ON_ERROR_STOP e exigiria SQLSTATE/origem esperados, com comparação antes/depois. Fixture/precondição que falha é propagada e não é sucesso do negativo. Órfão, duplicidade entre fontes permitida no schema anterior e legado não vazio são estados representáveis; o caso legado exige o contrato real previamente qualificado e não uma tabela substituta.

Assertions com INTO STRICT/IS DISTINCT FROM, cardinalidade e snapshots foram examinadas. NULL inesperado não satisfaz as assertions principais. O snapshot negativo cobre relações/constraints/funções e dados selecionados, mas não é uma certificação de todo objeto/grant externo; requisitos de isolamento/owner e banco descartável devem ser validados na execução futura. Não se demonstrou rollback dinâmico nem ausência global de qualquer variante de inconsistência. Nenhum harness foi executado.

### Eixo F — Evidências e qualificações

422 PASS históricos =38 novos +384 relacionados, zero FAIL/SKIP. Comandos integrais/exit 0 e os dois avisos históricos constam da implementação e validation.json persistente, relidos; não reexecutados. Foram inspecionados os testes novos e a mudança da expectativa de CurrentAccount para bloquear o encaminhamento legado, além das fixtures/expectativas dos harnesses. General/estrito/lint/whitespace continuam evidências históricas, não resultados desta revisão.

Os 38 novos casos demonstram o comportamento de negação da guarda/matriz e contrastes de autenticação; parte relevante consiste em leitura textual dos SQL/harnesses. Não executam ACL/RLS, triggers, SQLSTATEs PostgreSQL ou o protocolo Storage. Os positivos I-03 relacionados preservam contratos de ativação/admissão/reativação com persistência sintética; não são uma execução positiva sob novos grants I-04 (nenhum foi concedido).

Isso explica por que a suíte verde não detecta I04-M1/M2. qualification.sql verifica catálogo de objetos conhecidos, não execução de todas as operações adversariais por principal real; não inclui a permissão TRUNCATE em Storage. Seus asserts de existência/nome de trigger e trecho de função não substituem testar o evento/alcance efetivo. Os dois SQL/seis specs I-03 e qualificações I-02 continuam byte a byte iguais à baseline; todos os artefatos persistentes novos continuam NOT_EXECUTED. Ausência de execução, isoladamente, não motivou os findings.

### Finding I04-M1 — MEDIUM — TRUNCATE Storage não contido no catálogo aceito

**Fonte:** supabase/migrations/20261211000000_account_authorization_channel_closure.sql:11–18, :36 e :53; escopo da revogação em :63–65. Qualificação correlata: supabase/tests/channel-closure/qualification.sql:9–18.

Os triggers Storage são apenas BEFORE INSERT/UPDATE/DELETE FOR EACH ROW. TRUNCATE é evento distinto, não dispara esses row triggers e não é protegido por RLS. O loop de revogação de privilégios de tabela/coluna abrange cms_private e quatro tabelas public, não storage.objects/storage.buckets. O gate recusa alcance de owner/superuser/CREATE, mas não recusa permissão TRUNCATE já concedida a um papel não-owner; qualification.sql também não a examina em Storage.

**Contraste estático:** papel não-owner com USAGE no schema storage e TRUNCATE em storage.objects, sem owner/superuser/CREATE e sem demais permissões proibidas, passa pelas verificações relevantes da fonte e mantém essa permissão após a migration. Um TRUNCATE da tabela poderia remover inclusive metadados do bucket CMS sem disparar os triggers instalados. Não foi afirmado que esse grant existe no ambiente do proprietário, nem que há transporte HTTP para essa instrução. O problema é que o gate aceita esse catálogo sem contenção/recusa; não é ataque pelo owner nem simples falta de demonstração dinâmica.

**Invariante/consequência:** a afirmação de contenção de mutações Storage incompatíveis é mais ampla que a proteção efetiva para o catálogo aceito. Integridade dos metadados/referências pode ser atingida por uma operação não coberta.

**Impacto:** impede recomendar commit como fechamento I-04 pronto e mantém fechamento em fonte PARTIAL; impede promover a integração/qualificação como segura. Não altera a classificação histórica de dados reais ou do push anterior.

**Recomendação:** tratar o privilégio/evento explicitamente: recusar catálogos/principals com TRUNCATE incompatível, revogar o acesso relevante e/ou instalar defesa de TRUNCATE adequada, sem novos grants ou interferência desnecessária em outros buckets. Preparar contraste negativo de papel não-owner e verificar privilégios efetivos, além de I/U/D. Nenhuma correção executada.

### Finding I04-M2 — MEDIUM — preparação L03 exige erro diferente da fonte selecionada

**Fonte:** supabase/tests/channel-closure/photo-terminal.sql:3–4 e :23; photo-finish-cancel.spec:1 e :11. Contrato efetivo: supabase/migrations/20261210000000_registration_cycle_email_ownership.sql:684–688; lifecycle histórico em 20261209040000_admin_user_lifecycle.sql:311. A documentação anterior deste I-04, seção L03, atribui à I-01 um gate terminal precoce que não aparece nessa definição de coordinate_user_profile.

**Encadeamento estático:** reserva inicial do alvo pending com profile.version=1 grava attempt.expected_version=1 e avança perfil a 2. Cancelamento legítimo avança perfil a 3. A finalização tardia consulta esse perfil e o attempt processing; antes de qualquer UPDATE que dispare user_terminal_guard, testa profile.version<>o.expected_version+1. A condição é verdadeira (3<>2) e lança 23514. O novo harness espera 22024. Não há gate explícito de terminalidade antes desse CAS nessa função I-01. Não se executou o cenário.

Há incompatibilidades correlatas a revisar no mesmo conjunto: tentativa já confirmada em finish/delete também pode recusar antes pelo estado do attempt; photo-finish de edição pode falhar antes na projeção do alvo terminal (I-01 :750–751). A fonte não permite substituir esses erros por 22024 por mera expectativa textual. O helper expect repropaga SQLSTATE diferente; portanto a preparação não alcança o resultado verde descrito. A suíte TS só verifica textos/padrões e não revela isso.

**Invariante/consequência:** a qualificação preparada precisa representar o contrato realmente carregado e distinguir terminalidade/CAS/recusa de associação; não pode alegar cobertura pronta apoiada em um gate inexistente. Não foi demonstrada consolidação indevida ou reabertura de perfil em produção.

**Impacto:** impede aprovar a entrega atual como preparação L03 remediada e contribui para REMEDIATION_REQUIRED do conjunto; deve ser corrigido antes de commit seletivo deste incremento e antes de usar o harness como qualificação. Não decorre de ausência de execução dinâmica.

**Recomendação:** reconciliar cadeia e expectativas com o contrato efetivo, preservando recusa, estado/identidade e efeitos conhecidos. Se uma cadeia posterior com classificação terminal precoce for escolhida, suas demais guardas/estados precisam ser representáveis e documentados; não reescrever migration histórica nem fabricar terminal em estado proibido. Corrigir a afirmação documental e preparar contraste que identifique o ponto de recusa real. Nenhuma remediação executada.

### Finding I04-L1 — LOW — reserva versus exclusão ainda ausente de L03

**Fonte:** inventário de quatro specs em docs/account-authorization-channel-closure-and-qualification-contained.md, seção L03; photo-reserve-cancel.spec:4–13 e photo-terminal.sql:19–30.

Foi preparado reserve/cancel e finish/cancel/delete/edit-delete. Não existe caso correspondente de reserve/delete com alvo nativo disabled e sem operação fotográfica pendente, estado em que a exclusão pode vencer legitimamente antes da primeira reserva. A recusa 55001 para foto já pendente cobre outro cenário; não prova a primeira reserva concorrente com exclusão. O SQL sequencial também não chama reserve após delete nesse alvo.

**Invariante/consequência:** parte da cobertura solicitada de reserva versus cancelamento ou exclusão não está representada; L03 não pode ser descrito como completo nesse ponto.

**Impacto:** isoladamente não impede commit contido; exige complemento antes de classificar L03 integralmente remediado e usar a preparação como qualificação suficiente para integração/release. **Recomendação:** preparar um caso proporcional reserve/delete com estado válido, observando conflitos e identidade/histórico, sem criar exclusão que ultrapasse foto pendente. Nenhum cenário novo criado nesta revisão.

### Eixo G — Matriz de complementação da apresentação

PRESENTATION_COMPLEMENT_READINESS permanece CONDITIONAL: há contratos aprovados suficientes para trabalho sintético dirigido, mas não uma autorização para executá-lo nesta revisão. Nenhuma decisão de produto nova foi presumida. Constatações abaixo vêm dos componentes isolados e rotas existentes, não de navegação/browser ou de testes reexecutados.

| Fluxo | Contrato de produto vigente | Apresentação existente | Complemento sintético possível / necessário | Dependência operacional | Decisão pendente |
|---|---|---|---|---|---|
| Cadastro administrativo | Administração exclusiva, nomes separados, foto opcional, sem autorregistro | UserRegistrationForm sintético; callback ainda trabalha displayName/role e preview de foto local | Contrato de resultado por etapa, nomes separados sem dividir composto, foto independente e confirmação de intenção sem alegar convite entregue | Cadastro/convite/perfil qualificados e bindings privados | Não identificada nova regra; aprovar copy/fluxo final quando apresentado |
| Pending/active/disabled | Estados distintos e elegibilidade de acesso separada | user-list/list.ts agrupa pending como Inativo; UserEdit explica pendência inicial | Preservar agrupamento aprovado; representar estado detalhado sem inferir autorização pelo badge | Projeção administrativa de ciclo vigente | Novo badge/agrupamento, se desejado, depende de aprovação visual/produto; não é imposto aqui |
| Motivos internos de pendência | Convite, conclusão inicial e reativação pendente têm fatos distintos | Não há modelo completo de motivos/época no DTO visual atual | Motivo seguro proveniente de contrato, com fixtures controladas; não exibir IDs/timestamps SQL como decisão de negócio | Projeção backend autorizada e minimizada | Textos e hierarquia a revisar; nenhum motivo inventado por email/iat |
| Reenvio/reconciliação | RN-05 impede novo envio quando efeito relevante é indeterminado | Sem painel completo de tentativas/ações nas rotas operacionais | Estados de tentativa/efeito e ações bloqueadas, reconciliação explícita, sem retry automático | Gateway/entrega/proveniência e autoridade persistente | Copy/confirmações a revisar; não presumir que expired CMS invalida link Auth |
| Cancelamento pending | RN-15 definitivo, sem reabertura | UserEdit tem save/disable/reactivate/delete; sem comando cancel no modelo visual atual | Ação própria e confirmação terminal, diferente de voltar/descartar formulário | Lifecycle por ciclo/sessão e projeção terminal | Sem nova regra; apresentar proposta visual sob autorização futura |
| Exclusão lógica | RN-12 definitiva, disabled antes de excluir, reconciliação pendente pode bloquear | Dialog/delete sintéticos e bloqueios de própria conta/último admin | Estado terminal, bloqueio por pendências e remoção da lista sem apagar histórico | SQL session-aware e qualificação de efeitos tardios | Sem nova regra; texto não deve prometer exclusão física |
| Reativação | RN-14 mantém função, exige época nova e autenticação qualificada | Controlador sintético atual converte confirmed em status active imediatamente | Distinguir confirmação administrativa de reactivation-pending/admissão; não mostrar acesso restabelecido antes do grant | DA-04/S2/época e canal transacional qualificado | Não impor novo convite ou login adicional de produto; sem alterar UX agora |
| Edição e foto | RN-09..11: nome/sobrenome separados, email imutável, foto independente, efeito parcial preservado | Inputs separados/readonly email/preview; callback sintético save ainda recebe displayName/role e fotografia local | Mapear campos separados e resultados por etapa; ponteiro anterior e stored-but-unassociated em estados compreensíveis | Reader/writer por ciclo e Storage qualificado | Copy a revisar, sem nova política de limpeza ou foto obrigatória |
| Parcial/indeterminado | Fatos externos cumulativos, nada de resend/retry destrutivo automático | confirmed/rejected/failed/uncertain e bloqueio local de repetição | Detalhar cadastro salvo/foto pendente/convite incerto e distinguir sucesso histórico de autoridade atual | Recibos/reconciliação confiáveis | Textos e ações só após contrato; não traduzir uncertain como falha limpa |
| Área autenticada do aluno | Conta ativa + sessão admitida; mesmo conjunto de ofertas elegíveis | AuthRouteBoundary monta aviso StudentEntry; StudentCatalog isolado já tem loading/error/unavailable/ready/detalhe | Compor estados sintéticos de indisponibilidade/revogação e catálogo, preservando minimização e descartando dataset antigo | CurrentAccount e reader de catálogo qualificados | Sem segmentação ou nova regra; montagem operacional não autorizada |

Esses complementos podem ser desenhados e testados com drivers estritamente sintéticos em intervenção própria, sem Auth/SQL/Storage reais. Não devem converter callbacks de prévia em endpoints nem tratar fixtures como fallback de dados operacionais. A ausência dessas complementações é dependência de apresentação, não um finding de implementação I-04 fora de seu escopo.

### Dependências da integração operacional em ordem lógica

1. Remediar I04-M1/M2, completar a cobertura selecionada e revisar novamente o fechamento em fonte. Não reabrir canais por conveniência.
2. Definir/autorizar política operacional de TTL e parâmetros de segurança do provedor; limites técnicos atuais não são política final. Confirmar DTOs de ciclo/estado/motivo, preservando RNs aprovadas.
3. Qualificar owner/RLS/FORCE RLS/ACL/role paths e catálogo completo do ambiente sintético autorizado; validar migrations e rollback, incluindo L03/I01-Q01 e TRUNCATE. Nenhuma nova investigação ambiental iniciada agora.
4. Demonstrar Auth observado no backend, proveniência de convite/senha, sujeito/SID/época/generation, liveness e temporalidade do bearer, refresh/reset/MFA, expiração/links anteriores e respostas perdidas; sem atomicidade distribuída presumida.
5. Qualificar principals/entradas transacionais mínimos e projeções por ciclo para cadastro, gestão, parceiros/ofertas e leituras. Reutilizar persistência existente; não restaurar acesso nativo por membership. Contas existentes sem admissão precisam de autenticação qualificada por binding aprovado, sem admissão retroativa fabricada ou nova regra de UX imposta.
6. Qualificar Storage/entrega, efeitos parciais/tardios, ponteiro e objeto sem associação, sem limpeza/compensação automática. Não confundir bloqueio SQL de metadados com prova de ausência de efeito físico externo.
7. Só com autorização própria, compor os canais reais, executar os 21 cenários integrados obrigatórios e qualificação final de release. Preparação ambiental integrada, F07 e L-02F permanecem suspensos. MVP não pronto para produção.

OPERATIONAL_INTEGRATION_READINESS permanece BLOCKED por esses gates, não apenas por detalhes de apresentação. Nenhuma etapa posterior foi iniciada nesta revisão.

### Inventário candidato e alterações desta revisão

Mesmos 17 candidatos, sem novo caminho ou aprovação para commit:

Novos (12):

- `docs/account-authorization-channel-closure-and-qualification-contained.md`
- `server/cms/authorizationChannels.ts`
- `supabase/migrations/20261211000000_account_authorization_channel_closure.sql`
- `supabase/tests/channel-closure/negative-backfill.py`
- `supabase/tests/channel-closure/photo-edit-finish-delete.spec`
- `supabase/tests/channel-closure/photo-finish-cancel.spec`
- `supabase/tests/channel-closure/photo-finish-delete.spec`
- `supabase/tests/channel-closure/photo-fixtures.sql`
- `supabase/tests/channel-closure/photo-reserve-cancel.spec`
- `supabase/tests/channel-closure/photo-terminal.sql`
- `supabase/tests/channel-closure/qualification.sql`
- `tests/channel-closure.test.ts`

Modificados (5):

- `docs/auth-contract-feasibility-and-architecture.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`
- `server/cms/administrativeOperationAuthority.ts`
- `supabase/tests/registration-cycle-email-ownership/backfill.sql`
- `tests/cms-current-account.test.ts`

Esta revisão modifica somente apêndices de revisão neste documento e em docs/mvp-readiness-and-prioritized-roadmap.md. Documento arquitetural não precisou de alteração adicional. Fontes, migration, testes e qualificações permaneceram intactos durante a revisão. Em futura seleção documental, preservar R2/exclusões; 17 candidatos não significa autorização de staging/commit.

### Integridade final e próxima intervenção

Comparação com o snapshot exclusivo da revisão: somente os dois apêndices documentais autorizados mudaram; seus conteúdos anteriores permanecem prefixos exatos. Nomes/hashes dos 244 anteriores, exclusões e documento local de validação preservados. Total de não rastreados 256; HEAD/árvore/branch/índice vazio e proteção vercel intactos; migrations históricas sem alterações adicionais. HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE, sem retroatividade anterior à baseline persistente.

RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE PARTIAL, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados NOT_EXECUTED, TTL e qualificações dinâmicas pendentes; demais remediações anteriores preservadas. Não houve testes/typecheck/lint/SQL/parser, serviços, remotos, credenciais, staging/commit/push, apresentação ou integração operacional.

Próxima intervenção única recomendada: **remediação dirigida de I04-M1/I04-M2 e complemento I04-L1 de L03, com validações proporcionais e nova revisão**, somente após autorização expressa. Não iniciar apresentação, integração, ambiente ou release nesta autorização.

## Remediação e reavaliação dirigida do Incremento 04 — 11/12/2026

Este apêndice substitui as conclusões PARTIAL/REMEDIATION_REQUIRED da revisão acima no recorte corrigido, preservando seu histórico. Corrige também a afirmação original de que I-01 teria um gate terminal precoce em coordinate_user_profile: essa função não o possui; a ordem efetiva abaixo distingue CAS, projeção e trigger terminal.

```
ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION_REMEDIATION = PASS
ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION_REVIEW = READY_FOR_CONTAINED_COMMIT
ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION = IMPLEMENTED_CONTAINED
ACCOUNT_ARCHITECTURE_SOURCE_CLOSURE = COMPLETE
PRESENTATION_COMPLEMENT_READINESS = CONDITIONAL
OPERATIONAL_INTEGRATION_READINESS = BLOCKED
L03 = REMEDIATED_IN_PREPARED_QUALIFICATION
I01-Q01 = REMEDIATED_IN_PREPARED_QUALIFICATION
HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE
```

COMPLETE permanece limitado ao catálogo conhecido em fonte. Não significa contenções instaladas, funcionalidades disponíveis ou autorização operacional. Nenhuma qualificação dinâmica foi executada.

### Correções e reavaliação dos findings

**I04-M1 — REMEDIATED_IN_SOURCE_AND_PREPARED_QUALIFICATION.** A migration I-04 recusa o catálogo com TRUNCATE efetivo em storage.objects ou storage.buckets para qualquer papel API/cms ou papel alcançável por associação. has_table_privilege considera PUBLIC e privilégios herdados; o fechamento recursivo também examina caminhos de SET ROLE, conservadoramente, independentemente de INHERIT. Owner, superuser, CREATEROLE e CREATE privado permanecem recusados pelo gate anterior. qualification.sql usa o mesmo fechamento e verifica os dois objetos. Não depende de RLS/row triggers para TRUNCATE e não revoga indiscriminadamente privilégios Storage de infraestrutura. Nenhum grant positivo foi introduzido. O futuro canal legítimo mínimo continua dependente de autorização e qualificação próprias; não se presume grant incompatível em ambiente real. Privilégios concedidos depois da migration ou mudanças externas ao catálogo continuam exigindo qualificação operacional própria.

Contrastes sintéticos: grant direto, PUBLIC, herança e SET ROLE são incompatíveis; ausência de TRUNCATE e grant apenas a infraestrutura inalcançável preservam o contraste permitido. São modelo lógico e inspeção da fonte, não avaliação real de ACL PostgreSQL.

**I04-M2 — REMEDIATED_IN_PREPARED_QUALIFICATION.** Cadeia selecionada inalterada: lifecycle → photo-fixtures.sql → I-01 → casos/specs. Helpers agora exigem mensagem exata além do SQLSTATE (exceto 55P03, cuja mensagem depende do lock), rejeitam contrato nulo/incompleto, usam SELECT INTO STRICT e comparam snapshots antes/depois. assert_context comprova identidade do perfil/operação, binding completo, ator, estado da tentativa, versão, ponteiro e terminalidade; falha de fixture não pode satisfazer o erro esperado.

| Caso / precondição imediatamente anterior | Primeira recusa esperada na cadeia selecionada |
|---|---|
| Reserva inicial v1 → processing/v2 → cancel/v3; tentativa processing, delta 2 | finish: 23514 / Stale or incompatible photo result (CAS), sem alegar alcance do trigger terminal |
| Mesmo cancelamento, nova reserva com binding da versão atual e tentativa anterior processing | 23514 / Photo requires reconciliation/explicit replacement |
| Reserva inicial v1 → finish/v3 → delete/v4; tentativa confirmed, delta 3 | finish tardio: 23514 / Stale or incompatible photo result |
| Foto inicial confirmada/v3 → reserva de edição/v4 → finish/v5 → delete/v6; binding expectedVersion 3 | finish-edit tardio: 23514 / Inconsistent projection; projeção terminal é suprimida antes do CAS de edição |
| Tentativa processing, alteração não terminal de versão; delta 2 | 23514 / Stale or incompatible photo result |
| Tentativa processing/delta 1, executor A desativado por B | 42501 / Current administrator required; efeito armazenado sintético continua não associado |
| Reserva nova sem tentativa anterior, após terminal, binding construído com versão atual | 22024 / Terminal user cannot mutate or regain eligibility; alcança INSERT protegido, sem conflito CAS anterior |
| Exclusão com foto pendente | 55001 / Reconcile indeterminate operations before deletion |

As três specs de finish tardio agora exigem o estado/versão correspondente e a mensagem específica. A spec reserve/cancel mantém 22024 com mensagem terminal exata. Não se aceitam 22024 e 23514 alternativamente. Não houve mudança em contrato persistente histórico para acomodar testes. Estados externos são ACKs sintéticos, não prova de objeto real, exclusão ou atomicidade distribuída.

**I04-L1 — REMEDIATED_IN_PREPARED_QUALIFICATION.** Único caminho adicional: photo-reserve-delete.spec, diretamente necessário à lacuna reserva versus exclusão. Dois alvos independentes, nativos disabled, versão 1, sem foto, tentativa, membership administrativo ou terminal; posse vigente comprovada. Ordem A: reserva detém locks; exclusão concorrente recebe 55P03; após COMMIT da reserva, recebe exatamente 55001 e mantém tentativa processing, perfil não terminal, ponteiro nulo e conhecimento de reconciliação. Ordem B: exclusão detém locks; reserva concorrente recebe 55P03; após COMMIT, reserva com CAS atual alcança o trigger e recebe exatamente 22024; perfil/conta disabled, terminal deleted, versão 2, posse liberada e ausência de tentativas são novamente conferidos. Não há recriação de perfil, associação tardia, admissão, retry/compensação automática ou exclusão física. Probes separados no harness são assertions de teste, não uma política de retry do produto.

### Validação proporcional e limites

Antes das correções, adicionadas três regressões de fonte/artefatos: **38 PASS, 3 FAIL, 0 SKIP**. As falhas foram ausência do check TRUNCATE, expectativa L03 antiga e ausência do novo cenário. O terceiro resultado é ENOENT esperado do artefato ausente, não reprodução de concorrência. Comando: `node --test tests/channel-closure.test.ts > /tmp/i04-pre-tests.log 2>&1; tail -n 12 /tmp/i04-pre-tests.log`. O wrapper retornou 0 pelo tail; o exit do subprocesso Node não foi capturado separadamente. O log registra as três falhas, sem apresentá-las como falhas PostgreSQL.

Final: **50 PASS = 12 novos + 38 regressões da suíte modificada; 0 FAIL; 0 SKIP; exit 0**. Os 12 novos são três contratos estáticos/preparados, seis rotas lógicas de privilégio e três traços numéricos CAS ligados à fonte. Comando: `node --test tests/channel-closure.test.ts`. Não se repetiram os 422 resultados históricos; somente a suíte modificada foi necessária, pois código TS produtivo e contratos I-01/I-02/I-03 não mudaram nesta remediação.

Verificações exit 0: `npm run typecheck`; `./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --types node --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --skipLibCheck --noUnusedLocals --noUnusedParameters tests/channel-closure.test.ts`; `npm run lint`; `git diff --check`, complementado por whitespace dos candidatos não rastreados. Dois avisos preexistentes de no-control-regex em studentProvisioning/postgresStudentProvisioning; nenhum novo aviso.

Reavaliação dirigida: gate e qualificação Storage coerentes; cada recusa L03 mapeada à ordem efetiva de validação, sem sucesso por ausência/NULL; novo cenário parte do estado elegível e considera ambas as ordens. Nenhum novo defeito material impeditivo identificado no recorte. L03 adequado como qualificação preparada; I01-Q01 e seus artefatos permanecem inalterados. L01/L02/I02-M1/M2/I03-M1/L1/L2 preservados por ausência de alterações nas fontes/qualificações históricas pertinentes, sem nova auditoria global.

Todos os SQL, cinco specs L03, harness de backfill e qualificações I-03 permanecem **NOT_EXECUTED**. Não houve SQL/parser/isolationtester, serviços, dependências novas, Auth/Storage real ou remotos. Permanecem RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, lifecycle PARTIAL, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados NOT_EXECUTED, TTL e PostgreSQL/Auth/Storage pendentes; ambiente integrado, F07 e L-02F suspensos. RN-01..15, DA-01..04, matriz de apresentação/dependências de integração acima e contenção legado parceiros/ofertas preservados, sem grants/bindings novos.

### Inventário nominal e preservação

Inventário atualizado: **18 candidatos = 13 novos + 5 modificados**. O caminho adicional é exclusivamente o cenário I04-L1; os 17 anteriores permanecem. Nesta remediação foram alterados 11 candidatos existentes e criado um, sem staging.

Novos no incremento (13):

- `docs/account-authorization-channel-closure-and-qualification-contained.md`
- `server/cms/authorizationChannels.ts`
- `supabase/migrations/20261211000000_account_authorization_channel_closure.sql`
- `supabase/tests/channel-closure/negative-backfill.py`
- `supabase/tests/channel-closure/photo-edit-finish-delete.spec`
- `supabase/tests/channel-closure/photo-finish-cancel.spec`
- `supabase/tests/channel-closure/photo-finish-delete.spec`
- `supabase/tests/channel-closure/photo-fixtures.sql`
- `supabase/tests/channel-closure/photo-reserve-cancel.spec`
- `supabase/tests/channel-closure/photo-reserve-delete.spec`
- `supabase/tests/channel-closure/photo-terminal.sql`
- `supabase/tests/channel-closure/qualification.sql`
- `tests/channel-closure.test.ts`

Modificados no incremento (5):

- `docs/auth-contract-feasibility-and-architecture.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`
- `server/cms/administrativeOperationAuthority.ts`
- `supabase/tests/registration-cycle-email-ownership/backfill.sql`
- `tests/cms-current-account.test.ts`

Baseline desta remediação comparada ao after.json persistente da revisão; evidências próprias em `/Users/fabianotomoda/.local/share/cms-integrity-evidence/2026-12-11-i04-remediation-8777affa-f328-4244-bead-3f39efd47092/`, sem sobrescrever manifestos anteriores. Nomes/hashes dos 244 originais preservados; 257 não rastreados totais. Documentação prévia preservada como prefixo exato dos dois apêndices; R2/exclusões e docs/cms-local-database-validation.md intactos. HEAD ddc832cc2707054c4b1d1823c0a8190a99dbbb94, árvore 2175d4db2dec5354b42a8ce5490e5782207e3715, branch staging/current-account, índice vazio e deployment versionado false preservados. Migrations anteriores ao I-04 intactas. Limitação histórica retrospectiva não foi promovida a verificável.

Próxima intervenção recomendada: **commit local seletivo dos 18 caminhos/hunks I-04**, após revisão e autorização expressa; preservar R2 e demais exclusões. Nenhum staging, commit ou push executado. Não iniciar apresentação, integração, ambiente ou release. Autorização desta intervenção encerrada; aguardar revisão.
