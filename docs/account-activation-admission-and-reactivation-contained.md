# Incremento 03 — ativação, admissão e reativação contidas

Fechamento em 11/12/2026. `ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION = IMPLEMENTED_CONTAINED`. Implementação em fonte e validação sintética; **não qualificada em PostgreSQL ou Supabase Auth**. Revisão técnica ainda não realizada. Nenhum binding, endpoint, grant operacional, serviço ou acesso remoto.

## Baseline e limites

Branch `staging/current-account`; HEAD `4988e08f2fa537cc3e3612ac45c145e5f244cb86`; parent/última referência remota histórica `89a0f266955dd8c49b499e2034b2b6b5c5ed8079`; árvore `1be8e05f98e49d1bd804960cff54bccb91a8d487`. Nenhuma referência remota consultada. Um commit local após a referência histórica, índice vazio. A autorização de commit anterior está encerrada.

DA-01..04 e RN-01..15 preservadas. Somente I-03: sem auditoria global, I-04, preparação ambiental ou remediação dos findings independentes. Não houve SQL executado, parser PostgreSQL, isolamento real, migration aplicada, Auth/Storage real, credencial consultada, grant, binding, staging, commit ou push.

## Dependências estruturais e identidades

O slot `cycle_accounts` do I-02 permanece a conta por cadastro. `cycle_auth_links` separa sujeito Auth de ciclo CMS: vínculos antigos são retidos e somente um pode ser vigente por sujeito. Novo ciclo não atualiza a conta nativa terminal, seu perfil, foto, função ou vínculos. Sua função provém da intenção nova, não da identidade Auth ou do email. Nenhuma associação automática por email, UUID fictício ou transferência de histórico.

`cycle_memberships.is_active` é a projeção vigente, mantendo a linha ao desativar. `cycle_membership_periods` registra por ciclo/generation o sujeito, função e fato de abertura; `membership_at_open` não concede acesso nem pretende registrar cada evento intermediário. Pendência inicial não possui membership ativo. A ativação inicial estabelece a elegibilidade na primeira generation; desativação, mudança de função e reativação avançam generation. Nenhuma herança do contador antigo de outro ciclo.

A versão cadastral é o CAS do perfil; generation identifica a configuração de autoridade/membership; época distingue períodos de admissão. São contadores separados. Desativar avança generation e encerra a época; reativar abre outra época/generation; mudança de função também invalida sessões e exige nova autenticação. Contadores bigint atravessam o contrato como strings decimais sem perda de precisão. Hooks existentes de versão/generation nativa são preservados.

## Vinculação e ativação automática

O comando privado de bind exige bearer validado com liveness, SID exato, administrador persistente admitido, ciclo/intenção/posse vigente de email, tentativa confirmada/desafio elegível, versão e prova opaca sintética de proveniência I-02. Resultado: vínculo atual e conta pendente, sem membership ativo/admissão.

Bind grava autorização explícita e limitada à conclusão da tentativa, com administrador/ciclo/generation/época/generation legada, versão e prazo do desafio. Essa é a autorização durável prevista na arquitetura: o UUID isolado não delega autoridade. Conclusão revalida a autoridade persistente do autorizador; desativação, mudança de função/geração, terminalidade ou expiração a invalidam. Logout individual não desfaz uma aprovação cadastral explícita. Uma autorização ainda válida permite ativação automática sem segunda aprovação. Reautorização exige novo bind qualificado, sem restaurar desafio revogado/expirado.

A captura é persistida antes da observação externa e sua transação termina antes do callback. Não mantém locks durante autenticação. O comando final revalida CAS, vínculo, email, tentativa, desafio, relógio, estado, generation/época e identidade. A fronteira privada sintética precisa atestar conclusão inicial de convite e senha; sessão, iat, email, SDK ou desafio CMS isolados não bastam.

Na mesma transação são compostos estado ativo, membership coerente, verificação, consumo único de evidência/desafio, recibo de ativação e, quando houver grant qualificado, admissão. Constraints diferidas verificam correlação e snapshot exato; falha impede confirmação de todos os efeitos. Unicidades de evidência/captura/desafio/SID e recibo por operação impedem replay. Um recibo histórico nunca concede autoridade atual; conflito requer reconciliação explícita, sem retry automático.

Evidência `initial-completion` suficiente para ativação, sem proveniência de grant/SID, produz conta ativa em `awaiting-auth`, sem admissão. Evidência de conclusão inicial junto de password grant qualificado pode ativar e admitir na mesma transação. **Não se estabeleceu login adicional obrigatório como regra de produto.**

Limitação explícita: verificação I-02 já persistida antes desta composição não é promovida a prova I-03. O finalizador recusa desafio previamente `verified` com 55000; será necessário fluxo/tentativa nova qualificada ou protocolo de reconciliação posteriormente autorizado. Não há migração implícita de evidências antigas.

## DA-04 e fronteiras de confiança

`observedCycleAuthentication.ts` oferece somente fábrica sintética, registrada privadamente, com prova opaca de uso único associada à captura e AbortSignal. JSON, callback de cliente, SDK genérico ou prova clonada não criam capacidade. O callback não recebe senhas, tokens ou configuração de SDK. São distinguidos password-grant, initial-completion, refresh, reset, OTP, sessão preexistente, insuficiência e indeterminação.

Só password-grant qualificado pode admitir: sujeito e SID exatos, sessão criada após captura, operação iniciada após captura/abertura da época, conclusão/validade/liveness e contexto vigentes. Refresh, JWT novo, recuperação e sessão preexistente não promovem admissão. Nenhuma senha/token/desafio bruto é persistido ou registrado. Hash contextual do desafio é apenas parte da correlação, nunca autenticação.

O futuro binding deve demonstrar no Supabase Auth real, em ambiente exclusivamente sintético autorizado: proveniência da conclusão inicial e senha; observação direta do grant pelo backend; correlação operação/sujeito/SID/sessão efetivamente nova; liveness, refresh/reset/MFA/nonce; erros e resposta perdida; expiração e links anteriores. Não aceitar callbacks genéricos, identidade recebida por email ou timestamps do cliente. Supabase Auth continua o único autenticador. **DA-04 implementada como contrato contido; qualificação do provedor NOT_EXECUTED.** Não há atomicidade distribuída PostgreSQL/Auth nem garantia de invalidação de links externos.

## Épocas, desativação e reativação

Admissão imutável correlaciona sujeito, ciclo, SID, generation, época, prova e validade. Estado ativo ou JWT válido isolados não autorizam. São permitidas várias sessões independentes no período; não se criou política de sessão única.

Desativação exige administrador admitido vigente, confirmação, alvo/versionamento coerentes, proteção da própria conta e último administrador. Encerra período, inativa membership, avança generation e preserva função/perfil/histórico. Sessões de A ficam inelegíveis na nova leitura; não se afirma revogação instantânea de tokens Supabase nem retirada de dados já entregues.

