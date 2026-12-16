# AP-02, AP-04 e AP-05 — estados, gerenciamento e reativação

## Escopo e classificação — 16/12/2026

AP_02_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC

AP_04_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC

AP_05_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC

AP_02_04_05_LOCAL_VALIDATION = PASS (recorte sintético local)

AP_02_04_05_HUMAN_REVIEW = READY

Implementação React isolada, sem binding operacional, commit ou push. AP-01 permanece CLOSED_PASS. Design informado pelo proprietário: UX-01..13 aprovadas; 35/36 iniciais, refinamento aprovado 3/3 e consolidado 36/36, sem pendências. Esses números são evidências humanas anteriores, não testes reexecutados nesta intervenção. A implementação ainda aguarda validação humana e versionamento autorizado; não é encerramento formal do incremento.

Referências: [área aprovada](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1304-19989), [layouts](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1304-22053), [estados](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1304-22941), [Dialogs/feedbacks](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1304-22943), [anotações](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1304-22945) e Dialog refinado [desktop](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1308-22418)/[mobile](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1308-22459). Figma e Spectra não foram modificados.

## Matriz efetiva e correspondência com os contratos

A apresentação recebe fatos explícitos de um driver sintético: versão observada, alvo vinculado/sem vínculo, motivo de convite, reativação pendente e decisões de disponibilidade. `LifecycleFacts` não é DTO operacional, prova de autoridade ou nova máquina persistente. A observação do estado restringe ações incompatíveis, mas não concede permissão: cada ação exige decisão explícita do driver e passa pelos bloqueios de edição, própria conta e último administrador. Ausência/incoerência dos fatos bloqueia gerenciamento. Nome/sobrenome não são reconstruídos a partir de displayName; email permanece somente leitura e copiável.

| Situação | Apresentação | Ações e campos |
|---|---|---|
| Ativo | Ativo; O usuário está com o acesso habilitado. | Dados/foto editáveis; função e desativação condicionadas; sem seção destrutiva. |
| Pendente | Inativo; Aguardando a conclusão do cadastro pelo usuário. | Dados/foto quando permitidos; função/email bloqueados; cancelamento próprio, distinguindo intenção sem vínculo de conta pendente vinculada. |
| Falha de convite | Inativo; Não foi possível enviar o convite. | Mesmas restrições de pending; cancelamento somente se explicitamente elegível. |
| Expirado | Inativo; O prazo de validade do convite terminou. | Mesmas restrições de pending. |
| Convite indeterminado | Inativo; O resultado do envio do convite precisa ser verificado. | Fixture mantém cancelamento bloqueado por tentativa a verificar; não reconcilia nem reenvia. |
| Desativado | Inativo; O acesso foi desativado administrativamente. | Dados/foto quando permitidos; função/email bloqueados; reativação e exclusão lógica condicionadas. |
| Reativação pendente | Inativo; Reativação autorizada. Aguardando nova autenticação. | Sem nova reativação/cancelamento/exclusão automática. Campos dependem de fatos explícitos; eventual desativação exige decisão explícita e contrato compatível. |
| Desconhecido/inconsistente | Estado desconhecido; Não foi possível confirmar a situação deste usuário. As ações administrativas estão indisponíveis. | Sem falso Inativo; dados/gerenciamento não qualificados bloqueados. |
| Terminal | Fora da gestão corrente | Sem reabertura/reativação; histórico não é removido fisicamente. |

RN-01..08 e DA-01..03 permanecem nos contratos de cadastro, identidade e convite: nenhum novo fluxo Auth/email/reconciliação. RN-09/10/11 preservadas pelos mecanismos AP-01 de resultados independentes, nomes separados, foto opcional e edição protegida. RN-12/15 orientam exclusão lógica e cancelamento definitivos. RN-13 continua BLOCKED operacionalmente, sem reutilização de email implementada aqui. RN-14/DA-04 distinguem autorização administrativa de reativação, geração/época, sessão anterior, autenticação nova e admissão. Referências de fonte: `adminUserEdit.ts`, `adminUserLifecycle.ts`, `adminUserListReader.ts` e relatórios I-01/I-02/I-03/I-04; nenhum deles foi alterado.

