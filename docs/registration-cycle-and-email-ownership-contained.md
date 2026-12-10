# Incremento 01 — ciclo cadastral e posse vigente de email

10/12/2026. `REGISTRATION_CYCLE_AND_EMAIL_OWNERSHIP = IMPLEMENTED_CONTAINED`.
Conclusão em fonte e validação sintética dirigida; PostgreSQL não executado. Não equivale à conclusão operacional da RN-13 ou à qualificação de migrations.

## Autorização, baseline e decisões

Baseline local confirmado: CMS-assessoria, `staging/current-account`, HEAD `2c2d6aa537322f8e783f2e8182a65c134a3489a0`, parent/último remoto historicamente conhecido `eed29ba76ddf6d94cc5b8ecb4258783c566696a6`. Índice vazio, 244 não rastreados anteriores + documento arquitetural = 245. Não houve consulta remota. Snapshot pré-alterações `/tmp/cms-cycle-before.json`: hashes dos arquivos rastreados e não rastreados, branch/HEAD, roadmap e análise arquitetural integrais. A retenção de /tmp não é permanente.

O proprietário aprovou expressamente:

| Decisão | Aprovação e alcance nesta intervenção |
|---|---|
| DA-01 — identidade Auth separada do ciclo | Aprovada; executada a representação canônica e posse vigente deste incremento |
| DA-02 — reconciliação controlada | Aprovada; compatibilidade estrutural apenas, sem reconciliação Auth operacional |
| DA-03 — desafio CMS de convite | Aprovada; vínculo indireto tentativa→intenção→ciclo preservado, sem geração/consumo de desafio |
| DA-04 — autenticação observada e época | Aprovada; futura tupla pode referenciar cycle_id, sem grant observado, época ou emissor de admissão |

A aprovação arquitetural não autorizou os outros incrementos. RN-01 a RN-15 mantidas. Sem novo sistema de autenticação, UUID Auth fictício, ativação ou binding.

## Modelo escolhido e justificativa

Antes, accounts.user_id representava o sujeito Auth e a conta; intenções tinham email_key globalmente UNIQUE. Perfil canônico já possuía profile_id próprio, registro imutável, registration_id único e account_user_id único, acompanhado na vinculação. Criar outra entidade com o mesmo ciclo duplicaria correlações e exigiria backfill desnecessário.

**Identidade canônica do ciclo: user_profiles.profile_id**, exposto como `registration_cycles.cycle_id`. O perfil já existente passa a ter identidade explicitamente imutável, sem renomear colunas, alterar PKs ou duplicar perfil. Um ciclo pode existir antes de qualquer sujeito Auth. Identificadores de intenção, conta e Auth permanecem distintos; não se infere equivalência pela igualdade de email.

A view privada registration_cycles expõe ciclo, intenção, conta, sujeito Auth, versão do perfil, email/chave, estado e terminalidade. Sua consistência confronta relações reais com account_registration_links e Auth, incluindo divergência de email, órfãos e membership/estado. Intenção vinculada e conta compartilham **o mesmo** profile_id. Novos ciclos não recebem automaticamente perfil, foto, membership, sessão, tentativa ou recibo de outro ciclo.

A escolha é incremental: accounts.user_id continua PK com FK Auth ON DELETE CASCADE; uniques de account_user_id nos perfis e de auth_user_id nos links continuam. Isso impede, conservadoramente, reaproveitar o mesmo sujeito em outro ciclo neste incremento. A representação de ciclos com email histórico repetido está preparada; uma eventual reutilização explícita do sujeito exige evolução do mapeamento atual/histórico no incremento de reconciliação, sem enfraquecer essas constraints aqui. Não se afirma múltiplas contas históricas pelo mesmo UUID Auth já suportadas.

## Posse vigente e normalização

registration_email_ownership é o registro canônico, privado e RLS-enabled:

- cycle_id PK/FK para perfil; email_key preserva a chave ASCII existente, sem aliases, remoção de pontos ou sinais.
- Um índice UNIQUE parcial em email_key `where not released` coordena **todas** as intenções/perfis/contas, inclusive fontes distintas.
- Pending, active e disabled mantêm claim versão 1; vinculação mantém ciclo/claim, sem liberar e reservar novamente.
- Terminal deleted/cancelled libera claim em versão 2 e guarda FK para a operação terminal. Linha histórica não é apagada nem sua chave alterada.
- Liberação acontece em trigger AFTER INSERT do terminal, no mesmo COMMIT, com CAS da posse e confirmação de terminal correspondente. Não admite liberação por mera ausência de conta ou UPDATE arbitrário.
- Missing, erro de visibilidade, divergência, resultado incompleto ou indeterminação não viram disponibilidade.

A liberação é **cadastral**, inclusive quando o cancelamento registra reconciliação externa pendente; não comprova disponibilidade Auth, entrega/cancelamento de email, reconciliação, novo cadastro autorizado ou admissão. reserve_user_registration continua recusando email encontrado em intenções/contas históricas. RN-13 permanece operacionalmente bloqueada. A normalização/equivalência real do Supabase continua não qualificada.

## Evolução persistente e backfill preparado

