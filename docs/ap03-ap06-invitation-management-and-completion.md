# AP-03 e AP-06 — gestão de convites e conclusão inicial

AP_03_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC

AP_06_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC

AP_03_06_LOCAL_VALIDATION = PASS

A aprovação humana do Figma está encerrada: 42/42 PASS, composta por 35/42 iniciais, 3/3 conferências complementares administrativas e 4/4 refinamentos. UX-01 a UX-32 estão aprovadas. A conferência humana inicial do React posteriormente obteve 46/48 PASS; AP-03 foi integralmente aprovado, e a conferência complementar permanece limitada a D01 e E08, conforme registro ao final. AP-01 e AP-02/04/05 permanecem CLOSED_PASS.

## Escopo e reaproveitamento

AP-03 amplia o controlador `createEditController`, o formulário `UserEdit` e seu painel de status, sem criar editor paralelo. A observação minimizada de convite é exclusivamente sintética, separa situação cadastral de envio e exige projeção coerente, versão, autoridade e elegibilidade. O reenvio exige confirmação; uma verificação nunca dispara reenvio. Falhas de consulta e resultados inconclusivos preservam a pendência. A memória pertence à fixture, sobrevivendo à lista e à reabertura do editor na mesma demonstração.

AP-06 reutiliza `AuthSurface`, `PasswordField`, `passwordRequirements`, Dialog, Button, Input e o `SuccessToast` existente. A conclusão inicial tem coordenador próprio, pois não equivale à recuperação de senha: ativação sem admissão qualificada não impõe login nem abre destino. Só evidência sintética coerente de sujeito, ciclo, versão de ativação e função admitida permite renderizar um destino na fixture. Nenhum guard real foi alterado. Catálogo, projeção de ofertas e componentes administrativos existentes são reutilizados; ações de navegação da tabela administrativa são inertes.

Os contratos em fonte de orquestração de convite, tentativa e ativação/admissão orientaram os limites da apresentação. Nenhum módulo operacional é importado pela fixture; as observações de apresentação não são provas de provedor, capacidades de envio ou mecanismos de autorização. Não foram modificados contratos de domínio, persistência, migrations ou grants.

## Decisões aprovadas aplicadas

| UX | Aplicação |
| --- | --- |
| 14–15 | Reenvio elegível após falha confirmada; aceitação permanece na edição, sem afirmar entrega. |
| 16–17 | Segunda falha confirmada/recorrência abre Dialog; nova tentativa é manual e condicional, cancelamento não é obrigatório. |
| 18–20 | Indeterminação bloqueia reenvio; convite expirado depende de autorização; e-mail continua imutável, correção exige cancelamento elegível e novo cadastro (RN-13). |
| 21–24 | CTA no painel de status, confirmação prévia, data apenas conhecida e verificação separada mediante mecanismo explicitamente qualificado na simulação. |
| 25–27 | Primeiro nome e e-mail somente após verificação; senha e confirmação com visibilidade independente; requisitos desde o início, atualizados individualmente. |
| 28–30 | Sucesso apenas com ativação e admissão coerentes; destinos conforme função autorizada; expiração e indisponibilidade têm orientação segura e retorno ao laboratório representando login. |
| 31–32 | Falha confirmada contextual; indeterminação com Dialog/bloqueio; ativação sem admissão tem estado próprio e orientação segura. |

R01: Lucide X/error e Check/success individuais, inclusive campo vazio e reversão; textos não dependem só de cor. R02: processamento usa “Concluindo cadastro… Aguarde.”, CTA estável/desabilitado e exclusividade no controlador. R03: Toast de sucesso no canto superior direito do destino, com afastamentos responsivos existentes, cinco segundos, pausa em hover/foco e fechamento manual.

## Estados e contenção

AP-03 representa falha, expiração, aceitação, recorrência, efeito parcial, indeterminação, processamento, conflitos, bloqueios e ausência de mecanismo de verificação. Não há histórico nem contador visível. Resultados parciais preservam o conhecimento fornecido. Não se inventam datas. Resultados inconsistentes não recebem automaticamente badge Inativo.

AP-06 representa verificação inicial sem dados pessoais; formulário elegível; expiração segura; indisponibilidade genérica; falha de infraestrutura; falha confirmada sem efeito; efeito parcial; perda de elegibilidade; indeterminação; ativação sem admissão; destinos sintéticos aluno/administrador. Senhas ficam apenas no estado transitório dos campos e no argumento transitório do driver, sendo removidas dos campos ao submeter. Não entram nos snapshots, memória da fixture, logs ou evidência. A referência de e-mail tem CTA inerte, sem URL, token, TTL numérico ou envio real.