Reativação só de conta desativada, coerente, não terminal e atualmente vinculada. Mantém função, abre B e registra autorização administrativa explícita; conta permanece `disabled/reactivation-pending` até grant observado novo, sem novo convite. Finalização revalida autoridade do autorizador, captura e nova sessão. S1 de A, seu refresh, captura pré-B ou resultado atrasado não são admitidos. Password reset e convite tardio não reativam. Logout cria tombstone somente do SID, sem desativar conta ou outras sessões.

Revogação ALS opcional permanece autoridade negativa: geração por sujeito e tombstones legados são consultados, sem fallback de admissão. Nova generation por ciclo não herda geração antiga. Captura compara geração legada antes da transição; admissão grava o valor posterior aos hooks nativos. Locks seguem membership nativo → generation; tabelas de revogação/consumo usam locks convencionais NOWAIT na finalização. RLS/FORCE RLS sem visibilidade qualificada recusa com 55000, sem bypass ou alteração de policy. Locks amplos podem causar conflitos entre alvos; isso é limitação conhecida a qualificar, sem retry automático.

## Persistência, ACK e backfill

Migration aditiva `20261210020000_cycle_activation_admission.sql`, não aplicada. Justificativas: projeção de membership retida; estado/counters por ciclo; períodos/épocas imutáveis; autorizações de conclusão; captura anterior ao grant; provas consumíveis; ledger de admissão; tombstones; recibos correlacionados. Guardas de vínculo/conta/consumo são evoluídas somente nesta migration, preservando constraints, identidades e registros históricos. Alterações de estado exigem recibo da própria transação. Uma mutação por ciclo/transação evita usar um recibo para encobrir outra transição.

Backfill por identificadores/FKs existentes: cria apenas estado/época inicial e fatos de abertura para vínculos já existentes; copia membership legítimo, não infere por email e não muda status/função/perfil/conta antigos. Contas ativas ficam elegíveis a **nova** autenticação, sem admissão pré-fabricada; desativadas/terminais ficam fechadas; pendentes seguem iniciais. Nenhuma sessão, prova, captura ou autorização de conclusão é criada. Ambiguidade/órfão/cardinalidade/owner/ACL/RLS incompatíveis recusam a migration. Novos cadastros posteriores começam em estado inicial próprio. I01-Q01 não é encerrado por este backfill.

Adapter PostgreSQL exige sessão nova, idle, RC/RW, papel privado proposto não provisionado, limites e parâmetros exatos. Sucesso somente após COMMIT e idle reconhecidos. Erro de COMMIT, mesmo SQLSTATE de constraint, perda de ACK ou resultado malformado permanecem indeterminados. Sessão herdada é descartada; não executa ROLLBACK de transação alheia. Sem retry/compensação destrutiva. Nenhum grant positivo, papel ou transporte operacional é criado; tabelas privadas com RLS e ACL restrita, owners e FORCE RLS históricos preservados em fonte.

## Consumidores

| Consumidor | Situação contida |
|---|---|
| CurrentAccount | Exige SID validado e tupla privada ciclo/sujeito/SID/generation/época; projeção antiga sem admissão nega. `cycleSessionAccountReader` conecta o seam ao novo coordenador, sem runtime configurado. Snapshot de leitura usa uma única instrução STABLE para não misturar elegibilidade A com metadados B. |
| Catálogo estudantil | Exige contexto interno da fábrica CurrentAccount; SELECT parametrizado revalida sessão/ciclo/generation/época e ofertas num snapshot. Todos os alunos admitidos veem o mesmo conjunto ativo/publicado, com disponibilidade do parceiro; sem segmentação. |
| Função, disable, reactivate, logout | Novos comandos privados usam sessão/ciclo/época, versões e recibos; nenhum endpoint. |
| Convites/vínculo | I-03 envolve o bind I-02 com administrador admitido e autorização explícita. I-02 de reserva/reconciliação isolado permanece synthetic-only/owner-only; não recebe exposição operacional. |
| Leitor/edição administrativos, cadastro, perfil/foto, lifecycle e writers legados | Não promovidos a canais operacionais. Fontes UID-only `read_cycle_account_authority` e `account_cycle_is_consistent` recusam 0A000; caminhos já incompatíveis continuam recusados pelas guardas. Funções privadas antigas continuam sem grants/bindings; não há alegação de gate comum para todo writer/REST/Storage. Adaptação/fechamento e qualificação completos dependem de I-04. |
| Provisionamento e composição antiga | Projeção Auth/status-only sem admissão é recusada por CurrentAccount; helper antigo de autoridade fica indisponível. Sem fallback para conta histórica ou principal service_role. |

Terminais continuam excluídos antes de busca/contagem/paginação nos contratos existentes; nenhum leitor administrativo novo foi implementado. O conjunto global de canais ainda não foi fechado.

## Evidências executadas

Rodada final em fonte: **699 PASS, zero FAIL/SKIP**, sendo 66 no novo arquivo e 11 novos casos em CurrentAccount/catálogo; demais 622 relacionados. RSA efêmera é gerada somente em memória para fixtures sintéticas. Modelo transacional e driver fake não são PostgreSQL real.

Comando (exit 0):

```sh
node --test tests/cycle-access.test.ts tests/cms-current-account.test.ts tests/student-catalog-reader.test.ts tests/account-activation.test.ts tests/admin-user-edit.test.ts tests/admin-user-list-reader.test.ts tests/admin-account-protection.test.ts tests/auth-identity-provenance.test.ts tests/admin-invitation-orchestration.test.ts tests/user-profile-persistence.test.ts
```

Casos: ambos papéis/novo ciclo, vínculo pendente, ativação+consumo, ativação sem admissão, rollback por estágio, replay/uso único, prova opaca/clonada/fora de escopo, sujeito/SID/tempo inválidos, refresh/reset/OTP/preexistente, indeterminação/COMMIT incerto, A→disable→B→S2, S1 bloqueada, múltiplas sessões/logout individual, mudança de função/generation, terminal/própria conta, ponte de revogação legada e negação de consumidores antigos. Regressões I02-M1/M2/L02 incluídas no recorte relacionado.

Checks finais: `npm run typecheck` exit 0; `npm run lint` exit 0 com os dois avisos históricos no-control-regex em studentProvisioning.ts e postgresStudentProvisioning.ts; typecheck estrito dos seis fontes novos/afetados e sete testes afetados exit 0; whitespace exit 0. Nenhuma dependência instalada. A primeira invocação explícita do typecheck estrito retornou TS5112 por faltar `--ignoreConfig` no TypeScript 6; comando corrigido abaixo passou, sem alteração de produto motivada por isso.

```sh
./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --skipLibCheck --noUnusedLocals --noUnusedParameters server/cms/observedCycleAuthentication.ts server/cms/cycleAccess.ts server/cms/postgresCycleAccess.ts server/cms/currentAccount.ts server/cms/studentCatalog.ts server/cms/studentCatalogQuery.ts tests/cycle-access.test.ts tests/cms-current-account.test.ts tests/student-catalog-reader.test.ts tests/account-activation.test.ts tests/admin-account-protection.test.ts tests/admin-user-edit.test.ts tests/admin-user-list-reader.test.ts
```