Migration incremental: `supabase/migrations/20261210000000_registration_cycle_email_ownership.sql`, **UNAPPLIED / NOT_EXECUTED**. Requer cadeia até ciclo de vida, owner comum qualificado, visibilidade completa, contenção de accounts e ausência de owner alcançável pelos papéis não confiáveis.

Ordem preparada:

1. Locks líderes cms_admins/accounts, depois relações de intenção/vínculo/perfil/terminal; validar owner/RLS/visibilidade e legado.
2. Criar view e registro de posse. Detectar órfãos, ausência de perfil, links divergentes, sujeito ausente e estados/memberships incompatíveis. Nenhum vínculo por email.
3. Backfill exato por profile_id; terminal por FK/profile_id e operação já registrada. Perfis/contas/nomes/emails/estados/funções/memberships não são alterados. Sobreposição de dois ciclos vigentes falha no índice único, sem escolha arbitrária.
4. Rejeitar identificador de ciclo nulo lógico (UUID zero) por CHECK adicional, sem reescrever identificadores; somente após o backfill bem-sucedido, substituir a constraint exata user_registration_intents_email_key_key por índice histórico não único. O invariante substituto é a unicidade vigente transversal no registro canônico. Demais PKs/FKs/uniques e migrations históricas permanecem.
5. Instalar guardas de identidade, claim/release, validação diferida no COMMIT e adaptar funções sem alterar assinaturas externas ou conceder permissões. Atualizar ON CONFLICT das duas reservas para registration_id; manter todos os checks de email histórico e autorização anteriores.

A migration é transacional: conflito/inconsistência aborta toda a evolução, incluindo substituição da constraint. Não foi aplicado backfill; nenhum dado real foi inspecionado.

Se a tabela opcional student_provisioning_operations tiver **qualquer histórico**, a migration interrompe antes do backfill: não existe prova suficiente para mapear essas operações a ciclos. Se existir vazia, instalar trigger de recusa de novos DMLs no protocolo legado. Se estiver ausente, não criar a tabela ou instalar o protocolo antigo. Uma instalação/manutenção DDL posterior desses artefatos não está coberta e requer nova revisão antes de qualquer binding. O arquivo legado preexistente não foi modificado.

## Transações, concorrência e consumidores

As novas guardas usam locks líderes compatíveis com os coordenadores existentes e NOWAIT, sem retry. Identidade do ciclo é imutável; única passagem permitida no perfil é account_user_id NULL→sujeito do link canônico existente. Exclusão da conta/Auth que tentaria tombstonar/perder a identidade deixa de poder confirmar pela validação de ciclo; a FK não é removida nem enfraquecida. Política de expurgo físico continua independente.

Constraint triggers diferidos em accounts, cms_admins, perfis, intenções, links, terminais e ownership validam o catálogo e a posse ao fim da transação. Assim, a inserção da conta **antes** do link continua possível dentro da transação, mas não pode confirmar sem ciclo coerente. Falha no COMMIT não é sucesso; adapters continuam exigindo ACK/idle e indeterminação explícita. Checagens diferidas complementam o índice de unicidade imediata, não o substituem.

| Consumidor/escritor | Adaptação e limite |
|---|---|
| Reservas administrativas, ambas assinaturas | Mesmo executor persistente/locks/dados/resultado; constraint substituta e histórico mantido bloqueado |
| Convite e vinculação/ativação | Assert de ciclo/posse antes de inspect/efeito; identidades/evidências originais preservadas; conta→link→perfil termina no mesmo ciclo |
| Perfil e fotografia / edição | Assert de posse nos coordenadores; identity guard permite nomes/fotos/versões, impede retarget; CAS, recibos e tratamento parcial existentes preservados |
| Proteções administrativas | Assert no coordenador, mesmas proteções de própria conta/último administrador/estado atual; validação final de membership/ciclo |
| Lifecycle | Assessment de todas as fontes, liberação terminal atômica, identidade/versionamento mantidos; reactivate continua apenas admission-blocked |
| Diretório e editor | Mesmo envelope e uma linha por perfil; assert adicional, supressão terminal anterior a busca/count/filtro/página mantida |
| CurrentAccount e leitor administrativo | Funções existentes atualizadas condicionalmente pela migration; fontes de provisionamento exigem account_cycle_is_consistent. Sem migration, falham sem fallback; nenhum provisionamento executado |
| Catálogo estudantil e is_active_student | SQL passa a exigir consistência do ciclo no snapshot; status/membership e filtros de ofertas preservados; não é admissão por época |
| create_account histórico / DML sem perfil | Não recebe criação automática de perfil nem associação por email; COMMIT inconsistente é recusado. Caminho permanece bloqueado até adaptação autorizada |
| Reserva legada opcional | Histórico não vazio impede instalação da migration; vazia é congelada contra novos writers. Não se afirma coordenação global de protocolos externos |
| Auth externo / manutenção privilegiada | Não instala trigger no schema Auth nem assume ownership do provedor. Drift de email/identidade é recusado nos reads/comandos adaptados; DDL privilegiado e bypass de guardas exigem qualificação/revisão |