A definição de cinco requisitos reutilizada da interface de recuperação é **ilustrativa**. Não foi demonstrada a política efetiva do Auth; não se promove esta definição a regra de domínio. A dependência está identificada na apresentação e permanece pendente.

Reload/fechamento da aba não oferece continuidade durável. Reiniciar cenário cria demonstração independente e não resolve uma operação. Navegar/reabrir a mesma demonstração conserva os coordenadores e pendências. Não existe reconciliação operacional, retry automático, compensação, garantia de invalidação de links anteriores ou integração distribuída qualificada.

A comprovação administrativa global de admissão após reativação continua pendente. RN-01 a RN-15 e DA-01 a DA-04 não foram ampliadas. ACCESS_LOCAL_QUALIFICATION = BLOCKED; 0/21 cenários integrados permanecem NOT_EXECUTED; preparação ambiental integrada e L-02F suspensas; exposição operacional bloqueada. HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE.

## Validação e evidência

| Verificação executada | Resultado |
| --- | --- |
| Novos testes `tests/ap0306.test.ts` | 54 PASS, 0 FAIL, 0 SKIP |
| Regressões AP-02, AP-01, edição, lista, cadastro e Auth UI | 148 PASS, 0 FAIL, 0 SKIP |
| Chrome 159.0.8154.113, campanha principal | 107 PASS |
| Chrome, complemento administrativo/responsivo | 44 PASS |
| Typecheck geral e estrito da fixture/componentes/testes | PASS |
| Lint | PASS; dois avisos históricos `no-control-regex` em studentProvisioning/postgresStudentProvisioning, nenhum novo |
| Whitespace dos candidatos novos e modificados | PASS |
| PostgreSQL, Auth, Storage e qualificação integrada | NOT_EXECUTED; integrada 0/21 |

Total automatizado: 202 PASS, zero falhas/skips. Browser: 151 verificações finais PASS. Foram usados Chrome headless real, viewports 1440×1000, 834×1112 e 390×844, Light/Dark; não se declara execução em dispositivos físicos ou outros navegadores. Conferidos dados pessoais antes da verificação, e-mail readonly, visibilidade independente, X/Check, reversão, divergência, loading estável, teclado, duplicidade, foco/restauração e contenção em Dialog, memória de pendências, consulta sem reenvio, destinos qualificados e Toasts de cinco segundos com pausa hover/foco/fechamento manual. Sem requisições externas ou erros inesperados de console/página na campanha final. Capturas têm campos de senha vazios/mascarados; não registram valores de senha.

As primeiras execuções identificaram e permitiram corrigir a restauração de foco do gatilho e o tipo explícito de submissão do Button. Uma espera assíncrona do teste complementar também foi corrigida. Esses ensaios não são somados como PASS; os números acima são das execuções finais. As fontes locais existentes foram carregadas na fixture para preservar tipografia sem rede externa.

Baseline e resultados persistentes desta intervenção: `/Users/fabianotomoda/.local/share/cms-integrity-evidence/2026-12-18-ap0306-e5bde067-81dc-465b-ac4e-34c91ff97226/`. `before.json` registra o estado anterior; `after.json` e `result.json` registram hashes, inventário e preservação. Logs e screenshots locais ficam no mesmo diretório, sem credenciais nem conteúdo operacional. Os 244 arquivos originais permanecem preservados por nome/hash; exclusões, documentação independente e migrations históricas são comparadas à baseline. O prefixo anterior do roadmap permanece integral, incluindo R2; apenas a seção desta etapa foi acrescentada. Proteção versionada de deployment intacta. Nenhum conteúdo histórico indisponível foi reconstruído. Sem commit, staging ou push nesta intervenção.

## Prévia para validação humana

Servidor exclusivamente local, com CSP e bloqueio dos caminhos de backend; fontes do próprio repositório. Seletores de área, cenário, resultado e tema ficam no laboratório, fora da interface de produto.

- Gestão: http://127.0.0.1:4180/tests/browser/ap0306-fixture.html?surface=admin&scenario=failed
- Conclusão: http://127.0.0.1:4180/tests/browser/ap0306-fixture.html?surface=completion&scenario=valid
- E-mail: http://127.0.0.1:4180/tests/browser/ap0306-fixture.html?surface=email
- Aluno: mesma conclusão com `scenario=student`; administrador: `scenario=administrator`. O destino aparece somente após a submissão sintética e evidência do driver, não pelo parâmetro isolado.

Escolha resultado antes de confirmar. “Manter processamento” retém a próxima etapa; “Concluir etapa” libera. Navegue/reabra para conferir a memória; “Reiniciar cenário independente” inicia outro ensaio. Use somente uma senha fictícia descartável. Não use dados reais. Aprovação visual humana da implementação, versionamento e sincronização ainda dependem de autorização posterior.


## Inventário candidato ao futuro commit

