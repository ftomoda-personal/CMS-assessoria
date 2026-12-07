# Partners/Offers — disponibilidade persistente

Data: 07/12/2026, America/Sao_Paulo. Referência: **R1** do [roadmap priorizado](mvp-readiness-and-prioritized-roadmap.md), identificador desta revisão; ID do roadmap original continua não confirmado.

**PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED**

**PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS** preservado no escopo histórico de apresentação sintética. Esta entrega não amplia a aprovação humana para persistência, segurança operacional ou release.

## Atualização — concorrência após correção sintática autorizada

**16 PASS, 0 FAIL, 0 INCONCLUSIVE, 0 NOT_EXECUTED**. Os 16 specs receberam somente duas substituições de representação do literal JSON de claims por `chr(123)`/`chr(125)`, mantendo o mesmo texto e toda a semântica. Causa confirmada nos fontes oficiais do isolationtester 17.11: `}` encerra bloco SQL mesmo dentro de string SQL. Originais, patch e igualdade do payload preservados.

Uma execução por spec em banco novo; esperas/liberações, conflitos previamente esperados, recibos e verify conferidos na saída completa. Nenhum timeout/retry ou mudança de produto/migrations/expectativas. Backfill e qualificação SQL PASS anteriores permanecem aplicáveis por integridade dos arquivos e não foram repetidos. [Resultados individuais, fontes e evidências](cms-local-database-validation.md).

A classificação atual passa a **IMPLEMENTED_AND_LOCAL_DB_VALIDATED** somente no escopo local exercitado. A falha inicial de parse e os 15 NOT_EXECUTED da primeira campanha permanecem no histórico. Ambiente encerrado, 17 bancos sintéticos descartados, imagens/configuração/volume preservados. API EXECUTE continua negado; Auth operacional e release não foram aprovados. Aguardar revisão antes de versionamento ou outra intervenção.

## Atualização — campanha PostgreSQL local de 07/12/2026

Ambiente Supabase local exclusivo preparado e encerrado; [guia reutilizável e evidências](cms-local-database-validation.md). **Backfill SQL PASS** e **qualificação SQL PASS** em PostgreSQL 17.11 oficial, sem modificar inputs, grants ou assertions. A base padrão permaneceu sem dados/tabelas CMS; bancos de teste descartados.

Runner oficial 17.11 encontrado na própria imagem. Primeiro spec `activate-disable-first.spec` falhou no parser, linha 25, antes do setup (`syntax error ... unexpected character "'"`). Os outros 15 compartilham o trecho sintático e ficaram **NOT_EXECUTED — SHARED_PRECONDITION_FAILED**. Nenhuma concorrência foi aprovada; não houve correção nesta intervenção. Classificação permanece **IMPLEMENTED_PENDING_DB_VALIDATION**, agora por concorrência pendente, não por indisponibilidade de PostgreSQL ou runner.

A seguir permanece o relato histórico de implementação. Suas marcações ENVIRONMENT_UNAVAILABLE descrevem a etapa anterior e são superadas somente pelos resultados reais acima nos respectivos escopos. A próxima autorização mínima é corrigir a compatibilidade sintática dos specs e executar a concorrência, sem repetir os grupos SQL aprovados sem justificativa.


## Baseline e decisões

Branch `staging/current-account`, HEAD `a4a3a6acd33c25a8e7b9ece79a526a138c7d6515`. Índice vazio e rastreados limpos no início; 238 arquivos não rastreados preexistentes, incluindo o roadmap. Inventário SHA-256 em memória de 534 arquivos antes da primeira edição. Sem fetch ou confirmação remota nova.

A primeira resposta do proprietário propôs preservar legados desconhecidos; **a instrução posterior a substituiu explicitamente**: classificar todos os parceiros legados como ativos, preservando a disponibilidade operacional anterior. Novos parceiros também são ativos por padrão. Não há campo de escolha de disponibilidade no cadastro.

Inspeção dirigida das migrations, SQL/servidor, tipos, mappers, repositories, comandos e documentos não encontrou outro mecanismo persistente anterior de desativação. A tabela `partners` tinha apenas id, nome, site, logo e `ever_associated`; o status visual era derivado das associações, sem ser autoridade de disponibilidade. A fixture tinha conjuntos enabled/disabled exclusivamente em memória. Não se inferiu disponibilidade a partir de ofertas. A inspeção é local; o catálogo remoto atual não foi consultado.