Logs desta retomada em `/tmp/cms-i03-final-{tests,typecheck,strict,lint}.log` são temporários, sem garantia de retenção. Não são artefatos de qualificação de banco.

## Qualificações preparadas — todas NOT_EXECUTED

`qualification.sql` inclui fixtures exclusivas através de I-02, aplica futuramente somente I-03 e carrega helpers; operações são separadas por transações/commits. Cobre bootstrap sem admissão, bind, novos ciclos para Auth de ciclos terminais, ambos papéis, conclusão sem grant, rollback injetado de admissão, A/B/S1/S2, refresh negado, duas sessões/logout, função, replay, terminalidade e comparação do histórico. Helpers injetam observações **sintéticas como owner**; não provam gateway Auth ou privilégios do runtime.

`backfill.sql` é independente: snapshot EXCEPT ALL antes/depois de relações históricas, incluindo vínculos/memberships não vazios, e ausência de autenticação/admissão fabricadas. Requer banco descartável exclusivo, cadeia histórica qualificada e owner comum com visibilidade; a execução futura deve descartar o banco inteiro. Não se propõe executar agora nem remediar I01-Q01.

Seis specs com uma ordem explícita cada: concurrent-consumption; activation-terminal; activation-revoked; activation-substituted; admission-disabled; reactivation-terminal. Pré-carga por banco: cadeia I-02 → fixtures → migration I-03 → helpers. Specs usam isolamento READ COMMITTED e NOWAIT, distinguem 55P03 de recusa terminal/CAS/elegibilidade e verificam efeitos finais. Não há resultados esperados homologados nem execução do isolationtester. Testes futuros também precisam qualificar ACK perdido, owner/RLS/ACL e o provedor real; fonte/teste sintético não substitui essa campanha.

## Inventário nominal

Novos (16):
- `server/cms/observedCycleAuthentication.ts`
- `server/cms/cycleAccess.ts`
- `server/cms/postgresCycleAccess.ts`
- `supabase/migrations/20261210020000_cycle_activation_admission.sql`
- `tests/cycle-access.test.ts`
- `supabase/tests/cycle-access/activation-revoked.spec`
- `supabase/tests/cycle-access/activation-substituted.spec`
- `supabase/tests/cycle-access/activation-terminal.spec`
- `supabase/tests/cycle-access/admission-disabled.spec`
- `supabase/tests/cycle-access/backfill.sql`
- `supabase/tests/cycle-access/concurrent-consumption.spec`
- `supabase/tests/cycle-access/fixtures.sql`
- `supabase/tests/cycle-access/helpers.sql`
- `supabase/tests/cycle-access/qualification.sql`
- `supabase/tests/cycle-access/reactivation-terminal.spec`
- `docs/account-activation-admission-and-reactivation-contained.md`

Modificados neste incremento (14):
- `server/cms/currentAccount.ts`
- `server/cms/studentCatalog.ts`
- `server/cms/studentCatalogQuery.ts`
- `tests/cms-current-account.test.ts`
- `tests/student-catalog-reader.test.ts`
- `tests/account-activation.test.ts`
- `tests/admin-account-protection.test.ts`
- `tests/admin-user-edit.test.ts`
- `tests/admin-user-list-reader.test.ts`
- `docs/auth-contract-feasibility-and-architecture.md`
- `docs/auth-identity-provenance-and-invitation-attempts-contained.md`
- `docs/account-activation-and-admission-contained.md`
- `docs/admin-user-lifecycle-contained.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`

Nos quatro testes administrativos/ativação antigos, apenas fixtures de CurrentAccount foram ajustadas para SID/admissão obrigatórios; não se ampliou a autoridade desses serviços. Documentos históricos recebem somente apêndice de compatibilidade. No roadmap e documento arquitetural, alteração I-03 é apêndice; hunks anteriores não pertencem a este incremento. `docs/cms-local-database-validation.md` permanece excluído e não foi editado.

## Integridade, limitações e próximo gate

244 caminhos não rastreados anteriores continuam presentes, além dos 16 novos (260 no total), sem staging. Migrations históricas e vercel.json não possuem diff em relação ao HEAD; deployment da branch continua false. Branch/HEAD/árvore/índice preservados. Snapshot temporário do início da implementação foi registrado no checkpoint anterior, mas não está disponível na sessão retomada: **não foi possível repetir a comparação integral dos hashes dos 244 desde aquele início**. Snapshot da retomada permite afirmar preservação byte a byte desde esta retomada dos 244, fontes anteriores, hunks R2 e documento excluído. Essa limitação de evidência não deve ser confundida com prova de alteração ou com confirmação retroativa de integridade.

L01/L02/I02-M1/I02-M2 continuam remediados em fonte e pendentes de qualificação dinâmica; seus arquivos anteriores não foram editados. L03, I01-Q01, política operacional de TTL e demais findings independentes preservados. Prazos usados aqui são parâmetros técnicos limitados do contrato, não nova política operacional de produto.

RN-13 operacionalmente `BLOCKED`; RN-14 `ADMISSION_BLOCKED`; ADMIN_USER_LIFECYCLE `PARTIAL`; ACCESS_LOCAL_QUALIFICATION `BLOCKED`; 21 integrados `NOT_EXECUTED`; ambiente integrado e L-02F suspensos. Sem fechamento global de canais, revogação de todos os tokens externos, atomicidade distribuída ou garantia de invalidação de links antigos. Classificações anteriores de Partners/Offers e incrementos contidos não são ampliadas.

Prontidão I-04: **CONDITIONAL**, dependente de revisão I-03, qualificação PostgreSQL/Auth, contratos de runtime/owner/RLS e fechamento de cada canal. I-04 não iniciado. Próxima intervenção única recomendada: revisão técnica dirigida do I-03 e de suas qualificações preparadas, incluindo a limitação documental de integridade; aguardar autorização expressa. Nenhuma autorização operacional, deployment, release, commit ou push é derivada deste fechamento.


## Revisão técnica dirigida do Incremento 03 — 11/12/2026

`ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION_REVIEW = REMEDIATION_REQUIRED`.
`ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION = PARTIAL` após esta revisão.
`INCREMENT_04_STRUCTURAL_READINESS = BLOCKED` enquanto I03-M1 permanecer em fonte. Isso não indica inviabilidade das DA aprovadas: a arquitetura permanece utilizável, mas o gate de autorização da conclusão precisa ser corrigido e revisto antes da progressão. A classificação de implementação no início deste documento é o registro histórico anterior à revisão.

Revisão exclusivamente estática/documental dos 30 caminhos inventariados acima. Nenhuma remediação, teste, typecheck, lint, SQL, parser PostgreSQL, isolationtester, serviço, instalação ou acesso remoto executado. Não houve staging, commit ou push. Nenhum CRITICAL/HIGH confirmado no recorte; um MEDIUM impeditivo e dois LOW abaixo. Falta de qualificação dinâmica não foi usada como motivo isolado para impedir commit contido.

