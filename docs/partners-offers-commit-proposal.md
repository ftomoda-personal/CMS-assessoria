# Proposta de commit exclusivo — Partners/Offers

PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS (apenas apresentação/interação sintética). Preparação sem staging, commit ou push. Aprovação humana informada: 36/36.

## Estado Git local

- Branch: `staging/current-account`.
- HEAD: `2e441c0c0e0408fe1014c6c50355d65eea149ef1`.
- Staged: 0; unstaged rastreados: 11; não rastreados atuais: 270.
- Nenhum fetch/consulta remota. Referências abaixo são somente as conhecidas localmente:

- `origin c7bb50aa48c9eeff10abc758e2510dcc6c2befe8`.
- `origin/main c7bb50aa48c9eeff10abc758e2510dcc6c2befe8`.
- `origin/staging/current-account 2e441c0c0e0408fe1014c6c50355d65eea149ef1`.

## Fronteira de commit e pré-requisito explícito

Os candidatos abaixo pertencem ao incremento Partners/Offers. Não foi usado git add nem um curinga de staging. Arquivos de F07, experimentos, backend, migrations e campanhas anteriores alheias ficam excluídos.

Há três fixtures compartilhadas, preexistentes e ainda não rastreadas, importadas pela prévia/testes. Não pertencem exclusivamente a este incremento e não foram incorporadas silenciosamente:

- `tests/browser/config.ts`.
- `tests/browser/fakeClient.ts`.
- `tests/browser/fakeCurrentAccount.ts`.

**A proposta exclusiva não é autossuficiente em um checkout limpo enquanto esses três pré-requisitos não forem versionados.** A opção que preserva o escopo é um baseline separado dessas fixtures, antes do commit Partners/Offers; alternativa exige aprovação explícita para incluí-las como suporte. Nenhuma dessas ações foi executada. Isso é uma pendência de fronteira de versionamento, não uma falha da apresentação local já validada.

## Relação exata dos candidatos

41 arquivos: 11 rastreados modificados e 30 não rastreados.