A confirmação sintética deve retornar snapshot coerente e mais novo do mesmo alvo, preservando identidade cadastral, email, nomes, fotografia e função. String `confirmed` isolada, snapshot inválido ou suposta prova de sessão são indeterminação. O controlador não calcula uma ativação por badge, sessão, refresh ou timestamp. Reativação confirmada mantém conta disabled e marca pendência; terminalidade confirmada precede remoção da listagem.

**Lacuna de projeção operacional:** o DTO administrativo existente não comprova globalmente acesso recuperado após reativação; uma prova de admissão de sessão específica I-03 não é prova global equivalente. Não foi criado estado persistente paralelo nem promoção sintética enganosa a Ativo. O cenário positivo de admissão global pós-reativação permanece **NOT_EXECUTED/indisponível**, dependente de contrato administrativo qualificado futuro. Ativo nas fixtures é estado inicial independente, não uma reativação resolvida por reset. Essa contenção é a alternativa conservadora expressamente prevista no escopo; não impede revisar o fluxo sintético de autorização pendente.

## Interface e resultados

Reutilizados UserEdit/controller, UserList/reducer/paginação, EditPhoto, ResultFeedback e SuccessToast; componentes Spectra Button/Dialog/Input/Radio/StatusBadge/Toast do mesmo pacote vendor `0.1.1-datepicker-74b9fbc`, sem atualização de dependência. Tokens, Light/Dark e breakpoints ≤600 / 601–1063 / ≥1064 preservados. Seção Gerenciamento do cadastro separada dos campos/status/salvamento; só aparece para ação pertinente. Rótulos, motivos e textos seguem o Figma, com nome real da fixture em vez de exemplo hardcoded na UI.

Dialogs: Voltar/X/Escape não executam; ação explícita; cancelamento e exclusão destrutivos. Reativar usa “Após a confirmação, [nome] precisará entrar novamente no sistema para recuperar o acesso.” e “A função atual do usuário será mantida.” Loading usa o mesmo Button com indicador sobreposto e dimensão original preservada, nome acessível de processamento, sem duplicatas ou ações conflitantes. A alteração local de quebra de linha evita corte do título indeterminado em mobile; nenhuma variante Spectra criada.

Cancelamento/exclusão confirmados retornam à listagem com Toast; desativação/reativação permanecem na edição. Listagem original não foi reestruturada: permanece montada na fixture ao alternar edição, preservando busca/filtro/página; o reducer existente recalcula contagens e limita página após remoção terminal. Falha confirmada, bloqueio e conflito têm erro persistente, sem retry automático. Sucesso dura cinco segundos, pausado por hover/foco e fechável manualmente.

Indeterminação abre Dialog persistente, mantém usuário e efeitos conhecidos, bloqueia novas ações. Fechar não reconcilia. A memória pertencente à fixture conserva `pendingLifecycle` ao listar/reabrir e recusa respostas tardias que limpem incerteza, recuem versão ou reabram terminal. Resultados AP-01 independentes são preservados. Não há localStorage, sessionStorage, backend ou garantia após reload/fechamento da aba. Reiniciar cenário é explicitamente uma demonstração independente; não é reconciliação ou retry operacional.

## Validação executada

- Novos: `node --test tests/ap02.test.ts` — **53 PASS, 0 FAIL, 0 SKIP**.
- Regressões: `node --test tests/ap01.test.ts tests/user-edit.test.ts tests/user-list.test.ts tests/student-registration.test.ts` — **86 PASS, 0 FAIL, 0 SKIP**. Uma expectativa histórica que promovia reativação a active foi atualizada para disabled/pending, preservando o contraste de proteção.
- Total Node: **139 PASS**. Não somar novamente os 72 históricos AP-01.
- `npm run typecheck`, `tsc -p tests/browser/tsconfig.ap02.json --noEmit` e estrito de regressão `tsconfig.user-edit.json`: exit 0.
- `npm run lint`: exit 0; somente dois avisos históricos em studentProvisioning/postgresStudentProvisioning.
- Whitespace: `git diff --check`, exit 0; novos caminhos também conferidos sem trailing whitespace.
- Chrome headless local: **37 verificações PASS** na campanha estável; **6 PASS** adicionais após ajuste do título indeterminado. Zero erros de página ou requisições externas observadas. Não são 43 testes Node.