### Eixo A — Vinculação e independência cadastral

Condição estrutural I-02 tratada em fonte: cycle_accounts/cycle_auth_links resolvem conta e vínculo por ciclo; PKs/FKs e conta/perfil terminais não são reatribuídos. Bind exige administrador admitido, CAS, email claim vigente, tentativa/proveniência confirmadas e desafio elegível. Primeiro vínculo fica pending sem membership/admissão. Ausência de associação por email, UUID fictício ou fallback histórico no caminho novo examinado. RN-13 continua operacionalmente BLOCKED. A autorização posterior da conclusão tem a ressalva I03-M1, distinta da correlação inicial de vínculo.

### Eixo B — Membership e generation

Projeção de membership retém a linha com is_active, enquanto períodos preservam ciclo/generation/sujeito/função. Contadores de generation, versão cadastral e época são distintos e transportados sem perda bigint. Guardas e constraints exigem coerência de conta ativa/admin/membership e exclusão de terminais. Disable, mudança de função e reativação invalidam a generation anterior; não se herda a generation de outro ciclo. Proteção de própria conta e contagem do último administrador estão no coordenador, sob os locks líderes. A contagem se refere ao administrador ativo cadastral, sem introduzir política de sessão única. A aplicação desses triggers/versões/contadores nativos ainda precisa de qualificação real.

### Eixo C — Ativação automática e confiança

O novo serviço privado exige desafio contextual e prova opaca da fábrica sintética; JSON/clones/SDK genérico não são aceitos como prova do contrato. Conclusão exige convite e etapa inicial de senha, identidade, tentativa e ciclo atuais. Refresh/reset/OTP/iat/JWT novo não substituem o grant. A autorização durável explícita evita uma segunda aprovação discricionária quando todos os predicados continuam válidos; porém a conjunção efetiva de escopo e autoridade é defeituosa em I03-M1. Não há gateway Auth operacional.

### Eixo D — Atomicidade, consumo e replay

Ativação, membership, verificação, consumo do desafio/evidência, recibo e eventual admissão são escritos na mesma transação; unicidades e constraints diferidas correlacionam o resultado com estado/consumo. Não se confirmou caminho do coordenador que consolide parcialmente esses efeitos após erro reconhecido. O adapter requer ACK de COMMIT/idle; perda de ACK ou erro de COMMIT é indeterminado, sem retry ou compensação. Recibo histórico não é autorização vigente. Isso é conclusão estática sobre a composição, não prova dinâmica de atomicidade PostgreSQL e nunca de atomicidade distribuída.

### Eixo E — DA-04 e autenticação observada

Contrato distingue password-grant, conclusão inicial, refresh, reset, OTP, sessão anterior, insuficiência e indeterminação. Prova é associada à captura e requisição; sujeito/SID e tempos são verificados. Captura precede observação externa e a finalização compara ciclo, CAS, generation/época e geração legada. Não há armazenamento de senha, access/refresh token ou desafio bruto no caminho novo. Supabase Auth continua o único autenticador. DA-04 permanece implementada somente como contrato sintético; autenticidade, liveness, proveniência da senha/convite e sessão nova dependem de qualificação futura do provedor.

### Eixo F — Admissão inicial e época

Ativação sem grant qualificado termina active/awaiting-auth, sem admissão. Ativação com grant pode admitir na própria transação; não se tornou obrigatório um login adicional após convite. Ledger relaciona ciclo/sujeito/SID/generation/época/prova; SID e captura/evidência não são reciclados. Épocas encerradas só podem ser fechadas uma vez e não são reabertas pelo coordenador. Múltiplas sessões são permitidas, logout tem tombstone individual. Backfill não admite sessões históricas. Estado ativo ou membership isolados não autorizam o novo reader.

### Eixo G — Desativação e reativação

Sequência A/S1 → disable/closed → B/reactivation-pending → grant novo/S2 representada corretamente em fonte no recorte, com conta disabled até finalização. SID de A, refresh, captura pré-B e generation divergente são recusados; role é preservada ao reativar. Pending inicial, terminal, alvo incoerente, própria conta e autoridade insuficiente não satisfazem os predicados. Reset/convite tardio não são caminhos de reativação. Autoridade durável de reativação é revalidada numa única consulta da época (não possui a separação de EXISTS de I03-M1). RN-14 permanece ADMISSION_BLOCKED operacionalmente.

### Eixo H — Consumidores e canais

| Caminho | Classificação após inspeção |
|---|---|
| CurrentAccount + cycleSessionAccountReader | Adaptados em fonte; Auth validado/SID e tupla de admissão são obrigatórios. Snapshot SQL de leitura é único/STABLE. Qualificação operacional pendente. |
| Catálogo estudantil | Adaptado; contexto interno da fábrica e revalidação persistente no SELECT com cinco parâmetros. Mesmo conjunto ativo/publicado para todos os alunos admitidos, disponibilidade de parceiro preservada, sem segmentação. |
| Bind, ativação, função, disable, reactivate e logout novos | Adaptados/contidos; revalidação persistente no coordenador, com finding I03-M1 na conclusão inicial. |
| Guards administrativos que usam CurrentAccount | Compatíveis com a negação do reader antigo; não bastam para certificar uma escrita posterior. Revalidação do writer e binding dependem de I-04. |
| Composição atual de CurrentAccount e provisionamento UID-only | Bloqueados conservadoramente: projeção antiga não fornece admissão; helper read_cycle_account_authority passa a recusar 0A000. Não configurado transporte novo. |
| Leitor/edição administrativos e proteções antigas | Bloqueados nos caminhos SQL que dependem dos helpers de consistência/target/diretório; não migrados integralmente. Dependem de I-04 e qualificação. |
| Cadastro, convites/reconciliação I-02, perfil/foto e lifecycle privados | Permanecem contratos contidos, sem binding/grants operacionais. Algumas funções owner-only ainda validam UUID/conta/membership sem SID; não devem ser descritas como universalmente session-aware ou universalmente recusadas. O bind novo envolve o I-02 com gate de sessão. Fechamento adicional pertence ao I-04. |
| Revogação ALS existente | Compatível como veto complementar, por geração legada/tombstones, sem fornecer admissão por fallback. Owner/FORCE RLS e locks ainda exigem qualificação. |
| REST/RPC/Storage e scripts operacionais | Não qualificados nem autorizados; nenhum fechamento global declarado. |

A fonte de reader/diretório existente mantém supressão de terminais antes de busca/contagem/paginação; os caminhos incompatíveis não foram convertidos em projeção histórica arbitrária. Não se confirmou nova concessão/exposição operacional que tornasse os contratos privados antigos um bypass externo introduzido pelo I-03. Isso não certifica a segurança global de canais futuros.

### Eixo I — Migration, backfill e segurança

