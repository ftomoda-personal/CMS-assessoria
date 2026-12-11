# Incremento 02 — proveniência Auth e tentativas de convite

10/12/2026. `AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS = IMPLEMENTED_CONTAINED`.

Implementação em fonte, com evidência exclusivamente sintética e validação dirigida. PostgreSQL/Auth/Storage não executados. Nenhum endpoint, grant operacional, cliente Auth novo, envio real ou admissão. Incrementos 03/04 não iniciados.

## Baseline, autorização e integridade inicial

CMS-assessoria, branch staging/current-account, HEAD local 89a0f266975dd8c49b499e2034b2b6b5c5ed8079 e árvore 7c327358b105c7c762e49975dfdf79fa410aefd7 confirmados localmente. Último HEAD remoto confirmado é o mesmo, apenas como informação histórica: nenhuma consulta remota nesta intervenção. Índice vazio, 244 não rastreados originais, hunks R2 e alterações excluídas preservados. Snapshot anterior: `/tmp/cms-i02-before.json`, com hashes e textos anteriores de arquitetura/roadmap. Comparação inicial com o snapshot do push anterior confirmou a integridade de todos os arquivos inventariados.

DA-01..04 e RN-01..15 aprovadas permanecem vigentes. O proprietário informou manualmente que não houve deployment após o push, que o último continua em 16/11/2026 e que as proteções estão intactas. Não houve consulta Vercel; esta é evidência humana, não observação automatizada.

## Solução estrutural escolhida

O Incremento 01 separou a identidade do ciclo, mas public.accounts.user_id e os UNIQUE dos perfis/links continuavam acoplando conta e sujeito. Reutilizar o sujeito exigiria reabrir a linha terminal ou infringir essas unicidades.

A composição aditiva mantém **profile_id como PK canônica** e introduz:

| Relação privada | Responsabilidade |
|---|---|
| cycle_accounts | Estado/função da conta por ciclo; usa o próprio cycle_id, sem UUID Auth artificial. legacy_account_user_id é referência explícita, opcional e única à linha anterior |
| cycle_auth_links | Vínculo ciclo↔sujeito Auth por FK real; histórico preservado, UNIQUE parcial de subject_id WHERE is_current |
| cycle_memberships | Membership corrente associado ao par ciclo/sujeito; backfill somente dos memberships já existentes |
| cycle_reconciliation_decisions | Decisão sintética explícita, executor, origem histórica, versão e prazo; não é autorização de acesso |
| cycle_evidence_bindings | Referência única de evidência, propósito e tupla ciclo/intenção/tentativa/versão; não aceita reaproveitamento entre tentativas |
| cycle_invitation_provenance | Extensão da tentativa existente, origem, sujeito, efeito externo, referências de identidade e aceitação distintas |
| cycle_invitation_challenges | Digest, validade e estado CMS; nenhum segredo bruto |
| cycle_invitation_verifications | Verificação qualificada sintética de uso único por tentativa, sujeito, perfil/versão e prazo |
| cycle_identity_operation_receipts | Recibos por operação/etapa, sem payload secreto; reserva e registro compartilham correlação mas não se confundem |
| cycle_invitation_consumptions / cycle_activation_receipts | Contratos persistentes para consumo/recibo da futura transação final, sem escritor de ativação neste incremento |

Um slot de cycle_accounts sem sujeito vinculado representa o estado cadastral ainda pendente. Não cria uma identidade de autenticação. Nomes/foto continuam exclusivamente no perfil correspondente; tentativas na relação original admin_invitation_attempts. Um novo ciclo recebe dados explícitos de sua própria intenção e fica pending, sem membership, sessão ou privilégio herdado.

Para ciclos antigos, o estado é compatibilizado com a conta original por referência explícita; para ciclos novos reconciliados, legacy_account_user_id e user_profiles.account_user_id permanecem NULL. O sujeito é conhecido apenas pelo vínculo novo. Assim, a mesma identidade Auth pode constar em vários vínculos históricos, mas somente um vigente. A linha terminal original não muda de identidade/estado e não é usada como conta do ciclo novo.

Não foi alterada a PK/FK de public.accounts, a unicidade dos perfis/links anteriores ou a guarda terminal histórica. Alterar a PK de accounts exigiria migrar também referências de memberships/ALS e consumidores; a composição escolhida preserva essas relações e permite bloquear os canais ainda incompatíveis. Não é um segundo autenticador nem uma segunda cópia de perfil.

## Migration e backfill preparados

`supabase/migrations/20261210010000_auth_identity_provenance.sql` — **UNAPPLIED / NOT_EXECUTED**. Requer cadeia integral até I-01, owner comum e visibilidade completa qualificados, com as contenções de RLS/ACL existentes.

Backfill por IDs existentes: perfil→conta e intenção, sujeito da conta vinculada, membership já persistido e terminalidade por profile_id. Não relaciona linhas por igualdade de email, não cria Auth, não ativa contas nem inventa eventos históricos. evidence_mode=historical-id-backfill descreve a origem relacional do vínculo, não uma prova de criação Auth.

A migration conserva contas, perfis, nomes, fotos, links, tentativas, recibos, terminais e claims antigos. Inicializa vínculos terminais como históricos não vigentes e copia somente memberships existentes. Gates e asserts rejeitam órfãos, ausência de perfil, divergências de estado, referências incompatíveis ou sobreposição vigente. BEGIN/COMMIT abrangem DDL/backfill/guards/ACL; falha aborta a evolução sem escolher registros arbitrariamente.

Única substituição de índice: admin_invitation_one_live passa a excluir cms_superseded. A coluna nova tem default false; novas tentativas não podem começar superseded. O índice continua admitindo uma tentativa CMS elegível por intenção. A supersessão só é permitida para resultado anterior conhecido (failed/expired/confirmed), conserva o estado externo original e não libera processing/partial/uncertain para resend. As demais PKs/FKs/constraints históricas não são removidas. A nova FK Auth usa RESTRICT para preservar referências; não se enfraquece a FK anterior.

Triggers sincronizam estado/membership antigos somente por referência de conta/ciclo; não transferem membership a outro ciclo do mesmo sujeito. Terminalidade arquiva o vínculo vigente e revoga desafios ainda progressíveis na mesma transação da liberação de email. As guardas proíbem restauração do vínculo histórico, retarget de ciclo e alteração das evidências/recibos imutáveis. RLS habilitada e ACLs revogadas nos novos objetos; owners/FORCE RLS anteriores não são alterados e nenhum runtime é provisionado.

## Reconciliação e fronteira de confiança

| Situação | Tratamento |
|---|---|
| A — ausência conhecida | Prova sintética privada e reconsulta completa de Auth na reserva; erro/omissão não viram ausência |
| B — cadastro não terminal de outro ciclo | Claim/vínculo vigente bloqueiam duplicidade |
| C — sujeito anteriormente vinculado a terminal | Comando privado explícito, origem por cycle_id + sujeito, terminal/claim históricos e prova qualificada sintética; nunca por email apenas |
| D — Auth sem cadastro CMS | Requer decisão explícita unmanaged-qualified; não associa automaticamente nem aceita existência no SDK como prova |
| E — divergência | Recusa; não troca sujeito previamente observado |
| F — incompleto/contraditório/indeterminado | Bloqueio/reconciliação, sem retry ou compensação destrutiva |

`reserve_reconciled_cycle_registration` é contrato SQL **owner/private, sintético**, que revalida administrador, origem/estado, identidade exata, disponibilidade cadastral, dados separados de nome/sobrenome e evidência temporal. Cria intenção/perfil próprios, slot pendente e decisão de reconciliação na mesma transação. A opção de foto apenas registra solicitação própria; não herda/upload foto. Não possui endpoint nem composição operacional de cadastro. O gateway normal continua disponível para A; não se libera RN-13 operacionalmente.

A decisão histórica registra a versão de origem; a reserva exige CAS da versão atual e observação fresca. Uma mudança de foto/nome no mesmo ciclo não é tratada como nova identidade nem invalida, isoladamente, toda a autorização original de cadastro. Estado/posse/sujeito/prazo continuam revalidados. Não se usa o UUID histórico de administrador como permissão atual.