| Arquivo | Estado | Resumo |
|---|---|---|
| `docs/partners-offers-commit-proposal.md` | não rastreado | Proposta exclusiva de versionamento e pré-requisitos de fixtures, sem staging. |
| `docs/partners-offers-integrated-validation.md` | não rastreado | Histórico, aprovações 36/36, encerramento sintético e limites operacionais. |
| `docs/partners-offers-versioning-inventory.json` | não rastreado | Inventário exato de candidatos, exclusões e estado Git conhecido localmente. |
| `docs/spectra-datepicker-evolution-proposal.md` | não rastreado | Preserva proposta histórica e registra integração/commit definitivo. |
| `package-lock.json` | unstaged | Sincroniza caminho local e integridade SHA-512 somente do Spectra. |
| `package.json` | unstaged | Aponta a dependência Spectra existente ao tgz seletivo definitivo, sem novas dependências. |
| `scripts/package-spectra-datepicker-final.py` | não rastreado | Rebuild seletivo offline em tmp a partir de Git e guarda de equivalência antes de empacotar. |
| `src/app/CmsData.tsx` | unstaged | Propaga sucesso confirmado após refresh e protege elegibilidade opt-in da apresentação sintética. |
| `src/app/useCmsData.ts` | unstaged | Expõe aviso de sucesso e dispensa ao consumidor de apresentação. |
| `src/features/offers/components/OfferForm.tsx` | unstaged | Integra DatePicker aprovado, entrada/validade/dirty state, limites, descarte e elegibilidade. |
| `src/features/offers/list.ts` | unstaged | Paginação aprovada de dez ofertas por página. |
| `src/features/offers/pages/OfferListPage.tsx` | unstaged | Toast local e chegada confirmada com retorno ao topo; mantém listagem existente. |
| `src/features/offers/useBusinessToday.ts` | não rastreado | Referência civil São Paulo e atualização dos limites na virada do dia. |
| `src/features/partners/components/PartnerForm.tsx` | unstaged | Status sintético, contagens de cascata/cancelamento, largura por conteúdo, descarte e feedback. |
| `src/features/partners/components/PartnerMutationNotice.tsx` | unstaged | Toast único de sucesso e limpeza por navegação, preservando erros/incerteza. |
| `src/features/partners/create-partner.css` | unstaged | Alinha ação de disponibilidade por conteúdo, sem alterar tokens. |
| `src/features/partners/pages/PartnerListPage.tsx` | unstaged | Disponibilidade consistente, Toast e retorno ao topo após salvamento. |
| `src/features/partners/presentation/SuccessToast.tsx` | não rastreado | Duração de cinco segundos para sucessos; pausa, dispensa e cleanup de timers. |
| `src/features/partners/presentation/availability.ts` | não rastreado | Contrato de apresentação opt-in da disponibilidade exclusivamente sintética. |
| `src/features/partners/presentation/feedback.css` | não rastreado | Posicionamento aprovado de feedback nos breakpoints existentes. |
| `src/features/partners/presentation/feedback.ts` | não rastreado | Textos de sucesso e marca de chegada somente para criação/edição. |
| `src/features/partners/presentation/useConfirmedListScroll.ts` | não rastreado | Reset pontual após montagem da lista, uma vez por aviso confirmado. |
| `tests/browser/partners-offers/client.ts` | não rastreado | Transporte em memória, relógio e política sintética de disponibilidade/cancelamento com histórico. |
| `tests/browser/partners-offers/complementary.cjs` | não rastreado | Regressões dirigidas C1–C6 de feedback, elegibilidade, status e teclado. |
| `tests/browser/partners-offers/datepicker-final-sync.cjs` | não rastreado | Regressão final pontual de entrada, validade, limites/foco, chevrons e salvamento. |
| `tests/browser/partners-offers/datepicker-integration.cjs` | não rastreado | Campanha histórica da integração de entrada manual e limites do DatePicker. |
| `tests/browser/partners-offers/final-action-accessibility.cjs` | não rastreado | Doze percursos listagem → edição → ações elegíveis por teclado. |
| `tests/browser/partners-offers/fixture.css` | não rastreado | Estilos locais dos controles de laboratório. |
| `tests/browser/partners-offers/fixture.html` | não rastreado | Entrada HTML da prévia integrada sintética. |
| `tests/browser/partners-offers/fixture.tsx` | não rastreado | Composição isolada e controles externos de dados/resultado sintéticos. |
| `tests/browser/partners-offers/integration.cjs` | não rastreado | Fluxos vinculados e matriz responsiva histórica; opção somente funcional. |
| `tests/browser/partners-offers/interaction-navigation.cjs` | não rastreado | Regressões D1/D2/D4/D5 selecionáveis por frente. |
| `tests/browser/partners-offers/refinements.cjs` | não rastreado | Regressões R1–R6 preservadas, com resolução de módulos HMR. |
| `tests/browser/partners-offers/schedule-policy.cjs` | não rastreado | Política aprovada de cancelamento, contagens, histórico e reativação. |
| `tests/browser/partners-offers/tsconfig.json` | não rastreado | Typecheck dirigido da composição e teste de fixture. |
| `tests/browser/partners-offers/vite.config.ts` | não rastreado | Loopback estrito, sem env, aliases de transporte e CSP sem destinos externos. |
| `tests/partners-offers-fixture.test.ts` | não rastreado | Regressões de transporte sintético, elegibilidade, cascata, cancelamento e histórico. |
| `tests/spectra-datepicker-integration.test.ts` | não rastreado | Proveniência definitiva, equivalência de bytes, tipos, integridade e adapters civis reais. |
| `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-56000b3-boundary-focus.tgz` | não rastreado | Artefato humano aprovado anterior, preservado como referência histórica e comparação. |
| `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-74b9fbc.tgz` | não rastreado | Artefato definitivo seletivo; distribuição idêntica, proveniência do commit versionado. |
| `vendor/spectra-datepicker-boundary-focus.patch` | não rastreado | Patch histórico; não é aplicado pelo build definitivo nem dependência funcional corrente. |

## Não rastreados preexistentes excluídos

A lista exata abaixo é conservadora: nenhum destes arquivos é candidato automático. Inclui os três pré-requisitos já destacados. O inventário JSON paralelo permite comparação automática. Os 260 arquivos identificados no snapshot anterior continuam presentes; também foram preservados os demais presentes no início desta rodada.