Asserts conservadores examinam o catálogo inteiro: corrupção pode indisponibilizar operações não relacionadas. Custo de varreduras e repetição dos triggers diferidos são limitações para qualificação/desempenho futuro. Não se afirma ausência dinâmica de deadlocks, comportamento de cascatas, RLS efetiva ou coordenação de todo writer externo. Contenções e ausência de canais operacionais permanecem.

## L01: remediação em fonte

`L01 = REMEDIATED_IN_SOURCE; DYNAMIC_QUALIFICATION = NOT_EXECUTED`.

SQL deixa de escolher a primeira intenção para só depois procurar conta. Classificação conta ciclos canônicos e claims de todas as fontes; perfil vinculado não é contado duas vezes. Histórico terminal + um ciclo vigente distinto resulta em nonterminal; dois ciclos vigentes incompatíveis ou relações inválidas bloqueiam. Ausência de posse e identidade Auth sem ciclo continuam distintas.

A resposta persistente de assess-email inclui snapshot privado (ciclos, sujeitos, claims, completude e conflito legado). `registrationCycle.ts` valida shape, chave, cardinalidade, identidades, estados e versões, recomputa a classificação e rejeita divergência com o SQL. adminUserLifecycle só devolve a allowlist anterior, sempre reuse=blocked, sem expor snapshot/UUID/email interno. Prova antiga sem snapshot ou resultado truncado não passa. Ausência/indeterminação não é convertida em unreserved. Revalidação do mesmo administrador antes de entregar a avaliação permanece.

Regressões incluem o caso exato de intenção terminal ocultando conta vigente diferente, ordem inversa das fontes, sobreposição de dois vigentes, ciclo vinculado único, herança de sujeito, perda de claim, versões/terminalidade incoerentes e prova incompleta/contraditória. SQL preparado inclui o caso exato com duas fontes reais sintéticas.

## Evidências executadas

Executados localmente, sem SDK Auth, banco ou serviços:

| Check | Comando | Resultado |
|---|---|---|
| Rodada afetada | comando completo abaixo | **607 PASS: 46 novos + 561 relacionados; 0 falhas, 0 skips; exit 0** |
| Typecheck geral | `npm run typecheck` | exit 0 |
| Typecheck estrito | comando abaixo | exit 0 |
| Lint | `npm run lint` | exit 0; somente dois avisos históricos no-control-regex em postgresStudentProvisioning.ts:19 e studentProvisioning.ts:120; nenhum novo |
| Whitespace | `git diff --check` + inspeção de trailing whitespace/EOF dos novos arquivos | exit 0, sem falhas |

```sh
node --test tests/registration-cycle-email-ownership.test.ts tests/admin-user-lifecycle.test.ts tests/admin-user-registration.test.ts tests/admin-invitation-orchestration.test.ts tests/account-activation-and-admission.test.ts tests/user-profile-persistence.test.ts tests/admin-user-list-reader.test.ts tests/admin-user-edit.test.ts tests/admin-account-protection.test.ts tests/cms-current-account.test.ts tests/cms-current-account-provisioning-contract.test.ts tests/cms-administrative-account-reader.test.ts tests/student-catalog-reader.test.ts
node_modules/.bin/tsc --ignoreConfig --noEmit --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --strict --skipLibCheck --types node --lib es2023,dom tests/registration-cycle-email-ownership.test.ts tests/admin-user-lifecycle.test.ts
```

Logs temporários `/tmp/cms-cycle-{tests,typecheck,strict,lint}-final.log`; inventário de comandos/exit codes em `/tmp/cms-cycle-validation.json`. A primeira rodada teve 101 PASS e a intermediária 605 PASS; não somadas como cobertura nova. Pequeno endurecimento do parser e adaptação do catálogo motivaram a rodada final de 607. Testes TS/mocks/assertions de artefatos não demonstram execução ou sintaxe PostgreSQL válida.

## Qualificações persistentes preparadas

Todas **PREPARED / NOT_EXECUTED** em `supabase/tests/registration-cycle-email-ownership/`:

| Artefato | Objetivo preparado |
|---|---|
| qualification.sql | Identidade independente, pending/disabled ocupantes, vínculo mantendo ciclo, CAS/retarget recusados, cancelamento/liberação, novo ciclo sintético sem Auth/herança, unicidade transversal, L01 terminal-intent/live-account, órfão no COMMIT, drift Auth, barreiras RN-13/14 e ACL |
| backfill.sql | Harness psql em base descartável antes da nova migration: snapshots de perfis/contas/intenções/links/memberships/terminais, aplicação futura da migration e comparação de conteúdo/cardinalidades/claims, inclusive terminal |
| same-email.spec | Uma permutação RC: duas reservas concorrentes, conflito NOWAIT e único vencedor |
| terminal-versus-reserve.spec | Uma permutação RC: liberação atômica versus reserva; após terminal, cadastro operacional continua duplicate-email |
| link-versus-cancel.spec | Uma permutação RC: cancelamento vence, link antigo conflita e depois é recusado sem conta/link parcial |
| legacy-account-versus-owner.spec | Uma permutação RC: writer histórico de conta/perfil tenta ocupar email reservado; rollback preserva único proprietário |