`createSyntheticIdentityAuthority` é a única fábrica aceita pelo novo serviço; produz cápsulas opacas em WeakMap, vinculadas a propósito, tupla, sinal de requisição e prazo. A observação é consumida em memória uma vez, e a fábrica recusa referência já emitida. O banco preserva unicidade de referência entre operações/propósitos/ciclos/tentativas. Objetos SDK, JSON do cliente, igualdade de email ou interfaces estruturalmente parecidas não qualificam evidência.

Isso prova a proveniência **da composição sintética**, não a veracidade operacional do Supabase. O contrato SQL aceita observações de uma futura composição privada e confiável; shape/mode='synthetic-only' não são credenciais ou prova Auth. Não conceder EXECUTE ao frontend nem promover a fábrica sintética para gateway real. Criar/consultar Auth real e resolver a evidência operacional seguem bloqueados até qualificação/autorização próprias.

O novo serviço não registra automaticamente cadastros a partir de um email: seu fluxo de convite exige cycle_id previamente persistido. A construção reconciliada é o comando SQL privado separado acima, sem binding runtime. O reencontro do sujeito exato do **mesmo ciclo vigente** usa owned-current, correlacionado ao vínculo já qualificado e tentativa anterior; não é reconciliação automática de outro cadastro.

## Desafio criptográfico e validade

Node crypto existente: randomBytes(32), **256 bits**, representação base64url canônica sem padding (43 caracteres), SHA-256 com domínio/versionamento e tupla cycle_id/registration_id/attempt_id/versão. Nenhum algoritmo próprio. O sujeito ainda desconhecido na reserva é vinculado posteriormente pelo ledger de proveniência e verificação Auth exata; o desafio nunca autoriza escolher outro sujeito.

O segredo bruto existe somente em cápsula WeakMap e na memória do gateway sintético durante handoff único. A cápsula não serializa o segredo. Reserva durável guarda apenas digest e tempos antes de qualquer handoff; sem COMMIT reconhecido não há dispatch. Confirmação sem retirada da cápsula resulta em reconciliação, não emissão confirmada. Finalmente/abort descartam material ainda não entregue. Não há logging de payload, link, token ou resposta Auth bruta; receipts/resultados administrativos não contêm o desafio.

Verificação local calcula digest com o mesmo contexto e usa timingSafeEqual. Aceita somente segredo canônico de 32 bytes, issuedAt<=agora<expiresAt e estado elegível. Dados brutos não entram no comando SQL. Hash/identificadores necessários ao verificador ficam na fronteira privada; resultado externo contém somente espécie, operação/tentativa e disposição de efeito.

TTL é **parâmetro explícito de contrato**, entre 1 segundo e 24 horas; não foi escolhida validade operacional de produto. Testes TS usam relógio controlado e 5 segundos; SQL/specs usam prazos sintéticos declarados. Evidências também têm intervalo limitado, com relógio do servidor e nova checagem clock_timestamp no banco. Não há tolerância permissiva a skew: inconsistência temporal bloqueia. TTL operacional, prazos de reconciliação e configuração/monitoramento dos relógios precisam de decisão/qualificação antes de binding.

## Máquina de tentativas, efeitos e desafios

Estados distintos são preservados:

- Reserva confirmada persiste tentativa processing e desafio reserved; não é envio.
- Identidade conhecida sem aceitação do convite permanece partial/uncertain, com efeito confirmado preservado; não é convite preparado para conclusão.
- Aceitação qualificada sintética registra subject/provider_reference e acceptance_reference, tentativa confirmed e desafio issued; não prova entrega de email.
- Resultado indeterminado mantém desafio uncertain e impede resend. No-effect exige prova específica, sem contrariar efeito anterior conhecido.
- Resend é nova tentativa e novo segredo; supersede a anterior no CMS sem reescrever seu estado externo ou afirmar revogação de links Supabase.
- Verificação exige tentativa vigente, vínculo/sujeito, digest, prazo, versão esperada e prova Auth sintética distinta; grava evidência e estado verified.
- Revogação/expiração/terminalidade impedem uso posterior. Expiração é checada pelo tempo mesmo sem materializar previamente o estado expired; há helper privado de expiração sem efeitos externos.
- verified não significa consumed, senha inicial definida, active ou sessão admitida.

Cada escrita é transação nova em PostgresConnector/Session, com identidade proposta cms_identity_invitation_runtime, RC, timeout/search_path locais e ACK COMMIT/idle. O papel não foi criado/concedido. Receipt retorna action/actor/operation e snapshot exatos, validados antes e depois da persistência. Conflito de operação/evidência exige reconciliação; não há replay automático de recibo como autoridade.

O segredo não é bearer do CMS, substituto de autenticação ou prova de senha. Verificar um desafio qualificado também não comprova definição inicial de senha. O consumo da evidência de gateway em memória não é consumo transacional do desafio de negócio.

## Consumo único preparado para o Incremento 03

consume_verified_cycle_invitation trava tupla/perfil/conta/tentativa/evidência, revalida current binding, versão do perfil/tentativa, expiração e ausência de terminal. Exige estado active, membership coerente e um cycle_activation_receipts correspondente **na mesma transação**; constraints/guards recíprocos impedem recibo final sem consumo ou consumo sem recibo. PK de evidência e UNIQUE de tentativa/operation impedem segundo consumo.

Não existe neste incremento escritor de ativação final. Guardas recusam tornar active um slot novo não legado e recusam inserir seu membership. Portanto o consumo positivo permanece inacessível pelo novo fluxo: erro conservador preserva verified, sem consumo antecipado. A futura transação do Incremento 03 deverá qualificar convite/senha/autenticação observada, autoridade de conclusão e época, e coordenar conta/membership/consumo/recibo. Não poderá tratar evidência synthetic-only como Auth operacional.

A futura RN-06 continua sem segunda aprovação manual de ativação: as operações administrativas explícitas de reconciliação/vinculação deste incremento não são uma nova aprovação de cada conclusão. Não foi criada autoridade delegada implícita para um callback; esse canal fica bloqueado até o contrato confiável do Incremento 03.

## Consumidores e compatibilidade

| Caminho | Situação resultante |
|---|---|
| Cadastro A | Reserva anterior e perfil/claim preservados; trigger cria slot do ciclo. Sem identidade Auth automática |
| Cadastro C/D | Novo contrato privado de registro reconciliado; cria dados próprios com sujeito ainda não admitido. Sem endpoint, callback ou composição Auth real |
| Convite/proveniência | Novo serviço/adapter/coordenador por ciclo; origem/aceitação/verificação/recibos separados; não usa email como chave de identidade |
| Vinculação | cycle_auth_links por ciclo/sujeito, unicidade vigente; não cria public.accounts fictícia nem altera linha terminal |
| Ativação antiga | Migration desabilita progressão link/activate do coordenador antigo (inspect histórico preservado). Sem caminho antigo para contornar desafio/consumo; evolução final pertence ao Incremento 03 |
| Convite antigo | Progressão antiga desabilitada após a migration; resultados tardios exigem reconciliação, não fallback para convite sem desafio. L02 e evidências históricas continuam distinguíveis |
| CurrentAccount/read administrativo | Funções existentes e fontes de provisionamento passam a usar read_cycle_account_authority: escolhe somente vínculo vigente. Novo ciclo retorna pending sem membership, portanto sessões antigas não ganham acesso |
| Membership/gestão legados | Sincronizados por referência do ciclo legado; funções antigas não escolhem arbitrariamente um ciclo novo pelo sujeito. Manutenção owner e writers fora do protocolo não são declarados seguros globalmente |
| Lifecycle | Cancelamento do novo ciclo vinculado é adaptado por perfil/versão e sujeito vigente; arquiva vínculo/revoga desafios/libera claim. RN-14 continua bloqueada; não há nova transição para active |
| Leitor administrativo/editor | Projeções antigas são bloqueadas quando não podem representar novo vínculo, evitando mostrar conta como intenção ou selecionar histórico. Projeção completa por novo account slot é dependência restante antes de exposição |
| Perfil/foto | Dados próprios preservados e nenhuma herança. Caminhos anteriores incompatíveis são bloqueados por alvo após proveniência/vínculo novo; extensão da projeção/foto do ciclo novo permanece gate posterior |
| Catálogo estudantil | Canal direto legado exige compatibilidade; sujeito reusado com vínculo novo não é lido através da conta antiga. Nenhum aluno novo é admitido agora; critérios comuns de oferta ativa/publicada/parceiro preservados |
| Scripts de provisionamento | Apenas corpo dos readers atualizado; nenhum script executado ou grant novo criado |
| Manutenção/DDL/legado opcional | Gates anteriores mantidos; não se afirma cobertura de instalação posterior, bypass privilegiado ou todos os writers históricos |