- `1719530a08873448bfbf7ce331081facd0489e4e0f2e1acce64cf987c5875715-2026-10-28-17-45-41-2484eb5e5ddb4694a52eccc21386efe2.zip`.
- `XPTO_CMS_historico_consolidado_2026-10-28.md`.
- `docs/cms-admission-foundation-batch.md`.
- `docs/cms-revocation-core-batch.md`.
- `docs/f07-disposable-auth-laboratory-plan-2026-10-28.md`.
- `docs/f07-laboratory-readiness-security-review-2026-10-28.md`.
- `docs/f07-security-architecture-decisions-2026-10-28.md`.
- `docs/f10-postgres-qualification-2026-10-28.md`.
- `docs/f10-postgres-runtime-2026-10-28.md`.
- `docs/i-01-account-foundation.md`.
- `docs/i-03e-staging-qualification.md`.
- `docs/l-02b-activation.md`.
- `docs/mvp-batch-2-release-manifest.md`.
- `docs/mvp-functional-readiness-audit.md`.
- `docs/phase-12b-5-6a-auth-ui.md`.
- `docs/phase-12b-5-6b-2a-recovery-isolation.md`.
- `docs/phase-12b-5-6b-2b-password-recovery-integration.md`.
- `docs/phase-12b-5-6b-2c-supabase-configuration-security-audit.md`.
- `docs/phase-12b-5-6b-3a-server-side-security-assessment.md`.
- `docs/phase-12b-5-6b-3b-administrative-admission-specification.md`.
- `docs/phase-12b-5-6b-3c-auth-protocol-lab.md`.
- `docs/phase-12b-5-6b-3d-genuine-local-auth-lab.md`.
- `docs/phase-12b-5-6b-3e-laboratory-shutdown.md`.
- `docs/phase-12b-5-6b-3e-r-static-admission-review.md`.
- `docs/phase-12b-5-6b-3e-s1-static-infrastructure-corrections.md`.
- `docs/phase-12b-5-6b-3e-s2a-trusted-admission-design.md`.
- `docs/phase-12b-5-6b-3e-s2a1-architectural-decision-record.md`.
- `docs/phase-12b-5-6b-3e-s2b-trusted-admission-static-implementation.md`.
- `docs/phase-12b-5-6b-3e-s2b1-static-security-integration-audit.md`.
- `docs/phase-12b-5-6b-3e-s2b2-static-integration-corrections.md`.
- `docs/phase-12b-5-6b-3e-s2c-controlled-validation-plan.md`.
- `docs/phase-12b-5-6b-3e-v0a-offline-syntax-validation.md`.
- `docs/phase-12b-5-6b-3e-v0bc-a1-alternative-isolation-architecture-assessment.md`.
- `docs/phase-12b-5-6b-3e-v0bc-a2-linux-enforcement-evidence-review.md`.
- `docs/phase-12b-5-6b-3e-v0bc-a3-linux-worker-supervisor-architecture-design.md`.
- `docs/phase-12b-5-6b-3e-v0bc-a4-independent-static-security-review.md`.
- `docs/phase-12b-5-6b-3e-v0bc-a5-gate-evidence-supervision-continuity-contract.md`.
- `docs/phase-12b-5-6b-3e-v0bc-a6-linux-environment-feasibility.md`.
- `docs/phase-12b-5-6b-3e-v0bc-p1-exec-reexec-probe-preparation.md`.
- `docs/phase-12b-5-6b-3e-v0bc-s1-d1-prepare-operational-tool-decision.md`.
- `docs/phase-12b-5-6b-3e-v0bc-s1-static-import-safety-audit.md`.
- `docs/phase-12b-5-6b-3e-v0bd-isolation-security-contract-review.md`.
- `docs/phase-12b-5-6b-3e-v0bd1-alternative-contract-adr.md`.
- `docs/phase-12b-5-6b-3e-v0bi-isolation-feasibility-review.md`.
- `docs/phase-12b-5-6b-3e-v0bp-controlled-import-harness-preparation.md`.
- `docs/synthetic-preview-preparation.md`.
- `docs/vercel-function-packaging-fix.md`.
- `experiments/auth-admission-enforcement/README.md`.
- `experiments/auth-admission-enforcement/STATIC-CORRECTIONS.md`.
- `experiments/auth-admission-enforcement/auth_response_validation.mjs`.
- `experiments/auth-admission-enforcement/bootstrap_poc.py`.
- `experiments/auth-admission-enforcement/cleanup.json`.
- `experiments/auth-admission-enforcement/components.json`.
- `experiments/auth-admission-enforcement/control.py`.
- `experiments/auth-admission-enforcement/diagnostics.py`.
- `experiments/auth-admission-enforcement/docker-images-3e.tar.gz`.
- `experiments/auth-admission-enforcement/finish.py`.
- `experiments/auth-admission-enforcement/isolation.json`.
- `experiments/auth-admission-enforcement/issuance-policy.json`.
- `experiments/auth-admission-enforcement/issuer.py`.
- `experiments/auth-admission-enforcement/poc.mjs`.
- `experiments/auth-admission-enforcement/poc.sql`.
- `experiments/auth-admission-enforcement/preflight.md`.
- `experiments/auth-admission-enforcement/prepare.py`.
- `experiments/auth-admission-enforcement/protocol.sql`.
- `experiments/auth-admission-enforcement/run.mjs`.
- `experiments/auth-admission-enforcement/runtime-record.json`.
- `experiments/auth-admission-enforcement/scope-before.json`.
- `experiments/auth-admission-enforcement/shutdown-scope.json`.
- `experiments/auth-admission-enforcement/shutdown.json`.
- `experiments/auth-admission-enforcement/shutdown.py`.
- `experiments/auth-admission-enforcement/sql_transport.py`.
- `experiments/auth-admission-enforcement/storage.py`.
- `experiments/auth-admission-enforcement/trusted_issuance.mjs`.
- `experiments/auth-admission-enforcement/tunnel.py`.
- `experiments/auth-admission-local/README.md`.
- `experiments/auth-admission-local/cleanup.json`.
- `experiments/auth-admission-local/components.json`.
- `experiments/auth-admission-local/control.py`.
- `experiments/auth-admission-local/finish.py`.
- `experiments/auth-admission-local/isolation.json`.
- `experiments/auth-admission-local/poc.mjs`.
- `experiments/auth-admission-local/poc.sql`.
- `experiments/auth-admission-local/prepare.py`.
- `experiments/auth-admission-local/protocol-results.json`.
- `experiments/auth-admission-local/protocol.sql`.
- `experiments/auth-admission-local/results.json`.
- `experiments/auth-admission-local/run.mjs`.
- `experiments/auth-admission-local/runtime-record.json`.
- `experiments/auth-admission-local/tunnel.py`.
- `experiments/auth-admission-local/validation.json`.
- `experiments/auth-admission/README.md`.
- `experiments/auth-admission/environment-evidence.json`.
- `experiments/auth-admission/inspect-environment.py`.
- `experiments/auth-admission/scope-evidence.json`.
- `experiments/auth-admission/sdk-evidence.json`.
- `experiments/auth-admission/sdk-protocol-lab.mjs`.
- `experiments/auth-admission/source-evidence.json`.
- `experiments/auth-admission/validate-evidence.mjs`.
- `experiments/f07-auth-offline/README.md`.
- `experiments/f07-auth-offline/binding-assertions.test.ts`.
- `experiments/f07-auth-offline/binding-assertions.ts`.
- `experiments/f07-auth-offline/channels.json`.
- `experiments/f07-auth-offline/contracts.ts`.
- `experiments/f07-auth-offline/evidence-snapshot.test.ts`.
- `experiments/f07-auth-offline/evidence-snapshot.ts`.
- `experiments/f07-auth-offline/evidence-validator.test.ts`.
- `experiments/f07-auth-offline/evidence-validator.ts`.
- `experiments/f07-auth-offline/evidence.ts`.
- `experiments/f07-auth-offline/harness.ts`.
- `experiments/f07-auth-offline/increment-2-review.md`.
- `experiments/f07-auth-offline/increment-3-1-regressions.md`.
- `experiments/f07-auth-offline/increment-3-1-review.md`.
- `experiments/f07-auth-offline/increment-3-2-review.md`.
- `experiments/f07-auth-offline/increment-3-review.md`.
- `experiments/f07-auth-offline/increment-4a-review.md`.
- `experiments/f07-auth-offline/increment-4a-test-matrix.md`.
- `experiments/f07-auth-offline/increment-4b-e2p-isolated-execution-protocol.md`.
- `experiments/f07-auth-offline/increment-4b-e2p1-technical-specification.md`.
- `experiments/f07-auth-offline/increment-4b-e2r-static-review.md`.
- `experiments/f07-auth-offline/increment-4b-e2s-safeguards-assessment.md`.
- `experiments/f07-auth-offline/increment-4b-execution-plan.md`.
- `experiments/f07-auth-offline/increment-4b-p1-environment-verification.md`.
- `experiments/f07-auth-offline/increment-4b-p1-r1-docker-runtime-discovery.md`.
- `experiments/f07-auth-offline/increment-4b-p1-r1r-filesystem-recovery.md`.
- `experiments/f07-auth-offline/increment-4b-p1a-runtime-architecture-decision.md`.
- `experiments/f07-auth-offline/increment-4b-p1br-colima-environment-recovery.md`.
- `experiments/f07-auth-offline/increment-4b-review.md`.
- `experiments/f07-auth-offline/profile.template.json`.
- `experiments/f07-auth-offline/scenarios.ts`.
- `experiments/f07-auth-offline/test-fixtures.ts`.
- `experiments/f07-auth-offline/zero-sid-remediation.md`.
- `experiments/f10-postgres-qualification/cleanup.json`.
- `experiments/f10-postgres-qualification/cleanup.py`.
- `experiments/f10-postgres-qualification/concurrency.py`.
- `experiments/f10-postgres-qualification/connection-loss.json`.
- `experiments/f10-postgres-qualification/connection-loss.py`.
- `experiments/f10-postgres-qualification/database-transcript.json`.
- `experiments/f10-postgres-qualification/persistence.py`.
- `experiments/f10-postgres-qualification/run.py`.
- `experiments/f10-postgres-qualification/source-hashes.json`.
- `experiments/f10-postgres-runtime/baseline-hashes.json`.
- `experiments/f10-postgres-runtime/bootstrap.py`.
- `experiments/f10-postgres-runtime/child.ts`.
- `experiments/f10-postgres-runtime/cleanup.json`.
- `experiments/f10-postgres-runtime/cleanup.py`.
- `experiments/f10-postgres-runtime/concurrency.py`.
- `experiments/f10-postgres-runtime/database-transcript.json`.
- `experiments/f10-postgres-runtime/dependency-impact.json`.
- `experiments/f10-postgres-runtime/fixture.ts`.
- `experiments/f10-postgres-runtime/reset.py`.
- `experiments/f10-postgres-runtime/runtime-evidence-first-attempt.json`.
- `experiments/f10-postgres-runtime/runtime-evidence.json`.
- `experiments/f10-postgres-runtime/runtime.test.ts`.
- `experiments/f10-postgres-runtime/source-hashes.json`.
- `experiments/f10-postgres-runtime/tsconfig.json`.
- `experiments/f10-postgres-runtime/validation.json`.
- `scripts/build-synthetic-preview.mjs`.
- `scripts/prepare-synthetic-preview.mjs`.
- `scripts/synthetic-preview.mjs`.
- `server/als/F10.md`.
- `server/als/POSTGRES.md`.
- `server/als/README.md`.
- `server/als/RUNTIME.md`.
- `server/als/admissionContracts.ts`.
- `server/als/logout.ts`.
- `server/als/pgConnector.ts`.
- `server/als/recovery.ts`.
- `server/als/revocation.ts`.
- `server/als/sql/provision-f10-runtime.sql`.
- `server/cms/accountAuthority.ts`.
- `server/cms/postgresStudentProvisioning.ts`.
- `server/cms/sql/enforce-current-administrative-access.sql`.
- `server/cms/sql/provision-student-operations.sql`.
- `server/cms/studentProvisioning.ts`.
- `server/cms/studentRegistrationComposition.ts`.
- `server/cms/supabaseStudentInvitationGateway.ts`.
- `supabase/migrations/20261027000000_mvp_disable_partner_logo_mutations.sql`.
- `supabase/migrations/20261027010000_cms_admission_foundation.sql`.
- `supabase/migrations/20261027020000_cms_revocation_core.sql`.
- `supabase/migrations/20261028000000_cms_revocation_journal.sql`.
- `supabase/tests/cms-administrative-reader/qualification.sql`.
- `supabase/tests/cms-admission-foundation/catalog.sql`.
- `supabase/tests/cms-admission-foundation/contracts.sql`.
- `supabase/tests/cms-revocation-core/catalog.sql`.
- `supabase/tests/cms-revocation-core/contracts.sql`.
- `supabase/tests/cms-revocation-core/delete-reinsert.spec`.
- `supabase/tests/cms-revocation-core/revoke-after-issuance.spec`.
- `supabase/tests/cms-revocation-core/stale-issuance.spec`.
- `supabase/tests/cms-revocation-journal/catalog.sql`.
- `supabase/tests/cms-revocation-journal/contracts.sql`.
- `supabase/tests/cms-revocation-journal/issuance-revocation.spec`.
- `supabase/tests/cms-revocation-journal/reservation.spec`.
- `supabase/tests/cms-student-provisioning/qualification.sql`.
- `tests/account-foundation.test.ts`.
- `tests/als-f07.test.ts`.
- `tests/als-f10.test.ts`.
- `tests/als-pg-connector.test.ts`.
- `tests/als-postgres.test.ts`.
- `tests/auth-ui.test.ts`.
- `tests/browser-boundary.test.ts`.
- `tests/browser/README.md`.
- `tests/browser/auth-fixture.html`.
- `tests/browser/auth-fixture.tsx`.
- `tests/browser/config.ts`.
- `tests/browser/controls.ts`.
- `tests/browser/fakeClient.ts`.
- `tests/browser/fakeCurrentAccount.ts`.
- `tests/browser/recovery-integration-fixture.html`.
- `tests/browser/recovery-integration-fixture.tsx`.
- `tests/browser/recovery-integration.cjs`.
- `tests/browser/recovery-isolation.cjs`.
- `tests/browser/recovery-sdk-fixture.html`.
- `tests/browser/recovery-sdk-fixture.tsx`.
- `tests/browser/responsive-auth.cjs`.
- `tests/browser/responsive-listings.cjs`.
- `tests/browser/responsive-navigation.cjs`.
- `tests/browser/responsive-offer-forms.cjs`.
- `tests/browser/responsive-partner-forms.cjs`.
- `tests/browser/synthetic-preview.cjs`.
- `tests/browser/vite.config.ts`.
- `tests/cms-account-authority.test.ts`.
- `tests/cms-administrative-account-reader.test.ts`.
- `tests/cms-admission-foundation.test.ts`.
- `tests/cms-postgres-student-provisioning.test.ts`.
- `tests/cms-revocation-core.test.ts`.
- `tests/cms-student-provisioning.test.ts`.
- `tests/cms-student-registration-composition.test.ts`.
- `tests/cms-supabase-account-authority.test.ts`.
- `tests/cms-supabase-student-invitation-gateway.test.ts`.
- `tests/durable-create-guard.test.ts`.
- `tests/joint-data.test.ts`.
- `tests/lifecycle-regression.test.ts`.
- `tests/offer-commands.test.ts`.
- `tests/offer-form-contracts.test.ts`.
- `tests/partner-mutation-ui.test.ts`.
- `tests/partner-submission-feedback.test.ts`.
- `tests/recovery-integration.test.ts`.
- `tests/recovery-isolation.test.ts`.
- `tests/synthetic-preview.test.ts`.

