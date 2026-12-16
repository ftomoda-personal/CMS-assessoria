# AP-01 — Formulários e feedback por etapa

16/12/2026. AP_01_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC. AP_01_LOCAL_VALIDATION = PASS. AP_01_HUMAN_VISUAL_VALIDATION = PASS.

Escopo autorizado: RN-03/05/09/10/11 e UX-01..05. Somente apresentação, callbacks e dados sintéticos; nenhum contrato operacional foi ligado à UI. HEAD cde40a9310686188e418f5b1c8fd99b693117c7b/branch staging/current-account preservados. A conferência manual de Vercel anterior foi informada pelo proprietário, sem acesso nesta intervenção.

## Comportamento

Cadastro mantém nomes separados, sobrenome/foto opcionais e função. O contrato novo RegistrationRequest conserva firstName/lastName, sem split de displayName. Um único submit observa dados, foto e convite separadamente. Dados não confirmados impedem etapas dependentes; falha/incerteza da foto não bloqueia convite elegível. Envio aceito não prova entrega, ativação ou acesso. A elegibilidade do driver é exclusivamente sintética, nunca autorização CMS.

Edição mantém uma ação Salvar e confirmação de mudança de função. EditRequest exclui email e distingue keep/replace/remove; somente foto dispensa escrita cadastral e nenhuma alteração não dispara callback. Apenas etapas confirmadas atualizam o usuário de memória. Dados confirmados sobrevivem à falha posterior. Storage confirmado, associação e disponibilidade são fatos separados; foto anterior só é declarada preservada se o resultado o disser. Prévia de arquivo não prova disponibilidade operacional.

Toast existente: sucesso simples e retorno à lista; wrapper local de cinco segundos, pausa por hover/foco, fechamento manual, posicionamento/medição reutilizados da edição. Dialog Spectra: ressalvas e indeterminação, ícone, título completo, descrição, linhas por etapa, orientação e botão principal; não desaparece sozinho. Composição local usa tokens semânticos nos dois temas, sem alterar Spectra/Figma. Erros simples são persistentes e preservam os campos.

Cadastro confirmado ou dados/associação de edição confirmados permitem retorno ao reconhecer ressalvas. Dados indeterminados e foto-only indeterminada sem associação confirmada mantêm o formulário bloqueado. Storage isoladamente confirmado não é associação suficiente para retorno da edição exclusivamente fotográfica. X/Escape/principal usam a mesma ação; fechar não reconcilia, repete ou compensa. Conclusão trava a instância antiga até navegar, evitando novo envio após reconhecimento.

A fixture conserva resultados por usuário em memória; a lista oferece consulta por etapa e reabertura da edição. Pendência indeterminada mantém a edição bloqueada e consultável. Não é persistência operacional: recarregar/reiniciar um cenário descarta a demonstração. Retorno à lista reposiciona o início e foca seu título. Descarte e proteções de própria conta/último administrador foram preservados. Ações lifecycle na fixture AP-01 retornam rejeição sintética; AP-02 e reconciliação/reenvio completos não foram implementados.

## Validação

`node --test tests/ap01.test.ts tests/student-registration.test.ts tests/user-edit.test.ts`: **72 PASS =38 novos +34 regressões**, zero falhas/skips, exit 0. Cobertura: sucessos com/sem foto; falhas combinadas; etapas não iniciadas/bloqueadas/conflito; convite elegível apesar de foto incerta; nomes separados; foto-only/remove/no-op; preservação de efeitos e conhecimento externo; destino e bloqueio pós-reconhecimento; duplicatas; reabertura e grafo sem transporte operacional. As regressões existentes de lifecycle/proteções/descarte foram preservadas; elas não promovem lifecycle ou RN-14 a operacionais.