Assertions obrigatórias usam INTO STRICT, EXISTS, count e IS DISTINCT FROM, distinguindo NULL, ausência, cardinalidade, identidade, versão e estado. backfill.sql contém COMMIT da fixture/migration e deve ser usado somente em banco sintético descartável exclusivo; não é rotina de limpeza ou comando a executar agora. Os demais casos sequenciais fazem rollback. Não foram executados PostgreSQL, parser SQL, backfill, migration ou isolationtester. Cenários de owner/RLS/ACL, Auth, triggers/cascatas, revogação concorrente do executor e todos os interleavings relevantes ainda precisam de qualificação autorizada. Não se declara cobertura concorrente completa ou L03 qualificado.

## Situação e dependências

| Dimensão | Classificação |
|---|---|
| Identidade do ciclo | IMPLEMENTED_CONTAINED: profile_id canônico e imutável, independente de Auth |
| Posse vigente | IMPLEMENTED_IN_SOURCE: registro transversal, unicidade e liberação terminal; DB NOT_EXECUTED |
| Evolução persistente | PREPARED/UNAPPLIED; somente uma unicidade histórica substituída por mecanismo transversal |
| Backfill | PREPARED/NOT_EXECUTED; ambiguidades e legado sem mapeamento impedem aplicação |
| Consumidores | Adaptados no recorte descrito; writers incompatíveis bloqueados, sem alegação global |
| L01 | REMEDIATED_IN_SOURCE; qualificação dinâmica pendente |
| Impedimento estrutural RN-13 | Representação de ciclos independentes e email histórico repetido tratada em fonte; associação/reutilização do mesmo sujeito permanece conservadoramente recusada |
| Reconciliação Auth | NOT_IMPLEMENTED; bloqueador obrigatório antes de reutilização efetiva |
| RN-13 | BLOCKED; nenhum cadastro operacional novo para email terminal |
| RN-14 | ADMISSION_BLOCKED; sem restore de membership/status ou admissão |
| Qualificação dinâmica | NOT_EXECUTED |

ADMIN_USER_LIFECYCLE=PARTIAL e ADMIN_USER_LIFECYCLE_COMMIT=SUCCESS mantidos. L02 continua pendente antes de binding, preservando efeitos externos e indeterminação; L03 pendente de qualificação fotográfica. Sem atomicidade distribuída, invalidação garantida de link ou prova de grant novo. ACCESS_LOCAL_QUALIFICATION=BLOCKED; 21 integrados NOT_EXECUTED; ambiente integrado e L-02F suspensos; F07 não iniciado. Proteções de deployment preservadas.

Nenhum remoto Git/GitHub/Vercel/projeto Supabase consultado; nenhum serviço, instalação, Auth/Storage real, grant operacional, endpoint, staging, commit ou push. Sem apresentação/Spectra/Figma. Os 244 não rastreados originais e exclusões anteriores devem permanecer intactos; análise arquitetural e roadmap recebem apenas apêndices autorizados.

Próxima intervenção única recomendada: **revisão técnica dirigida deste Incremento 01**, com foco na migration, guardas de ciclo/posse, fronteira dos writers bloqueados e qualificações preparadas. Não iniciar o Incremento 02 ou execução PostgreSQL antes de revisão e autorização expressa.


## Integridade final conferida

Inventário final: sete caminhos anteriores alterados no escopo autorizado e dez novos arquivos deste incremento; total de 255 não rastreados = 244 originais + análise arquitetural anterior + dez novos. Os 244 originais preservados por hash, nenhum arquivo anterior ausente. Documento independente cms-local-database-validation.md intacto em relação ao início desta intervenção. Roadmap e análise arquitetural anteriores preservados como prefixos exatos; hunks R2/exclusões anteriores mantidos. Nenhuma migration histórica alterada.

Branch staging/current-account e HEAD 2c2d6aa537322f8e783f2e8182a65c134a3489a0 preservados, índice vazio; vercel.json idêntico ao snapshot inicial e deployment da branch false. Whitespace rastreado e novos arquivos exit 0. Evidência temporária /tmp/cms-cycle-integrity-final.json. Arquivos criados: módulo de snapshot, migration incremental, teste TS, este documento e seis qualificações SQL/spec. Alterados: adminUserLifecycle.ts, sua fixture de teste, studentCatalogQuery.ts, dois scripts de fonte de readers e apêndices nos dois documentos autorizados. Nenhum staging/commit/push.


## Revisão técnica dirigida — 10/12/2026

`REGISTRATION_CYCLE_AND_EMAIL_OWNERSHIP_REVIEW = READY_FOR_CONTAINED_COMMIT`.
`REGISTRATION_CYCLE_AND_EMAIL_OWNERSHIP = IMPLEMENTED_CONTAINED` mantida **no recorte estrutural contido descrito**, sem declarar RN-13 resolvida. `INCREMENT_02_STRUCTURAL_READINESS = CONDITIONAL`.

Não foi identificado defeito material impeditivo, CRITICAL/HIGH ou MEDIUM próprio do Incremento 01 no recorte estático examinado. Um LOW de cobertura preparada está registrado abaixo. Isso não demonstra aplicação bem-sucedida da migration nem ausência de outros defeitos no PostgreSQL. Não foram executados testes, typecheck, lint, SQL, parser SQL, serviços ou consultas remotas nesta revisão.