## Preservação e deployment

Os únicos rastreados com diff em relação ao HEAD são os onze candidatos listados. Demais rastreados e fontes dos quatro incrementos anteriores permanecem sem diff. Comparação SHA-256 da rodada confirma ausência de mudanças alheias ao pacote, testes/proveniência e documentação autorizados.
`vercel.json` permanece idêntico ao HEAD, incluindo `git.deploymentEnabled.staging/current-account=false`. O HEAD é o commit anterior de bloqueio automático. A proteção remota Ignored Build Step é preservada conforme o registro anterior, sem nova consulta à plataforma; não se afirma comprovação atual universal de deployment.

## Mensagem sugerida

```text
feat(partners-offers): finalize validated synthetic presentation

Preserve the approved Partners/Offers interactions and synthetic lifecycle rules.
Pin the selective Spectra artifact to 74b9fbc with byte-identical runtime, CSS and types.
Record 36/36 human approval, targeted checks and operational exclusions.
```

Aguardar autorização explícita e resolver a fronteira das fixtures antes de qualquer staging, commit ou push. Nenhuma autorização de release, backend ou retomada de L-02F está implícita.

## Resolução definitiva da fronteira — manifesto autorizado pré-staging

O estado de 41 candidatos acima é histórico. O proprietário autorizou incluir fixtures compartilhadas quando legítimas; as três foram classificadas **A**, sem classe C. Este manifesto vigente contém **44 arquivos (11 rastreados modificados + 33 não rastreados)**. Os 237 não rastreados restantes permanecem excluídos.