Checks finais: typecheck geral (`npm run typecheck`), estrito das duas apresentações (`tsc -p tests/browser/tsconfig.student-registration.json --noEmit` e `tsc -p tests/browser/tsconfig.user-edit.json --noEmit`), estrito do teste novo com --ignoreConfig/--strict/--types node/--target es2023/--module esnext/--moduleResolution bundler/--allowImportingTsExtensions/--skipLibCheck/--noUnusedLocals/--noUnusedParameters, lint e whitespace: exit 0. Lint mantém dois avisos preexistentes de no-control-regex em studentProvisioning/postgresStudentProvisioning. Não se repetiu campanha histórica global.

Rodadas intermediárias: strict detectou import não utilizado, pageSize ausente e callbacks de testes antigos incompatíveis; corrigidos. Testes novos detectaram 71 PASS/1 FAIL por repetição após reconhecimento parcial; corrigido antes da rodada final 72/72. Não há falha final ou skip.

Chrome local: cadastro/edição ×375/768/1400 px ×light/dark, 12 recortes de Dialog, sem overflow horizontal observado; Toast nos seis recortes, posicionado pela composição existente. Screenshots dirigidos mostraram título truncado/tema misto antes do ajuste local, corrigidos e reconferidos. Foco inicial no título, Tab contido, X/Escape/principal com destino seguro, retorno à lista e reabertura com dados confirmados; seis combinações de fechamento indeterminado permaneceram no formulário, bloqueadas. Toast pausou por foco e hover durante mais de cinco segundos, retomou e foi dispensado automaticamente; fechamento manual conferido. Uma tentativa de hover perdeu o alvo por rolagem/tempo; a verificação final com alvo AX atualizado confirmou hover real e pausa. Nenhum erro/aviso de console observado no recorte. Não é auditoria integral de acessibilidade ou aprovação humana.

O primeiro bind local retornou EPERM no sandbox; a mesma configuração isolada iniciou com autorização de loopback, sem investigação ambiental/instalação. Não houve Auth, Storage, SQL, Supabase, Vercel ou consulta remota.

## Prévia humana

- Cadastro: http://127.0.0.1:4180/tests/browser/student-registration-fixture.html
- Edição: http://127.0.0.1:4180/tests/browser/user-edit-fixture.html

Ambas as entradas permitem selecionar formulário e 17 cenários, sem editar código. Escolher o cenário, revisar/alterar campos e clicar Salvar. Opções incluem sucesso com/sem foto, foto/convite/falhas combinadas, dados/foto/convite indeterminados, bloqueio/conflito, somente foto, remoção, armazenamento sem associação, disponibilidade não confirmada e nenhuma alteração. O seletor de proteção permite própria conta/último administrador. “Manter etapa em processamento” e “Concluir etapa sintética” expõem loading/duplicatas. Ações de laboratório não fazem parte da UI do produto. Reiniciar é cenário independente, não retry/reconciliação.

Prévia pelo mecanismo existente, exclusivamente loopback:

```sh
env -i HOME="$HOME" PATH="$PATH" node node_modules/vite/bin/vite.js --config tests/browser/student-catalog.vite.config.ts --mode browser-lab --port 4180
```

Configuração existente intacta: envDir=false/envPrefix vazio, CSP local, backend recusado, sem providers/rotas Auth. Não usar npm run dev. Ctrl+C encerra o processo. Nenhum runtime sintético é conectado às rotas operacionais.

## Inventário AP-01

Novos (8):

- docs/ap01-forms-and-stage-feedback.md
- src/features/user-feedback/operations.ts
- src/features/user-feedback/registration.ts
- src/features/user-feedback/ResultFeedback.tsx
- src/features/user-feedback/SuccessToast.tsx
- src/features/user-feedback/result-feedback.css
- tests/ap01.test.ts
- tests/browser/ap01-fixture.tsx

Modificados (11):