Ofertas persistem publicação, início, expiração, enabled e deleted_at. `offer_effective_status` deriva draft/inactive/scheduled/expired/active pela data transacional de São Paulo. **Não foi localizado worker/cron persistente de publicação** no código dirigido: a passagem da data torna a oferta elegível na leitura. Cancelar o agendamento precisa remover a publicação corrente e o início; simplesmente desabilitar a oferta não a transformaria em rascunho.

`ever_associated`, trigger de associação, FK e guard de exclusão já preservam histórico de vínculo, inclusive após desvinculação de rascunho ou soft-delete. Foram reaproveitados sem reescrever o passado. Não havia journal adequado para preservar a publicação anterior de um agendamento cancelado; foi criada a menor extensão privada específica.

## Migration e backfill

Nova migration: [`20261207000000_partner_availability.sql`](../supabase/migrations/20261207000000_partner_availability.sql). Nenhuma migration histórica foi modificada ou aplicada. Não foi adicionada ao manifesto histórico nem a uma allowlist de release.

- `partners.available boolean NOT NULL DEFAULT true`: a decisão explícita de migração classifica os legados como ativos e fornece o default para criações autorizadas fora do React.
- O backfill não faz UPDATE em ofertas, não altera datas/publicação/associações/ever_associated, nem insere eventos de reativação. Os triggers de disponibilidade só são criados depois da adição da coluna.
- A migration é transacional e não idempotente por reaplicação. Trava partners para DDL e recusa colunas inesperadas, inclusive uma disponibilidade preexistente. Exige ownership comum qualificado, RLS e ausência de FORCE RLS no perfil preparado, sem corrigir permissões por conveniência. Se existir mecanismo diferente no destino, parar e revisar; não sobrescrever estados conhecidos.
- Destino, catálogo instalado, dependências e seleção explícita de arquivos precisam ser revisados antes de qualquer aplicação futura. Não usar descoberta de migrations, `db push` indiscriminado ou remoção do gate do limiter.

O contrato de transporte aceita `boolean | null` conservadoramente, e o mapper representa campo ausente como desconhecido, sem inferência por contagem. Isso **não é estratégia alternativa de backfill**: no schema preparado, a coluna é NOT NULL e todos os legados começam ativos por decisão humana. Valores inválidos são recusados; desconhecido não autoriza associação/publicação/ativação e não é apresentado como inativo conhecido.

## Contratos e transições

### Comando

`public.set_partner_availability(p_id uuid, p_available boolean) → jsonb`.

Recibo mínimo: `partner_id`, `available`, `changed`, `event_id` textual ou null, `deactivated`, `schedules_cancelled`, `unaffected`. Contagens vêm das linhas efetivamente alteradas e registradas na mesma transação. A cascata confere ROW_COUNT e a linha persistida contra a transição esperada; uma escrita suprimida/divergente aborta, em vez de produzir contagem fictícia. `unaffected` conta ofertas correntes não soft-deletadas do parceiro que não sofreram os dois efeitos; não inclui ofertas históricas soft-deletadas. Oferta expirada é preservada e entra em não afetadas. Confirmação no diálogo usa a leitura atual como informação prévia; **o recibo é o resultado autoritativo**, podendo divergir diante de concorrência.

Repetir o mesmo estado desejado é no-op de estado: `changed=false`, evento null e zero efeitos, sem novo histórico. Isso não permite retry automático nem reconcilia uma resposta perdida. Após incerteza, os bloqueios existentes continuam válidos.

### Desativação

Na mesma transação: parceiro fica indisponível; ofertas ativas ficam enabled=false; agendadas retornam a draft com published_at/starts_on null, publication_mode=now e enabled=true. Demais campos permanecem, inclusive expiração, conteúdo e associação. Inativas, rascunhos, expiradas e soft-deletadas não são reescritas. Nenhuma oferta é excluída.

O trigger de disponibilidade cobre também mudanças autorizadas por SQL/definer. Falha de autorização, journal, constraint ou atualização de qualquer oferta aborta todo o comando, incluindo parceiro e histórico.

### Reativação

Somente `available=true`, com evento real de mudança. Nenhuma oferta, data, agendamento cancelado ou efeito anterior é restaurado. Voltar a publicar um rascunho cancelado requer ação explícita e regras normais de publicação. `activate_scheduled_offer` e `set_offer_enabled` não publicam esse rascunho.