Bloqueios de projeção/perfil/catálogo são intencionais: não converter UUID Auth em seleção arbitrária de um ciclo histórico. Antes de exposição, os consumidores terão de usar a conta/ciclo vigente e a futura admissão comum. Isso não autoriza iniciar o Incremento 04. Asserts globais conservadores e repetição dos triggers diferidos podem indisponibilizar outros alvos diante de corrupção e têm custo ainda não qualificado.

## L02 — remediação em fonte

`L02 = REMEDIATED_IN_SOURCE`, **qualificação dinâmica NOT_EXECUTED**.

Nos adapters antigos de convite e perfil, 22024 é tratado somente durante o statement coordenador efetivamente chamado, em sessão nova pertencente ao adapter, após ROLLBACK reconhecido. Não foi adicionado à lista global de erros conhecidos. 22024 em COMMIT, rollback sem ACK, sessão herdada ou transporte sem confirmação continuam incertos. O adapter de convites também deixa de tentar rollback de sessão herdada.

A nova resposta terminal-refusal afirma somente ausência de efeito **na transação SQL corrente**, não do despacho/put anterior:

- inspect/reserve recusados: nenhum dispatch/put novo; conflito conservador.
- record/resolve/expire recusados após observação externa: reconciliation-required, ID permitido e efeito confirmado/indeterminado/no-effect qualificado preservados; sem resend automático.
- finish recusado após stored: stored-unassociated; após efeito incerto: uncertain; após no-effect comprovado: reconciliation-required, sem simular associação/falha final persistida.

22024 é empregado por guardas terminais/ineligibilidade nas funções reais; CAS pode recusar antes por 23514/40001. Não se afirma que todo resultado tardio sempre produzirá 22024. O adapter novo também distingue detalhe allowlisted cycle-terminal de challenge-ineligible para não confundir expiração do desafio com terminalidade cadastral. Nada disso invalida automaticamente link externo, remove objeto armazenado ou transforma efeito parcial em ausência de efeito.

## Validação executada e limites

A rodada afetada executou **697 PASS = 90 novos + 607 relacionados**, zero falhas/skips, exit 0. Os 90 novos são 66 em auth-identity-provenance.test.ts e 24 regressões L02 nos testes anteriores. Houve uma rodada intermediária com falha de fixture que reutilizava referência de evidência após o endurecimento anti-replay; a fixture foi corrigida para produzir referências distintas. Não se contou essa rodada como aprovação.

Typecheck geral e estrito exit 0. Lint final exit 0, somente os dois avisos históricos no-control-regex; uma expressão sem efeito encontrada na fixture foi removida. Whitespace rastreado/novos conferido. Reexecuções focadas após ajustes finais não são somadas aos 697 resultados.

```sh
node --test tests/auth-identity-provenance.test.ts tests/registration-cycle-email-ownership.test.ts tests/admin-user-lifecycle.test.ts tests/admin-user-registration.test.ts tests/admin-invitation-orchestration.test.ts tests/account-activation-and-admission.test.ts tests/user-profile-persistence.test.ts tests/admin-user-list-reader.test.ts tests/admin-user-edit.test.ts tests/admin-account-protection.test.ts tests/cms-current-account.test.ts tests/cms-current-account-provisioning-contract.test.ts tests/cms-administrative-account-reader.test.ts tests/student-catalog-reader.test.ts
npm run typecheck
node_modules/.bin/tsc --ignoreConfig --noEmit --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --strict --skipLibCheck --types node --lib es2023,dom tests/auth-identity-provenance.test.ts tests/admin-invitation-orchestration.test.ts tests/user-profile-persistence.test.ts
npm run lint
git diff --check
```

Logs em `/tmp/cms-i02-*-final.log`; comandos/exit codes em `/tmp/cms-i02-validation.json`. Testes TS são sintéticos, com callbacks/mocks de persistência/Storage e assertions de fonte. Demonstram fronteira/máquina do serviço, cripto do Node e protocolo de ACK/recusa, **não** execução de SQL, vínculo real Auth, validade operacional de TTL ou atomicidade PostgreSQL.

## Qualificações preparadas — NOT_EXECUTED

Dois SQL e seis specs independentes em supabase/tests/auth-identity-provenance:

- qualification.sql: múltiplos ciclos do mesmo sujeito, terminal preservado, dados próprios, pending sem membership/admissão, reconciliação explícita, bind, verify sem consumo, supersessão/replay, cancelamento/resultado tardio, bloqueio dos canais antigos e ACL. Fixture SQL só afirma evidência sintética.
- backfill.sql: base descartável antes de I-02, com vínculo/tentativa terminal preexistentes não vazios e snapshot de dados históricos; compara após nova coluna cms_superseded, descontando somente essa coluna nova. Contém COMMIT de fixture e migration: descartar banco inteiro. **Não remedia ou aprova o backfill I-01/I01-Q01.**
- subject-reconciliation.spec: disputa por reconciliação/reserva do mesmo sujeito/email, um proprietário corrente.
- supersession-verification.spec: substituição vence; verificação antiga conflita e depois é recusada.
- terminal-binding.spec: cancelamento vence vinculação, sem herança de vínculo/membership.
- revocation-verification.spec: revogação do desafio vence verificação.
- actor-revoked.spec: outro administrador desativa o executor antes da progressão; revalidação SQL recusa.
- consumption-gate.spec: duas tentativas de consumo antes de ativação final são recusadas, sem mutação. **É teste negativo do gate, não uma corrida positiva de consumo/ativação.**

Cada spec tem uma permutação. INTO STRICT, EXISTS, count e IS DISTINCT FROM distinguem obrigatórios NULL/ausentes/cardinalidades/IDs/estado/versão. Não se presume cobertura completa pela quantidade de arquivos. Persistem qualificações de sintaxe/PostgreSQL, owner/RLS/ACL, backfill negativo integral, relógio/expiração real, sentidos inversos de interleavings, efeitos externos e positivo de consumo atômico no Incremento 03. Não houve parser/SQL/isolationtester, preparação ambiental ou campanha integrada.

## Classificações e dependências

| Dimensão | Situação |
|---|---|
| Mapeamento sujeito/ciclo/conta | IMPLEMENTED_IN_SOURCE; vários históricos e um vigente por sujeito |
| Preservação de histórico | Preparada por IDs, sem DML destrutivo; backfill NOT_EXECUTED |
| Reconciliação | IMPLEMENTED_CONTAINED, evidência sintética e comando privado; sem binding de cadastro reconciliado |
| Desafio / proveniência vigente | IMPLEMENTED_CONTAINED; nada de envio/entrega real |
| Consumo único | PREPARED_AND_GATED; verificação não consome; positivo depende do Incremento 03 |
| Consumidores | Adaptados ou explicitamente bloqueados conforme matriz, sem cobertura global |
| L02 | REMEDIATED_IN_SOURCE; qualificação dinâmica pendente |
| Impedimento estrutural do Incremento 02 | Tratado em fonte pelo mapeamento aditivo; não depende de renomear email ou reabrir conta terminal |
| RN-13 | BLOCKED operacionalmente; modo sintético não qualifica reutilização real |
| RN-14 | ADMISSION_BLOCKED; sem grant observado ou admissão por época |
| Auth/PostgreSQL operacionais | NOT_EXECUTED / NOT_QUALIFIED |
| Prontidão estrutural Incremento 03 | CONDITIONAL: composição final, autoridade Auth/senha/época, consumers e qualificação precisam ser implementados/revisados; nenhum início autorizado |

Política operacional de TTL/relógio/evidência/retenção de reconciliação permanece pendente antes de binding. Não surgiu necessidade de nova decisão arquitetural além das DA aprovadas; as contenções e bloqueios de consumidores não são fallback permissivo. Não há atomicidade distribuída, exactly-once de entrega ou revogação imediata de tokens/link Auth demonstradas.

