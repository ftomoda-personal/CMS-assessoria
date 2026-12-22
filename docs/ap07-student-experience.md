# AP-07 — Experiência do aluno

AP_07_IMPLEMENTATION = READY_FOR_HUMAN_REVIEW

AP_07_FIGMA = CLOSED_PASS, 28/28, zero ajustes e pendências visuais, informado pelo proprietário. UX01–UX40 aprovadas; UX39 define URL específica opcional com fallback institucional e UX40 define Copiado por dois segundos. A aprovação humana React permanece PENDING. Não se encerra AP-07, não se declara prontidão operacional.

## Baseline e escopo

Branch `staging/current-account`, HEAD `5c689e1ff23364ebbd400a9705498489526ffaaf`, tree `e444e6b5d7f7099c6ad5a13914aaaf971cf46f98`, index vazio. Nenhuma consulta Git remota. Evidência exclusiva: `/Users/fabianotomoda/.local/share/cms-integrity-evidence/2026-12-18-ap07-785a4661-bebc-4926-aa02-12ab67baca43/`. `before.json` precede alterações; `after.json` e `result.json` registram comparação e inventário final. Os 244 originais da evidência anterior foram conferidos por nome/hash; ressalva histórica preservada: HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE.

## Contrato de destino e administração

`Offer.destinationUrl` é opcional; ausência transportada como `destination_url: null` e `p_destination_url: null`. `normalizeOfferDestination` normaliza a entrada administrativa e rejeita destino inválido antes do dispatch. O campo URL da oferta fica após Descrição, com placeholder `https://` e orientação de fallback. Cadastro, edição, remoção, validação e confirmação de descarte foram demonstrados com o formulário Spectra existente. A extração de `CmsReadNotice` evita carregar clientes operacionais na fixture; o export anterior permanece compatível.

`resolveOfferDestination` usa URL específica presente; inválida não produz fallback. Só ausência permite `Partner.website`; site sem esquema absoluto, relativo, protocol-relative, esquema diferente de HTTP/HTTPS, credenciais e caracteres proibidos não produzem destino. Não se acrescenta HTTPS silenciosamente a sites legados sem esquema. Validade sintática não comprova disponibilidade, segurança ou legitimidade. Não houve verificação DNS/HTTP de parceiros.

A migration incremental prepara coluna nullable sem preencher ofertas históricas. Evolui `save_offer` em fonte e conserva o corpo anterior de locks/regras, com a nova coluna. Para evitar overload ambíguo, a assinatura antiga é renomeada `save_offer_before_ap07`; a assinatura nova aceita o campo opcional. A assinatura antiga conserva a ACL anterior; a nova tem EXECUTE revogado de PUBLIC e de todos os papéis não proprietários dentro da transação. Sem novos grants, políticas positivas ou canais operacionais. Não aplicada, SQL NOT_EXECUTED; renomeação, dependências, sintaxe, ACL, concorrência e comportamento persistente exigem qualificação futura em ambiente autorizado. Não se declara equivalência de validação SQL ao parser URL do navegador.

## Projeção estudantil e contenção

Consulta e allowlist acrescentam cupom habilitado/não vazio e destino efetivo. Website institucional e URL específica não saem como objetos administrativos completos. Logo usa caminho interno apenas na consulta e resolver público confiável explicitamente injetável; saída contém somente URL validada, sem caminho interno. Não há binding default de Storage nem service_role. Sessão/ciclo/membership/generation/epoch e filtros de elegibilidade permanecem intactos. Não há segmentação.

`StudentEntry` substitui o placeholder por cabeçalho e feedback seguro, reutilizando `useLogout`; mantém a leitura operacional bloqueada porque não existe binding qualificado. A experiência completa está em `StudentExperience`, com coordenador de apresentação injetável e fixture separada. Observações sintéticas não autenticam nem autorizam. Nenhum dado de fixture é fallback operacional. CurrentAccount não é capacidade de leitura reutilizável.

## Apresentação, cópia e acesso