### Baseline e inventário da revisão

HEAD 2c2d6aa537322f8e783f2e8182a65c134a3489a0, parent eed29ba76ddf6d94cc5b8ecb4258783c566696a6; branch staging/current-account; origin identificado exclusivamente pela configuração Git local como ftomoda-personal/CMS-assessoria. Índice vazio e 255 não rastreados. Snapshot pré-revisão `/tmp/cms-cycle-review-before.json` registra hashes e conteúdo integral dos três documentos. Comparação com `/tmp/cms-cycle-before.json` confirmou os 244 originais intactos, migrations históricas intactas, vercel.json igual ao HEAD e deploymentEnabled da branch false. Sem consulta à referência remota ou configuração externa Vercel.

Lidos os documentos de escopo, as fontes novas/modificadas, migration incremental completa, testes e seis qualificações. Contratos anteriores examinados somente para chaves, identidade, triggers, autorização, composição e ACK/indeterminação. Comparação textual dos cinco coordenadores copiados confirmou preservação de seus corpos anteriores com o assert de posse acrescentado; reservas, lifecycle e projeções têm as adaptações específicas analisadas. Não realizada auditoria global.

### A — Identidade canônica

profile_id é escolha proporcional e compatível para identificar o ciclo: PK própria com default gen_random_uuid, CHECK novo contra UUID zero, preservação contra DELETE/TRUNCATE e novo trigger de imutabilidade. registration_id e account_user_id continuam únicos; vinculação altera somente NULL→conta correspondente ao link canônico, mantendo o mesmo perfil. A view exige relação por identificadores e igualdade coerente de email quando vinculada, sem usar email para escolher sujeito. Evidências: migration nova linhas 37–66 e 110–122; migration de perfil linhas 25–39 e 79–95. Tentativas/fotos continuam ligadas à intenção/perfil, não migram para novo ciclo por email.

A cardinalidade continua conservadora: um perfil por intenção e por conta; um sujeito não pode ganhar dois perfis vinculados através do mesmo account_user_id. Os caminhos examinados não transferem ID, apagam ciclo terminal ou recriam perfil durante o link. Registros órfãos/incompatíveis recusam migração/COMMIT/reads adaptados. Isto é identidade cadastral, não prova de identidade Auth.

### B — Compatibilidade arquitetural e RN-13

As cinco dimensões permanecem separadas:

| Dimensão | Conclusão |
|---|---|
| Representação do ciclo | Própria, estável e independente de sujeito Auth; pode existir sem conta |
| Posse vigente | Registro transversal por ciclo, substituindo unicidade histórica da intenção |
| Novo ciclo com mesmo email | Representável sinteticamente após terminal; reserva administrativa continua recusando reutilização |
| Reconciliação de sujeito | Não implementada; mesmo sujeito em outro ciclo ainda estruturalmente impedido |
| Admissão | Não implementada por ciclo/sessão/época; RN-14 continua bloqueada |

**Constraints históricas remanescentes:** accounts.user_id PK/FK auth.users(id) ON DELETE CASCADE (foundation linhas 6–8); user_profiles.registration_id UNIQUE/FK e account_user_id UNIQUE/FK accounts ON DELETE SET NULL (perfil linhas 27–28); account_registration_links.registration_id PK/FK, auth_user_id UNIQUE, account_user_id UNIQUE/FK e CHECK account_user_id=auth_user_id (ativação linhas 22–33). Links/recibos/terminais e guardas históricas não são removidos.

Portanto, múltiplos ciclos para o mesmo **email** são representáveis; múltiplos ciclos vinculados ao mesmo **sujeito Auth** ainda não. Não basta inserir outro perfil nem apresentar evidência Auth qualificada: o mesmo UUID colidiria nas unicidades e a conta terminal não pode ser reativada como conta do novo ciclo. A identidade histórica é preservada porque essas operações permanecem recusadas.

Antes de suportar esse caso será necessária evolução persistente adicional da associação sujeito↔conta/ciclo vigente/histórico e adaptação dos consumidores de account_user_id/membership. Deve preservar as referências existentes e a barreira terminal; não é mera troca de gateway. Isto já é reconhecido na implementação, não uma exigência de executar DA-02/03/04 agora nem uma inviabilidade definitiva de profile_id. **Prontidão CONDITIONAL:** o Incremento 02 pode evoluir proveniência/tentativas contidas sobre ciclos existentes, mas não presumir suporte ao mesmo sujeito em novo ciclo. Essa dependência deve ser resolvida antes da vinculação/reutilização correspondente. Futuro vínculo de admissão a cycle_id/sessão/época é possível como referência à PK preservada, porém ainda exige implementação e qualificação específicas.

### C — Posse vigente

Um único registro registration_email_ownership, PK/FK cycle_id e índice UNIQUE parcial email_key where not released, coordena intenção e conta do mesmo ciclo. Pending/active/disabled não liberam claim; linking não cria claim novo. Terminalidade grava a operação e libera com CAS version=1→2 no mesmo COMMIT. Guardas proíbem apagar/retargetar claim ou reabri-lo. Normalização ASCII e collation C mantidas, sem equivalência especulativa Auth.