### Histórico

`cms_private.partner_availability_events`: identidade do parceiro, estado anterior/novo, ator autenticado, instante e transação. `cms_private.partner_offer_effects`: evento, UUID da oferta, efeito e snapshot JSON completo da linha anterior, preservando datas/publicação/conteúdo originais.

Tabelas com RLS, sem políticas positivas ou grants de API. UPDATE/DELETE/TRUNCATE são recusados por triggers de imutabilidade. Não há FK para apagar eventos ao excluir um parceiro elegível. O vínculo evento→efeitos usa FK; a exclusão física de ofertas continua proibida pelo guard existente. Owners/administradores do banco continuam parte da fronteira confiável; não se promete resistência a um owner que desabilite triggers ou altere DDL.

O guard original de ofertas foi substituído incrementalmente, preservando suas regras e OID. A única exceção à imutabilidade de published_at exige execução aninhada pelo trigger de cascata do owner qualificado, evento da mesma transação e snapshot exato da oferta agendada; somente os quatro campos de cancelamento podem mudar. Não existe GUC de bypass nem exceção aberta para RPCs normais.

## Invariantes, atomicidade e concorrência

Invariantes pretendidas após cada transação concluída, ainda pendentes de comprovação real em PostgreSQL:

1. Parceiro indisponível não ganha nova associação, primeira publicação, reativação ou mudança temporal de oferta publicada incompatível com disponibilidade.
2. Desativação remove ofertas ativas/agendadas elegíveis daquele parceiro por uma única transação; não modifica outros parceiros.
3. Publicação cancelada não reaparece com a passagem da data antiga; o histórico original permanece disponível no journal privado.
4. Reativação do parceiro não altera ofertas. Histórico de associação nunca é apagado ou reduzido.
5. Falha intermediária não deixa disponibilidade, ofertas ou histórico parcialmente persistidos.

Estratégia: as quatro RPCs existentes de escrita de ofertas adquirem locks de parceiros antigos/novos em ordem UUID antes da linha da oferta; o helper revalida associação e publicação após obter os locks, levantando `40001` se a observação mudou. A RPC de disponibilidade trava um parceiro e depois suas ofertas em ordem UUID. Não há mutex global ou lock abrangente de runtime; o lock de tabela é apenas o DDL da migration.

O guard de ofertas faz verificação e lock também nas vias SQL autorizadas alternativas; publicação/ativação/agendamento não dependem de frontend. Atualização simples de conteúdo histórico no mesmo parceiro continua possível. Remover uma associação de rascunho não apaga `ever_associated`.

Exclusão concorrente com associação reaproveita o lock do parceiro, FK e marcador histórico: se a associação vence, a exclusão é recusada; se a exclusão vence, a associação não encontra parceiro válido. Nas RPCs, publicação/agendamento/ativação primeiro serializam no parceiro: se vencem antes, a desativação subsequente trata o resultado; se a desativação vence, a operação incompatível é recusada. Reativação e desativação do mesmo parceiro também serializam.

SQL privilegiado arbitrário que já tenha travado uma oferta antes do parceiro pode produzir deadlock; PostgreSQL deve abortar uma transação integralmente, preservando invariantes. Não se promete ausência de deadlock ou progresso automático nessas vias. `40001`/`40P01` são conflitos, sem retries automáticos. O receipt não é ledger de idempotência durável para reenvio de comandos incertos.

## Autorização e contenções

A nova operação exige `auth.uid()`, membership e conta atual administrator/active, nunca papel ou ator enviados no payload. Preserva o predicado administrativo existente, reforçando a nova operação com consulta da conta atual; isso não qualifica Auth, sessão ou política de revogação.

**EXECUTE da nova RPC e helpers permanece revogado de PUBLIC, anon, authenticated e service_role.** Coluna available não recebe INSERT/UPDATE de API. Nenhum endpoint de backend, grant, allowlist de autorização ou política RLS positiva foi ampliado. As quatro RPCs antigas preservam assinatura/OID/ACL, com locks/regras novos. A aplicação da migration e o uso do comando são assuntos separados: a UI preparada receberá negação de autorização até uma frente específica qualificar e autorizar o canal de execução.