### Classificação individual

- **A — `tests/browser/config.ts`: Configuração fake-only em loopback e chave claramente sintética, usada pelo alias da prévia; sem imports ou env.
- **A — `tests/browser/fakeClient.ts`: Transporte PostgREST inteiramente em memória e sessão/guardas sintéticas necessárias ao App e às mutações da prévia; sem fetch de rede.
- **A — `tests/browser/fakeCurrentAccount.ts`: Adapter em memória da conta atual, necessário à fronteira de conta do App integrado; não cria cliente/socket operacional.

A sessão/conta e os verbos de auth são estímulos de teste para os guards do App usado pela prévia, não integração de autenticação/recuperação operacional. A reutilização por outros laboratórios não introduz essa funcionalidade na aplicação de produção. Nenhuma fixture foi alterada, duplicada ou refatorada para resolver a fronteira. Os quatro incrementos versionados têm suas composições de apresentação/fixtures próprias e ficam intactos; os consumidores compartilhados externos são laboratórios anteriores, aqui apenas inventariados.

### Autossuficiência e limites

Análise estática de **83 módulos e 258 relações de importação**, com os aliases de Vite da prévia: nenhuma dependência local faltante ou dependência de não rastreado excluído. Imports de pacotes foram resolvidos conforme exports de import/Bundler; o Spectra é import-only, portanto falha de require.resolve CommonJS não foi tratada como ausência real. Configs TS, HTML/CSS, fontes e entradas locais são rastreados ou candidatos. A inspeção não encontrou segredos, credenciais reais, URLs com senha ou caminhos pessoais nos candidatos; os dois tgz têm membros relativos package/ e payload sem caminhos pessoais absolutos.