Fonte de posse é o registro canônico; a view reconcilia fontes de dados com ele, sem constituir outro reservador independente. Drift gera erro/inconsistência e não transferência automática. Asserts globais e triggers não cobrem DDL/manutenção que os desabilite; nenhuma cobertura global de Auth foi afirmada. Ausência de posse não autoriza cadastro, vínculo ou admissão.

### D — Migration e integridade

A única remoção é a constraint exata de email histórico da intenção, substituída após validação/backfill por índice histórico e unicidade vigente transversal (migration linhas 79–108). O novo CHECK de UUID é anterior ao backfill. Nenhuma PK/FK Auth foi removida ou enfraquecida; não há mudança de email, exclusão física, identidade fictícia ou DML de ativação no backfill.

Ordem de criação permite resolver a view e tabelas antes das funções/triggers que as usam; forward reference entre funções PL/pgSQL somente é utilizada após a definição correspondente. Funções de readers existentes são substituídas condicionalmente, sem provisionamento novo. Reescritas mantêm assinaturas; a nova prova privada de assessment exige implantação consistente de migration e parser, recusando a forma antiga. Dependências completas, resolução PL/pgSQL, triggers/cascatas e sintaxe permanecem não verificadas em PostgreSQL.

### E — Backfill

Mapeamento é por profile_id/registration_id/account_user_id/link, nunca por email. Perfil com nomes históricos desconhecidos é conservado; não se divide nome composto nem se infere upload. Assert detecta ausência de perfil, Auth/conta/link incompatível e memberships incoerentes. A colisão de dois claims vigentes aborta no índice único. UUID zero, chave inválida e ledger legado não vazio também impedem aplicação, sem seleção arbitrária ou reparo automático.

BEGIN/COMMIT abrangem DDL, backfill, substituição de constraint e ACLs. Erro antes do COMMIT deixa a transação abortada, sem consolidação parcial; runner deve encerrar/rollback, sem ignorar erros ou repetir automaticamente. A fixture de backfill tem seu próprio COMMIT anterior e permanece no banco descartável se a migration falhar: não confundir atomicidade da migration com rollback de todo o harness. Q01 abaixo registra lacunas dessa preparação.

### F — L01

`L01 = REMEDIATED_IN_SOURCE`, qualificação dinâmica NOT_EXECUTED. SQL reconcilia catálogo/claims antes de contar ciclos vigentes e terminais; não seleciona a primeira intenção nem deduplica por email. Snapshot TS valida relações, cardinalidades, claims e forma, recomputa a classificação e recusa contradição. Perfil vinculado é contado uma vez; terminal+vigente diferente resulta nonterminal; sobreposição de dois vigentes bloqueia. Ausência e Auth sem vínculo permanecem distintas. Dados corrompidos podem resultar em unavailable/rejeição conservadora, sem promessa de classificação detalhada de toda corrupção.

Evidências: migration linhas 214–254 e 391–397; registrationCycle.ts linhas 13–46; testes novos linhas 30–42 e qualification.sql linhas 75–86. A flag complete é atestação do coordenador DB confiável; não prova por si a completude de uma consulta arbitrária ou transporte que altere coerentemente resultado/estado. Continuam obrigatórios o statement revisado e a integridade do resultado. Sempre reuse=blocked; não há autoridade entregue por essa observação.

### G — Escritores e consumidores

| Caminho | Relação/defesa e compatibilidade |
|---|---|
| Cadastro/intenções | Reserva por identificadores, autorização atual/locks, claim criado no perfil; histórico ainda bloqueia RN-13 |
| Convites | Intenção→ciclo; assert antes de inspect/reserva/registro e guarda terminal na tentativa; resultado externo tardio pode continuar indeterminado (L02) |
| Vinculação/ativação | Link único e perfil existente; validação diferida permite conta antes do link na mesma transação, mas impede confirmar órfão; guardas terminais mantidas |
| Proteções administrativas | Assert adicional e mesmas regras de própria conta/último administrador, locks e recibos; perfil/membership finais revalidados |
| Perfil/foto/edição | Identidade imutável preserva CAS, nomes e fotos do próprio perfil; terminal bloqueia reservas/finish. Put anterior pode exigir reconciliação, não desaparece |
| Lifecycle | Claim liberado pelo terminal no mesmo COMMIT; reactivate sem alteração de status/membership; assessment sem liberação |
| Diretório/editor | Mesmo perfil canônico, assert adicional; diretório suprime terminais antes de busca/contagem/página; editor não entrega terminal como editável |
| CurrentAccount/reader administrativo | Funções security definer verificam consistência no snapshot; sem migration, fonte de provisionamento falha, sem fallback |
| Catálogo | Query direta exige função privada; futuro principal de leitura precisa de contrato/ACL qualificados. Não há novo grant ou binding; status/membership sozinhos não dispensam o novo pré-requisito |
| create_account/DML sem ciclo | Caminho antigo que criava conta sem perfil não confirma COMMIT; bloqueio intencional, sem inferir perfil pelo email. Adaptação futura necessária antes de utilizá-lo |
| student_provisioning opcional | Vazio é congelado por trigger; histórico impede migration; instalação posterior do artefato antigo não está coberta |
| update_account e manutenção privilegiada históricos | Não reescritos como admissão por ciclo/época. Funções antigas sem grants API/binding e DML de owner não recebem garantia de impedir todo tipo de reativação/gestão fora dos coordenadores contidos; qualificar/fechar antes de exposição |
| Auth externo | Sem trigger novo em auth.users; mudanças de identidade/email podem causar indisponibilidade global conservadora. Não qualificado como writer integrado |