Não se substitui o enforcement atual de contas/identidade, não se usa service_role no frontend, não se ativa cadastro/convite e não se retoma L-02F. O manifesto antigo permanece histórico e incompatível com execução automática do inventário atual.

## Integração de aplicação

- Tipos/projeções de partners incluem available; mappers e listas usam disponibilidade explícita na aplicação integrada. Campo ausente não recupera status a partir de ofertas.
- Novo `availabilityRepository.ts` chama uma única RPC, valida o alvo do recibo pelo UUID solicitado, estado, evento e contagens coerentes; projeta somente campos conhecidos. Resposta perdida, 5xx ou recibo inválido permanecem uncertain. Rejeições DB específicas mantêm evidência privada; sem retry.
- O provider usa o coordenador existente, continuidade de sessão, bloqueio síncrono e refresh conjunto. Confirmação de escrita e falha posterior de leitura continuam distintos; refresh não prova rollback nem resolve incerteza.
- Mesmo controle, confirmação, feedback e Toast aprovados; no caminho persistente, mensagens operacionais usam o recibo e não dizem “simulação”. Não houve mudança de CSS, layout, paginação, foco, DatePicker, pacote Spectra ou fontes.
- `usePartnerAvailability` usa dados persistentes no produto. O contexto sintético continua opt-in e exclusivo das fixtures. O frontend não implementa uma segunda cascata operacional.
- `dispatchOfferCommand` e formulário recusam associações/publicações/ativações sem parceiro explicitamente disponível. Essas verificações são UX/preflight; o SQL é a autoridade.
- Fixture ganhou modo explícito `?availability=persistent-contract` para exercitar provider→adapter→recibo com transporte fictício. A cascata em memória permanece somente implementação de teste, sem fallback de rede.

## Arquivos do incremento

| Grupo | Criados ou modificados |
|---|---|
| Migration nova | `supabase/migrations/20261207000000_partner_availability.sql` |
| Contrato/adapter novo | `src/features/partners/availabilityRepository.ts` |
| Tipos, leitura e mapeamento | `src/lib/supabase/database.types.ts`; `src/features/partners/{model,mappers,list,supabaseReadRepository,supabaseWriteRepository}.ts` |
| Coordenação e seam | `src/app/{CmsData.tsx,useCmsData.ts}`; `src/features/partners/{partnerMutation.ts,presentation/availability.ts}` |
| Componentes existentes | `src/features/partners/components/{PartnerForm,PartnersTable}.tsx`; `src/features/partners/pages/PartnerListPage.tsx`; `src/features/offers/{offerCommands.ts,components/OfferForm.tsx}` |
| Testes de aplicação | novo `tests/partner-availability.test.ts`; ajuste de dados de parceiros explícitos em `tests/offer-commands.test.ts` |
| Fixture/navegador | `tests/browser/partners-offers/{client.ts,fixture.tsx,tsconfig.json}` e novo `persistent-availability.cjs` |
| Testes de banco preparados | `supabase/tests/partner-availability/{backfill.sql,qualification.sql}` e 16 arquivos `.spec` |
| Documentação | este documento e atualização pontual do roadmap |

Ajustes no arquivo não rastreado de testes de comandos e no roadmap são mudanças intencionais deste escopo; os demais não rastreados preexistentes permanecem preservados. Não houve adição ao índice, commit ou push.

## Validação executada

### Análise estática

Inspeção dirigida das vias de escrita, status SQL/tempo, histórico, ACL e locks. Comparação de integridade contra o inventário inicial no encerramento. Isso não equivale a parse/execução PostgreSQL ou verificação de catálogo.

### Unitários, adapter e regressões sintéticas Node

`node --test tests/partner-availability.test.ts tests/offer-commands.test.ts tests/partner-mutation-ui.test.ts tests/joint-data.test.ts tests/partners-offers-fixture.test.ts tests/offer-form-contracts.test.ts tests/partners-write-repository.test.ts tests/partner-read-by-id.test.ts`: **181 PASS, 2 skips históricos, 0 falhas, 183 casos**.

Inclui recibos/contagens inválidos, negação, perda de resposta, conflito, single-dispatch, refresh-failed, incerteza selada, mapper/status e recusa de novas operações em parceiro indisponível/desconhecido; reutiliza testes de CRUD, coordenação e formulários. Não valida triggers ou locks reais.