OfferCard segue o mestre local 826:205 e suas referências aprovadas. Estrutura de cabeçalho com logo/nome, divisória, conteúdo, caixa de cupom e CTA externo; Barlow Condensed/Inter e tokens Spectra existentes. Medidas consultadas em leitura: header do card 16/20, gap 16; conteúdo 16, gap 24; cupom 12/8; CTA 32 e área inferior 16/24; grid desktop gap horizontal 20 e vertical 48, margem 48; mobile margem 16/32 e gap 48. Parceiro/título/subtítulo até duas linhas, descrição até quatro. Não há Dialog de detalhes vigente. O PageHeader dos consumidores isolados anteriores é preservado; a experiência composta usa o cabeçalho NOSSOS PARCEIROS.

Dois logos corretos foram obtidos exclusivamente dos assets do Figma aprovado, sem sobrescrever logos preexistentes: Nubank e Amazon. O recorte Nubank reproduz o transform observado na referência. Nenhuma visita a site de parceiro. Cópia usa Button Tertiary; sucesso confirmado mostra Copiado/Check em Semantics/success por dois segundos. Falha mantém Copiar/cupom, sem Toast de sucesso ou fluxo inventado. Operações pendentes bloqueiam duplicidade e timers/retornos tardios são invalidados por desmontagem ou troca do dataset. Nenhum mecanismo apaga o clipboard do dispositivo.

Ver oferta usa link semântico com aparência Primary por tokens, seta externa à direita, `target=_blank` e `rel=noopener noreferrer`. O Button Spectra instalado não oferece API de âncora; não se aninha botão em link. Destino inválido desabilita a ação. Nenhum link abre automaticamente; as fixtures usam somente domínios fictícios.

Leitura distingue loading, ready/vazio, erro e negação. Retry é manual, só leitura, sem autenticação/retry automático. Negação observada limpa conteúdo; sessão ausente representa retorno ao login existente. Logout sintético confirmado limpa o estado; falha/indeterminação não é sucesso. O fluxo operacional continua usando `useLogout`. Não se promete revogação contínua/instantânea, fechamento de páginas externas ou revogação operacional de sessão. A fixture representa o destino login sem duplicar a tela/autenticação real.

## Validação executada

- Testes Node: **352 cenários distintos PASS, 0 FAIL, 2 SKIP históricos**, consolidando últimas execuções por cenário, sem somar reexecuções. Novos: 17 em `ap07.test.ts` e nove no leitor; regressões: 326 PASS e dois SKIP. Incluem contratos/validação de URL, save/remoção, projeção/allowlist, admissão, leitura tardia/duplicidade, logout, publicação/datas, persistência sintética de parceiros/ofertas, Auth UI e 54 regressões AP-03/AP-06 por consumo compartilhado do catálogo.
- Typecheck geral e estrito `tests/browser/tsconfig.ap07.json`: PASS. Lint: mesmos dois avisos históricos no-control-regex em studentProvisioning/postgresStudentProvisioning; nenhum novo. Whitespace: PASS.
- Chrome local: **36 verificações finais PASS**, zero falhas, erros inesperados ou requests externos. Desktop 1440×1000, tablet 834×1112, mobile 390×844, Light/Dark; não dispositivos físicos. Clipboard confirmado, falha, reset, independência, bloqueio de duplicidade e retorno tardio após perda de acesso; URL específica/fallback e atributos de navegação; retry/falha persistente/vazio/negação; logout pending/falha/indeterminação/confirmação; validação/inclusão/edição/remoção de URL e descarte administrativo; geometria e screenshots. Nenhum destino de parceiro foi aberto durante testes.
- A campanha foi inicialmente executada em bundle temporário com requests interceptados em arquivos locais, sem servidor. Depois, validada no preview persistente. Artefatos de build ficam fora do repositório. A indisponibilidade inicial de 4180 foi registrada; não é falha de produto. Ensaios intermediários de typecheck/lint foram corrigidos antes dos checks finais.
- Os dois SKIP preexistentes de offer-form-contracts referem-se a teclado/foco do delete Dialog e Web Locks cross-tab. A campanha AP-07 não promove esses itens a PASS. Navegação real a parceiro, revogação de sessão operacional, leitores de tela e cenários exaustivos de histórico/back não foram qualificados.
- Migration/SQL/concurrency persistente: NOT_EXECUTED. Qualificação integrada operacional: **0/21 NOT_EXECUTED**. Política efetiva de senha, reconciliação, continuidade durável, admissão global após reativação e canais Auth/PostgreSQL/Storage permanecem dependências.