A manutenção dos bloqueios do legado não conclui sua compatibilidade funcional. Preservação da função de cadastro contido via coordenador adaptado não implica liberação do create_account antigo. Nenhuma permissão operacional ou fluxo de admissão foi acrescentado. Não se afirma que owner/DDL ou todos os caminhos legados estejam impossibilitados de contornar todo invariante de negócio.

### H — Concorrência, autorização e indeterminação

Coordenadores mantêm locks líderes cms_admins/accounts e NOWAIT; depois executor/alvo/perfil/claims. Triggers de ownership e validação diferida reutilizam essas relações, sem retry. Writers ordinários podem adquirir locks de tupla/relação antes da guarda; NOWAIT e timeout limitam conflitos, mas não demonstram ausência de inversões/deadlocks. Índice único coordena email independentemente de checks em memória.

Revalidação persistente, confirmação, versão, recibos e ACK de COMMIT dos adapters permanecem; perda de ACK não vira sucesso. Leitura de assessment é observacional e pode perder validade entre snapshots, sem reservar email. Auth não compartilha locks/transação com CMS; persistem janelas temporais antes de efeitos externos e entrega. As quatro permutações não cobrem todos os vencedores, exclusão lógica versus cadastro, revogação do executor ou todos os writers. São gates de qualificação, não prova concorrente existente.

### I — Segurança e contenção

Novos objetos privados com revogações para PUBLIC/API/cms_* e pós-condições de ACL; SECURITY DEFINER qualifica objetos e usa search_path vazio. Owner/visibilidade têm gates, RLS é habilitada no registro novo, FORCE RLS anterior não é desligada. CREATE OR REPLACE preserva ACLs anteriores; não há novo GRANT, principal, conexão ou service_role genérico.

Privilégios efetivos/herdados, implantação e execução das funções pelos principals futuros precisam de qualificação. Não se promete defesa contra manutenção privilegiada que ignore o protocolo. RN-13=BLOCKED, RN-14=ADMISSION_BLOCKED e ADMIN_USER_LIFECYCLE=PARTIAL preservados. A criação de estruturas não autoriza acesso e não foi identificado novo caminho operacional permissivo.

### J — Evidências e qualificações

46 testes novos verificam principalmente o classificador/prova TS, casos negativos e assertions textuais de contenção. As regressões afetadas usam dependências simuladas e contratos anteriores; não demonstram persistência, COMMIT real, RLS ou concorrência. Logs/metadados temporários anteriores disponíveis foram relidos: 607 PASS, 0 falhas/skips, checks exit 0 e dois avisos históricos são evidência da campanha anterior, **não execução nesta revisão**.

qualification.sql prepara fonte/identidade/link/release e casos negativos, L01 exato e RN-13/14 bloqueadas. Usa INTO STRICT, EXISTS e IS DISTINCT FROM para os obrigatórios, com sentinelas em recusas; falta exercício explícito de toda variante de estado/versão/ACL. backfill.sql compara conteúdo e cardinalidade, mas seu conjunto links é vazio. Quatro specs têm uma permutação cada, priorizam recusa/serialização e não fornecem cobertura geral. legacy-account-versus-owner usa DML sintético de conta/perfil; **não executa o protocolo student_provisioning_operations**. Faltam fixtures dessa tabela vazia/não vazia, backfill ligado preexistente e falha transacional da migration. Preservação de fotos/recibos não é demonstrada por snapshots não vazios nesse harness. Nenhuma dessas qualificações foi executada.

### Finding da revisão

**I01-Q01 — LOW — Backfill preparado não exercita vínculo histórico nem rollback da migration em casos ambíguos.**

- Evidência: `supabase/tests/registration-cycle-email-ownership/backfill.sql:7`–24 cria somente conta administrativa independente e duas intenções (uma terminal), sem account_registration_links. A tabela é apenas incluída no snapshot (linha 22), e a única aplicação da migration é positiva (linha 26). `qualification.sql:65`–72 testa órfão após a migration, não falha/rollback durante o backfill.
- Invariante afetado: preservação de vínculos históricos não vazios e rejeição atômica de dados ambíguos. A fonte contém guardas/transaction; os cenários preparados não demonstram esses casos.
- Consequência: futura execução verde desses artefatos seria insuficiente para declarar backfill integralmente qualificado. Não é evidência de perda de dados nem defeito material da migration já demonstrado.
- Bloqueia commit contido: **não**. Bloqueia desenvolvimento contido do Incremento 02: **não**. Bloqueia usar essa evidência como qualificação suficiente para aplicar/integrar/release: **sim**.
- Tratamento objetivo: mediante autorização futura, acrescentar fixture com vínculo/recibo preexistentes e casos negativos separados (órfão, dois vigentes, legado com histórico), verificando ausência de consolidação parcial e constraint original preservada após erro. Nenhuma remediação executada nesta revisão.