Depois da extensão do transporte da fixture, repetidos somente os grupos afetados `partner-availability.test.ts` e `partners-offers-fixture.test.ts`: **33/33 PASS**, sem falhas. São subconjunto/regressão direcionada, não 33 resultados adicionais independentes aos 183.

### Navegador dirigido

`tests/browser/partners-offers/persistent-availability.cjs`, Playwright já disponível no runtime da ferramenta e Chrome headless, fixture isolada em loopback: **PASS**. Confere seam sintético original, caminho da aplicação sem contexto de disponibilidade sintética consumindo RPC simulada, contagens do recibo, histórico/cancelamento, reativação sem mudanças em ofertas, rejeição/incerteza sem falso sucesso e três larguras 375/768/1400 sem overflow. **Zero pageerrors e zero requisições externas observados.** Sem repetir 36/36 composições ou alegar nova aprovação humana.

O sandbox inicialmente impediu bind/Chrome; execução local delimitada foi autorizada pela revisão automática e passou. Configuração existente desabilita env real e rede externa; não houve instalação. Servidor Vite de teste encerrado ao final. Nenhum serviço de banco iniciado.

### Typecheck

`npm run typecheck`: **PASS**. Typecheck dedicado da fixture, incluindo o teste novo, também **PASS**. A primeira checagem encontrou perda de tipo no recibo na união do coordenador; corrigida preservando a observação tipada do adapter antes da checagem final. Nenhum erro de tipos remanescente.

### Lint e whitespace

`npm run lint`: **PASS**, com os dois avisos preexistentes no-control-regex em `server/cms/studentProvisioning.ts:120` e `server/cms/postgresStudentProvisioning.ts:19`. `git diff --check`: **PASS**. Nenhum build foi necessário ou executado.

## Testes de banco preparados e não executados

**NOT_EXECUTED — ENVIRONMENT_UNAVAILABLE**: aplicação/backfill de migration, RPCs/triggers/RLS/ACL efetivos, rollback real, locks e concorrência PostgreSQL. Não havia psql/pg_isready no PATH ou nas instalações usuais consultadas, nem socket de banco local nos caminhos usuais. Não foram consultados endpoints, envs ou credenciais nem iniciado banco/VM. Não se iniciou campanha de provisionamento/diagnóstico. A ausência desses recursos nesta inspeção delimitada não prova ausência de qualquer banco no computador.

- `backfill.sql`: após foundation+I-01 em banco descartável vazio, prepara legados associados/não associados e snapshots, inclui somente a migration nova e exige igualdade integral de ofertas/colunas antigas e journal vazio.
- `qualification.sql`: após instalar os três arquivos revisados em outro banco local vazio, prepara fixtures fictícias; testa default, combinação de estados, contagens, histórico, reativação/no-op, bloqueios por vias diretas/RPC, exclusão atual/histórica, falha intermediária/rollback de ofertas e journal, supressão de escrita sem recibo fictício, negação e contenção de API.
- 16 `.spec` de isolationtester: duas ordens de serialização para criação, publicação, agendamento, ativação, enable, processamento de publicação agendada, reativação e exclusão versus associação. Cada arquivo tem uma única permutation e **exige banco novo/vazio**. Não reutilizar DB de outro spec; teardown preserva evidência. Conflitos/negações podem abortar o escritor; verificar invariantes após commits, não apenas a ausência de erro do runner.

Pré-requisitos futuros: PostgreSQL/Supabase local compatível já disponível e autorizado, auth.uid/roles/tabelas compatíveis e owner comum; seleção explícita foundation→I-01→migration nova, sem limiter ou frentes ALS por descoberta. Perfis locais de Auth servem só à semântica SQL; não estabelecem compatibilidade do Auth remoto. Os scripts guardam prefixo `cms_partner_availability_test_`, mas **o nome do banco não prova localidade**: operador deve conferir origem local e credenciais descartáveis antes da conexão. Resultados/erros esperados do isolationtester devem ser revisados e registrados quando executados; nenhum PASS de DB é declarado agora.

## Limitações e próxima ação mínima

Código completo no escopo, com garantias SQL implementadas em fonte, mas ainda sujeito à execução dos testes reais. Nenhuma prova de commit/rollback, concorrência ou catálogo instalado decorre dos mocks ou do navegador. Não há aprovação de release ou autorização para conceder EXECUTE.