Chrome cobriu sete larguras (375/600/601/768/1063/1064/1400) × dois temas, alinhamento status/campo, ordem das seções, ausência de overflow, Dialog refinado, trap de foco/retorno/Escape, oito estados, cancelamento vinculado/sem vínculo, exclusão, destinos, pendência Inativo, Toast temporizado/hover/foco/fechamento, indeterminação e reabertura, erros persistentes, bloqueios e dimensões no loading. Capturas de editor/Dialog em três tamanhos × dois temas e seis capturas finais do Dialog indeterminado estão nas evidências. A leitura visual técnica das capturas não substitui aprovação humana.

Ocorrências intermediárias preservadas nos logs: seletor ambíguo de descrição duplicada entre status/Toast; identificação explícita de select da fixture; captura inicial de outcome/hold corrigida para configuração atual via ref; uma rodada atingida por atualização da fixture durante execução foi descartada e refeita em fonte estável. A conferência pontual da função AP-01 usou foco/Space, conforme o padrão existente do Radio; clicar diretamente no input oculto era interceptado pelo label. Refinamentos visuais: largura original no loading e título indeterminado sem ellipsis em mobile. Não houve retries de operações de produto nem campanha ambiental. Somente correções diretamente relacionadas foram revalidadas.

SQL/migrations, concorrência PostgreSQL, Auth/Storage e os 21 cenários integrados: **NOT_EXECUTED**. Não houve teste real de admissão, grants, emails, remoção física ou invalidação de tokens/links.

## Fixtures para revisão humana

Servidor Vite existente, env limpo, envDir false e bloqueios de API/CSP existentes, vinculado exclusivamente a 127.0.0.1:4180:

`env -i HOME="$HOME" PATH="$PATH" node node_modules/vite/bin/vite.js --config tests/browser/student-catalog.vite.config.ts --mode browser-lab --port 4180`

Entrada: http://127.0.0.1:4180/tests/browser/ap02-fixture.html

Links diretos: `?scenario=active`, `pending`, `unlinked`, `failed-invite`, `expired`, `uncertain-invite`, `disabled`, `reactivation-pending`, `unknown`, `own`, `last-admin`, `contract-blocked`, `unsaved`. Acrescentar `&theme=dark` para Dark. Todos os cenários foram acessados localmente; contract-blocked teve conferência adicional de URL e ações desabilitadas. A entrada respondeu HTTP 200. A confirmação de função AP-01 teve smoke adicional pelo teclado, aprovado. Esses dois smokes pontuais não alteram a contagem das 43 verificações estruturadas.

Escolher Cenário. Para cancelamento usar pending/unlinked; para exclusão/reativação usar disabled; para desativação usar active. Resultado seleciona confirmed/failed/uncertain/conflict/blocked. Manter processamento + Concluir processamento permitem observar loading. Voltar/fechar não executam a confirmação. Em uncertain, fechar, usar Cancelar para voltar à listagem e reabrir deve manter o bloqueio. O controle Reiniciar cenário independente apaga apenas a demonstração atual. Não existem credenciais ou dados pessoais reais.

Reprodução técnica: `CMS_PLAYWRIGHT_PATH=<Playwright já disponível> CMS_SCREENSHOT_DIR=<evidência> node tests/browser/ap02-validation.cjs`; `CMS_TARGETED_DIALOG=1` executa somente o recorte pós-ajuste do título. Nenhuma dependência foi instalada. O servidor permanece disponível para revisão humana; encerramento por Ctrl+C no processo local.

## Inventário exclusivo — 15 caminhos (8 novos, 7 modificados)

Novos:
- src/features/user-edit/lifecycle.ts
- tests/ap02.test.ts
- tests/browser/ap02-data.ts
- tests/browser/ap02-fixture.tsx
- tests/browser/ap02-fixture.html
- tests/browser/ap02-validation.cjs
- tests/browser/tsconfig.ap02.json
- docs/ap02-ap04-ap05-state-management.md