- src/features/student-registration/StudentRegistrationForm.tsx
- src/features/student-registration/ProfilePhotoPreview.tsx
- src/features/user-edit/edit.ts
- src/features/user-edit/UserEdit.tsx
- tests/browser/student-registration-fixture.tsx
- tests/browser/user-edit-fixture.tsx
- tests/student-registration.test.ts
- tests/user-edit.test.ts
- docs/student-registration-presentation.md
- docs/user-edit-presentation.md
- docs/mvp-readiness-and-prioritized-roadmap.md (somente apêndice AP-01; R2/exclusões preservados)

Os contratos/controller genéricos de simulação antigos em form.ts e seu driver manual permanecem apenas como compatibilidade histórica/testes; não são o callback por etapa do formulário atual. Nenhuma factory operacional foi alterada.

## Integridade e contenções

Snapshot inicial comparado integralmente ao after.json do último push; 244 originais por nome/hash, índice vazio, HEAD/branch/árvore e deployment versionado false preservados. R2, alteração independente de whitespace no roadmap e docs/cms-local-database-validation.md mantidos; documentos existentes recebem somente apêndices. Migrations, fontes operacionais, dependências, Figma/Spectra e configuração Vite intactos. HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE permanece.

Evidências exclusivas: ~/.local/share/cms-integrity-evidence/2026-12-16-ap01-7d2fc55f-7f52-4f36-97b9-e7824e3e5233/. Sem staging/commit/push. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, lifecycle PARTIAL, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados e SQL/specs NOT_EXECUTED, PostgreSQL/Auth/Storage e TTL pendentes; ambiente integrado/F07/L-02F suspensos. AP-02 não iniciado. Aguardar revisão visual humana e autorização expressa para versionamento.

## Encerramento da validação humana e autorização de commit — 16/12/2026

AP_01_HUMAN_VISUAL_VALIDATION = PASS. Aprovação expressa informada pelo Product Designer/proprietário, distinta das verificações técnicas automatizadas e da conferência local anterior. Consolidação dos 30 critérios humanos aprovados:

| Grupo validado | Resultado humano |
|---|---|
| Cadastro | 8/8 PASS |
| Edição | 8/8 PASS |
| Feedback e interação | 6/6 PASS |
| Responsividade e temas | 6/6 PASS |
| Preservação da experiência | 2/2 PASS |
| Total | 30/30 PASS |

Zero ajustes, zero pendências e nenhuma observação. UX-01 a UX-05 integralmente aprovadas. Não há necessidade de refinamento. Este encerramento supera a pendência de revisão humana registrada nas seções históricas; não representa nova execução de testes ou validação visual pelo agente.

AP_01_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC e AP_01_LOCAL_VALIDATION = PASS preservados: 72 PASS técnicos (38 novos/34 regressões), zero falhas/skips, typechecks/lint/whitespace anteriores aprovados, dois avisos históricos. Não foram repetidos testes, typechecks, lint ou validação visual. Nenhum código de implementação foi modificado nesta intervenção.

Autorizado um único commit seletivo dos 19 caminhos/hunks AP-01, incluindo este registro humano, com a mensagem `feat(accounts): complete synthetic registration and editing stage feedback`. Evidência pré/pós própria em `~/.local/share/cms-integrity-evidence/2026-12-16-ap01-commit-2b757cc5-ac70-484e-838c-716f01fcd2ef/`; hash/parent/árvore e resultado efetivo são registrados no relatório externo do commit para evitar autorreferência. Índice inicialmente vazio, branch staging/current-account, HEAD anterior cde40a9310686188e418f5b1c8fd99b693117c7b. Baseline conferida com after.json da validação; 244 originais por nome/hash, R2, alterações independentes, documento local de validação, migrations históricas e deployment false preservados.

AP-01 permanece exclusivamente sintético. HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE. Nenhuma aprovação operacional, integração dinâmica, AP-02, Figma/Spectra, remoto ou push. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, lifecycle PARTIAL, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados e qualificações dinâmicas NOT_EXECUTED, TTL pendente e preparação integrada/F07/L-02F suspensos. Encerrar após o commit único e verificações, aguardando autorização expressa para push.