ADMIN_USER_LIFECYCLE=PARTIAL, L01=REMEDIATED_IN_SOURCE com DB pendente, I01-Q01 para a qualificação do Incremento 04, L03 fotográfico e demais findings independentes preservados. ACCESS_LOCAL_QUALIFICATION=BLOCKED, 21 integrados NOT_EXECUTED, ambiente integrado e L-02F suspensos, F07 não iniciado. Proteções versionadas de deployment intactas; nenhuma autorização operacional/release.

Próxima intervenção única recomendada: **revisão técnica dirigida deste Incremento 02**, especialmente mapeamento por ciclo, guardas/consumo preparado, fronteiras sintéticas, consumidores bloqueados, L02 e artefatos SQL. Aguardar revisão e autorização expressa; sem commit/push ou início do Incremento 03/04.
## Inventário nominal e preservação final

14 arquivos novos:

- `docs/auth-identity-provenance-and-invitation-attempts-contained.md`
- `server/cms/authIdentityProvenance.ts`
- `server/cms/invitationChallenge.ts`
- `server/cms/postgresAuthIdentityProvenance.ts`
- `supabase/migrations/20261210010000_auth_identity_provenance.sql`
- `supabase/tests/auth-identity-provenance/actor-revoked.spec`
- `supabase/tests/auth-identity-provenance/backfill.sql`
- `supabase/tests/auth-identity-provenance/consumption-gate.spec`
- `supabase/tests/auth-identity-provenance/qualification.sql`
- `supabase/tests/auth-identity-provenance/revocation-verification.spec`
- `supabase/tests/auth-identity-provenance/subject-reconciliation.spec`
- `supabase/tests/auth-identity-provenance/supersession-verification.spec`
- `supabase/tests/auth-identity-provenance/terminal-binding.spec`
- `tests/auth-identity-provenance.test.ts`

14 arquivos existentes alterados neste incremento:

- `docs/account-activation-and-admission-contained.md`
- `docs/admin-invitation-orchestration-contained.md`
- `docs/auth-contract-feasibility-and-architecture.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`
- `docs/registration-cycle-and-email-ownership-contained.md`
- `server/cms/adminInvitationOrchestration.ts`
- `server/cms/postgresAdminInvitationPersistence.ts`
- `server/cms/postgresUserProfilePersistence.ts`
- `server/cms/sql/provision-administrative-reader.sql`
- `server/cms/sql/provision-current-account.sql`
- `server/cms/userProfilePersistence.ts`
- `tests/admin-invitation-orchestration.test.ts`
- `tests/registration-cycle-email-ownership.test.ts`
- `tests/user-profile-persistence.test.ts`

HEAD `89a0f266955dd8c49b499e2034b2b6b5c5ed8079`, branch `staging/current-account` e índice vazio preservados. Os 244 arquivos não rastreados originais conservaram nomes e hashes; há 258 agora, incluindo os 14 novos acima. `docs/cms-local-database-validation.md` conserva o hash anterior: sua alteração preexistente está excluída deste incremento. Os textos anteriores de arquitetura e roadmap, incluindo R2, permanecem prefixos integrais; os três demais documentos receberam somente esclarecimentos anexados. Migrations históricas e `vercel.json` conservam hashes anteriores. Nenhum staging, commit, push, serviço, instalação ou acesso remoto foi realizado.


## Revisão técnica dirigida do Incremento 02 — 10/12/2026

`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS_REVIEW = REMEDIATION_REQUIRED`.
`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS = PARTIAL` após esta revisão.
`INCREMENT_03_STRUCTURAL_READINESS = CONDITIONAL`.

Esta conclusão supera a classificação de fechamento da implementação acima, sem apagar o registro histórico. Foram identificados dois findings MEDIUM no próprio escopo do Incremento 02; nenhum CRITICAL/HIGH confirmado no recorte. Não se identificou necessidade de substituir a arquitetura aditiva ou alterar as DA aprovadas. Não se autoriza versionamento, remediação, Incremento 03/04 ou integração operacional.

### Baseline e natureza da evidência

Confirmados localmente: HEAD `89a0f266955dd8c49b499e2034b2b6b5c5ed8079`, árvore `7c327358b105c7c762e49975dfdf79fa410aefd7`, branch staging/current-account e índice vazio; 258 não rastreados, dos quais os 244 originais conservaram hashes. A primeira seção de baseline deste documento contém erro de transcrição no HEAD (`...975dd...`); os hashes confirmados nesta seção e no inventário final são os corretos. Nenhuma mudança de histórico ocorreu.

Snapshot anterior à revisão: `/tmp/cms-i02-review-before.json`, com hashes dos arquivos locais. O inventário anterior `/tmp/cms-i02-before.json` permite distinguir os 28 caminhos do incremento da alteração preexistente em cms-local-database-validation.md. Hunks anteriores de arquitetura/roadmap, R2, arquivos excluídos, migrations históricas e vercel.json preservados. A referência remota é somente histórica; nenhuma consulta remota.

Revisão estática/documental de contratos, migration efetiva, fontes, deltas e testes/qualificações do lote. Os 697 PASS (90 novos +607 relacionados), checks exit 0 e dois avisos históricos são evidências anteriores relidas, não resultados executados nesta revisão. Não se executaram testes, imports de produto, typecheck, lint, SQL, parser PostgreSQL, isolationtester, migrations, backfill ou serviços.

### Resultado dos treze eixos

| Eixo | Resultado estático e limite |
|---|---|
| A — mapeamento | Modelo aditivo coerente: cycle_accounts usa profile_id, cycle_auth_links tem FK Auth RESTRICT, PK por ciclo e índice parcial cycle_one_current_subject. Mantém PK/FK/uniques anteriores e vínculos terminais não vigentes. Não escolhe identidade por email nem transfere perfil. Histórico e constraints dinâmicos não qualificados. |
| B — Incremento 03 | Representação do novo slot e vínculo resolvem a colisão de accounts.user_id sem reabrir a conta antiga. Ativação/admissão continuam implementações futuras; guardas e consumidores ainda precisam evoluir conforme seção seguinte. CONDITIONAL, sem inviabilidade estrutural demonstrada. |
| C — migration/backfill | BEGIN/COMMIT envolve DDL, backfill por IDs, índice substituto, guardas e ACLs. Sobreposição vigente falha em UNIQUE; FKs/NOT NULL/asserts rejeitam órfãos ou inconsistência. Uma falha aborta a transação; runner deve encerrar/rollback. Harness possui COMMIT de fixture separado e exige descarte integral. Backfill negativo completo e resolução pelo servidor continuam pendentes; I01-Q01 não é remediado. |
| D — reconciliação | C/D requerem comando privado explícito, sujeito/origem, claim, administrador atual, versão e evidência temporal. B/E/F bloqueiam; A não decorre de erro/ausência de resposta. WeakMap/WeakSet e referência única impedem fabricar JSON equivalente como prova na API contida. A fábrica aceita callbacks da composição confiável e não prova verdade Auth; SQL owner aceita afirmações privadas, sem grant operacional. |
| E — criptografia | randomBytes(32), base64url canônica de 43 caracteres, SHA-256 contextual e timingSafeEqual adequados ao contrato. Segredo não integra comandos SQL ou recibos. Handoff é retirada única da cápsula; o gateway pode reter a string recebida. WeakMap.delete limita referências mantidas pelo módulo, não demonstra eliminação segura de memória, cópias ou dumps. |
| F — validade | TTL explícito de 1s a 24h, safe integers, soma sem overflow JS, intervalo limitado, issuedAt<=now<expiresAt, e nova checagem DB. Sem tolerância permissiva a relógios divergentes ou extensão de prazo. Política operacional e relógios não qualificados. I02-M1: expiração/revogação também bloqueia a reconciliação dos efeitos externos. |
| G — proveniência/consumo | Tupla ciclo/intenção/tentativa/versão e referências globais de evidência persistidas; CAS e tentativa máxima impedem resultado antigo substituir a vigente. Verificar grava verified, sem ativar/consumir. Recibos/consumos futuros têm PK/UNIQUE, guardas imediatas e validação diferida recíproca. Positivo não implementado nem demonstrado. |
| H — substituição/efeitos | Reserve e trigger recusam processing/partial/uncertain/blocked; efeito indeterminado não libera substituição. Supersessão mantém estado externo antigo, perde elegibilidade CMS e não revoga link Auth. Não foi identificado bypass da RN-05 pelo índice substituto nos coordenadores examinados. I02-M1 impede resolver determinados bloqueios de forma autorizada após o prazo. |
| I — L02 | Adapters distinguem 22024 no statement, sessão própria e rollback reconhecido; COMMIT/rollback incerto e sessão herdada não viram ausência de efeito. Foto stored permanece stored-unassociated. I02-M2 impede manter a classificação global REMEDIATED_IN_SOURCE: parte do conhecimento anterior é degradada no ramo resolve. |
| J — consumidores | CurrentAccount/read administrativo usam somente vínculo vigente; slot novo pending nega acesso. Legado de convite/ativação tem progressão desligada. Diretório/editor são bloqueados globalmente diante de novo vínculo não representável, e perfil/foto por alvo/proveniência; isso também impede funções legítimas até adaptação. Catálogo preserva critérios comuns e recusa sujeito novo pelo canal antigo. Não há compatibilidade global declarada. |
| K — concorrência | Locks líderes cms_admins/accounts NOWAIT, seguidos por alvo/perfil/slot/tentativa, com autoridade revalidada; transações encerram antes do callback externo. Timeout/ACK perdido são indeterminados, sem retry/compensação. Helper de consumo começa pela evidência antes de perfil, enquanto outros caminhos começam pelo perfil; locks líderes reduzem disputa coordenada, mas writers externos/hooks e futura ativação exigem ordem única qualificada. Sem prova dinâmica de deadlocks/interleavings. |
| L — contenção | Novas tabelas privadas RLS-enabled; revogações PUBLIC/API/cms_* e checagem de ACLs inesperadas; SECURITY DEFINER com search_path vazio e objetos qualificados. Owners/FORCE RLS históricos não removidos. Nenhum grant, endpoint, autenticação paralela ou autoridade delegada implícita. UUID do ator exige administrador vigente. Owner/DDL/manutenção fora do protocolo não estão globalmente qualificados. |
| M — evidências | 66 novos testes do módulo e 24 regressões L02 usam cripto real do Node e persistência/autoridade sintéticas; assertions textuais não executam o SQL. Dois SQL e seis specs têm cobertura útil, parcial e NOT_EXECUTED. Faltam os caminhos concretos dos findings e a qualificação positiva de ativação/consumo, esta última esperada no Incremento 03/04. |