Não há outros findings novos confirmados no recorte. L02/L03 e demais findings históricos permanecem; a dependência de mapeamento Auth da seção B é estrutural já prevista, distinta de Q01.

### Inventário exato de candidatos a futuro commit

Nenhuma seleção/staging autorizado agora. **Núcleo do Incremento 01: 16 caminhos**, sendo dez criados neste incremento, cinco fontes/testes rastreados modificados e um roadmap com seleção de hunks. O documento arquitetural é um **17º candidato separado**, originado na análise anterior e ainda não rastreado.

Novos deste incremento (integrais, dez):

1. server/cms/registrationCycle.ts
2. supabase/migrations/20261210000000_registration_cycle_email_ownership.sql
3. tests/registration-cycle-email-ownership.test.ts
4. supabase/tests/registration-cycle-email-ownership/qualification.sql
5. supabase/tests/registration-cycle-email-ownership/backfill.sql
6. supabase/tests/registration-cycle-email-ownership/same-email.spec
7. supabase/tests/registration-cycle-email-ownership/terminal-versus-reserve.spec
8. supabase/tests/registration-cycle-email-ownership/link-versus-cancel.spec
9. supabase/tests/registration-cycle-email-ownership/legacy-account-versus-owner.spec
10. docs/registration-cycle-and-email-ownership-contained.md (implementação + esta revisão)

Rastreados modificados (cinco; hunks exclusivamente do incremento):

11. server/cms/adminUserLifecycle.ts — import/classificação do snapshot na prova de assessment.
12. server/cms/sql/provision-current-account.sql — predicado de consistência do ciclo, sem novos grants.
13. server/cms/sql/provision-administrative-reader.sql — mesmo predicado.
14. server/cms/studentCatalogQuery.ts — predicado no snapshot estudantil.
15. tests/admin-user-lifecycle.test.ts — fixture da nova prova persistente.

Seleção documental parcial:

16. docs/mvp-readiness-and-prioritized-roadmap.md — somente seções “Incremento 01 — ciclo cadastral e posse vigente de email” e “Revisão técnica do Incremento 01” desta intervenção. Excluir hunks R2, a seção anterior da análise Auth e demais mudanças anteriores não autorizadas para esse futuro lote.

Candidato documental separado:

17. docs/auth-contract-feasibility-and-architecture.md — arquivo criado pela análise anterior; acréscimos posteriores registram DA-01..04/Incremento 01 e esclarecimento desta revisão. Como ainda não existe no HEAD, adicionar o caminho inteiro versionaria também a análise anterior. Exige escopo expresso na futura autorização; não tratar como simples hunk de arquivo já versionado. Se excluído, preservá-lo integralmente no working tree.

Excluir docs/cms-local-database-validation.md e todos os 244 não rastreados originais, além de outras alterações alheias. Este inventário distingue análise anterior, incremento, revisão e exclusões; não é autorização de commit.

### Classificação e fechamento

READY_FOR_CONTAINED_COMMIT significa ausência de defeito material impeditivo identificado nesta revisão estática, mantendo os limites descritos. INCREMENT_02_STRUCTURAL_READINESS=CONDITIONAL pela evolução persistente ainda necessária antes de reutilizar sujeito/conta entre ciclos e pelas dependências de writers/principals; não exige terminar DA-02/03/04 antecipadamente, nem autoriza seu início.

Alterações desta revisão exclusivamente em apêndices de revisão deste documento e do roadmap, mais esclarecimento arquitetural no documento Auth. Nenhuma fonte, migration, teste ou qualificação modificada. RN-01..15 e DA-01..04 preservadas; RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, lifecycle PARTIAL, L02/L03 e findings independentes mantidos; ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados e SQL/specs NOT_EXECUTED, ambiente integrado/L-02F suspensos. Sem teste, SQL, serviço, remoto, staging, commit, push ou liberação operacional.

Próxima intervenção única recomendada: **commit local seletivo do Incremento 01**, mediante autorização expressa do lote (incluindo decisão sobre o documento arquitetural anterior), mantendo Q01 como gate da futura qualificação. Nenhum incremento seguinte ou preparação ambiental iniciados.


## Continuidade no Incremento 02 — 10/12/2026

A limitação estrutural da revisão acima foi tratada em fonte no [Incremento 02](auth-identity-provenance-and-invitation-attempts-contained.md): slot de conta por cycle_id e vínculos Auth históricos/vigente separados preservam a PK/FK/uniques legadas e a linha terminal. user_profiles.account_user_id permanece referência de compatibilidade/história legada, não seleciona a nova conta por sujeito. CurrentAccount passa a usar o vínculo vigente; projeções e writers incompatíveis são bloqueados em vez de escolher o cadastro histórico.

O registro original deste documento permanece histórico da revisão I-01. Não se declara I01-Q01 remediado: novos artefatos I-02 não qualificam o backfill anterior. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, I-03/04 não iniciados e SQL/qualificações NOT_EXECUTED. Este apêndice é necessário para evitar interpretar a limitação anterior como modelo final inalterado após I-02.