Migration é incremental e não altera arquivos históricos. FKs/PKs, retenção de ciclos, namespaces de provas/recibos e guardas foram inspecionados; criação/backfill precedem triggers que exigem recibo, evitando fabricar recibos retroativos. Backfill por identificadores existentes cria estado/época e fatos de abertura, sem alterar contas/perfis/status/função antigos ou criar provas/sessões. Ativos legados precisam de nova autenticação para admissão; disabled/terminal continuam fechados.

Novos objetos privados usam RLS, SECURITY DEFINER com search_path vazio, revogações de PUBLIC/API/cms_* e checagem de owner/ACL; não há grant positivo ou bypass de FORCE RLS. Gate exige visibilidade qualificada; não se aplicou nenhum desses objetos. Owner, ACL efetiva, dependências opcionais ALS e comportamento de triggers continuam NOT_EXECUTED. Não se homologou a sintaxe via parser ou banco. I01-Q01 não foi remediado.

### Eixo J — Concorrência e indeterminação

Locks líderes public.cms_admins/public.accounts e locks NOWAIT/CAS por perfil/slot/época/tentativa/captura coordenam os finalizadores. Autoridades legadas seguem membership → generation e bloqueio de tabelas de tombstones/consumo; conflitos com ordem antiga devem recusar, sem retry automático. Não há lock de banco atravessando callback externo no serviço: captura e conclusão são chamadas separadas com transações próprias.

Guarda final recusa terminalidade/substituição/revogação/expiração, mudança de generation/época e resultado atrasado. Disable ou role-change serializam com finalização. Nova desativação invalida B; terminal fecha época e arquiva vínculo. Não há evidência dinâmica de interleavings, latência/timeout, inversões com todos os writers antigos ou commit perdido em rede. Locks amplos podem recusar alvos independentes. I03-L1 afeta a classificação de recusa terminal, sem tornar recusa em sucesso.

### Eixo K — Findings anteriores

L01/L02/I02-M1/I02-M2 permanecem remediados em fonte e sem qualificação dinâmica. Os arquivos de remediação anteriores permanecem iguais ao HEAD; I-03 não reescreve record/resolve de efeitos externos, não renova desafios expirados/revogados, não elimina partial-effect/evidenceConflict nem dispara nova reserva/resend automático. A nova composição exige desafio elegível mesmo após reconciliação auditável. L03, I01-Q01, TTL operacional e demais findings independentes continuam pendentes. I03-L1 é incompatibilidade nova do adapter, não demonstra perda dos efeitos cumulativos corrigidos em I02-M2.

### Eixo L — Evidências e qualificações

699 PASS históricos = **77 novos (66 cycle-access + 6 CurrentAccount + 5 catálogo) + 622 relacionados**, zero FAIL/SKIP. Comandos completos e exit codes 0 de testes, typecheck geral/estrito e lint permanecem na seção de evidências acima; logs finais ainda puderam ser relidos. Whitespace exit 0 é evidência anterior. **Nenhum desses comandos foi reexecutado nesta revisão.** Dois avisos históricos de lint preservados.

Modelo sintético de persistência reimplementa predicados e não executa a consulta SQL; seu activeAuthority não representa integralmente versão/prazo da autorização durável. Por isso os PASS não excluem I03-M1. Não há regressão para autorizações de versões distintas com emissor revogado.

Dois SQL/seis specs continuam PREPARED/NOT_EXECUTED. Há preparação positiva de ativação/membership/consumo/recibo e rollback, diferentemente de consumption-gate.spec do I-02, apenas negativo. Helpers carregam observações sintéticas como owner; não qualificam Auth ou principal runtime. Specs cobrem consumo, terminal, revogação, substituição, disable/admissão e reativação/exclusão, uma ordem explícita cada.

assert_ok usa IS DISTINCT FROM true, SELECT INTO STRICT e contagens/SQLSTATE em vários pontos; backfill compara EXCEPT ALL nos dois sentidos. Porém assertions de concorrência negativas se limitam frequentemente à ausência de consumo/admissão, sem provar toda a tupla e cardinalidade/estado final; não há matriz completa de executor revogado, bind/cancel nos dois sentidos, expiração e role/generation concorrentes. Reativação/época é verificada em parte por estado e negação de SID; falta contrastar de modo explícito todos os IDs, versões e counters esperados. Essas são lacunas de qualificação, não novos defeitos de produção presumidos. I03-L2 descreve uma fragilidade concreta do teste de rollback.

### Finding I03-M1 — MEDIUM — condições de autorização satisfeitas por registros diferentes

**Fonte:** `supabase/migrations/20261210020000_cycle_activation_admission.sql:175` e `:508`–`:509`.

cycle_completion_authorized(pid,aid) exige prazo e autoridade vigente, mas não exige profile_version=p.version. A conclusão usa esse booleano e um segundo EXISTS que exige versão cadastral/da tentativa, mas não autoridade/prazo desse mesmo registro. A tabela permite várias autorizações da mesma tentativa, identificadas apenas por operation_id.

**Encadeamento estático:** autorização z1 da tentativa T para versão 1, emissor A ainda válido; perfil passa legitimamente a versão 2; autorização z2 de T/versão 2 por B; B é revogado. O primeiro EXISTS pode ser satisfeito por z1; o segundo, por z2. Captura/CAS/identidade/desafio atuais não obrigam um único z a satisfazer escopo e autoridade. Nenhuma autorização válida para a versão 2 precisa existir. O cenário descreve o predicado da fonte; não houve reprodução SQL ou alteração de fixture. Perfil editar-se por um contrato privado/futuro não deve converter autorização de escopo anterior em permissão atual, mesmo sem binding operacional hoje.

**Invariante/consequência:** escopo, versão, prazo e autoridade vigente precisam pertencer à mesma autorização durável; a consulta pode permitir conclusão/ativação usando a combinação de uma aprovação fora de versão com outra revogada. Não é bypass HTTP demonstrado; é defeito do gate persistente novo.

**Impacto:** impede recomendar commit contido e bloqueia a progressão estrutural I-04 até correção/revisão. Integração/release também impedidos; os gates operacionais já estavam bloqueados por razões independentes.

**Recomendação:** unificar a existência de uma autorização integralmente elegível, vinculando perfil/versão/tentativa ao mesmo registro cujo emissor/prazo/gerações são revalidados. Aplicar o mesmo predicado coerente na captura e finalização e preparar regressão negativa para z1/z2, preservando múltiplas autorizações legítimas e RN-06 sem segunda aprovação indevida. Não remediado nesta revisão.

### Finding I03-L1 — LOW — recusa terminal nova é traduzida como conflito

**Fonte:** migration `:415`; `server/cms/postgresCycleAccess.ts:23`.

O coordenador novo lança 22024 para ciclo terminal sem detail. O adapter só traduz 22024 em terminal quando detail='cycle-terminal'; portanto esse caminho volta como conflict após ROLLBACK reconhecido, enquanto o modelo sintético retorna terminal. A resposta permanece negativa e não apaga efeitos externos conhecidos, mas perde a distinção terminal/conflito prevista no resultado do serviço.