## Preview e revisão humana

O processo histórico 10912 não existia e a porta 4180 estava sem listener. Foi iniciado somente o comando previsto, com strictPort, sem matar/reiniciar processo ou criar servidor duplicado. PID final 6375, loopback 127.0.0.1:4180:

`node node_modules/vite/bin/vite.js --config tests/browser/student-catalog.vite.config.ts --mode browser-lab --host 127.0.0.1 --port 4180 --strictPort`

- Aluno: http://127.0.0.1:4180/tests/browser/ap07-fixture.html
- Administração: http://127.0.0.1:4180/tests/browser/ap07-fixture.html?surface=admin

Use Entrar na demonstração; escolha resultado da leitura/saída, mantenha processamento para observar invalidação e libere em Concluir operação. Alternar tema preserva a composição. Administração permite Novo cadastro/Editar oferta; nenhuma gravação real. Não usar dados reais. Aprovação visual e funcional humana React permanece pendente, inclusive fidelidade dos cards/cabeçalho e posicionamento do novo campo administrativo.

Nenhum staging, commit/push, aplicação de migration, SQL, Supabase/GitHub/Vercel, Docker/Colima, alteração de Spectra/Storybook ou mutação Figma. L-02F, AP-08/AP-09 e integração operacional não iniciados. Proteção de deployment, R2, exclusões e alterações independentes preservadas. Somente a seção AP-07 é acrescentada ao roadmap; hunks preexistentes permanecem fora do lote.

## Inventário candidato

32 caminhos: 15 novos e 17 modificados. A seleção futura do roadmap deve incluir somente a seção AP-07.

- `docs/ap07-student-experience.md`
- `docs/mvp-readiness-and-prioritized-roadmap.md`
- `public/ap07/amazon-source.jpeg`
- `public/ap07/nubank-source.png`
- `server/cms/studentCatalog.ts`
- `server/cms/studentCatalogQuery.ts`
- `src/app/AuthRouteBoundary.tsx`
- `src/app/CmsData.tsx`
- `src/app/CmsReadNotice.tsx`
- `src/features/offers/components/OfferForm.tsx`
- `src/features/offers/destination.ts`
- `src/features/offers/mappers.ts`
- `src/features/offers/model.ts`
- `src/features/offers/supabaseReadRepository.ts`
- `src/features/offers/supabaseWriteRepository.ts`
- `src/features/student-catalog/OfferCard.tsx`
- `src/features/student-catalog/StudentCatalog.tsx`
- `src/features/student-catalog/StudentEntry.tsx`
- `src/features/student-catalog/StudentExperience.tsx`
- `src/features/student-catalog/experience.ts`
- `src/features/student-catalog/presentation.ts`
- `src/features/student-catalog/student-catalog.css`
- `src/lib/supabase/database.types.ts`
- `supabase/migrations/20261218000000_ap07_offer_destination.sql`
- `tests/ap07.test.ts`
- `tests/browser/ap07-fixture.html`
- `tests/browser/ap07-fixture.tsx`
- `tests/browser/ap07-validation.cjs`
- `tests/browser/tsconfig.ap07.json`
- `tests/offers-write-repository.test.ts`
- `tests/student-catalog-reader.test.ts`
- `tests/student-catalog.test.ts`

## Refinamento após validação humana React

AP_07_HUMAN_REVIEW = REFINEMENT_REQUIRED

AP_07_REFINEMENT = READY_FOR_HUMAN_REVIEW

Resultado humano inicial informado pelo proprietário: **33/40 PASS, cinco ajustes, dois pendentes**. Grupos A 4/6, B 5/6, C 5/5, D 6/6, E 2/4, F 1/3, G 5/5, H 5/5. Revisão complementar limitada a A01, A02, B01, E03, E04, F01 e F03. Os 33 aprovados permanecem preservados nos limites da validação direcionada. Figma 28/28 CLOSED_PASS e UX01–UX40 preservados; não se declara aprovação humana complementar.

### Correções de produto