### Compatibilidade concreta com o Incremento 03

1. **Representação:** a nova conta é cycle_accounts(cycle_id), não outra public.accounts com o mesmo UUID Auth. user_profiles.account_user_id e legacy_account_user_id permanecem NULL para o novo slot. Os links/perfis/recibos antigos não precisam ser retargetados; cycle_auth_links representa o sujeito atual e preserva históricos.
2. **Reconciliação:** o contrato owner/private reserva intenção e decisão C/D, e o serviço contido exige origem qualificada. Não existe composição operacional do cadastro reconciliado nem provedor real de evidência.
3. **Vinculação:** insert em cycle_auth_links associa o sujeito exato ao novo slot pending, sem membership. Guardas e índice parcial impedem segundo vínculo vigente. A linha accounts antiga continua terminal e não é a conta do novo ciclo.
4. **Ativação:** guard_cycle_account_state (migration:149) exige pending para slot não legado; guard_cycle_membership (migration:239) só admite membership respaldado pelo legado. Isso é gate intencional, a evoluir no Incremento 03. assert_cycle_subject_mapping (migration:122; check de cms_admins na linha 141) exige que public.cms_admins corresponda a uma conta legada vigente; inserir nesse legado o sujeito de uma conta histórica terminal também encontra guard_terminal_user_write (migration histórica lifecycle:49). Portanto não basta reusar o antigo INSERT cms_admins: composição de membership/generation/ALS, gestão, contagem de administradores e consumidores deve passar pelo ciclo, mantendo os históricos.
5. **Admissão:** read_cycle_account_authority seleciona o vínculo vigente, mas seu envelope público atual só contém user_id/role/status; CurrentAccount ainda não entrega cycle_id, SID ou época. O contrato ALS PrivateAdmissionBinding também não contém ciclo. O Incremento 03 precisa estender composição/contratos e persistir época/sessão/consumo de grant observado, preservando a barreira comum. Ausência dessas estruturas agora é implementação futura prevista, não prova de que a PK aditiva é inviável.
6. **Composição final:** ativar slot, membership do ciclo, recibo e consume_verified_cycle_invitation deverá ocorrer no mesmo COMMIT. As guardas atuais bloqueiam o positivo; não basta conceder EXECUTE ou reutilizar coordinate_account_activation antigo. Consumo/recibo já correlacionam ciclo/tentativa/evidência/operação, mas não comprovam grant/password ou época. Esses predicados e a autoridade da conclusão pertencem ao Incremento 03; qualificação real pertence à frente autorizada posterior.

Os impedimentos originais de representar o mesmo sujeito em um novo ciclo foram tratados pelo slot e vínculo adicionais. As constraints legadas não são mais obrigatórias para **representar/vincular** esse slot; permanecem obrigatórias para consumidores que ainda usam contas/memberships legados. Nenhuma alteração de PK histórica é exigida pela evidência desta revisão. Não se promete que os consumidores possam operar sem novas adaptações. RN-06 não recebe segunda aprovação manual; callback também não ganha autoridade por UUID histórico. Sessões antigas continuam negadas ao novo slot pending.

### Findings confirmados

**I02-M1 — MEDIUM — Expiração/revogação do desafio impede reconciliar o efeito externo da tentativa.**

- Evidência: `supabase/migrations/20261210010000_auth_identity_provenance.sql:412` aplica a recusa de desafio expirado/revogado antes de ambos os ramos record/resolve (413–439). Reserve bloqueia processing/partial/uncertain ou efeito indeterminado na linha 379. expire_cycle_invitation (561) altera somente o desafio; não resolve a tentativa. No serviço, `authIdentityProvenance.ts:98` chama o gateway após a reserva e a linha 102 registra o resultado depois. O TTL pode vencer durante essa chamada, independentemente do deadline da requisição; o prazo do desafio não é rechecado entre o ACK de reserva e o handoff.
- Caminho concreto inferido estaticamente: reserva e despacho; resposta perdida/uncertain; depois do TTL, administrador atual apresenta evidência sintética nova e qualificada de no-effect, ou confirmação do efeito. Resolve continua recebendo 22024 por causa do desafio, mesmo com a evidência externa fresca. Se o efeito já voltou confirmado depois do prazo, record também não o registra. Revogar o desafio antes da resolução produz a mesma barreira. Não houve reprodução dinâmica.
- Invariante afetado: separar elegibilidade de uso do desafio de registro/reconciliação do resultado externo; RN-05 exige resolver a indeterminação antes de reenviar, não torná-la irremediável pelo coordenador.
- Consequência: tentativa permanece processing/uncertain/partial, bloqueia nova reserva e não aceita consolidar o resultado conhecido pelo contrato existente. O resultado em memória continua conservador e não há bypass de admissão; o defeito é de reconciliação/proveniência persistente e disponibilidade, não prova de ativação indevida. Não significa que a linha reservada seja prova de ausência de efeito.
- Bloqueia commit contido: **sim**, por lacuna material no objetivo de reconciliação do I-02. Bloqueia usar o incremento como base concluída do I-03: **sim**; não demonstra inviabilidade de sua arquitetura. Não é somente gate de release.
- Tratamento recomendado: separar registro auditável/reconciliação dos efeitos da elegibilidade do desafio, sob autoridade/CAS/tupla vigentes, preservando seu estado inelegível e o histórico. Não reemitir, reativar ou renovar o desafio ao registrar o efeito. Preparar testes de efeito tardio e resolução após expiração/revogação, inclusive no-effect qualificado e efeito confirmado. Sem remediação nesta revisão.

**I02-M2 — MEDIUM — L02 perde conhecimento de efeito parcial anterior no resultado de resolve.**