Modificados:
- src/features/user-edit/UserEdit.tsx
- src/features/user-edit/edit.ts
- src/features/user-edit/user-edit.css
- src/features/user-feedback/SuccessToast.tsx
- tests/user-edit.test.ts
- tests/browser/ap01-fixture.tsx (observação sintética explícita preserva edição de função AP-01; sem ações lifecycle autorizadas)
- docs/mvp-readiness-and-prioritized-roadmap.md (somente apêndice deste incremento)

## Integridade e contenções

Baseline exclusiva: `~/.local/share/cms-integrity-evidence/2026-12-16-ap020405-639ab7f6-6f3e-4f73-9442-44b493279daa/`. Contém nomes, hashes/metadados, logs, capturas e resultado pré/pós, sem cópia de conteúdo sensível. Branch staging/current-account, HEAD bcbd5ffdc8d74c8beedc55cfa8c5c6f0ef1bc007 e índice vazio preservados. Os 244 originais foram confrontados por nome/SHA-256 com a evidência disponível do AP-01; R2, documentos independentes, exclusões, migrations históricas, vendor/package e vercel.json permanecem intactos. Roadmap preserva o prefixo anterior e recebe só este apêndice. Resultado final e inventário nominal constam do result.json externo.

HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE preservado. RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; ADMIN_USER_LIFECYCLE PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; qualificações dinâmicas/TTL pendentes; preparação integrada, F07 e L-02F suspensas. Nenhum remoto, Supabase, Auth/Storage, Vercel, Figma/Spectra, SQL, grant, binding, deploy, staging, commit ou push. AP-03/06/07/08/09 não iniciados. Aguardar revisão humana e autorização expressa antes de versionamento/publicação.

## Aprovação humana e autorização de commit seletivo — 16/12/2026

AP_02_04_05_HUMAN_REVIEW = PASS. O proprietário informou aprovação integral da implementação no navegador:

| Grupo | Resultado |
|---|---|
| A — Estados cadastrais e ações | 8/8 PASS |
| B — Cancelamento e exclusão | 8/8 PASS |
| C — Desativação e reativação | 7/7 PASS |
| D — Proteções, bloqueios e resultados | 10/10 PASS |
| E — Fidelidade visual e acessibilidade | 9/9 PASS |
| Total | 42/42 PASS |

Zero ajustes e zero pendências. UX-01..13 e aprovação Figma 36/36 preservadas. Validação técnica anterior: 53 novos +86 regressões =139 PASS, zero FAIL/SKIP; Chrome 43 verificações aprovadas; typechecks, lint e whitespace aprovados, com dois avisos históricos. Não houve repetição dessas validações nem alteração do código funcional após a aprovação humana.

**Proposta não aprovada para AP-03:** disponibilizar reenvio após falha confirmada no convite; avaliar feedback específico após falha recorrente; avaliar alternativas de nova tentativa e cancelamento definitivo; preservar bloqueio de reenvio em situações indeterminadas. Trata-se de proposta futura, sem implementação, limite de tentativas ou nova regra de negócio estabelecida. Não representa reprovação deste incremento.

A comprovação administrativa global de admissão após reativação continua sendo dependência da futura integração operacional: o DTO atual não a demonstra e uma prova de sessão específica não a substitui. A autorização administrativa mantém Inativo/pendência; nenhuma classificação operacional foi ampliada.

Autorizado um único commit local seletivo dos 15 caminhos/hunks deste incremento e deste registro, com a mensagem `feat(accounts): complete synthetic administrative lifecycle presentation`. Hash, parent, tree, inventário e resultado efetivo são registrados na evidência externa exclusiva `~/.local/share/cms-integrity-evidence/2026-12-16-ap020405-commit-849ab37e-af61-44c4-a3b1-9f2f1aa8df93/`. R2, 244 originais, exclusões, alterações independentes, migrations históricas e proteções permanecem preservados; HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE. Sem push, deploy, integração operacional ou início de AP-03/06/07. Aguardar autorização expressa antes de push.