**Impacto:** isoladamente não impede commit contido; deve ser alinhado antes de binding/qualificação I-04 e integração/release. **Recomendação:** alinhar detalhe e classificação por etapa, preservando COMMIT indeterminado e as correções L02. Adicionar contraste específico do coordenador novo quando houver autorização para remediar. Não corrigido.

### Finding I03-L2 — LOW — teste de rollback pode aceitar erro anterior à injeção

**Fonte:** `supabase/tests/cycle-access/qualification.sql:25` e `:28`.

Trigger de injeção usa P0002, o mesmo SQLSTATE de NO_DATA_FOUND de SELECT INTO STRICT nos helpers/coordenador. O bloco captura qualquer no_data_found e não prova que o trigger de admissão foi alcançado. Uma falha anterior dessa classe pode ser tratada como injeção esperada e deixar pending/sem membership/sem consumo, satisfazendo as assertions sem exercitar o rollback após os efeitos que se pretendia qualificar. Também faltam assertions explícitas de desafio e evidência/prova pós-falha.

**Impacto:** lacuna de precisão do artefato preparado, não prova de falha de atomicidade; isoladamente não impede commit contido. Precisa ser corrigida antes de usar essa execução futura como evidência de qualificação e antes de integração/release. **Recomendação:** distinguir inequivocamente a falha injetada e sua origem, e comparar os componentes transacionais antes/depois. Teste mantido NOT_EXECUTED e sem modificação nesta revisão.

### Inventário candidato e seleção documental

Inventário nominal recuperado e conferido: **30 caminhos =16 novos +14 modificados**, exatamente as listas da seção Inventário nominal acima. Candidato não significa aprovado: commit está impedido por I03-M1. Não existe necessidade de adicionar caminho novo nesta revisão. No roadmap, selecionar futuramente apenas as seções de implementação I-03 e desta revisão, excluindo R2/hunks anteriores; nos demais documentos preservar a origem de cada apêndice. docs/cms-local-database-validation.md continua excluído. Não houve staging.

### Integridade e recuperação delimitada

HEAD/árvore/branch conferidos localmente com os valores do baseline; índice vazio; 260 não rastreados =244 anteriores +16 I-03. Manifestos recuperáveis: `/tmp/cms-i03-resumed-integrity.json` e `/tmp/cms-i03-final-integrity.json`; os 244 caminhos, por nome e SHA-256, correspondem integralmente a ambos, sem ausente/divergente. Eles provam desde a retomada/fechamento I-03, não desde o início da implementação.

Referência I-02 em documento aponta `/tmp/cms-i02-before.json`; também verificados de forma delimitada nomes de manifestos do commit e `/tmp/cms-i02-remediation-validation.json`. Nenhum manifesto I-02 recuperável encontrado nos temporários pertinentes ou pelos nomes no repositório. git show HEAD confirma o commit I-02/28 caminhos, mas Git não guarda os 244 não rastreados e não substitui seus hashes anteriores. Não houve busca indiscriminada, recuperação extensa ou reconstrução artificial de evidências. **Integridade retrospectiva desde o início continua não comprovável nesta revisão.** Isso não é demonstração de perda/alteração.

Snapshot exclusivo desta revisão: `/tmp/cms-i03-review-before.json`, com hashes dos caminhos rastreados/não rastreados existentes; conferência final autoriza mudança somente nos apêndices de revisão deste documento e do roadmap. R2, exclusões, documento local de validação e todos os fontes/migrations/testes/qualificações permanecem intactos durante esta revisão. Migrations históricas rastreadas sem diff no HEAD; históricas não rastreadas constam dos 244 comparados. vercel.json igual ao HEAD com git.deploymentEnabled da branch false. Confirmação de configuração Vercel externa não foi feita nem inferida.

### Classificações preservadas e próxima intervenção

RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; ADMIN_USER_LIFECYCLE PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 integrados NOT_EXECUTED; preparação ambiental integrada/L-02F suspensas; F07 não iniciado. DA-01..04 e RN-01..15 sem alteração. L01/L02/I02-M1/I02-M2 remediados em fonte/DB pendente; L03, I01-Q01, TTL e demais findings independentes mantidos.

Próxima intervenção única recomendada: **remediação dirigida de I03-M1, com regressões proporcionais e nova revisão**, somente após autorização expressa; os LOW podem ser incluídos se o proprietário os autorizar. Nenhuma implementação ou qualificação I-04 iniciada. Aguardar revisão e autorização, sem commit/push, ambiente ou release.


## Remediação e reavaliação dirigida de I03-M1/I03-L1/I03-L2 — 11/12/2026

`I03-M1 = REMEDIATED_IN_SOURCE`.
`I03-L1 = REMEDIATED_IN_SOURCE`.
`I03-L2 = REMEDIATED_IN_PREPARED_QUALIFICATION`.
`ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION_REMEDIATION = PASS`.
`ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION = IMPLEMENTED_CONTAINED`.
`ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION_REVIEW = READY_FOR_CONTAINED_COMMIT`.
`INCREMENT_04_STRUCTURAL_READINESS = CONDITIONAL`.

Estas classificações substituem PARTIAL/REMEDIATION_REQUIRED/BLOCKED da revisão anterior, preservada como histórico. A prontidão I-04 não é READY: faltam qualificação PostgreSQL/Auth, confirmação de owner/RLS/ACL e fechamento/revalidação de todos os canais pertinentes. I-04 não foi iniciado. Nenhuma autorização de commit, push, integração ou release decorre desta remediação.

### Escopo e baseline

Somente os três findings, testes diretamente afetados, reavaliação focal e estes dois apêndices documentais. Baseline confirmado localmente: branch staging/current-account, HEAD 4988e08f2fa537cc3e3612ac45c145e5f244cb86 e árvore 1be8e05f98e49d1bd804960cff54bccb91a8d487, índice vazio; 260 não rastreados (244 anteriores/16 I-03), 30 candidatos. Último remoto 89a0f266955dd8c49b499e2034b2b6b5c5ed8079 é somente referência histórica, sem consulta. Snapshot anterior `/tmp/cms-i03-remediation-before.json` registra hashes, nomes e textos documentais anteriores.

Manifestos recuperáveis da retomada/fechamento I-03 novamente correspondem aos 244 por nome e hash; **não comprovam retroativamente desde o início do incremento**. Essa limitação permanece. Não houve nova busca por manifestos I-02 ou investigação ambiental.

### I03-M1 — causa, correção e correlação integral

Causa: dois EXISTS independentes permitiam satisfazer autoridade/prazo com z1 e versão com z2. O helper passa a receber expected_profile_version e exige, no mesmo registro z:

- Identidade lógica da autorização por operation_id, associada ao recibo persistente da operação de bind correspondente.
- Mesmo executor/actor_user_id, vínculo corrente de seu ciclo, conta ativa administrativa, membership ativo, fase elegível e gerações/época autorizadas, incluindo veto da geração legada/terminalidade.
- Mesmo ciclo-alvo/perfil e igualdade entre versão atual, versão autorizada e versão esperada.
- Mesma intenção, tentativa/versionamento e proveniência; tentativa confirmada, não substituída e vigente.
- Mesmo alvo/sujeito, ciclo, versão, intenção e tentativa no snapshot do recibo de bind, além de prazo/criação válidos.

O identificador da autorização é a operação administrativa de bind, **não** o ID distinto da conclusão automática. O novo finalizador não aceita operação/ator fornecidos pelo cliente como capacidade; revalida o registro durável integral. A correlação não foi resolvida escolhendo arbitrariamente primeira/última linha: basta existir pelo menos uma autorização completa ainda elegível; linhas históricas incompatíveis não fornecem partes de outra autorização.

Captura e conclusão inicial usam exatamente o mesmo helper integral com p.version. O EXISTS independente por versão foi retirado. Permanecem CAS, locks líderes/de autoridade/perfil/tentativa/captura, cardinalidade, unicidades, retenção de recibos e transação própria. O gate de reativação diretamente relacionado já revalidava sua autorização/época em uma única consulta correlacionada; não apresentava o padrão e não foi alterado. Nenhuma auditoria geral foi reaberta.

RN-06 preservada: com autorização integral vigente, ativação válida não exige outro bind/aprovação. Vinculação/reconciliação administrativas continuam distintas da elegibilidade do callback automático. Uma autorização revogada/fora de escopo não é promovida por histórico ou UUID isolado. Não foi criada delegação implícita ou permissão operacional.

### I03-L1 — contrato terminal alinhado

O novo coordenador agora acompanha seu 22024 de ciclo terminal com detail='cycle-terminal', exatamente o discriminador que o adapter existente já exige. Não foi necessário alterar a taxonomia ou o adapter de produção. 22024 de outros contextos/sem detail continua conflito; 42501 continua recusa de autoridade e 23514 conflito conhecido. COMMIT com erro terminal ou ausência de ACK de ROLLBACK permanece indeterminado, sem retry/reabertura. Nenhuma mudança nas composições de efeitos externos/L02/I02-M1/M2.

### I03-L2 — rollback preparado sem aceitar falha prematura

A injeção passa a usar SQLSTATE exclusivo I3F01, mensagem I03_ADMISSION_FAULT_REACHED e detail com operation_id exato. Antes de emitir esse erro, o trigger verifica que conta ativa, membership, prova correlacionada, consumo do desafio/evidência e recibo já foram alcançados na mesma transação. Falha de precondição usa outra classe e não é aceita como injeção.

O bloco preparado valida fixture/perfil com INTO STRICT, existência/estado de conta e desafio, vínculo corrente único e autorização integral. Captura é feita antes do sub-bloco de finalização, dando um operation_id conhecido. Somente I3F01 é capturado; GET STACKED DIAGNOSTICS verifica mensagem e detalhe. NO_DATA_FOUND inesperado propaga como falha, assim como demais erros.

Snapshot de efeitos compara linhas completas ordenadas antes/depois: conta por ciclo, perfil, membership, estado/generation/épocas/períodos, vínculo, autorizações, capturas, provas, admissões, verificação, consumo, desafios e recibos. Captura anterior ao ponto de falha deve permanecer; nada da conclusão pode consolidar. Assertions adicionais exigem exatamente um desafio issued e ausência de verificação/prova/recibo parcial. NULL/linha ausente/cardinalidade inesperada não satisfazem assert_ok. Cenários positivos originais de ativação/consumo permanecem. **Remediação do artefato preparado, sem execução ou qualificação dinâmica PostgreSQL.**

### Regressões preparadas antes das correções e reprodução

Primeiro foram adicionadas regressões no arquivo existente tests/cycle-access.test.ts. Execução contra a fonte anterior: 90 testes, **86 PASS/4 FAIL esperados**, zero SKIP, exit 1. Falhas: dois contrastes estáticos do gate SQL, tradução terminal no adapter com erro derivado do contrato textual do novo coordenador e contraste estático do cenário de rollback. Não se descreve isso como execução de SQL.

O contraste lógico/sintético da combinação z1 antiga válida/z2 atual revogada foi efetivamente executado: quantificadores separados aceitam, predicado integral recusa. Não é um interpretador SQL nem reprodução dinâmica do banco. Matriz sintética cobre uma autorização elegível, versão antiga, atual revogada, combinação exata, executores distintos, operação/recibo divergentes, alvos/ciclos/intenções/tentativas diferentes, versão esperada, prazo, ausência de autorização e ausência de recibo. Identificadores incompatíveis são contrastes negativos; não foram inseridos em relações reais violando FKs para fabricar estados impossíveis.

Modelo sintético da persistência foi ajustado no ponto afetado para registrar escopo de versão/tentativa. Exercícios do serviço contido verificam recusa sem efeitos do alvo quando a versão muda, revogação do executor após captura e ativação automática válida sem outro bind. O modelo continua não sendo PostgreSQL.

### Qualificação SQL e spec concorrente — NOT_EXECUTED

qualification.sql inclui matriz preparada usando registros realmente emitidos pelos comandos privados sintéticos: autorização A para versão 1, evolução owner-only da versão cadastral de fixture, bind B para versão 2 e revogação de B. Exige recusa tanto na captura quanto na conclusão e compara os efeitos do alvo. Há contrastes de versão/target/ciclo/tentativa e autorização atual isolada revogada. Subtransações com sentinel exclusivo desfazem cada variação, preservando as fixtures para os cenários positivos. A evolução de versão é fixture de banco, não um novo binding de edição nem qualificação do editor operacional.

activation-revoked.spec mantém uma ordem preparada e adiciona revogação do executor entre captura e conclusão, contraste NOWAIT durante a transação de revogação e recusa após COMMIT. Uma nova autorização explícita por B, exigida porque A foi revogado, restaura apenas o escopo permitido; a sequência original de revogação do desafio continua sendo verificada. Não restaura desafio revogado e não introduz retry automático de produção.

Inventário de qualificações permanece **dois SQL principais e seis specs**, com fixtures/helpers de suporte: somente qualification.sql e activation-revoked.spec foram alterados. Todos NOT_EXECUTED, inclusive backfill e demais specs. Não houve PostgreSQL, parser, migration, backfill ou isolationtester. L03 e I01-Q01 permanecem fora desta intervenção.

### Validação executada e recorte

Não foram repetidos automaticamente os 699 testes. Rodada final: **327 PASS =27 novos +300 relacionados**, zero FAIL/SKIP. Desses, 93 são de cycle-access (66 anteriores/27 novos) e 234 das suítes relacionadas de proveniência/convite/perfil. O recorte cobre o arquivo diretamente modificado, invariantes de ativação/admissão/reativação e as composições de recusa/efeitos/indeterminação corrigidas anteriormente em L02/I02-M1/M2. Consumidores CurrentAccount/catálogo não sofreram alterações de produção nesta remediação; não se repetiram suas campanhas.