18 caminhos: 13 novos e cinco modificados. O roadmap exige seleção exclusiva da seção AP-03/AP-06; os hunks anteriores/R2 permanecem excluídos. `docs/cms-local-database-validation.md` e todos os 244 arquivos originais permanecem fora do lote.

| Tipo | Caminho |
| --- | --- |
| Novo | `docs/ap03-ap06-invitation-management-and-completion.md` |
| Novo | `src/features/invitation-completion/InvitationCompletion.tsx` |
| Novo | `src/features/invitation-completion/completion.ts` |
| Novo | `src/features/invitation-completion/invitation-completion.css` |
| Novo | `src/features/user-edit/InvitationManagement.tsx` |
| Novo | `src/features/user-edit/invitation.ts` |
| Novo | `tests/ap0306.test.ts` |
| Novo | `tests/browser/ap0306-data.ts` |
| Novo | `tests/browser/ap0306-fixture.html` |
| Novo | `tests/browser/ap0306-fixture.tsx` |
| Novo | `tests/browser/ap0306-validation.cjs` |
| Novo | `tests/browser/ap0306-refinement.cjs` |
| Novo | `tests/browser/tsconfig.ap0306.json` |
| Modificado | `docs/mvp-readiness-and-prioritized-roadmap.md` |
| Modificado | `src/features/auth/components/AuthSurface.tsx` |
| Modificado | `src/features/user-edit/UserEdit.tsx` |
| Modificado | `src/features/user-edit/edit.ts` |
| Modificado | `src/features/user-edit/user-edit.css` |


## Refinamentos finais D01/E08 — 2026-12-18

AP_03_06_REFINEMENT = READY_FOR_HUMAN_REVIEW

Validação humana inicial no navegador: **46/48 PASS, dois ajustes, zero pendências**. Grupos A 8/8, B 8/8, C 6/6, D 3/4, E 10/11, F 11/11. AP-03 integralmente aprovado pelo proprietário. Os 46 critérios aprovados não foram reabertos; os dois refinamentos ainda aguardam aprovação humana complementar.

### D01 — alinhamento do cabeçalho do e-mail

Comparação somente leitura com o [Grupo C aprovado](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1319-22562), incluindo o frame `1321:23684`: a referência alinha isotipo e coluna textual ao topo, com gap horizontal de 16 px e intervalo de 8 px entre logotipo e frase. Não há centralização vertical nessa composição.

Causa: o e-mail reutiliza `.login-brand`, mas não está dentro de `.login-card`, onde eram removidas as margens nativas de headings. Antes da correção, a margem superior do h1 era 32,16 px no desktop, 21,44 px no tablet e 16,08 px no mobile; sua margem inferior também afastava indevidamente a frase. Foram zeradas as margens do h1 e explicitada a margem de 8 px da frase, apenas em `.invitation-email`. Assets, proporções, fontes, tamanhos tipográficos, tokens, conteúdo e CTA foram preservados. Não houve alteração global de identidade visual.

Resultado técnico: alinhamento superior isotipo/logotipo, alinhamento horizontal da coluna textual e intervalos de 16/8 px confirmados em seis combinações de viewport/tema. O restante do e-mail permaneceu fora do ajuste.

### E08 — estabilidade do background

Reproduzido **antes da correção**, nos sete estados: vazio, senha preenchida, primeiro caractere da confirmação, divergência, coincidência, nova divergência e confirmação apagada. Em 390×844 Light/Dark, a mensagem de divergência fazia o formulário/contêiner crescer de **893 para 951 px**. O pseudoelemento absoluto ocupava essa altura e `background-size: cover` alterava a escala de **0,8720703125 para 0,9287109375**, voltando ao valor anterior quando a mensagem desaparecia. Nos viewports 1440×1000 e 834×1112 usados no diagnóstico, o min-height já acomodava a mensagem e não houve mudança de escala. Não havia transform/transição causando o zoom; a causa demonstrada foi a relação entre a altura do conteúdo e a área de cover.

Correção estrutural: apenas `.invitation-completion::before` passa a `position: fixed`. A imagem continua usando os assets, cover e centralização existentes, mas a área de enquadramento depende do viewport e não da altura variável do formulário. Formulário, mensagem de divergência, política ilustrativa, indicadores, visibilidade, loading e bloqueios não foram alterados. Nenhuma altura fixa foi imposta ao formulário; scroll necessário foi preservado. Login/recuperação mantêm o pseudoelemento anterior e não receberam alteração compartilhada.

Após a correção, a área do background no mobile permanece 390×844 e a escala permanece **0,82421875** em todos os sete estados. Desktop/tablet mantêm suas escalas iniciais. Verificados dimensões, tamanho renderizado, escala, recorte centralizado e hashes de pixels de uma região visível do background; nenhum variou por validação do formulário. Mudanças legítimas por viewport continuam permitidas. O CTA permanece alcançável por scroll, sem corte ou bloqueio de overflow. Capturas de viewport ao final do scroll confirmam o background visível; capturas de página inteira podem não repetir um elemento fixed além do viewport, característica da captura, não ocultação de conteúdo no scroll real.