Próxima ação mínima: revisão do proprietário sobre migration, backfill explícito, recibo, locks e contenção; depois, sob autorização específica e disponibilidade de infraestrutura local adequada, executar `backfill.sql`, `qualification.sql` e os specs preparados. Não iniciar infraestrutura automaticamente. Qualificação operacional de Auth e concessão do canal continuam frente distinta, com L-02F suspensa.

Sem alterações de Spectra/tgz/Figma/vercel.json/proteções de deployment, migrations históricas, quatro outros incrementos visuais, cadastro/convite de usuários ou artefatos L-02F. Nenhum acesso remoto, dado/credencial real, instalação, Docker/Colima/Lima, commit, push ou deployment.

## Estado final do repositório

Conferência SHA-256 contra os 534 arquivos iniciais: 20 arquivos preexistentes alterados, todos listados no escopo acima; **514 demais idênticos e nenhuma remoção**. São 18 rastreados modificados e dois não rastreados preexistentes intencionalmente atualizados (roadmap e teste de comandos). Foram criados 23 arquivos; o inventário final tem 557 arquivos rastreados/não rastreados e **261 não rastreados** (238 preservados, com as duas edições autorizadas, mais 23 novos). Diretórios ignorados de cache de testes não integram essa contagem.

Branch/HEAD inalterados e índice vazio. Hash do tgz definitivo permanece `22c501ccab819b73cff1d13d54b621d7aff8d2b29f18911519ed3dad87a40584`; migrations históricas, vercel.json, pacote/lockfile e quatro outras apresentações permaneceram idênticos. Aguardar revisão do proprietário antes de versionamento ou validação operacional.


## Encerramento documental e seleção para commit local — 07/12/2026

Revisão final aprovada no escopo local: `PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS` (36/36 humanos no escopo sintético) e `PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED`. Produto e migrations coincidem com os conteúdos das campanhas PostgreSQL; os specs coincidem com os hashes da campanha final 16/16 PASS. Nenhuma alteração funcional posterior foi identificada.

Preservados backfill SQL PASS, qualificação SQL PASS, 16/16 concorrência PASS, 181 testes direcionados, regressão 33/33, Chrome dirigido, typecheck/lint/whitespace e os dois avisos preexistentes. Os dois skips históricos permanecem skips nos arquivos locais originais, sem remoção ou promoção a PASS. A falha de parse antes do setup da primeira campanha continua histórica; as 16 correções posteriores foram exclusivamente sintáticas e mantiveram o payload textual, transações, permutações e invariantes.

As contagens históricas não são somadas como execuções independentes nem reapresentadas como testes executados neste encerramento. Não se repetiu teste funcional, banco, build/typecheck ou campanha de frontend. Revisão atual: diff, integridade, dependências, referências, whitespace e ausência de material sensível nos candidatos.

### Lote explícito de 44 arquivos

#### A — Implementação de produto (15)

- `src/app/CmsData.tsx`
- `src/app/useCmsData.ts`
- `src/features/offers/components/OfferForm.tsx`
- `src/features/offers/offerCommands.ts`
- `src/features/partners/availabilityRepository.ts`
- `src/features/partners/components/PartnerForm.tsx`
- `src/features/partners/components/PartnersTable.tsx`
- `src/features/partners/list.ts`
- `src/features/partners/mappers.ts`
- `src/features/partners/model.ts`
- `src/features/partners/pages/PartnerListPage.tsx`
- `src/features/partners/partnerMutation.ts`
- `src/features/partners/presentation/availability.ts`
- `src/features/partners/supabaseReadRepository.ts`
- `src/features/partners/supabaseWriteRepository.ts`

#### B — Migration e contrato persistente (2)

- `src/lib/supabase/database.types.ts`
- `supabase/migrations/20261207000000_partner_availability.sql`

#### C — Testes e fixtures necessários (24)