- Evidência: `server/cms/adminInvitationOrchestration.ts:150` calcula externalEffect somente por observation.kind. O contrato de partial afirma efeito/proveniência conhecidos (linha 56), inclusive sem UUID conhecido; `tests/admin-invitation-orchestration.test.ts:192` já representa partial com authUserId=NULL. outcomeFromEvidence permite blocked/NULL quando o sujeito anterior é NULL (linhas 96–105), e reconcile permite partial→blocked (145–147).
- Caminho concreto inferido: snapshot anterior partial/NULL; observação qualificada blocked/NULL; persistência resolve retorna terminal-refusal com rollback confirmado. A resposta é reconciliation-required com externalEffect=indeterminate, embora o efeito parcial anterior já fosse conhecido. A observação blocked não é prova de que esse efeito desapareceu. Não houve execução do cenário nesta revisão.
- Invariante afetado: recusa da transação corrente não degrada nem apaga conhecimento de efeitos externos anteriores. O ID da tentativa e o bloqueio de retry são preservados, mas a dimensão do efeito fica imprecisa.
- Consequência: o consumidor deixa de receber explicitamente o efeito conhecido nesse ramo. A linha anterior não é apagada e não se confirmou resend/ativação indevidos; ainda assim a remediação integral anunciada para L02 não está demonstrada em fonte.
- Bloqueia commit contido: **sim**, pois L02 é objetivo explícito do lote. Bloqueia considerar I-02 concluído como pré-requisito do I-03: **sim**, sem incompatibilidade estrutural. Não é somente gate de release.
- Tratamento recomendado: compor conhecimento anterior e observação atual sem degradar efeito confirmado/parcial, distinguindo isso do rollback SQL. Acrescentar regressão de resolve partial/NULL→blocked/NULL com 22024, além dos casos resolve/expire e ACK perdido. Sem alteração de código nesta revisão.

`L02 = PARTIAL`: o tratamento dos adapters e da foto é preservado como remediação em fonte dos caminhos examinados, mas a classificação global REMEDIATED_IN_SOURCE fica suspensa pelo I02-M2. Qualificação dinâmica continua NOT_EXECUTED.

### Evidências preparadas e lacunas proporcionais

qualification.sql exercita múltiplos vínculos históricos, unicidade vigente, perfil próprio, bind pending, verify sem consumo, replay entre tentativas, supersessão, revogação, terminalidade, canais antigos e ACL negativa. backfill.sql tem vínculo/tentativa terminal não vazios, snapshots de conteúdo por EXCEPT ALL e comparação de cardinalidades; não contém cenários negativos de falha/rollback da migration nem snapshots não vazios de todas as espécies de recibo/foto. A ausência de DML nessas relações na migration é evidência estática, não qualificação do harness. I01-Q01 permanece separado e pendente no Incremento 04.

As seis specs têm uma permutação cada, com funções de fixture comuns e recusa por SQLSTATE capturada em subtransação. Cobrem um vencedor de reconciliação/reserva, supersessão versus verify, cancelamento versus bind, revoke versus verify e revogação do executor. Não cobrem todos os sentidos inversos, vinculação concorrente efetiva de dois ciclos a um sujeito, relógio real, efeitos externos tardios, nem os findings acima. consumption-gate.spec é exclusivamente negativo: ambas as chamadas devem falhar antes de ativar. Não comprova corrida de consumo positivo ou atomicidade final.

INTO STRICT, count/EXISTS e IS DISTINCT FROM são usados para obrigatórios e recusas com sentinelas. Há assertions textuais e mocks que podem aprovar mesmo com defeitos no SQL; o model TS não reproduz o gate SQL de TTL de record/resolve. Não foi estabelecido resultado sintático ou dinâmico do servidor. PostgreSQL, Auth, RLS/ACL, owners, cascatas, locks e qualificações continuam NOT_EXECUTED/NOT_QUALIFIED. TTL, relógio, retenção e política de evidência operacional são decisões futuras antes de binding, não novos defeitos materiais de produto por não estarem escolhidas nesta etapa.

### Inventário candidato e seleção futura

O inventário nominal de **14 novos +14 modificados =28 caminhos**, imediatamente acima desta revisão, permanece exato. Todos os 14 novos seriam candidatos integrais, incluindo o documento de implementação/revisão. Nos nove caminhos existentes de fonte/teste/provisionamento, somente os deltas I-02 já inventariados; nenhuma alteração de revisão foi feita nesses arquivos.

Nos cinco documentos existentes, os únicos hunks candidatos são:

- account-activation-and-admission-contained.md: apêndice “Dependência após Incremento 02”.
- admin-invitation-orchestration-contained.md: apêndice “Evolução contida no Incremento 02”.
- registration-cycle-and-email-ownership-contained.md: apêndice “Continuidade no Incremento 02”.
- auth-contract-feasibility-and-architecture.md: seção “Incremento 02 — evolução contida executada em fonte”; nenhum novo hunk desta revisão.
- mvp-readiness-and-prioritized-roadmap.md: seção “Incremento 02 — proveniência Auth e tentativas de convite” e a seção “Revisão técnica do Incremento 02” desta intervenção. Excluir integralmente R2 e quaisquer hunks anteriores independentes.

Excluir cms-local-database-validation.md e os 244 originais. Inventário não é aprovação de staged/commit: os findings impedem READY_FOR_CONTAINED_COMMIT nesta revisão. Não houve git add, commit ou push.

### Classificações, integridade e próximo passo

Mapeamento e representação histórica: coerentes em fonte; backfill não executado. Reconciliação e ciclo de efeitos: PARTIAL por I02-M1; desafio criptográfico/proveniência contidos, com a lacuna de resultado tardio registrada. Consumo único: PREPARED_AND_GATED. Consumidores: adaptados ou bloqueados conforme matriz, sem prontidão operacional. L02: PARTIAL por I02-M2. INCREMENT_03_STRUCTURAL_READINESS=CONDITIONAL: modelo aditivo viável no recorte, condicionado à remediação I-02, evolução das guardas/membership/consumidores e futura composição de grant observado/ciclo/sessão/época; não exige DA-04 antecipada e não autoriza iniciá-la.

Alterações desta revisão exclusivamente anexos de revisão neste documento e no roadmap. As demais fontes, migrations, testes, qualificações e documentos mantêm hashes do início da revisão; R2 e textos anteriores permanecem prefixos integrais. Branch/HEAD/árvore e índice vazio preservados; 258 não rastreados, incluindo os 244 originais com hashes intactos. Migrations históricas, cms-local-database-validation.md e vercel.json preservados. Nenhum remoto, teste, SQL, serviço, instalação, staging, commit ou push.

RN-01..15 e DA-01..04 preservadas; RN-13=BLOCKED, RN-14=ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE=PARTIAL, L01 remediado em fonte/DB pendente, L03 e I01-Q01 pendentes, findings históricos independentes preservados. ACCESS_LOCAL_QUALIFICATION=BLOCKED, 21 integrados e SQL/specs NOT_EXECUTED; preparação integrada/L-02F suspensas; F07 não iniciado. Nenhuma aprovação operacional/deployment/release.

Próxima intervenção única recomendada: **remediação delimitada de I02-M1 e I02-M2, com regressões dirigidas e nova revisão**, mediante autorização expressa. Não iniciar agora nem avançar ao Incremento 03/04.


## Remediação e reavaliação dirigida de I02-M1/I02-M2 — 10/12/2026

`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS_REMEDIATION = PASS`.
`I02-M1 = REMEDIATED_IN_SOURCE`.
`I02-M2 = REMEDIATED_IN_SOURCE`.
`L02 = REMEDIATED_IN_SOURCE`, com qualificação dinâmica pendente.
`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS = IMPLEMENTED_CONTAINED`.
`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS_REVIEW = READY_FOR_CONTAINED_COMMIT`.
`INCREMENT_03_STRUCTURAL_READINESS = CONDITIONAL`.

A reavaliação abaixo supera as classificações PARTIAL/REMEDIATION_REQUIRED da revisão anterior, preservada integralmente como histórico. Ausência de defeito material impeditivo identificado no recorte remediado não equivale a qualificação operacional ou PostgreSQL. Nenhum commit foi autorizado/executado nesta intervenção.

### Baseline e escopo

Confirmados somente localmente repositório CMS-assessoria, branch staging/current-account, HEAD 89a0f266955dd8c49b499e2034b2b6b5c5ed8079, árvore 7c327358b105c7c762e49975dfdf79fa410aefd7, índice vazio, 258 não rastreados e hashes dos 244 originais intactos. Snapshot anterior à remediação: `/tmp/cms-i02-remediation-before.json`; a comparação com `/tmp/cms-i02-before.json` separa os 28 candidatos da alteração independente em cms-local-database-validation.md. Nenhuma consulta remota ou nova auditoria global.