### Validação executada nesta intervenção

- Uma nova regressão direcionada: `tests/browser/ap0306-refinement.cjs`, com fases before/after; **230 verificações finais PASS, zero falhas ou skips**.
- Chrome 159 local headless; desktop 1440×1000, tablet 834×1112 e mobile 390×844, Light/Dark. Não se declara teste em aparelhos físicos ou outros navegadores.
- Conferidos alinhamentos, sete estados de senha, geometria e recorte renderizado do background, mensagem de divergência/aria-invalid, e-mail readonly, elegibilidade do CTA, overflow horizontal, scroll e ausência de corte do formulário.
- Typecheck geral e estrito aplicável: PASS. Sintaxe do novo script Node: PASS. Lint: PASS com os mesmos dois avisos históricos, nenhum novo. Whitespace: PASS.
- Sem erros inesperados de console/página nem requisições externas na campanha final. A evidência não contém valores de senha; apenas estados/medidas/hashes e capturas de campos vazios ou mascarados.
- Os 54 testes novos, 148 regressões e 151 verificações anteriores permanecem resultados históricos; **não foram repetidos nem somados à campanha desta intervenção**. PostgreSQL/Auth/Storage e integrada 0/21 continuam NOT_EXECUTED.

Arquivos estritamente envolvidos: `src/features/invitation-completion/invitation-completion.css` (duas regras de alinhamento e uma de posicionamento), este relatório e o novo script de regressão. Nenhum componente TSX, controlador, contrato, asset, migration ou arquivo AP-03 foi alterado nesta intervenção. Inventário atualizado: **18 candidatos, 13 novos e cinco modificados**; os hunks anteriores do roadmap/R2 continuam excluídos. O roadmap não foi alterado neste refinamento.

Evidência persistente exclusiva: `/Users/fabianotomoda/.local/share/cms-integrity-evidence/2026-12-18-ap0306-refinement-08701932-9a52-4b09-bdec-15ccdaefab6f/`, com baseline `before.json`, estado final `after.json`, resultado `result.json`, medições/capturas before/after e logs técnicos. Preservados os 244 arquivos originais por nome/hash, documentação excluída, R2, alterações independentes, migrations e proteção de deployment. Branch/HEAD e índice vazio preservados. HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE.

Preview existente reutilizado: PID **10912**, escuta exclusiva **127.0.0.1:4180**, diretório de trabalho do CMS confirmado; mantido ativo. As três URLs anteriores permanecem disponíveis. Sem reinício, servidor duplicado, staging, commit, push ou operação remota. AP-03 e os 46 critérios aprovados permanecem preservados nos limites da inspeção e validação direcionadas; não se declara nova aprovação humana nem reexecução integral da matriz. Todas as dependências e contenções operacionais anteriores permanecem vigentes.


## Aprovação humana complementar e consolidada — Incremento 3

AP_03_06_HUMAN_VALIDATION = CLOSED_PASS

Resultado inicial: 46/48 PASS, dois ajustes e zero pendências. Resultado complementar: D01 PASS e E08 PASS; 2/2 PASS, zero ajustes e zero pendências. Aprovação humana informada pelo proprietário, sem repetição das validações técnicas anteriores.

### D01 — Alinhamento do e-mail de convite

PASS. Isotipo e logotipo corretamente alinhados entre si; conjunto do cabeçalho conforme o Figma aprovado; frase “Aqui estão os benefícios...” corretamente alinhada; demais elementos visuais preservados. Observações: nenhuma.

### E08 — Estabilidade da imagem de background

PASS. Digitar a senha não altera o enquadramento da imagem; digitar o primeiro caractere da confirmação não provoca zoom in; igualar as senhas não provoca zoom out; voltar à divergência e apagar a confirmação não alteram a imagem. Mensagem de divergência preservada. Layout, scroll e demais elementos adequados. Observações: nenhuma.

Resultado consolidado: A 8/8 PASS, B 8/8 PASS, C 6/6 PASS, D 4/4 PASS, E 11/11 PASS, F 11/11 PASS; **48/48 PASS**, zero ajustes e zero pendências finais. Esta aprovação substitui as pendências de revisão humana registradas historicamente acima; resultados técnicos e respectivas evidências permanecem preservados.

Autorizado um único commit seletivo dos 18 candidatos, sem push. Nenhum código de implementação alterado nesta intervenção. Dependências operacionais preservadas; qualificação integrada 0/21 NOT_EXECUTED; HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE.