- **A01/B01:** a região acessível “Cupom copiado” utilizava `auth-sr-only`, cujo estilo não estava carregado nesta superfície. A regra local agora a mantém absoluta, recortada e fora do fluxo (1×1), preservando `role=status` e o anúncio assistivo, sem texto visual ou espaço reservado. O Button Tertiary tem `margin-left:auto` e não encolhe. Copiar/Copiado ficam na borda direita interna da caixa; nenhum Toast de cópia foi introduzido. Altura do card estável e os dois segundos/independência foram conferidos. Clipboard, timers e descarte de respostas não foram alterados.
- **A02:** Heading/XL aplicado somente a `.student-experience-header h1`, com os tokens `--typography-heading-xl-font-size`, `font-weight`, `line-height` e `letter-spacing`, além da família heading existente. Removida a substituição mobile por números avulsos; Auto Layout equivalente em flex/wrap acomoda o título sem overflow. Nenhum PageHeader ou cabeçalho administrativo foi alterado.
- **F03:** Toast Spectra de erro recebe classe local `student-logout-feedback`. Posicionamento replica os afastamentos aprovados AP-06: top spacing/4, right spacing/12 no desktop, spacing/6 no tablet, laterais spacing/4 no mobile. Reutiliza `useEditFeedbackSpace` para reservar somente o espaço local necessário, sem cobrir o conteúdo e sem modificar o hook ou posicionamentos globais. Aplicável à experiência sintética e à entrada estudantil contida com o logout existente. Conteúdo e semântica de falha/indeterminação preservados.

### Complementações exclusivas da fixture

F01, E03 e E04 já dispunham dos mecanismos necessários no coordenador; não foram modificados `experience.ts`, autorização operacional, contratos ou persistência. Foram acrescentados controles nomeados para preparar demonstrações e iniciar uma leitura pendente. A resposta retida é devolvida pelo driver ao mesmo caminho assíncrono existente; perda de acesso usa `controller.observe('denied')` e o render da composição, sem ocultação por CSS ou troca manual do DOM. Não há detecção contínua de revogação operacional.