- `supabase/tests/partner-availability/activate-disable-first.spec`
- `supabase/tests/partner-availability/activate-write-first.spec`
- `supabase/tests/partner-availability/backfill.sql`
- `supabase/tests/partner-availability/create-disable-first.spec`
- `supabase/tests/partner-availability/create-write-first.spec`
- `supabase/tests/partner-availability/delete-associate-disable-first.spec`
- `supabase/tests/partner-availability/delete-associate-write-first.spec`
- `supabase/tests/partner-availability/enable-disable-first.spec`
- `supabase/tests/partner-availability/enable-write-first.spec`
- `supabase/tests/partner-availability/publish-disable-first.spec`
- `supabase/tests/partner-availability/publish-write-first.spec`
- `supabase/tests/partner-availability/qualification.sql`
- `supabase/tests/partner-availability/reactivate-disable-first.spec`
- `supabase/tests/partner-availability/reactivate-write-first.spec`
- `supabase/tests/partner-availability/schedule-disable-first.spec`
- `supabase/tests/partner-availability/schedule-processing-disable-first.spec`
- `supabase/tests/partner-availability/schedule-processing-write-first.spec`
- `supabase/tests/partner-availability/schedule-write-first.spec`
- `tests/browser/partners-offers/client.ts`
- `tests/browser/partners-offers/fixture.tsx`
- `tests/browser/partners-offers/persistent-availability.cjs`
- `tests/browser/partners-offers/tsconfig.json`
- `tests/offer-commands.test.ts`
- `tests/partner-availability.test.ts`

#### D — Documentação e roadmap (3)

- `docs/cms-local-database-validation.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`
- `docs/partners-offers-persistent-availability.md`

#### E — Excluídos e preservados

Os demais **236 arquivos não rastreados** ficam fora do índice e do commit. Incluem fontes históricas, experimentos e preparações de Auth/contas de outras frentes. Nenhum foi incluído por proximidade de diretório ou para completar uma referência contextual. Artefatos do runtime, evidências brutas, logs, dumps, discos, imagens, configurações privadas, arquivos env, credenciais e materiais L-02F não integram o lote.

As evidências de execução ficam no diretório local descrito no guia. Entram no commit somente fontes de testes, specs, fixtures e resumos documentais necessários, sem senhas, tokens, DSNs sensíveis ou dumps. A referência ao antigo manifesto Batch 2 e às preparações de Auth não autoriza aplicação ou incorporação desses arquivos.

### Completude, rastreabilidade e limites

O lote é autocontido no contexto do parent `a4a3a6acd33c25a8e7b9ece79a526a138c7d6515`: imports de produto/testes, arquivos de fixture, tsconfig e inclusões SQL usam arquivos já versionados no parent ou incluídos explicitamente neste lote. Dependências externas permanecem as já declaradas e as ferramentas de teste documentadas; não se instalou pacote nem se introduziu fallback de mock no produto.

A campanha histórica de 181 casos foi executada no workspace, que também continha testes locais preexistentes de outras frentes. Sua linha de comando acima preserva o registro histórico e não garante que todo esse conjunto esteja no checkout deste commit. Para o subconjunto versionado diretamente relacionado ao incremento, há comando autocontido abaixo, **não executado novamente neste encerramento**:

```sh
node --test tests/partner-availability.test.ts tests/offer-commands.test.ts tests/partners-offers-fixture.test.ts tests/partners-write-repository.test.ts tests/partner-read-by-id.test.ts
```

A prévia usa a configuração isolada já versionada `tests/browser/partners-offers/vite.config.ts`; o script novo usa Playwright existente, por pacote resolvível ou `CMS_PLAYWRIGHT_PATH`, sem exigir credenciais. Os testes SQL e specs dependem da base oficial e do runner descritos no guia, sem substitutos manuais de Auth ou configurações privadas versionadas. Os comentários NOT_EXECUTED nos fontes SQL/specs registram a preparação original; os resultados atuais estão nos documentos e evidências, sem alteração desses comentários nesta revisão.

Mantidos intactos: migrations históricas, vercel.json/proteção de deployment, pacote/lockfile/tgz Spectra definitivo e arquivos dos quatro outros incrementos de apresentação. Partners/Offers preserva interfaces aprovadas, com a integração já validada em fonte. Sem aprovação operacional, concessão de EXECUTE de API ou autorização de release. L-02F permanece suspensa e não foi acessada.

O proprietário autorizou um único commit local seletivo, após revisão integral do staged; push não autorizado. A mensagem acordada é `feat(partners-offers): implement and validate persistent partner availability`. O hash será reportado após o commit, sem commit documental adicional para autorreferência. Índice inicialmente vazio; somente os 44 arquivos listados poderão ser adicionados. Próxima frente planejada: qualificação do acesso operacional, que não é iniciada aqui.