| Etapa | Comando | Exit | Resultado |
|---|---|---:|---|
| Reprodução antes das correções | node --test tests/cycle-access.test.ts | 1 | 86 PASS/4 FAIL esperados/0 SKIP |
| Verificação intermediária após correção | node --test tests/cycle-access.test.ts | 0 | 90 PASS/0 FAIL/0 SKIP; não somados à rodada final |
| Rodada final | node --test tests/cycle-access.test.ts tests/auth-identity-provenance.test.ts tests/admin-invitation-orchestration.test.ts tests/user-profile-persistence.test.ts | 0 | 327 PASS/0 FAIL/0 SKIP |
| Typecheck geral | npm run typecheck | 0 | Aprovado |
| Typecheck estrito | Comando integral abaixo | 0 | Aprovado |
| Lint | npm run lint | 0 | Somente dois avisos históricos |
| Whitespace rastreado | git diff --check | 0 | Aprovado |
| Whitespace/EOF dos 30 caminhos candidatos | Verificação local por leitura dos bytes, trailing whitespace/EOF e marcadores de conflito | 0 | Aprovado |

```sh
./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --skipLibCheck --noUnusedLocals --noUnusedParameters tests/cycle-access.test.ts
```

Lint: no-control-regex em server/cms/postgresStudentProvisioning.ts:19 e server/cms/studentProvisioning.ts:120, ambos históricos; nenhum aviso novo. Logs temporários `/tmp/cms-i03-remediation-reproduction.log`, `-targeted.log`, `-tests-final.log`, `-typecheck-final.log`, `-strict-final.log` e `-lint-final.log`, sem garantia de retenção. Falhas esperadas de reprodução não são falhas finais e PASS intermediários não são somados.

### Reavaliação técnica dirigida

Os três findings estão tratados no nível autorizado. Não se identificou novo defeito material impeditivo no recorte corrigido. Autoridade, escopo e versão não podem mais ser satisfeitos por linhas diferentes; captura/finalização têm o mesmo gate e consumidores foram atualizados. A operação automática continua baseada em autorização durável integral, sem segunda aprovação indevida. Terminalidade e indeterminação permanecem negativas; nenhuma recusa foi transformada genericamente em sucesso ou ausência de efeito externo.

Históricos, generation/época, múltiplas sessões, ledger de consumo, reativação pendente e bloqueio de refresh/sessões anteriores não foram enfraquecidos. Guardas/ACL/RLS/owner/search_path, constraints/locks e ausência de grants/bindings permanecem; nenhuma migration histórica foi alterada. Conclusões favoráveis dos demais eixos permanecem nos limites estáticos/sintéticos já explicitados, sem repetição da auditoria dos doze eixos.

Pendências independentes: qualificação efetiva PostgreSQL/Auth/COMMIT/concorrência, principal/owner/FORCE RLS, fechamento de canais em I-04, L03, I01-Q01, política operacional de TTL e findings históricos independentes. Os cenários preparados e PASS sintéticos não encerram essas pendências. Não se demonstrou atomicidade distribuída nem revogação de todos os tokens externos.

### Inventário desta intervenção e candidatos

Seis caminhos modificados nesta remediação:

- supabase/migrations/20261210020000_cycle_activation_admission.sql
- tests/cycle-access.test.ts
- supabase/tests/cycle-access/qualification.sql
- supabase/tests/cycle-access/activation-revoked.spec
- docs/account-activation-admission-and-reactivation-contained.md
- docs/mvp-readiness-and-prioritized-roadmap.md

Nenhum caminho novo; inventário candidato atualizado permanece 30 (16 novos/14 modificados). Listagem nominal abaixo; seleção documental futura deve incluir somente os apêndices I-03 e suas revisões/remediação, preservando R2 e exclusões. A classificação READY_FOR_CONTAINED_COMMIT não autoriza executar staging/commit.

Novos (16):

- `server/cms/observedCycleAuthentication.ts`
- `server/cms/cycleAccess.ts`
- `server/cms/postgresCycleAccess.ts`
- `supabase/migrations/20261210020000_cycle_activation_admission.sql`
- `tests/cycle-access.test.ts`
- `supabase/tests/cycle-access/activation-revoked.spec`
- `supabase/tests/cycle-access/activation-substituted.spec`
- `supabase/tests/cycle-access/activation-terminal.spec`
- `supabase/tests/cycle-access/admission-disabled.spec`
- `supabase/tests/cycle-access/backfill.sql`
- `supabase/tests/cycle-access/concurrent-consumption.spec`
- `supabase/tests/cycle-access/fixtures.sql`
- `supabase/tests/cycle-access/helpers.sql`
- `supabase/tests/cycle-access/qualification.sql`
- `supabase/tests/cycle-access/reactivation-terminal.spec`
- `docs/account-activation-admission-and-reactivation-contained.md`

Modificados (14):

- `server/cms/currentAccount.ts`
- `server/cms/studentCatalog.ts`
- `server/cms/studentCatalogQuery.ts`
- `tests/cms-current-account.test.ts`
- `tests/student-catalog-reader.test.ts`
- `tests/account-activation.test.ts`
- `tests/admin-account-protection.test.ts`
- `tests/admin-user-edit.test.ts`
- `tests/admin-user-list-reader.test.ts`
- `docs/auth-contract-feasibility-and-architecture.md`
- `docs/auth-identity-provenance-and-invitation-attempts-contained.md`
- `docs/account-activation-and-admission-contained.md`
- `docs/admin-user-lifecycle-contained.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`

### Integridade e estado final

Hashes dos 244 originais preservados durante a intervenção e iguais aos manifestos recuperáveis I-03; 260 não rastreados e inventário de 30 candidatos mantidos. Snapshot anterior desta remediação confere todos os caminhos restantes; somente os seis acima mudaram. Textos documentais anteriores permanecem prefixos exatos, inclusive R2, revisão e demais exclusões. docs/cms-local-database-validation.md intacto. Migrations históricas rastreadas sem diff em HEAD; históricas não rastreadas preservadas nos 244. vercel.json igual ao HEAD e deployment da branch false. HEAD/árvore/branch e índice vazio preservados; um commit local depois da última referência remota histórica, sem consulta remota. Limitação retrospectiva inicial do I-03 preservada explicitamente.

RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; ADMIN_USER_LIFECYCLE PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 integrados NOT_EXECUTED; preparação ambiental integrada/L-02F suspensas; F07/I-04 não iniciados. DA-01..04/RN-01..15 e remediações L01/L02/I02-M1/M2 em fonte preservadas, dinâmica pendente. Sem credenciais, Auth/Storage real, serviços, SQL, instalações, grants/bindings, staging/commit/push ou autorização operacional/release.

Próxima intervenção única recomendada: **commit local seletivo dos 30 caminhos/hunks revisados**, somente após revisão do proprietário e autorização expressa, levando em conta a limitação de integridade retrospectiva documentada. Não iniciar I-04 ou outra implementação.