Na [fixture do aluno](http://127.0.0.1:4180/tests/browser/ap07-fixture.html):

1. **A01/B01:** clicar **Entrar na demonstração**, aguardar os cards e clicar **Copiar** no cupom Nubank. Observar Copiado/Check por dois segundos, alinhado à direita, sem mensagem visual adicional e sem alteração da altura. O anúncio assistivo continua disponível.
2. **A02:** após a entrada, conferir **NOSSOS PARCEIROS** no cabeçalho, em Heading/XL; usar **Alternar tema** e tamanhos de viewport de revisão.
3. **F03:** selecionar `failed` em **Resultado da saída**; manter **Manter processamento** desmarcado; clicar **Sair**. O erro aparece no alto à direita da superfície estudantil, com os afastamentos responsivos, preservando o conteúdo do aviso.
4. **F01:** clicar **F01 — Preparar logout em processamento**; aguardar os cards; clicar **Sair**. O controle muda para **Saindo…**, desabilitado, e permanece assim sem prazo automático. Clicar **Concluir operação** para liberar a resposta sintética confirmada e observar o retorno representado ao login existente.
5. **E03:** clicar **E03 — Preparar perda de acesso**; aguardar cards/cupons; clicar **Observar perda de acesso**. Os dados são removidos e aparece **Acesso indisponível**, com sessão presente na demonstração.
6. **E04:** clicar **E04 — Preparar resposta tardia**; aguardar os cards; clicar **E04 — Iniciar leitura pendente**; observar Carregando ofertas…; clicar **Observar perda de acesso**; conferir o aviso e ausência de dados; clicar **Concluir operação**. A resposta antiga atravessa o driver/coordenador, mas não restaura cards/cupons. Não exige precisão de temporização.

### Validação técnica direcionada deste refinamento

- **Chrome: 68 PASS, zero FAIL**, sem erros inesperados ou requests externos. Desktop 1440×1000, tablet 834×1112 e mobile 390×844, Light/Dark. Por combinação: alinhamento de Copiar e Copiado, região assistiva fora do fluxo, altura estável, independência e reset após dois segundos, Heading/XL computado, posição do Toast, ausência de sobreposição e overflow. F01/E03/E04 foram executados com retenção/liberação explícita de operação. Screenshots no diretório exclusivo da evidência.
- **Node: cinco regressões PASS, zero FAIL/SKIP**, selecionadas por nome em `tests/ap07.test.ts`: leitura/retry, resposta tardia/duplicidade e logout failed/uncertain/confirmed. Os testes de URL/persistência não afetados não foram repetidos.
- Typecheck geral e estrito da fixture: PASS. Lint: mesmos dois avisos históricos no-control-regex, nenhum novo. Sintaxe do script de navegador e whitespace: PASS.
- Não foram repetidos integralmente os 352 testes nem a campanha anterior de 36 verificações Chrome. Esses resultados permanecem históricos e não são somados aos deste refinamento.
- A preservação dos cabeçalhos administrativos, URLs, migration preparada, projeção e contratos foi conferida por ausência de alterações/hash, sem nova validação funcional dessas frentes. A verificação acessível confirma região de anúncio semanticamente presente e visualmente recortada; não comprova execução com leitor de tela físico.

Evidência própria antes/depois: `/Users/fabianotomoda/.local/share/cms-integrity-evidence/2026-12-18-ap07-refinement-fcf3bba2-9965-49ea-ab12-4066bcff6858/`. Os 32 candidatos anteriores conferiram contra `after.json` da evidência inicial antes das alterações. Preservados o HEAD/tree esperados, index vazio, 244 originais, R2, alterações independentes, exclusões, migrations históricas/preparada e proteções de deployment. HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE.

Preview existente reutilizado sem reinício: PID 6375, cwd CMS confirmado, loopback 127.0.0.1:4180. Nenhum servidor adicional. Sem alteração do Figma/Spectra/Storybook, contratos, formulários administrativos, SQL, migrations, staging, commit, push ou integração operacional. Qualificação integrada permanece 0/21 NOT_EXECUTED.

### Inventário atualizado após refinamento

33 candidatos ao futuro lote: 16 novos e 17 modificados. Ao inventário anterior de 32 foi acrescentado somente `tests/browser/ap07-refinement.cjs`. Caminhos tocados nesta intervenção: `src/features/student-catalog/student-catalog.css`, `StudentExperience.tsx`, `StudentEntry.tsx`, `tests/browser/ap07-fixture.tsx`, o novo script direcionado e este relatório. Nenhum outro candidato anterior foi alterado. A seleção futura do roadmap continua exclusiva à seção AP-07; a seção não precisou ser alterada neste refinamento.


## Aprovação humana definitiva e autorização de commit seletivo

AP_07_HUMAN_REVIEW = CLOSED_PASS

Figma: 28/28 PASS. React inicial: 33/40 PASS, cinco ajustes e dois pendentes. Validação complementar informada pelo proprietário: **7/7 PASS**, zero ajustes e zero pendências; A01, A02, B01, E03, E04, F01 e F03 aprovados. Resultado React consolidado: **40/40 PASS** — A 6/6, B 6/6, C 5/5, D 6/6, E 4/4, F 3/3, G 5/5 e H 5/5. Inclui aprovação humana da complementação administrativa. UX01–UX40 aprovadas; UX39 e UX40 implementadas no escopo de fonte/simulação. Este registro substitui as pendências humanas históricas acima.

Resultados técnicos preservados por campanha, sem somar reexecuções: implementação com 352 cenários Node PASS, dois SKIP históricos e Chrome 36 PASS; refinamento com cinco regressões PASS e Chrome 68 PASS. Zero falhas finais registradas; typechecks/whitespace PASS; dois avisos históricos de lint, nenhum novo. Leitor de tela físico não testado. Preservação verificada apenas nos limites das conferências documentadas. Nenhum teste, build, typecheck, lint ou campanha Chrome foi repetido nesta intervenção documental/de versionamento.

Migration incremental preparada e não aplicada; SQL e qualificação persistente NOT_EXECUTED; qualificação integrada 0/21 NOT_EXECUTED; canal operacional bloqueado. HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE preservado. AP-07 não está formalmente encerrado: push e conferência humana da Vercel permanecem posteriores, sob autorização própria. MVP operacionalmente pronto não estabelecido. Um único commit local seletivo autorizado, sem push ou alteração de código. Identificação do commit e evidência externa entregues no relatório final, evitando autorreferência.