As mudanças foram limitadas às causas de I02-M1/I02-M2, seus contratos/resultados, regressões, qualification.sql, uma spec já existente e estes dois apêndices documentais. As conclusões favoráveis dos demais eixos da revisão permanecem, com a dependência direta de guarda de vínculo abaixo reavaliada.

### I02-M1: conhecimento externo sem restauração de elegibilidade

Causa: o mesmo gate de desafio expirado/revogado era aplicado antes de record/resolve e bind/verify. Além disso, registrar confirmação escrevia issued no desafio, confundindo conhecimento do resultado com elegibilidade.

Solução na migration não commitada:

- A recusa temporal geral permanece para progressão; record/resolve seguem um ramo auditável próprio para a tentativa correta, ainda vigente, em ciclo não terminal e pending.
- Mantêm autoridade administrativa revalidada, versão do perfil, intenção/ciclo, CAS de tentativa/versão, sujeito/proveniência, observação nova temporalmente válida, unicidade global de evidência, recibo por operação/etapa e COMMIT reconhecido.
- O estado resultante do desafio conserva revoked; conserva/materializa expired quando o prazo venceu. Só um desafio ainda elegível recebe issued/uncertain/revoked conforme o resultado. Tempos, digest, identidade e constraints imutáveis não foram relaxados.
- Repetir uma observação indeterminada ou parcial pode registrar evidência/recibo novos sem forçar uma transição de estado para ele próprio. Conhecimento parcial/confirmado não pode ser apagado por uma declaração de no-effect ou indeterminação. Referências de proveniência já conhecidas permanecem imutáveis; confirmação posterior pode completar a referência de aceitação separada.
- O trigger guard_cycle_subject_link também exige desafio issued e ainda não expirado para vínculo novo não legado. Essa dependência direta impede que um efeito reconciliado, sozinho, satisfaça a guarda de INSERT. Não houve mudança de PK/FK/modelo, grant ou contenção.

No serviço, `reconciled` é resultado novo e restrito: reconhece gravação suficiente de conhecimento externo em desafio inelegível (confirmed/failed), sem apresentar convite preparado. Não significa vínculo, envio novo, consumo, ativação ou admissão. Partial e indeterminate continuam reconciliation-required; partial exige evidência adicional suficiente antes de substituição. Bind/verify continuam recusados; há checagem do relógio antes do handoff para evitar despacho já expirado após ACK de reserva. Isso não promete atomicidade temporal com o gateway: efeito que termine depois do prazo ainda exige registro/reconciliação próprios.

A política de nova reserva permanece: nenhuma nova tentativa enquanto houver processing/partial/uncertain ou efeito indeterminado; resolução não chama o gateway nem reserva automaticamente. Uma reserva posterior é outra ação administrativa explícita, com nova versão, novo desafio e todas as precondições de origem/posse/identidade existentes. Conhecimento confirmado não dispensa essas precondições; nem todo resultado reconciled torna o ciclo imediatamente elegível para resend. Não foi ampliada a política de owned-current ou reconciliação C/D para contornar vínculo ausente.

**Tentativa já substituída ou ciclo terminal:** avaliados separadamente e continuam recusados pelo coordenador antes de qualquer escrita. Os fatos/recibos já persistidos são preservados; este contrato não passa a registrar novo conhecimento após terminalidade/substituição. Um eventual registro histórico adicional exigiria contrato separado que não alterasse a tentativa vigente, o ciclo ou a posse. Não foi criada essa extensão nem concedida escrita genérica em histórico terminal. A remediação cobre o desafio expirado/revogado da tentativa ainda vigente e do ciclo elegível ao registro auditável.

### I02-M2: conhecimento cumulativo e precisão do parcial

Causa: externalEffect na recusa 22024 era calculado apenas pela observação atual. blocked/NULL podia ocultar o efeito partial/NULL anteriormente conhecido.

Solução em adminInvitationOrchestration.ts: composição pontual entre snapshot anterior e observação qualificada atual. O contrato existente recebeu somente `partial-effect` e o marcador opcional `evidenceConflict: true`:

| Conhecimento anterior / observação | Disposição |
|---|---|
| partial + blocked, ausência ou indisponibilidade de observação | Mantém partial-effect e correlação; não afirma processamento integral |
| partial + no-effect contraditório | Mantém partial-effect, evidenceConflict=true e reconciliation-required, sem escrita permissiva |
| partial + confirmação nova qualificada | Pode refinar para confirmed-effect após as verificações do contrato; não por simples recusa SQL |
| confirmed/expired + recusa persistente | Mantém confirmed-effect; rollback descreve somente a transação corrente |
| uncertain + observação inconclusiva | Continua indeterminate; não inventa parcial |
| uncertain + no-effect terminal qualificado | Pode resolver para proven-no-effect; ausência de observação nunca produz esse resultado |

ACK perdido, timeout ou erro de persistência continuam incertos, mas o retorno preserva o conhecimento de efeito e o attemptId já disponíveis. Nenhum resend/retry automático foi introduzido. Os consumidores diretos encontrados foram os próprios serviços/testes; não há binding operacional ou projeção que precise ser ampliada. Os adapters 22024 e o caminho fotográfico não foram modificados nesta remediação e conservaram seus hashes; suas regressões foram incluídas no recorte.

### Reprodução, contrastes e limites

Antes da correção, seis testes dirigidos falharam (exit 1). Três de M1 são contrastes estáticos/do serviço com persistência sintética: demonstram o contrato incorreto, **não a execução do gate SQL**. Os três primeiros de M2 tinham fixture com chaves extras na tentativa e foram invalidados como evidência causal; a fixture foi corrigida, sem fabricar estado impossível.

Com fixture válida, foi feito contraste controlado das expressões anteriores de M2: três testes falharam, exit 1, sem SQL ou gateway real. A fonte corrigida foi guardada e restaurada em finally antes das validações finais. A sequência partial/NULL→blocked/NULL→terminal-refusal devolvia indeterminate; ACK incerto e evidência contraditória também perdiam precisão. Log: `/tmp/cms-i02-remediation-m2-causal-reproduction.log`. O refinamento intermediário terminou com seis testes dirigidos aprovados. Nenhuma falha de reprodução/fixture integra o resultado final aprovado.

M1 depende do servidor PostgreSQL para demonstrar a execução real do gate e suas transações/triggers. A remediação foi inspecionada em fonte, comparada com assertions textuais e exercitada na composição de serviço com mocks explicitamente sintéticos. Não se apresenta isso como reprodução dinâmica de PostgreSQL.

### Validação efetivamente executada

Recorte: suites de proveniência, orquestração e perfil. As duas primeiras foram modificadas; a terceira protege as correções anteriores de L02/Storage e os adapters relacionados. Não houve alteração nos outros consumidores que justificasse repetir automaticamente os 697 resultados históricos.

**234 PASS = 39 novos (29 M1 +10 M2) +195 regressões relacionadas; zero FAIL e zero SKIP; exit 0.** As repetições intermediárias não são somadas como cobertura nova.

```sh
node --test tests/auth-identity-provenance.test.ts tests/admin-invitation-orchestration.test.ts tests/user-profile-persistence.test.ts
npm run typecheck
node_modules/.bin/tsc --ignoreConfig --noEmit --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --strict --skipLibCheck --types node --lib es2023,dom tests/auth-identity-provenance.test.ts tests/admin-invitation-orchestration.test.ts
npm run lint
git diff --check
```

Todos os comandos finais acima: exit 0. Também conferidos trailing whitespace/EOF dos arquivos novos e alterados. Typecheck geral e estrito aprovados. Lint final: somente os dois avisos históricos no-control-regex em postgresStudentProvisioning.ts:19 e studentProvisioning.ts:120, nenhum aviso novo. Logs `/tmp/cms-i02-remediation-{tests,typecheck,strict,lint}-final.log`; comandos/códigos e integridade em `/tmp/cms-i02-remediation-validation.json` (evidência temporária, sem garantia de retenção).