Os testes usam dependências já instaladas, Node, runtime Playwright/Chrome disponíveis; nada foi instalado. O script opcional de reconstrução requer o repositório local Spectra e seus tools, mas a execução da prévia/testes usa o tgz incluído. Arquivos excluídos citados como campanhas históricas/documentação não são imports da composição atual. **Não foi realizada execução em checkout limpo e essa validação não é declarada.**

Checks locais direcionados: 14 testes da fixture + 5 de integridade/adapters aprovados. Nenhuma alteração funcional após 36/36 humanos. Pacote definitivo SHA-256 `22c501ccab819b73cff1d13d54b621d7aff8d2b29f18911519ed3dad87a40584` preservado. Hooks: core.hooksPath sem override; diretório padrão inspecionado, somente .sample e nenhum hook ativo. Nenhuma configuração de signing/fsmonitor executável adicional foi encontrada.

### Relação final exata

| Arquivo | Estado pré-staging | Resumo |
|---|---|---|
| `docs/partners-offers-commit-proposal.md` | untracked | Proposta exclusiva de versionamento e pré-requisitos de fixtures, sem staging. |
| `docs/partners-offers-integrated-validation.md` | untracked | Histórico, aprovações 36/36, encerramento sintético e limites operacionais. |
| `docs/partners-offers-versioning-inventory.json` | untracked | Inventário exato de candidatos, exclusões e estado Git conhecido localmente. |
| `docs/spectra-datepicker-evolution-proposal.md` | untracked | Preserva proposta histórica e registra integração/commit definitivo. |
| `package-lock.json` | unstaged tracked | Sincroniza caminho local e integridade SHA-512 somente do Spectra. |
| `package.json` | unstaged tracked | Aponta a dependência Spectra existente ao tgz seletivo definitivo, sem novas dependências. |
| `scripts/package-spectra-datepicker-final.py` | untracked | Rebuild seletivo offline em tmp a partir de Git e guarda de equivalência antes de empacotar. |
| `src/app/CmsData.tsx` | unstaged tracked | Propaga sucesso confirmado após refresh e protege elegibilidade opt-in da apresentação sintética. |
| `src/app/useCmsData.ts` | unstaged tracked | Expõe aviso de sucesso e dispensa ao consumidor de apresentação. |
| `src/features/offers/components/OfferForm.tsx` | unstaged tracked | Integra DatePicker aprovado, entrada/validade/dirty state, limites, descarte e elegibilidade. |
| `src/features/offers/list.ts` | unstaged tracked | Paginação aprovada de dez ofertas por página. |
| `src/features/offers/pages/OfferListPage.tsx` | unstaged tracked | Toast local e chegada confirmada com retorno ao topo; mantém listagem existente. |
| `src/features/offers/useBusinessToday.ts` | untracked | Referência civil São Paulo e atualização dos limites na virada do dia. |
| `src/features/partners/components/PartnerForm.tsx` | unstaged tracked | Status sintético, contagens de cascata/cancelamento, largura por conteúdo, descarte e feedback. |
| `src/features/partners/components/PartnerMutationNotice.tsx` | unstaged tracked | Toast único de sucesso e limpeza por navegação, preservando erros/incerteza. |
| `src/features/partners/create-partner.css` | unstaged tracked | Alinha ação de disponibilidade por conteúdo, sem alterar tokens. |
| `src/features/partners/pages/PartnerListPage.tsx` | unstaged tracked | Disponibilidade consistente, Toast e retorno ao topo após salvamento. |
| `src/features/partners/presentation/SuccessToast.tsx` | untracked | Duração de cinco segundos para sucessos; pausa, dispensa e cleanup de timers. |
| `src/features/partners/presentation/availability.ts` | untracked | Contrato de apresentação opt-in da disponibilidade exclusivamente sintética. |
| `src/features/partners/presentation/feedback.css` | untracked | Posicionamento aprovado de feedback nos breakpoints existentes. |
| `src/features/partners/presentation/feedback.ts` | untracked | Textos de sucesso e marca de chegada somente para criação/edição. |
| `src/features/partners/presentation/useConfirmedListScroll.ts` | untracked | Reset pontual após montagem da lista, uma vez por aviso confirmado. |
| `tests/browser/config.ts` | untracked | Configuração fake-only em loopback e chave claramente sintética, usada pelo alias da prévia; sem imports ou env. |
| `tests/browser/fakeClient.ts` | untracked | Transporte PostgREST inteiramente em memória e sessão/guardas sintéticas necessárias ao App e às mutações da prévia; sem fetch de rede. |
| `tests/browser/fakeCurrentAccount.ts` | untracked | Adapter em memória da conta atual, necessário à fronteira de conta do App integrado; não cria cliente/socket operacional. |
| `tests/browser/partners-offers/client.ts` | untracked | Transporte em memória, relógio e política sintética de disponibilidade/cancelamento com histórico. |
| `tests/browser/partners-offers/complementary.cjs` | untracked | Regressões dirigidas C1–C6 de feedback, elegibilidade, status e teclado. |
| `tests/browser/partners-offers/datepicker-final-sync.cjs` | untracked | Regressão final pontual de entrada, validade, limites/foco, chevrons e salvamento. |
| `tests/browser/partners-offers/datepicker-integration.cjs` | untracked | Campanha histórica da integração de entrada manual e limites do DatePicker. |
| `tests/browser/partners-offers/final-action-accessibility.cjs` | untracked | Doze percursos listagem → edição → ações elegíveis por teclado. |
| `tests/browser/partners-offers/fixture.css` | untracked | Estilos locais dos controles de laboratório. |
| `tests/browser/partners-offers/fixture.html` | untracked | Entrada HTML da prévia integrada sintética. |
| `tests/browser/partners-offers/fixture.tsx` | untracked | Composição isolada e controles externos de dados/resultado sintéticos. |
| `tests/browser/partners-offers/integration.cjs` | untracked | Fluxos vinculados e matriz responsiva histórica; opção somente funcional. |
| `tests/browser/partners-offers/interaction-navigation.cjs` | untracked | Regressões D1/D2/D4/D5 selecionáveis por frente. |
| `tests/browser/partners-offers/refinements.cjs` | untracked | Regressões R1–R6 preservadas, com resolução de módulos HMR. |
| `tests/browser/partners-offers/schedule-policy.cjs` | untracked | Política aprovada de cancelamento, contagens, histórico e reativação. |
| `tests/browser/partners-offers/tsconfig.json` | untracked | Typecheck dirigido da composição e teste de fixture. |
| `tests/browser/partners-offers/vite.config.ts` | untracked | Loopback estrito, sem env, aliases de transporte e CSP sem destinos externos. |
| `tests/partners-offers-fixture.test.ts` | untracked | Regressões de transporte sintético, elegibilidade, cascata, cancelamento e histórico. |
| `tests/spectra-datepicker-integration.test.ts` | untracked | Proveniência definitiva, equivalência de bytes, tipos, integridade e adapters civis reais. |
| `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-56000b3-boundary-focus.tgz` | untracked | Artefato humano aprovado anterior, preservado como referência histórica e comparação. |
| `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-74b9fbc.tgz` | untracked | Artefato definitivo seletivo; distribuição idêntica, proveniência do commit versionado. |
| `vendor/spectra-datepicker-boundary-focus.patch` | untracked | Patch histórico; não é aplicado pelo build definitivo nem dependência funcional corrente. |

O JSON paralelo contém esta lista exata, classificações, grafo resumido e a lista completa dos **237 excluídos**. Antes de staging: branch staging/current-account, HEAD `2e441c0c0e0408fe1014c6c50355d65eea149ef1`, índice vazio; somente alterações previamente aprovadas e estes documentos de fronteira. A lista final, não a antiga relação de 41, governa a adição explícita.

Mensagem autorizada: `feat(partners-offers): finalize validated synthetic presentation`. A autorização é para **um único commit local**, após inspeção integral do staged/check; nenhum push. Este documento é um snapshot pré-staging: o hash final será informado após a criação, sem novo commit para gravar o próprio hash. PARTNERS_OFFERS_PRESENTATION permanece CLOSED_PASS apenas no escopo sintético; pendências operacionais e dois skips preservados.