Cobertura nova inclui expired/revoked com confirmação, partial, no-effect e indeterminação; validade e contradição da evidência; autoridade; versões/tupla/ciclo/tentativa; terminalidade; bloqueio de nova reserva ainda indeterminada; resolução sem envio automático; bind/verify inelegíveis; efeito tardio e relógio no ACK; guarda direta de vínculo; sequência exata M2, conhecimento confirmado/parcial, ausência versus no-effect e ACK incerto. Mocks não demonstram o servidor, locks reais ou autoridade Auth operacional.

### Qualificações preparadas atualizadas — NOT_EXECUTED

- qualification.sql preserva seus casos anteriores e acrescenta matriz expired/revoked × no-effect/confirmed/identity-only. Usa espera curta explícita apenas no futuro harness descartável para deixar o relógio real vencer sem editar timestamps imutáveis. Exercita registro auditável, refinamento parcial, conservação de desafio/digest/prazo, prova insuficiente, autoridade, CAS, bloqueio de reserva indeterminada, nova reserva explicitamente autorizada após no-effect e recusa de resultado antigo sem sobrescrever a atual. Também prepara negativas de INSERT direto de vínculo, bind e verify após expiração/revogação. Assertions distinguem NULL/ausência/estado/cardinalidade; sem nova membership ou consumo.
- revocation-verification.spec preserva sua sequência original de revoke/verify e estende a mesma permutação com uma nova tentativa, resultado indeterminado, revogação concorrente e resolução qualificada posterior. Deve registrar confirmed preservando revoked, sem alterar tentativa anterior, produzir verificação ou membership.
- backfill.sql e demais cinco specs não foram modificados. Continuam dois SQL/seis specs, todos NOT_EXECUTED. consumption-gate.spec permanece exclusivamente negativo. Nenhum PostgreSQL, parser, migration, backfill ou isolationtester executado; I01-Q01 não foi remediado e L03 continua pendente.

### Reavaliação estática dirigida

A causa de M1 foi removida do ramo de auditoria, sem remover a recusa de progressão ou as precondições transacionais. O estado inelegível é conservado, o gatilho de vínculo foi reforçado e tentativa substituída/ciclo terminal não receberam caminho de escrita. A causa de M2 foi removida pela composição explícita de conhecimento e distinção de partial-effect. As regressões finais cobrem os caminhos concretos e contrastes; adapters/foto preservam as correções anteriores de L02. Não se identificou novo defeito material impeditivo no recorte afetado.

Sem bypass de RN-05, reativação de desafio, ampliação de privilégios, alteração de posse ou criação de membership/admissão identificado em fonte. Não houve nova análise dos treze eixos; modelo aditivo, PK/FK, cripto, TTL contratual, gates de owner/ACL/RLS e consumidores bloqueados mantêm as conclusões anteriores. Qualificação dinâmica, política operacional de TTL/evidência/relógio e cobertura global permanecem pendentes.

A prontidão I-03 continua CONDITIONAL: ainda será necessário evoluir guard_cycle_account_state e guard_cycle_membership; ponte de membership/generation/ALS; consumidores de conta/gestão/leitura; contratos de CurrentAccount com ciclo/SID/época; prova de grant observado e composição final de ativação/consumo/recibo. Essas implementações pertencem ao I-03 e não foram iniciadas. Nenhuma DA-04 foi implementada antecipadamente.

### Inventário nominal atualizado e seleção futura

Nesta intervenção foram alterados **nove caminhos** (sete de fonte/teste/qualificação, mais estes dois documentos):

- `docs/auth-identity-provenance-and-invitation-attempts-contained.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`
- `server/cms/adminInvitationOrchestration.ts`
- `server/cms/authIdentityProvenance.ts`
- `supabase/migrations/20261210010000_auth_identity_provenance.sql`
- `supabase/tests/auth-identity-provenance/qualification.sql`
- `supabase/tests/auth-identity-provenance/revocation-verification.spec`
- `tests/admin-invitation-orchestration.test.ts`
- `tests/auth-identity-provenance.test.ts`

Candidatos totais do Incremento 02: **28 caminhos**, sem staging.

Novos, 14 (conteúdo integral de implementação/revisão/remediação):

- `docs/auth-identity-provenance-and-invitation-attempts-contained.md`
- `server/cms/authIdentityProvenance.ts`
- `server/cms/invitationChallenge.ts`
- `server/cms/postgresAuthIdentityProvenance.ts`
- `supabase/migrations/20261210010000_auth_identity_provenance.sql`
- `supabase/tests/auth-identity-provenance/actor-revoked.spec`
- `supabase/tests/auth-identity-provenance/backfill.sql`
- `supabase/tests/auth-identity-provenance/consumption-gate.spec`
- `supabase/tests/auth-identity-provenance/qualification.sql`
- `supabase/tests/auth-identity-provenance/revocation-verification.spec`
- `supabase/tests/auth-identity-provenance/subject-reconciliation.spec`
- `supabase/tests/auth-identity-provenance/supersession-verification.spec`
- `supabase/tests/auth-identity-provenance/terminal-binding.spec`
- `tests/auth-identity-provenance.test.ts`

Existentes modificados, 14 (somente deltas autorizados):

- `docs/account-activation-and-admission-contained.md`
- `docs/admin-invitation-orchestration-contained.md`
- `docs/auth-contract-feasibility-and-architecture.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`
- `docs/registration-cycle-and-email-ownership-contained.md`
- `server/cms/adminInvitationOrchestration.ts`
- `server/cms/postgresAdminInvitationPersistence.ts`
- `server/cms/postgresUserProfilePersistence.ts`
- `server/cms/sql/provision-administrative-reader.sql`
- `server/cms/sql/provision-current-account.sql`
- `server/cms/userProfilePersistence.ts`
- `tests/admin-invitation-orchestration.test.ts`
- `tests/registration-cycle-email-ownership.test.ts`
- `tests/user-profile-persistence.test.ts`

Hunks documentais futuros: nos documentos de ativação, orquestração, ciclo I-01 e arquitetura, somente os respectivos apêndices I-02 já inventariados; não houve remediação nesses quatro documentos. No roadmap, selecionar somente implementação I-02, revisão I-02 e esta remediação/reavaliação. Preservar/excluir R2 e todos os hunks anteriores independentes. O documento novo I-02 inclui integralmente o histórico anterior e este fechamento. Excluir cms-local-database-validation.md e os 244 originais. Inventário não constitui autorização de git add/commit.

### Integridade, classificações preservadas e próximo passo

HEAD/árvore, branch staging/current-account e índice vazio preservados. Total 258 não rastreados, incluindo os 244 originais com nomes e hashes intactos. Migrations históricas, vercel.json/proteções versionadas, hunks R2 e exclusões documentais preservados. Os demais arquivos conservam hashes do início da remediação, exceto os nove explicitados; os textos anteriores dos dois documentos permanecem prefixos integrais.

RN-01..15 e DA-01..04 preservadas. RN-13=BLOCKED, RN-14=ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE=PARTIAL, L01 remediado em fonte com DB pendente; L03, I01-Q01 e findings históricos independentes pendentes. ACCESS_LOCAL_QUALIFICATION=BLOCKED; 21 integrados NOT_EXECUTED; ambiente integrado/L-02F suspensos; F07 não iniciado. Nenhum remoto, Auth/Storage real, serviço, instalação, SQL, grant operacional, binding, staging, commit ou push. Sem autorização de deployment, integração operacional ou release.

Próxima intervenção única recomendada: **commit local seletivo dos 28 caminhos/hunks revisados**, somente após revisão do proprietário e autorização expressa. Não iniciar I-03/I-04 ou nova implementação.


## Compatibilidade com Incremento 03 — 11/12/2026

O histórico acima registra o escopo daquela intervenção. [I-03 contido](account-activation-admission-and-reactivation-contained.md) acrescenta composição de ativação/consumo/recibo, membership retido, generation/época e admissão por sessão, além de reativação pendente de autenticação nova. Funções históricas UID-only incompatíveis recusam uso após a nova migration; não são fallback operacional. Verificação I-02 previamente persistida não é promovida implicitamente a prova I-03. Nenhum SQL/serviço/Auth real executado; qualificação dinâmica e fechamento de canais pendentes. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE PARTIAL, L03/I01-Q01 e demais findings preservados. Sem alteração das migrations históricas ou remediação independente.
