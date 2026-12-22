# CMS — Prontidão do MVP e roadmap priorizado

Revisão estratégica em 07/12/2026, America/Sao_Paulo. Análise estática e documental dirigida; nenhuma implementação ou execução de validação funcional. Este documento complementa o histórico, sem substituir roadmaps, decisões ou evidências anteriores. Propostas abaixo dependem de aprovação do proprietário.

## Revisão final das proteções administrativas contidas — 08/12/2026

**ADMIN_ACCOUNT_PROTECTION_REVIEW = READY_FOR_CONTAINED_COMMIT**. [Revisão, inventário e proposta seletiva](admin-account-protection-contained.md): autorização CMS revalidada após locks, escrita/recibo na mesma transação e confirmação condicionada a COMMIT/idle. Sem defeito demonstrado que bloqueie versionamento **contido**, sem novo resultado dinâmico. Os 66 PASS anteriores não foram repetidos; SQL/cinco specs/21 cenários integrados continuam NOT_EXECUTED.

Pendências documentadas antes de exposição: validade temporal/Auth/admissão, owner e policies FORCE RLS (policies F10 não se transferem automaticamente ao owner definer), caminhos legados/serviço privilegiado/manutenção e possíveis inversões com cascata Auth. Cinco specs cobrem conflitos de tabela/releitura; um caso mínimo adicional de lock somente de linha/core será necessário antes de aprovar concorrência. Nenhum cenário implementado/executado nesta revisão. Não declarar a invariante global ou ausência global de deadlocks.

Proposta seletiva de 12 caminhos: 11 novos arquivos do incremento e apenas esta seção + “R4 — proteção administrativa contida” do roadmap; fontes opcionais F10 e históricos ambientais excluídos. Dependências relativas mínimas inspecionadas sem arquivo local excluído necessário. Aguardar autorização para staging/commit, sem push. Próxima intervenção única, após eventual commit: cadastro administrativo contido de aluno/admin com pending e orquestração de convite automático, preparando handoff de ativação; decidir política de identidades Auth existentes e evidência de convite/conclusão antes de ampliar esses ramos. Sem aprovação, manter comportamento conservador e sem ativação/reativação. Todas as obrigações do MVP e suspensão ambiental/L-02F preservadas; nenhuma implementação nova iniciada.

## R4 — proteção administrativa contida em 08/12/2026

**ADMIN_ACCOUNT_PROTECTION = IMPLEMENTED_CONTAINED**. [Contrato e limites](admin-account-protection-contained.md): comandos privados de mudança de função/desativação para alvos ativos; proteção própria conta, contagem de admin ativo+membership e revalidação sob locks cms_admins→accounts NOWAIT; recibo imutável atômico e confirmação somente por COMMIT/idle. Fonte incremental sem grants/runtime/HTTP/policies positivas; hooks de membership/revogação preservados quando instalados. 47 testes novos + 19 regressões do editor PASS (66 distintos); typecheck/lint/whitespace PASS, dois avisos lint históricos. Qualificação SQL e cinco specs de concorrência preparados NOT_EXECUTED.

Não há garantia global/dinâmica de concorrência: update_account legado e manutenção/Auth/cascatas ainda podem alterar elegibilidade fora das novas proteções; não expor antes de fechar os caminhos autorizados pertinentes. Pending/disabled não ganham transições ou reativação; cadastro/convite/senha/ativação/exclusão não implementados. R4 avança em fonte contida, não operacionalmente concluída. Próxima intervenção única: revisão técnica delimitada do incremento e dos limites de lock/escrita antes de versionamento ou teste real. R1, leitor estudantil, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários NOT_EXECUTED, suspensão ambiental e L-02F preservados. Sem commit/push.

## Revisão final do leitor estudantil — canal e continuidade em 07/12/2026

[Revisão e proposta seletiva](student-catalog-contained-reader.md): IMPLEMENTED_CONTAINED preservado, sem finding crítico/alto no escopo sem binding. Duas pendências médias bloqueiam exposição: canal/principal não qualificado para o SELECT e validade do bearer durante a segunda leitura não reavaliada até a resposta. Projeção de sete campos compatível; status/publishedAt são evidência técnica do contrato, sem novo conteúdo visual. Os 77 PASS anteriores não foram repetidos; PostgreSQL/integração permanecem pendentes.

Recomendação documental de canal A: operação estudantil delimitada no handler existente, reutilizando Auth/transporte, **com principal estudantil separado** e projeção privada de menor privilégio, sem ampliar reader de conta atual ou permissões administrativas. Função privada/SECURITY DEFINER, instante de autenticação, orçamento e limites de revogação ainda exigem decisão/revisão do proprietário; nada implementado ou concedido. Snapshot não é garantia de revogação retroativa.

Proposta de commit: cinco novos arquivos do leitor e somente esta seção e a seção “R5 — leitor estudantil contido” do roadmap. Excluir históricos acumulados de acesso/ambiente e outros não rastreados; índice continua vazio. Após revisão e eventual commit autorizado, próxima intervenção única recomendada: comando contido de mudança de função/desativação com proteção autoritativa da própria conta e do último admin ativo, sem exposição/grants e sem nova preparação ambiental. Cadastro/convite automático/senha/ativação/gestão/catálogo continuam MVP obrigatório; binding pode aguardar para evolução em fonte, mas não para uso operacional. Aguardar autorização.

## R5 — leitor estudantil contido em 07/12/2026

**STUDENT_CATALOG_READER = IMPLEMENTED_CONTAINED**. [Arquitetura, projeção e verificações](student-catalog-contained-reader.md): serviço server-side sem binding, query SELECT parametrizada com conta/membership/ofertas em snapshot único, status SQL existente e parceiro disponível; projeção mínima compatível com cards/modal aprovados. Default unavailable, sem HTTP/RPC/grants/migration ou alteração visual. 42 testes leitor/apresentação + 35 regressões da conta atual PASS; typecheck/lint/whitespace PASS, dois avisos lint preexistentes. PostgreSQL preparado NOT_EXECUTED; RLS/Auth/canal/integração não aprovados.

R5 avança somente em fonte contida; ACCESS_LOCAL_QUALIFICATION permanece BLOCKED e 21 cenários integrados NOT_EXECUTED. Preparação ambiental e L-02F suspensas; R1 e apresentação preservados. Próxima intervenção única: revisar incremento e decidir contrato do canal/principal estudantil antes de binding, sem novos grants/ambiente automáticos. Cadastro/convite/senha/ativação, gestão e proteções administrativas continuam obrigatórios. Esta atualização substitui a recomendação anterior de implementar a parcela agora concluída.

## Atualização R1 — concorrência local concluída em 07/12/2026

**PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED**. Após correção exclusivamente sintática dos 16 specs, os 16 cenários passaram uma única vez cada, com verificação de bloqueios/liberações, conflitos esperados, recibos e invariantes. Os PASS anteriores de backfill/qualificação permanecem aplicáveis; produto, migrations e demais testes não mudaram. [Detalhes e resultados individuais](cms-local-database-validation.md).

R1 conclui a implementação e validação local no escopo coberto, aguardando revisão antes de versionamento. A4 deixa de ter pendência de comprovação SQL/concorrente local desses contratos; validação no destino, autoridade por operação e concessão explícita do canal continuam dependentes de A1/R2 e da qualificação de release. M5/M6 não se tornam operacionalmente aprovadas nem integralmente concluídas por esse resultado. R2 continua habilitador transversal, sem retomada automática da L-02F. Nenhuma operação remota ou nova concessão de API foi realizada.

## Atualização R1 — validação PostgreSQL local de 07/12/2026

[Ambiente dedicado e relatório da campanha](cms-local-database-validation.md): PostgreSQL 17.11 oficial; backfill e qualificação SQL preparados **PASS**. Runner oficial incluído na imagem. Concorrência: primeiro spec falhou no parser na linha 25, antes do setup; os outros 15 foram suspensos pela precondição sintática comum. Sem alterações de produto, migrations ou testes, sem novas concessões de API.

**PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_PENDING_DB_VALIDATION** permanece: evidência real de banco foi obtida para os dois grupos SQL, mas as garantias concorrentes de R1/A4 ainda aguardam aprovação. Próxima ação mínima: autorização delimitada para corrigir compatibilidade sintática dos specs e executar os 16 cenários no ambiente reutilizável, que foi encerrado e teve os bancos sintéticos descartados. Auth operacional, release e suspensão de L-02F permanecem inalterados. Não repetir os testes frontend históricos.

## Atualização R1 — 07/12/2026

Após autorização posterior do proprietário, R1 foi implementado localmente: **PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_PENDING_DB_VALIDATION**. [Contrato, arquivos e evidências do incremento](partners-offers-persistent-availability.md). `PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS` preservado no escopo histórico.

Backfill explicitamente aprovado: parceiros legados e novos disponíveis por padrão, sem inferir estado por ofertas, sem alterar ofertas/agendamentos/histórico nem criar eventos fictícios. Migration incremental, journal privado, comando transacional/locks e integração de aplicação preparados. A nova RPC permanece sem EXECUTE de API; nenhuma contenção ou allowlist operacional foi ampliada. Testes direcionados: 181 PASS + 2 skips históricos; regressão afetada 33/33; navegador dirigido PASS; typecheck/lint/whitespace PASS. Execução SQL/concorrência real: **NOT_EXECUTED — ENVIRONMENT_UNAVAILABLE**.

Na matriz histórica abaixo, M5/M6 passam a ter disponibilidade/cascata implementadas em fonte, mantendo contratos/backend **PARTIAL** no conjunto da capacidade e integração **BLOCKED** até qualificação de DB e A1. A4 deixa de representar ausência desse código e passa a exigir comprovação real das invariantes. R1 aguarda revisão e validação SQL; não é operacionalmente concluído. A próxima ação mínima é revisar o incremento e, com ambiente local existente e autorização específica, executar os testes de banco preparados. R2 continua habilitador transversal; L-02F permanece suspensa. Seções abaixo preservam a avaliação original e não autorizam repetir sua implementação.

## 1. Resumo executivo

**O MVP tem uma base de produto e apresentação substancial, mas sua prontidão operacional e de release não está estabelecida.** Os cinco incrementos visuais estão concluídos nos escopos sintéticos aprovados. Partners/Offers já possuem integração em fonte com repositories Supabase, comandos, mappers, SQL e coordenação de mutações. Cadastro, listagem, edição de usuários e catálogo do aluno têm apresentações reutilizáveis, ainda fora das rotas operacionais. Não há justificativa para refazer essas interfaces ou reconstruir o CRUD existente.

O trabalho restante concentra-se em quatro resultados: autenticação/autorização qualificadas em todas as superfícies; ciclo cadastro → convite automático → senha → ativação, sem ressuscitar contas revogadas; gestão operacional segura de alunos e administradores; contratos persistentes das regras de disponibilidade de parceiros e leitura própria do aluno. Esses resultados precisam convergir para validação integrada e release autorizado.

**Recomendação principal:** concluir fluxos existentes por incrementos verticais. Começar pela disponibilidade persistente de parceiros e seus efeitos transacionais sobre ofertas, com integração local aos componentes já aprovados. É uma lacuna demonstrável, tem fronteira delimitada e pode avançar em fonte sem retomar a L-02F. A qualificação de autenticação continua no caminho crítico para qualquer uso real; não se deve aguardar sua resolução para preparar trabalho independente, nem habilitar esse trabalho antes do enforcement.

Indicadores objetivos, limitados ao conjunto consultado:

- **5/5 incrementos de apresentação** do baseline têm encerramento/aprovação humana documentados. Esse denominador é de incrementos visuais, não de funcionalidades operacionais.
- **0/7 capacidades obrigatórias** têm comprovação suficiente, nas fontes consultadas, de fluxo completo operacionalmente qualificado no baseline atual. Isso expressa cobertura de evidência, não ausência de implementação nem zero progresso.
- **6 rotas administrativas de negócio** já existem: listar/criar/editar ofertas e parceiros. Usuários permanece desabilitado na navegação; `/student` leva ao placeholder do guard.

Não se atribui percentual de conclusão ao MVP. A L-02F permanece formalmente suspensa; nenhum novo ambiente, instrumento ou diagnóstico é recomendado automaticamente.

## 2. Baseline e evidências

### 2.1 Conferência local

| Item | Resultado desta revisão | Limite |
|---|---|---|
| Branch | `staging/current-account` | Consulta Git local |
| HEAD | `a4a3a6acd33c25a8e7b9ece79a526a138c7d6515` | Igual ao baseline fornecido |
| Comparação com upstream | 0 à frente / 0 atrás | Ref de acompanhamento local; sem fetch ou acesso GitHub |
| Índice e arquivos rastreados | Sem alterações no início | Nenhum código alterado nesta revisão |
| Não rastreados preexistentes | 237 arquivos, contagem individual por `git ls-files` | Incluem código, testes e documentos de outras frentes; preservados |
| Proteção versionada | `vercel.json`: deployment automático da branch desabilitado | Configuração remota não consultada |
| Último deployment | 16/11/2026, informado pelo proprietário | Não verificado remotamente |
| Spectra | `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-74b9fbc.tgz` | Referenciado em `package.json`; pacote não executado nem alterado |
| SHA-256 do pacote | `22c501ccab819b73cff1d13d54b621d7aff8d2b29f18911519ed3dad87a40584` | Conferido em leitura local; igual ao fornecido |
| Fonte definitiva Spectra | `74b9fbc99377905be09372b731a5fe6fa5e6e0f7` | Baseline e encerramento documental; sem acessar outro repositório |

Não foi encontrada divergência material do baseline do repositório. Os 237 arquivos não rastreados são parte do estado disponível para análise, mas **não integram automaticamente um artefato versionado ou implantável**. A existência de adapters ou migrations nesses arquivos não significa entrega pelo HEAD. Foi registrado em memória um inventário SHA-256 de 533 arquivos rastreados/não rastreados antes da criação deste documento, para comparação final sem criar outro artefato.

### 2.2 Cinco incrementos encerrados

| Incremento | Commit fornecido, coerente com o histórico local | Evidência e alcance |
|---|---|---|
| Catálogo do aluno | `3021d9d84d2b9c832fe9a96fe7ad4a88659f3b78` | [Apresentação](student-catalog-presentation.md): 14/14 critérios humanos; componente isolado, sem leitor operacional |
| Cadastro de alunos/administradores | `ebd20ee5e443df7dc03b7325d7e0743acd0442e9` | [Cadastro](student-registration-presentation.md): 31/31 humanos; dois papéis visuais, sem convite/conta reais |
| Listagem de usuários | `c0e436ae19c6fc2326d79643ac071e990b694eef` | [Listagem](user-list-presentation.md): aprovação final 23/23 e complemento 5/5; projeção local, sem consulta de contas |
| Edição/gestão de usuários | `5d64fe22fd58917a17d70ffbbe0021b40aedd81e` | [Edição](user-edit-presentation.md): 47/47 humanos; callbacks sintéticos, sem mutação operacional |
| Partners/Offers | `a4a3a6acd33c25a8e7b9ece79a526a138c7d6515` | [Validação integrada](partners-offers-integrated-validation.md), encerramento final: `PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS`, 36/36 humanos |

Resultados automatizados históricos permanecem nos documentos, inclusive skips e limites de navegador/acessibilidade. Não foram repetidos nem somados entre campanhas como se fossem casos independentes. Aprovação humana é evidência de apresentação/interação, não de RLS, persistência, concorrência ou release.

### 2.3 Fontes estruturantes e hierarquia

Leitura dirigida de histórico consolidado (`XPTO_CMS_historico_consolidado_2026-10-28.md`, referência histórica local fora deste lote), auditoria funcional antiga (`docs/mvp-functional-readiness-audit.md`, referência histórica local fora deste lote), manifesto Batch 2 (`docs/mvp-batch-2-release-manifest.md`, referência histórica local fora deste lote), I-01 (`docs/i-01-account-foundation.md`, referência histórica local fora deste lote), [L-02](l-02-current-account.md), L-02B (`docs/l-02b-activation.md`, referência histórica local fora deste lote), qualificação I-03E (`docs/i-03e-staging-qualification.md`, referência histórica local fora deste lote), preparação de preview (`docs/synthetic-preview-preparation.md`, referência histórica local fora deste lote) e dos cinco encerramentos acima.

L64 consultada somente como documento: suspensão controlada e continuidade do CMS (`L02F64_CONTROLLED_DIAGNOSTIC_SUSPENSION_AND_CMS_RESUMPTION.md`, evidência documental local externa, não incluída). Não foram abertos discos, backups, credenciais, configurações ambientais ou entrypoints diagnósticos.

A instrução atual e decisões humanas finais prevalecem para o escopo do produto; código atual sustenta existência de implementação; documentação histórica sustenta apenas os resultados que efetivamente registra. Não foi localizado roadmap original com versão e IDs funcionais inequívocos nas fontes locais consultadas. L64 e os incrementos também registram `ROADMAP_LINKAGE = UNRESOLVED`. Os IDs novos deste documento são **de planejamento desta revisão**, nunca atribuídos ao roadmap original. Localizar o original é útil para rastreabilidade, mas não bloqueia o planejamento funcional.

## 3. Escopo obrigatório

As sete capacidades são: autenticação/controle de acesso; painel administrativo; cadastro/gestão de alunos; cadastro/gestão de administradores; gestão de parceiros; gestão de ofertas; área autenticada do aluno para ofertas. Painel, contas e área do aluno são obrigatórios no MVP.

Regras de aceitação preservadas:

- Todo aluno ativo recebe todas as ofertas ativas e publicadas, sem segmentação. Autoridade de status/datas permanece no servidor; filtro React não é controle de acesso.
- Sem cadastro público. Administrador autorizado cadastra; convite é disparado automaticamente; conta fica inativa (`pending_invitation`) até conclusão válida da criação de senha, quando é ativada automaticamente. Convite antigo ou recuperação não reativam conta revogada.
- Gestão de usuários preserva proteção da própria conta administrativa e do último administrador ativo, confirmação de mudança de função, elegibilidade de exclusão, e-mail imutável, histórico e recusa conservadora de estados desconhecidos. Exclusão física versus lógica permanece decisão aberta.
- Desativar parceiro inativa ofertas ativas e cancela agendamentos associados, devolvendo as agendadas a rascunho; preserva inativas e rascunhos existentes. Reativar parceiro não reativa/republica ofertas. Associação, publicação e ativação incompatíveis com parceiro inativo devem ser recusadas no backend. Parceiro só é excluível se nunca associado a ofertas. Operações relacionadas exigem atomicidade e histórico preservado.
- Logos/upload/verificação podem continuar excluídos do MVP conforme contenção existente. A exclusão exige bloqueio efetivo no backend, sem apagar referências/objetos históricos.

Não se adiciona dashboard analítico como obrigação implícita: o painel é a composição administrativa de navegação e gestão obrigatória. Métricas ou uma home de indicadores dependeriam de decisão específica.

## 4. Matriz de prontidão

### 4.1 Convenções

`NOT_STARTED`: implementação correspondente ausente no conjunto inspecionado. `PARTIAL`: há partes reais, faltam partes obrigatórias. `IMPLEMENTED_NOT_VALIDATED`: implementação existe, sem validação suficiente nesse escopo. `SYNTHETIC_VALIDATED`: cenários simulados aprovados. `OFFLINE_VALIDATED`: validação local/offline documentada, sem prova operacional. `OPERATIONALLY_VALIDATED`: comportamento comprovado em ambiente real no escopo indicado. `BLOCKED`: não pode ser integrado/liberado antes da dependência. `NOT_APPLICABLE`: dimensão não se aplica. `UNKNOWN`: evidência insuficiente para determinar o estado, nunca substitui ausência demonstrada.

A matriz usa `PARTIAL` quando uma funcionalidade inclui várias partes em níveis diferentes. Nenhuma aprovação offline antiga eleva a integração atual a `OPERATIONALLY_VALIDATED`. IDs M1–M7 são chaves locais da matriz; a coluna “original” distingue referências históricas técnicas de IDs de produto não confirmados.

| ID / referência original | Funcionalidade | Apresentação | Frontend de produto | Contratos/backend | Integração operacional |
|---|---|---|---|---|---|
| M1 / ID original não confirmado; referências L-02/L-02B, F07/F10 históricas | Autenticação e acesso | PARTIAL — login/logout e indisponibilidade de recovery existem; aceite de convite não entregue | PARTIAL — sessão, current-account, guards e isolamento; sem fluxo completo de ativação | PARTIAL — autoridade/reader/previews preparados; enforcement e ciclo de conta não qualificados | BLOCKED — qualificação Auth/canal e enforcement por operação pendentes |
| M2 / ID original não confirmado | Painel administrativo | SYNTHETIC_VALIDATED — shell e Partners/Offers exercitados; Usuários ainda fora da composição | PARTIAL — seis rotas, provider e feedback existentes; faltam rotas/integração de contas | PARTIAL — reutiliza os serviços de M1/M3–M6 | BLOCKED — M1 e cobertura das funções administrativas obrigatórias |
| M3 / ID original não confirmado; I-01/I-03 como referências técnicas | Cadastro e gestão de alunos | SYNTHETIC_VALIDATED — cadastro/lista/editor aprovados | PARTIAL — componentes isolados e controllers sintéticos; sem rotas/transport de gestão | PARTIAL — domínio, SQL e provisionamento estudantil preparados; listagem, gestão segura e ativação incompletas | BLOCKED — autoridade, convite novo seguro, persistência/reconciliação e ativação |
| M4 / ID original não confirmado; I-01 como referência técnica | Cadastro e gestão de administradores | SYNTHETIC_VALIDATED — componentes unificados aprovados | PARTIAL — papel disponível na apresentação; sem serviço operacional de cadastro/gestão | PARTIAL — role/RPCs básicos existem, mas não equivalem a provisionamento admin; proteções transacionais ausentes | BLOCKED — M1, ciclo de convite e concessão/revogação segura de privilégios |
| M5 / ID original não confirmado; fases 5/6/8 e Batch 1 históricos | Gestão de parceiros | SYNTHETIC_VALIDATED — inclui disponibilidade e cascata na fixture | PARTIAL — CRUD real em fonte; disponibilidade depende de injeção opt-in sintética | PARTIAL — CRUD/histórico/FK/RLS existentes; sem disponibilidade persistente/cascata correspondente | BLOCKED — M1, contrato transacional de disponibilidade e qualificação real |
| M6 / ID original não confirmado; fases 2/3/4, MVP-01–03 históricos | Gestão de ofertas | SYNTHETIC_VALIDATED — listas/formulários, exclusão e datas aprovados | PARTIAL — comandos reais save/enabled/activate/delete; integração com disponibilidade ainda sintética | PARTIAL — quatro RPCs de escrita e status SQL; faltam regras persistentes para parceiro inativo/cancelamento | BLOCKED — M1/M5 e validação de persistência, concorrência e resultados incertos |
| M7 / ID original não confirmado | Área autenticada do aluno / catálogo | SYNTHETIC_VALIDATED — catálogo isolado aprovado | PARTIAL — catálogo pronto para receber dados; guard ainda mostra placeholder | PARTIAL — predicado de elegibilidade existe; leitor mínimo/autorização de ofertas estudantis NOT_STARTED | BLOCKED — M1, leitor próprio seguro e integração da rota |

### 4.2 Evidências, pendências e próxima ação por capacidade

| ID | Evidência estática principal | Pendências concretas | Dependências / bloqueios de release | Próxima ação recomendada |
|---|---|---|---|---|
| M1 | [`auth.tsx`](../src/app/auth.tsx), [`AuthRouteBoundary.tsx`](../src/app/AuthRouteBoundary.tsx), [`currentAccount.ts`](../server/cms/currentAccount.ts), [`currentAccountPreview.ts`](../server/cms/currentAccountPreview.ts), `enforce-current-administrative-access.sql` (`server/cms/sql/enforce-current-administrative-access.sql`, referência histórica local fora deste lote) | Qualificar composição por ambiente, conta/membership atuais e acesso direto; definir/validar logout/recovery e ativação sem reviver revogados | A1/A2; L-02F suspensa limita o caminho operacional existente, não o trabalho estático | Manter gates; aprovar separadamente condição de qualificação funcional, sem retomar diagnóstico nesta revisão |
| M2 | [`App.tsx`](../src/app/App.tsx), [`routes.tsx`](../src/app/routes.tsx), [`CmsNavigation.tsx`](../src/app/layout/CmsNavigation.tsx), [`CmsData.tsx`](../src/app/CmsData.tsx) | Integrar páginas de usuários, navegação, destinos pós-login e feedback; preservar bloqueio para alunos | M1/M3/M4, A1/A3 | Compor páginas aprovadas quando seus serviços/contratos estiverem definidos, sem nova UI especulativa |
| M3 | `studentProvisioning.ts` (`server/cms/studentProvisioning.ts`, referência histórica local fora deste lote), `studentRegistrationComposition.ts` (`server/cms/studentRegistrationComposition.ts`, referência histórica local fora deste lote), `provision-student-operations.sql` (`server/cms/sql/provision-student-operations.sql`, referência histórica local fora deste lote), componentes em `student-registration`, `user-list`, `user-edit` | Transporte/principal separados, política de usuário Auth existente, observação de convite novo, listagem mínima com e-mail, operações de gestão e aceite/ativação | A1/A2/A3; decisão exclusão; nenhuma resposta SDK prova sucesso distribuído | Entregar cadastro→convite→ativação como fluxo completo, depois gestão/listagem pelo contrato mínimo |
| M4 | [`domain.ts`](../src/features/accounts/domain.ts), [`account_foundation.sql`](../supabase/migrations/20261030000000_account_foundation.sql), [`edit.ts`](../src/features/user-edit/edit.ts) | Provisionamento para administrador não existe como extensão qualificada do fluxo student; guards server-side da própria conta/último admin; histórico e exclusão | A1/A2/A3; ciclo comum reutilizável, confirmação e proteção transacional de privilégios | Estender ciclo comum com autoridade específica para administrador e concorrência, sem simplesmente trocar targetRole |
| M5 | [`supabaseWriteRepository.ts`](../src/features/partners/supabaseWriteRepository.ts), [`mappers.ts`](../src/features/partners/mappers.ts), foundation SQL; [`client.ts` da fixture](../tests/browser/partners-offers/client.ts) | Persistir disponibilidade separada do status derivado; transação cascata/cancelamento/histórico; bloquear comandos concorrentes incompatíveis | A1/A4; definição de migração/backfill da disponibilidade | Prioridade: incremento R1 da seção 8 |
| M6 | [`offerCommands.ts`](../src/features/offers/offerCommands.ts), [`supabaseWriteRepository.ts`](../src/features/offers/supabaseWriteRepository.ts), [`OfferForm.tsx`](../src/features/offers/components/OfferForm.tsx), foundation SQL | Integrar regras M5 nas quatro vias pertinentes; qualificar datas SP, exclusão, histórico e incerteza em ambiente real | A1/A4/A5; não refazer exclusão já implementada | Completar contrato conjunto com M5; reaproveitar comandos/coordenador e feedback |
| M7 | [`presentation.ts`](../src/features/student-catalog/presentation.ts), [`StudentCatalog.tsx`](../src/features/student-catalog/StudentCatalog.tsx), `isStudentOfferEligible` em domain | Leitor server-side mínimo, conta atual por operação, status SQL/publicação e parceiro elegível; montar catálogo no lugar do placeholder | A1/A4/A6; sem passar datasets administrativos ao aluno | Criar leitor próprio e conectar componente aprovado, com igualdade do conjunto para dois alunos ativos |

### 4.3 O que existe e o que ainda não existe

Implementado em fonte e reaproveitável: shell, sessão/guards, consulta de conta atual e factory de preview condicionada; CRUD de parceiros; ciclo de ofertas inclusive exclusão; leitura conjunta e coordenação de mutações; componentes visuais de contas e catálogo; domínio de contas e preparação de provisionamento estudantil. O alcance validado de cada parte é o descrito acima.

Ausências identificadas no código dirigido: leitor operacional do catálogo do aluno; listagem operacional de usuários com projeção adequada; fluxo completo de aceite de convite/senha/ativação automática; provisionamento qualificado de administradores; operações de gestão com todas as proteções aprovadas; disponibilidade persistente do parceiro e cascata. A ausência dessas peças não deve ser chamada de `UNKNOWN` nem de ausência de todo o módulo.

Estado efetivamente instalado, configuração remota e permissões atuais são `UNKNOWN` nesta revisão. I-03E (`docs/i-03e-staging-qualification.md`, referência histórica local fora deste lote) registra foundation e I-01 aplicados em staging por evidência fornecida pelo operador, com verificações estruturais/ACL e limitações explícitas; não é correto dizer que nunca houve SQL aplicado. Também não é correto promover esses registros a validação funcional atual: definição integral, Auth, convites, triggers e concorrência continuavam pendentes.

## 5. Funcionalidades reaproveitáveis

| Ativo existente | Reaproveitamento recomendado | Fronteira a preservar |
|---|---|---|
| Catálogo aprovado, cards/dialog e estados | Alimentar `StudentCatalogState` por leitor estudantil próprio | Não reutilizar `CmsDataProvider` administrativo nem autorizar por filtro visual |
| Cadastro unificado | Adaptar transporte operacional aos estados existentes; compor nome conforme contrato | `submitSynthetic` não é endpoint; foto é prévia local; não inferir entrega de e-mail |
| Lista e editor unificados | Conectar projeção de leitura e comandos server-side; manter e-mail não editável | `ownAccount`/`lastActiveAdministrator` são contexto visual; servidor deve recalcular sob concorrência |
| Partners/Offers aprovados | Preservar páginas, confirmação, Toast, datas, paginação e descarte; substituir seam de disponibilidade por contrato real | Contexto opt-in/arrays da fixture não são persistência |
| Repositories, mappers e tipos Supabase | Estender contratos existentes, não criar CRUD paralelo | [`database.types.ts`](../src/lib/supabase/database.types.ts) é mantido manualmente, não comprova schema remoto |
| Joint loader/coordenador/durable create guard | Preservar confirmação versus refresh-failed, não despacho/rejeição comprovada e incerteza | Refresh não prova histórico de operação; marcador incerto não se libera por tempo/lista vazia |
| Provisionamento estudantil, gateway e SQL privado | Finalizar composição/privilégios e reconciliação existentes | Somente aluno; conta permanece pending; claim local não resolve semântica externa Auth |
| Current-account, authority e SQL L-02B | Reutilizar fronteira verificada de identidade/conta; qualificar cada ambiente | Consulta inicial não substitui enforcement por operação nem prova revogação imediata de JWT |
| Testes e fixtures existentes | Testes de comandos, lifecycle, joint-data, forms; fixtures dos cinco incrementos; SQL de qualification e cenários de concorrência | Só executar futuramente os afetados e necessários, sob autorização; não repetir campanhas completas aprovadas |

Referências de testes reutilizáveis: `tests/offer-commands.test.ts`, `tests/joint-data.test.ts`, `tests/lifecycle-regression.test.ts`, `tests/offer-form-contracts.test.ts`, `tests/cms-student-provisioning.test.ts`, `tests/cms-postgres-student-provisioning.test.ts`, `tests/cms-current-account.test.ts`, `tests/user-edit.test.ts` e `supabase/tests/cms-{current-account,student-provisioning}/qualification.sql`. Existência de teste não significa execução/PASS atual; vários desses arquivos são não rastreados.

## 6. Lacunas e decisões pendentes

### 6.1 Novos contratos ou conclusão de contratos

1. **Disponibilidade do parceiro:** atributo persistente explícito, política de estado inicial/backfill, comando autorizado e transacional; bloqueios de associação/publicação/ativação; preservação auditável de cancelamentos e concorrência com publicações. O status legado é derivado de associações e não representa disponibilidade administrativa.
2. **Ativação:** evidência confiável de conclusão do convite/criação de senha vinculada à conta e à geração vigente, operação de ativação atômica e rejeição de convite antigo/reset após revogação. Não existe hook completo no I-01. `confirmed` do provisionamento não ativa a conta.
3. **Gestão de contas:** projeção mínima de lista/detalhe, comandos restritos, checagem transacional da própria conta e último admin, confirmação da mudança de papel, revogação/histórico e reconciliação. `update_account` básico não satisfaz essas regras.
4. **Catálogo:** canal próprio somente leitura que verifica conta ativa, devolve apenas campos permitidos e usa status/publicação do servidor; sem segmentação.
5. **Convite automático:** composição existente precisa transporte e evidências qualificados. `inviteUserByEmail` isoladamente não prova convite novo, entrega nem exclusividade; a política de não alterar/reconvidar usuário Auth existente tem lacuna/race registrada no I-03E. Não inventar fallback ou retry.

### 6.2 Decisões que precisam do proprietário

| Decisão | Recomendação de tratamento | Impacto mínimo |
|---|---|---|
| Exclusão física ou lógica de usuários; retenção, vínculos e eventual reutilização de e-mail | Decidir antes de habilitar exclusão; manter elegibilidade visual e histórico aprovados | Bloqueia a operação de exclusão, não preparação da lista/edição |
| Contas Auth preexistentes, e-mail já usado e convite expirado/reenvio/cancelamento | Preservar política conservadora vigente até decisão explícita; definir caminho seguro para operador | Bloqueia fechamento do ciclo de cadastro em casos reais; nenhuma adoção implícita |
| Disponibilidade inicial de parceiros existentes | Não inferir a partir de quantidade de ofertas; aprovar backfill e tratamento de estados desconhecidos | Pré-requisito da migração R1 |
| Fonte persistente das partes do nome | Manter `displayName` existente sem tentar dividir nomes; decidir campos estruturados se necessários | Afeta preenchimento do editor integrado; UI já aprovada não exige redesign |
| Foto persistente versus exclusão do MVP operacional | Preferir manter prévia local fora do payload até decisão; comunicar disponibilidade com clareza | Upload não é obrigação listada; não criar pipeline como bloqueio automático |
| Escopo de logout/recovery e garantias de revogação | Registrar limites de JWT, sessão e negação por conta; aprovar comportamento operacional | Segurança e ciclo de acesso; não prometer invalidação imediata universal |

### 6.3 Divergências documentais relevantes

- **Auditoria antiga exclui gestão de usuários:** superada pelo pedido atual e L64; M3/M4 são obrigatórias.
- **Auditoria recomenda implementar exclusão de ofertas:** já implementada no comando/coordenador/adapter/RPC; histórico Batch 1 e código atual confirmam. Não repetir esse lote.
- **README descreve mocks, seis rotas como visão completa e pacote Spectra antigo:** descreve fases históricas; código/package atual e encerramentos prevalecem. Não corrigido nesta revisão.
- **L-02/L-02B dizem endpoint padrão sempre 503:** o entrypoint atual importa `bindCurrentAccountPreview(process.env)`. Há composição possível sob gates de preview/perfil/projeto/configuração; fora deles permanece indisponível. Não é correto afirmar inércia universal nem afirmar funcionamento remoto sem consultar ambiente.
- **I-01 diz unapplied:** I-03E posterior registra aplicação manual em staging e validação estrutural limitada; isso não autoriza reaplicação nem prova equivalência integral.
- **Manifesto Batch 2 exige inventário de quatro migrations:** há arquivos adicionais de admissão/revogação/contas no diretório atual. O manifesto histórico não é executável para o inventário completo atual sem revisão. Nada deve ser aplicado por descoberta.
- **Seções intermediárias de Partners/Offers mantinham agendamentos ao desativar parceiro:** decisão posterior e fixture final cancelam e retornam a rascunho. Preservar o encerramento, sem reabrir decisão já tomada.
- **Comentários do domínio ainda exigem ALS, enquanto L-02 registra arquitetura candidata Auth + autoridade atual de banco:** há transição documental/contratual pendente. Não declarar equivalência ALS, não reintroduzir automaticamente todos os gates antigos, nem tratar o comentário como autorização para remover segurança.

## 7. Bloqueios e dependências

### 7.1 A — Obrigatórios para entrega

| ID | Funcionalidade afetada / evidência do bloqueio | Condição mínima de resolução | Trabalho independente que pode avançar |
|---|---|---|---|
| A1 — Acesso seguro operacional | M1–M7: preview condicionado, L-02/B sem qualificação completa; foundation ainda baseada em membership se reforço não aplicado; SQL preparado não prova catálogo instalado | Qualificar Auth/canal e arquitetura aprovada por ambiente; conta/membership atuais em toda operação protegida, negação de acesso direto indevido, revogação nos limites aprovados; evidência funcional negativa e positiva | Contratos/integração local R1, gestão/lista e catálogo podem ser preparados sem ativação |
| A2 — Convite e ativação segura | M1/M3/M4: composição student desabilitada, gateway exige prova newInvitation; I-01 não ativa por senha; I-03E registra race com usuário existente | Cadastro automático→convite→senha→conta ativa, reconciliação durável e ausência de duplicação/alteração indevida; convite antigo/recovery não reativam revogados; ampliar com segurança para admins | Lista/editor e disponibilidade de parceiros; partes comuns do ciclo podem ser preparadas localmente |
| A3 — Gestão operacional de contas | M2/M3/M4: Usuários desabilitado; callbacks sintéticos; update_account permite autoalteração e não protege último admin | Leitor e comandos reais com autorização, proteção transacional sob concorrência, e-mail imutável/histórico e exclusão conforme decisão; integrar as telas aprovadas | Lista/edição de nome e contratos podem avançar antes de decidir mecanismo de exclusão |
| A4 — Regras persistentes Partners/Offers | M5/M6 e elegibilidade M7: PartnerRow sem disponibilidade, adapter só name/website; cascata/histórico de cancelamento só na fixture | Disponibilidade persistente, desativação/cancelamento atômicos com histórico, sem reativação automática; recusa de comandos incompatíveis inclusive concorrentes/diretos | Toda preparação de R1 sem Auth real; qualificação operacional aguarda A1 |
| A5 — Artefato e release qualificados | Todas: manifesto antigo diverge do inventário; código necessário não rastreado; contenção de logos não comprovada no destino; preview histórico não qualificado | Seleção revisada de arquivos/SQL por catálogo e versão, contenção backend, configuração segura e verificação do artefato/fluxos; revisão humana e autorização específicas antes de deployment | Inventário/planejamento e seleção documental, sem commit/deploy nesta etapa |
| A6 — Leitura e rota do aluno | M7: StudentEntry placeholder; catálogo isolado; I-01 sem políticas estudantis de dados | Leitor mínimo autorizado por requisição, todas e somente ofertas elegíveis para todo aluno ativo, sem dataset admin, integração da rota e prova de negação | Projetar leitor e adapter local em paralelo a gestão de contas |

A1 é necessidade funcional de autenticação segura, **não obrigação de retomar especificamente L-02F**. Nenhum item A declara a necessidade de nova infraestrutura por si só.

### 7.2 B — Trabalho necessário para integração e funcionamento

- Conectar as apresentações aos contratos reais e rotas, em vez de importar fixtures no produto; manter guard de aluno e autorização administrativa separados.
- Finalizar composição de provisionamento, principal/transporte dedicado e correlação/reconciliação; o reader I-02H não deve ganhar poderes de escrita por conveniência.
- Adaptar mappers, projeções, tipos manuais e feedback aos contratos novos; tratar rejeição, incerteza e leitura falha sem retry automático.
- Concluir política operacional para resultados realmente incertos. O Batch 1 já melhorou não despacho/rejeição e refresh manual; não reconstruir esses mecanismos. Qualificar recuperação/reconciliação onde a evidência atual é insuficiente.
- Montar seleção versionável de arquivos atualmente não rastreados somente nas futuras frentes aprovadas, preservando trabalho alheio. Seleção não autoriza commit/push agora.
- Preparar e executar futuramente verificações focadas nos novos contratos, depois integração ponta a ponta em ambiente autorizado. Não exigir repetição universal das campanhas visuais aprovadas.

São tarefas que resolvem os itens A; a classificação B não torna opcional o resultado funcional associado.

### 7.3 C — Desejável e adiável

Upload/foto persistente, logos/verificação, dashboard de métricas, contadores de caracteres/preview de oferta, refinamento de nomenclatura/filtros além do aprovado, remoção de mocks mortos, ajustes de gutters/Pagination no Spectra e refresh automático na virada do dia. Nenhum é necessário para reconstruir o fluxo obrigatório; adiar preserva escopo e reduz risco. Sem refresh automático, uma nova leitura deve obter status correto e a interface precisa tratar dados desatualizados conservadoramente. Conteção de funções excluídas e acessibilidade essencial continuam necessárias, não melhorias opcionais.

### 7.4 D — Suspenso ou dependente de decisão específica

- **L-02F:** `L02F64_CONTROLLED_DIAGNOSTIC_SUSPENSION_AND_CMS_RESUMPTION = INDEPENDENT_WORK_IDENTIFIED`. C é direção preferencial suspensa; B é contingência suspensa. G0 não confirmou identidade dos recursos originais de recuperação. Preservados registros, backups, estratégias, aprovações offline e limites. L64 mantém `P4D_OFFLINE_VALIDATION=CLOSED_PASS` no escopo histórico, sem reclassificar como operacional. Não se repetem campanhas ou inventários.
- Retomada exige nova decisão humana sobre identidade/adequação da recuperação e autorizações subsequentes delimitadas. Permanecem pendentes restauração/boot, pacotes/runtime, enforcement, integração e framing HTTP real, conforme L64. Esta revisão não propõe protocolo ou ambiente alternativo.
- Dependência efetiva: qualificação real de M1 e, transitivamente, uso real de M2–M7 pelo caminho operacional hoje bloqueado. Apresentações, contratos SQL/DTO e integração local não dependem da recuperação ambiental. Uma alternativa futura só conta como caminho após aprovação específica e evidência equivalente aos requisitos funcionais aprovados; não é recomendada aqui.
- Preview sintético histórico: divergência de CSP e cobertura incompleta dos chunks continuam abertas para aquele artefato. Não promover esse preview; não retomar investigação de causa ou Vercel Support automaticamente. Se não for reutilizado, a investigação histórica não é pré-requisito universal; o artefato futuro ainda precisa comprovar configuração, headers e ausência de exposição indevida.
- Identificação do roadmap original e escolhas de exclusão/foto/nome são decisões delimitadas; não justificam suspensão de todo o produto.

## 8. Roadmap priorizado

IDs R1–R6 são propostas desta revisão, sem datas/horas ou vínculo numérico inventado. Ordem representa recomendação de entrega; preparação independente pode ocorrer conforme as dependências indicadas. Cada incremento deve fechar seu fluxo local e depois obter evidência operacional, evitando acumular mais apresentações isoladas.

| Incremento / objetivo e entrega concreta | Cobertura / pré-requisitos | Critérios mínimos de conclusão | Revisão humana / ambiente operacional | Esforço relativo / riscos e decisões |
|---|---|---|---|---|
| **R1 — Disponibilidade persistente e ciclo parceiro/ofertas**. Contrato transacional, adapter e conexão do controle aprovado; histórico dos agendamentos cancelados | M5/M6; aprovar estado inicial/backfill e escopo de arquivos; usar CRUD/comandos existentes | Desativar parceiro inativa ativas e retorna agendadas a rascunho atomicamente; preserva demais; reativação não republica; associação/publicação/ativação incompatíveis negadas; histórico e exclusão preservados; incerteza sem replay | Sim, revisão do contrato e fluxo, sem repetir redesign. Ambiente real necessário para concluir qualificação; fonte e integração local independem de L-02F | **Médio**; concorrência, histórico e compatibilidade com published_at/datas exigem cuidado |
| **R2 — Acesso operacional mínimo qualificado**. Login→conta atual→área correta, logout e negação por operação/direta | M1/M2, habilitador de todos; decisão separada sobre caminho de qualificação suspenso; parâmetros e canais por ambiente | Casos admin/aluno ativo e contas ausentes/pendentes/desabilitadas; autoridade não vem de metadata; enforcement REST/RPC/tabelas; revogação e limites aprovados; falhas fechadas; sem bypass privilegiado | Sim, segurança e operação. **Sim**, indispensável para conclusão; nenhuma retomada automática L-02F | **Grande**; maior incerteza ambiental; preservar evidências ALS sem alegar equivalência |
| **R3 — Cadastro completo de aluno e administrador**. UI aprovada→operação durável→convite automático→senha→ativação | M3/M4/M1; R2 para uso real; política de usuários existentes/convite, transporte/principais e evidência Auth | Ambos os papéis, sem cadastro público; pending até senha válida; ativação automática vinculada à versão vigente; convite antigo/reset não revive revogado; duplicação/conflito/timeout/reconciliação; falha não vira sucesso | Sim, política/segurança e aceite do fluxo. **Sim**, Auth/e-mail controlados e DB autorizados; simulação não fecha entrega | **Grande**; efeitos distribuídos e lacuna usuário existente; reutilizar student sem generalização cega |
| **R4 — Gestão completa de usuários no painel**. Lista/detalhe/editor reais e comandos seguros | M2/M3/M4; R2 e contratos comuns R3; decisão exclusão e fonte dos nomes | Própria conta/último admin protegidos sob concorrência; mudança de função confirmada; e-mail imutável; histórico; exclusão elegível conforme decisão; estados desconhecidos/uncertain conservadores; navegação funcional | Sim, comportamento de gestão/retornos, sem reabrir layout aprovado. **Sim**, ACL, transações e sessões | **Grande**; concessão/revogação de privilégio e exclusão; lista pode ser preparada antes do ciclo de convite |
| **R5 — Catálogo autenticado do aluno**. Leitor mínimo e catálogo aprovado integrado a `/student` | M7; R2 e regra de elegibilidade coerente com R1; contrato próprio de projeção | Dois alunos ativos recebem o mesmo conjunto completo de ativas/publicadas; pendentes/desabilitados e admin em contexto aluno negados; sem dados/ações administrativas; datas/status autoritativos; erro remove dados antigos | Sim, aceite do fluxo completo. **Sim**, leitura direta e negativa; adapter pode ser preparado localmente | **Médio**; confidencialidade e drift; não copiar loader administrativo nem criar segmentação |
| **R6 — Qualificação integrada e release**. Evidência dos sete fluxos e artefato revisado, apto à decisão de publicação | M1–M7; R1–R5 funcionalmente fechados, decisões obrigatórias resolvidas e ambiente autorizado | Matriz de aceitação ponta a ponta; RLS/RPC/Storage e concorrência necessários; seleção explícita de SQL/catálogo sem limiter; pacote/configuração e rotas; testes/build/typecheck só sob autorização futura; sem segredos/labs/fixtures no artefato; aceite humano | Sim, aceite final e autorização de deployment separada. **Sim**, destino qualificado; não promover preview antigo | **Médio**; drift, seleção dos não rastreados, manifesto obsoleto e configuração por ambiente |

Justificativa da sequência: R1 elimina uma diferença comprovada entre a apresentação aprovada e o modelo de dados, finalizando um ciclo de negócio já existente. R2 habilita o uso seguro de todos os ciclos. R3/R4 fecham a gestão de pessoas obrigatória, com reaproveitamento das três apresentações unificadas; R5 conecta o catálogo pronto por um canal próprio e pode avançar em paralelo à preparação de contas. R6 consolida resultados comprovados; não substitui fluxos ausentes por uma auditoria extensa.

## 9. Caminho crítico

**Caminho de acesso/contas:** decisão autorizada sobre qualificação funcional → R2 → ciclo de convite/ativação R3 → gestão segura R4 → R6.

**Ramo comercial:** contrato/backfill aprovado → R1 → qualificação real com R2 → R6.

**Ramo estudantil:** leitor/projeção própria + R1/R2 → R5 → R6. Uma conta de aluno ativa para aceitação integrada deve ser obtida pelo ciclo qualificado, não por ativação manual fictícia apresentada como cadastro concluído.

R2 é habilitador transversal e pode dominar a duração, mas não há fundamento para estimar datas. R1, contratos/lista/editor de R4 e projeção/adapter de R5 admitem preparação independente sem serviço real. R3 pode desenvolver partes locais, mas sua conclusão depende de semântica Auth/e-mail e de reconciliação efetivamente comprovadas. Preservar esse limite evita declarar “fluxo completo” a partir de adapters injetados.

Decisões de exclusão de usuários e de usuário Auth existente podem bloquear ramos específicos; não bloqueiam R1. Nenhuma dependência justifica ativar o produto com membership apenas, remover gates, enfraquecer RLS ou reanimar a investigação suspensa.

## 10. Próxima intervenção recomendada

**Uma única frente prioritária: R1 — contrato persistente de disponibilidade de parceiros e efeitos transacionais sobre ofertas, integrado às interfaces aprovadas.** Não implementada nesta revisão.

**Por que agora:** o CRUD real e a apresentação estão prontos para reaproveitamento, mas a disponibilidade hoje só existe na fixture. A lacuna afeta gestão de parceiros, publicação/agendamento e conjunto visível ao aluno. É trabalho delimitado e independente da recuperação L-02F, ao contrário de uma campanha operacional Auth.

**Entrega esperada:** proposta revisável de alteração aditiva de schema/contrato e comando transacional; atualização dos tipos/mappers/adapters necessários e substituição do seam sintético por integração de produto local. O lote deve incluir todas as condições de negócio de R1 e o histórico mínimo dos agendamentos cancelados. Não entregar somente uma coluna ou botão sem seus bloqueios associados.

**Reuso:** `PartnerForm`, `PartnerListPage`, `availability.ts` como referência de interação; `CmsData` e coordinator para resultados; repositories/mappers existentes; quatro comandos/RPCs de ofertas; histórico/FK de associação e DatePicker definitivo sem alterações. A fixture final é especificação de cenários aprovados, não código de persistência a copiar como autoridade.

**Dependências antes de implementar:** aprovação do proprietário para R1, decisão sobre disponibilidade inicial/backfill e aceitação do contrato persistente proposto. A forma de registrar cancelamento precisa preservar histórico sem violar as restrições atuais de ofertas já publicadas. Reavaliar segurança/locks de todos os comandos que possam competir com a desativação. Não exige acesso real ou retomada L-02F para preparar código; exige R2 e autorização ambiental para conclusão operacional.

**Fronteira de implementação futura:** disponibilidade de parceiros e transições associadas, projeções/adapters e integração das telas existentes; sem cadastro/gestão de contas, leitor estudantil, upload, Spectra ou Figma. O contrato deve funcionar também por acesso direto autorizado e recusar bypass de regras; confirmação visual não é enforcement.

**Validação proposta, ainda não executada:** inspeção dirigida do contrato; testes focados novos/afetados de ativo/agendado/inativo/rascunho, reativação, parceiro nunca associado e histórico; corrida publicação/desativação/reativação/associação, rollback e perda de resposta; UI somente das interações afetadas. Qualificação SQL transacional e de ACL/RLS em ambiente autorizado é necessária posteriormente. Não repetir a matriz visual completa de 36/36 por padrão nem usar fixture para declarar concorrência real.

**Autorizações específicas:** implementação e alterações de contratos/SQL só após aprovação desta frente; execução de testes/build/typecheck, SQL em ambiente, credenciais/dados de teste, qualquer serviço externo, retomada L-02F ou alternativa, commit/push e deployment exigem autorização compatível e separada do presente documento. Nenhuma dessas ações é autorizada por esta recomendação. Aguardar orientação do proprietário.

## 11. Limitações da avaliação

- Revisão de decisão, dirigida ao MVP; não foi nova auditoria exaustiva, prova formal ou varredura completa de segurança/imports. Conclusões limitam-se ao código e documentos indicados.
- Não houve testes, builds, typechecks, lint, imports de módulos do produto, execução de SQL, instalação ou inicialização de serviços/VMs. Aprovações offline e humanas são históricas e têm escopo próprio.
- Sem acesso Supabase, Vercel, GitHub ou Figma; sem fetch, credenciais reais, dados pessoais ou reativação de projeto. Sincronismo remoto é apenas consistência com a ref local e baseline informado.
- Schema/permissões/configuração atuais, entrega de e-mail e comportamento do servidor Auth não foram verificados. Há evidência documental de aplicações manuais anteriores, insuficiente para qualificar o runtime atual.
- L-02F, B/C, aprovações offline, bloqueios e condições de retomada preservados. Não se propôs ambiente, instrumento, campanha ou remediação novos.
- Roadmap original não identificado com segurança. M1–M7, A1–A6 e R1–R6 são índices deste relatório; referências históricas técnicas não foram convertidas em IDs do roadmap original.
- Única criação desta revisão: `docs/mvp-readiness-and-prioritized-roadmap.md`. Nenhum roadmap histórico, código, contrato, migration/RPC/RLS, Spectra, pacote, Figma ou proteção de deployment alterado. Sem commit/push.

### Estado final e verificação documental

Revisão final limitada à leitura do documento, consistência de referências e comparação de integridade dos arquivos preexistentes. Resultado esperado e conferido no encerramento: branch/HEAD e índice preservados; rastreados sem alterações; 237 arquivos não rastreados preexistentes preservados, mais este documento (238 no total). Nenhuma remoção ou modificação dos 533 arquivos do inventário inicial. A confirmação final no chat reporta qualquer divergência encontrada; este registro não substitui evidência de validação funcional.


## Encerramento local R1 — revisão para versionamento seletivo

R1 concluída em implementação e validação local: `PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS` e `PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED`. Backfill/qualificação SQL PASS e concorrência 16/16 PASS, sem alteração funcional posterior às evidências. Contenções da RPC preservadas; dois skips históricos não foram convertidos em aprovação operacional. A falha sintática da primeira campanha permanece histórica.

Esta revisão inclui os três documentos de R1 e não incorpora fontes históricas locais de outras frentes. Referências assim identificadas são contexto documental, não dependências executáveis ou arquivos garantidos em um clone do commit. A implementação e os testes selecionados usam somente arquivos do HEAD anterior, novos arquivos deste lote e ferramentas externas explicitamente documentadas. As frentes de contas/Auth não são incorporadas por referência.

Próxima frente planejada: qualificação do acesso operacional (R2), sob autorização própria. Nenhuma implementação dessa frente, release, push ou retomada da L-02F faz parte deste encerramento.


## Cadastro administrativo de usuários — incremento contido em 08/12/2026

`ADMIN_USER_REGISTRATION = IMPLEMENTED_CONTAINED`: comando autorizado, validação reaproveitada, intenção privada persistente sem Auth UUID inventado, função pretendida sem elegibilidade, duplicidade transacional e recusa de Auth preexistente. Migration incremental apenas em fonte, sem grants ou exposição. Ver [contrato e evidências](admin-user-registration-contained.md).

107 testes locais direcionados/regressões PASS, typecheck PASS, lint PASS com dois avisos históricos. Qualificação PostgreSQL e duas specs concorrentes preparadas, **NOT_EXECUTED**. Convite, reenvio, reconciliação e ativação não implementados; RN-01 a RN-08 permanecem obrigatórias conforme matriz do documento. A coexistência operacional com o protocolo legado e a equivalência Auth precisam de qualificação antes de exposição.

Classificações anteriores e bloqueios preservados, incluindo ACCESS_LOCAL_QUALIFICATION = BLOCKED, ambiente integrado e L-02F suspensos. Nenhum serviço, acesso remoto, migration aplicada, commit ou push. Próxima intervenção recomendada: revisão técnica dirigida do cadastro contido, sob orientação do proprietário; não iniciar nova implementação.


## Revisão dirigida do cadastro administrativo — 08/12/2026

`ADMIN_USER_REGISTRATION_REVIEW = READY_FOR_CONTAINED_COMMIT`. Revisão exclusivamente estática/documental, sem bloqueador identificado para versionamento contido. [Resultado e proposta exata](admin-user-registration-contained.md#revisão-técnica-dirigida--08122026): três findings médios (coordenação legada, fronteira Auth e projeção/transição futura) e um baixo (contenção de locks); impedem exposição ou exigem tratamento futuro, sem ampliar a classificação do cadastro. Nenhum teste repetido; 107 PASS históricos e SQL/specs NOT_EXECUTED preservados.

Proposta: oito novos arquivos e somente as duas seções deste incremento neste roadmap; preservar integralmente os hunks R2 anteriores excluídos e docs/cms-local-database-validation.md fora do lote. Mensagem: `feat(accounts): implement contained administrative user registration`. Próxima intervenção única recomendada: commit seletivo sob autorização expressa. Sem staging, commit, push, remediação, ambiente ou acesso remoto; bloqueios operacionais e suspensão L-02F mantidos.


## Orquestração administrativa de convites — incremento contido em 08/12/2026

`ADMIN_INVITATION_ORCHESTRATION = IMPLEMENTED_CONTAINED`. [Arquitetura, RN e evidências](admin-invitation-orchestration-contained.md): tentativas privadas exclusivas com versão, reserva confirmada antes do efeito externo, autorização administrativa revalidada, gateway/política de prova somente sintéticos, falha/parcial/indeterminação, expiração comprovada, reenvio administrativo e reconciliação contidos. Confirmação de processamento não é entrega ou ativação; nenhum cliente Auth/binding operacional.

51 novos testes PASS na rodada final; 107 regressões relacionadas preservadas (rodada conjunta anterior 157/157, antes do cenário adicional). Typecheck/lint PASS, dois avisos históricos. Qualification SQL e duas specs preparadas, NOT_EXECUTED. Transição para conta pending apenas preparada, sem conta/membership concedida.

Priorizar um único protocolo na futura composição e retirar o legado somente após confirmação de consumidores/ACLs e reconciliação das operações antigas; histórico preservado e sem unicidade global alegada. Nome e sobrenome separados e foto opcional persistida requerem intervenção funcional específica antes do binding, sem inventar dados das intenções antigas. Fronteira Auth/proveniência/expiração oficiais, equivalência de email, temporalidade do bearer e qualificação PostgreSQL continuam gates. RN-06/ativação e o fluxo operacional permanecem pendentes.

Classificações anteriores e quatro findings do cadastro preservados; ACCESS_LOCAL_QUALIFICATION = BLOCKED, 21 cenários NOT_EXECUTED, preparação integrada e L-02F suspensas. Sem serviços, migrações aplicadas, privilégios operacionais, acesso remoto, commit ou push. Próxima intervenção única recomendada: revisão técnica dirigida da orquestração contida antes de versionamento, sob orientação do proprietário.


## Revisão dirigida da orquestração de convites — 08/12/2026

`ADMIN_INVITATION_ORCHESTRATION_REVIEW = READY_FOR_CONTAINED_COMMIT`. [Revisão estática/documental e proposta seletiva](admin-invitation-orchestration-contained.md#revisão-técnica-dirigida--08122026): sem finding crítico/alto ou bloqueador da fonte contida sob seus contratos explícitos. Quatro médios (revogação após reserva/bearer, proveniência/terminalidade Auth e validade de links, coexistência legada, transição pending/dados funcionais) e dois baixos (locks amplos e rollback diante de connector que viole a sessão nova) permanecem documentados, sem remediação.

Versão local nova não invalida link Auth anterior; reserva não equivale a autorização permanente nem desfaz efeitos externos. Reenvio/reconciliação só com evidência suficiente; nenhum envio, ativação ou integração operacional qualificados. 51 novos PASS e 107 relacionados PASS são evidências anteriores, sem repetição; SQL e duas specs NOT_EXECUTED. Classificações, pendências e bloqueios anteriores preservados.

Proposta: oito novos arquivos mais somente as duas seções da orquestração neste roadmap; hunks R2 anteriores e docs/cms-local-database-validation.md continuam excluídos. Mensagem: `feat(accounts): implement contained invitation orchestration`. Próxima intervenção única: commit seletivo sob autorização expressa. Sem staging, commit, push, ambiente, consulta externa, remediação ou nova implementação.


## Ativação e admissão — incremento contido em 09/12/2026

`ACCOUNT_ACTIVATION_AND_ADMISSION = IMPLEMENTED_CONTAINED`. [Arquitetura, RN e evidências](account-activation-and-admission-contained.md): vínculo explícito intenção/conta pending, proveniência e conclusão inicial/senha por política exclusivamente sintética, ativação automática em fonte com membership por função, consumo único e recibo atômicos, sem reativar disabled ou aceitar prova de versão antiga. currentAccount/guards/modelo de contas existentes preservados; nenhuma autenticação/admissão paralela, endpoint ou binding.

Migration incremental somente em fonte; exceção estreita de convite para pending canônica vinculada, com histórico de origem preservado. Auth cascade mantém tombstone do vínculo, sem apagar recibos. Nome/sobrenome separados e foto persistida seguem requisitos anteriores ao binding, explicitamente incompletos nos recibos; leitor administrativo/projeção única não implementados.

62 novos testes PASS finais; 212 relacionados PASS na rodada conjunta anterior (273/273 com 61 novos, antes do cenário adicional). Typecheck/lint PASS, dois avisos históricos. Qualification SQL e quatro specs/cinco permutações preparadas, NOT_EXECUTED. RN-06 implementada em fonte com prova qualificada; nenhum convite concluído real, Auth/PostgreSQL dinâmico, ativação/admissão operacionais ou release declarados.

Bloqueador operacional explícito: se Auth não permitir distinguir tentativa vigente e conclusão inicial com senha de reset/login/convite antigo, não habilitar ativação nem enfraquecer a evidência. Preservados todos os findings anteriores, equivalência de email, bearer temporal, legado unilateral e falta de atomicidade distribuída demonstrada. ACCESS_LOCAL_QUALIFICATION = BLOCKED, 21 cenários NOT_EXECUTED, ambiente integrado e L-02F suspensos. Sem serviços, acesso remoto, migration aplicada, grants, commit ou push. Próxima intervenção única recomendada: revisão técnica dirigida deste incremento contido antes de versionamento.


## Revisão dirigida da ativação e admissão — 09/12/2026

`ACCOUNT_ACTIVATION_AND_ADMISSION_REVIEW = READY_FOR_CONTAINED_COMMIT`. [Revisão estática/documental](account-activation-and-admission-contained.md#revisão-técnica-dirigida--09122026): nenhum finding crítico/alto ou bloqueador do versionamento contido sob contratos confiáveis explícitos. Cinco médios (prova operacional Auth, proveniência da autorização do link automático/bearer, hooks/cascatas/FORCE RLS, legado unilateral e dados/projeção) e dois baixos (locks amplos e manutenção da redefinição da função de convites) mantidos como gates/limitações.

Recibo histórico não é autorização atual: replay revalida estado/função/membership/tentativa e não reativa disabled. Exceção de reenvio restrita à pending canônica; origem do vínculo preservada, prova nova exige tentativa vigente. Se Auth não permitir prova suficiente de tentativa/conclusão/senha, decidir mecanismo próprio revisado antes de binding, sem reduzir evidência a sessão/reset/email. 62 novos PASS e 212 relacionados são históricos; SQL e quatro specs/cinco permutações NOT_EXECUTED, sem testes repetidos.

Proposta: dez novos arquivos mais somente as duas seções deste incremento no roadmap; hunks R2 anteriores e docs/cms-local-database-validation.md excluídos. Mensagem: `feat(accounts): implement contained account activation and admission`. Próxima intervenção única recomendada: commit seletivo sob autorização expressa. Sem staging, commit, push, remediação, ambiente ou consulta externa; classificações/bloqueios anteriores e suspensão L-02F preservados.


## Persistência cadastral — incremento contido em 09/12/2026

`USER_PROFILE_PERSISTENCE = IMPLEMENTED_CONTAINED`. [Modelo e evidências](user-profile-persistence-contained.md): perfil privado canônico com nomes separados, origem imutável na intenção, histórico incompleto explícito sem split/backfill especulativo e continuidade por vínculo para conta pending/active. Cadastro usa nova sobrecarga privada; ativação/admissão e apresentação preservadas.

Foto opcional: contrato privado Storage-compatible, bytes apenas no storage sintético dos testes, referência/metadados e reserva/resultado no PostgreSQL em fonte. Validação parcial de PNG/JPEG e 2 MiB; não é decoder/CRC/sanitização completos. Confirmação de armazenamento e COMMIT de associação são distintos; indeterminação/orfandade exige reconciliação, sem retry ou delete automático. Contratos de futura substituição/remoção/resolução preparados, sem bucket, grants, binding ou upload real.

54 novos testes PASS finais; 206 relacionados PASS na rodada conjunta anterior (259/259 com 53 novos, antes do cenário adicional). Typecheck/lint PASS, dois avisos históricos. Duas qualificações SQL e duas specs concorrentes preparadas, NOT_EXECUTED. Ainda pendentes qualificação real de PostgreSQL/Storage/decodificação, edição/projeção administrativa e coordenação dos writers legados.

Registro histórico da decisão inicialmente pendente: convite após falha de foto. A alternativa A foi depois expressamente aprovada na RN-09 abaixo; a composição mantém resultados separados e não dispara convite, mas informa a elegibilidade condicional para prosseguimento. Classificações e findings anteriores preservados; ACCESS_LOCAL_QUALIFICATION = BLOCKED, 21 cenários NOT_EXECUTED, ambiente integrado e L-02F suspensos. Sem serviços, acesso remoto, migrations aplicadas, credenciais, commit ou push. Próxima intervenção única recomendada: revisão técnica dirigida deste incremento contido antes de versionamento.


## RN-09 e revisão dirigida da persistência cadastral — 09/12/2026

RN-09 expressamente aprovada: foto opcional não impede convite elegível após cadastro confirmado, inclusive failed/uncertain/stored-unassociated; preservar aviso, objeto e reconciliação sem retry/delete. Cadastro indeterminado/não confirmado bloqueia; autorização negativa bloqueia. `continuation` explicita elegibilidade, revalidação obrigatória, pendências e feedback, sem gateway/envio/entrega confirmados. RN-01 a RN-08 preservadas.

`USER_PROFILE_PERSISTENCE_REVIEW = READY_FOR_CONTAINED_COMMIT`. [Matriz e revisão dirigida](user-profile-persistence-contained.md#rn-09-e-revisão-técnica-dirigida--09122026): sem finding crítico/alto ou impeditivo para fonte contida; cinco médios (validação integral de imagem, Storage privado/ACK/disponibilidade, durabilidade/reconciliação, writers legados e PostgreSQL/owner/hooks/cascatas) e dois baixos (locks/versão e estados agregados) permanecem gates/limitações. Binding/meta da reserva são duráveis; ACK pré-finish e classificação stored-unassociated podem ser apenas do processo, exigindo inspeção privada após crash.

78 testes direcionados PASS (24 RN-09 +54 afetados), typecheck/lint PASS com dois avisos históricos. Os 206 relacionados anteriores não foram repetidos. Duas qualificações SQL e duas specs NOT_EXECUTED e inalteradas. Sem ambiente, acesso remoto, foto real, bucket/policy/grant ou integração operacional.

Proposta: quinze caminhos (onze novos e quatro modificados), incluindo novo teste RN-09; somente as duas seções do perfil neste roadmap, preservando hunks R2 e demais alterações excluídas. Mensagem: `feat(accounts): implement contained user profile persistence`. Próxima intervenção única: commit seletivo sob autorização expressa. Sem staging/commit/push ou remediação adicional; ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários NOT_EXECUTED, preparação integrada e L-02F suspensas mantidos.


## Leitor administrativo de usuários — incremento contido em 09/12/2026

`ADMIN_USER_LIST_READER = IMPLEMENTED_CONTAINED`. [Arquitetura e evidências](admin-user-list-reader-contained.md): reader privado server-side com currentAccount, revalidação administrativa no snapshot e antes da entrega; projeção única por perfil/vínculo, supressão antes de busca/filtros/contadores/página, sem deduplicar por email. Inconsistências/tombstones/email ausente bloqueiam a resposta inteira, sem converter desconhecido em Inativo.

Busca preserva NFD/acentos/case pt-BR e substrings literais; gate UTF8/ICU pt-BR existente, sem extensão/instalação ou fallback. Contadores dependem da busca e precedem filtro/página. Dez registros, IDs estáveis em ordem C, clamp e reducer existente para reset de busca/filtro. Projeção de foto omite Storage keys/URLs e não presume disponibilidade; RN-09 preservada. Nenhuma UI, ação ou binding alterado.

164 testes relacionados PASS (81 novos +83 regressões), rodada final nova 81/81; typecheck/lint PASS com dois avisos históricos. Qualification SQL e uma spec de snapshot/revogação preparadas, NOT_EXECUTED. Permanecem gates de Unicode/ICU, owner/Auth/RLS, integridade histórica, performance, temporalidade/ALS e Storage. Nenhuma qualificação dinâmica, estabilidade entre requisições, acesso operacional ou release declarados.

Checkpoint do push anterior encerrado após confirmação humana de ausência de deployment; autorizações históricas não reutilizáveis. RN-01 a RN-09 e classificações/findings anteriores preservados; ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários NOT_EXECUTED, preparação integrada e L-02F suspensas. Sem ambiente, acesso remoto, grants, migrations aplicadas, commit ou push. Próxima intervenção única recomendada: revisão técnica dirigida do reader contido antes de versionamento.


## Revisão técnica dirigida do leitor administrativo de usuários — 09/12/2026

`ADMIN_USER_LIST_READER_REVIEW = READY_FOR_CONTAINED_COMMIT`. [Resultados A a I e proposta seletiva](admin-user-list-reader-contained.md#revisão-técnica-dirigida--09122026). Sem finding crítico/alto ou bloqueador de versionamento contido identificado; seis médios preservados como gates/limitações de Unicode/ICU, owner/Auth/RLS, históricos/writers legados, escala, temporalidade/ALS e Storage. Dois baixos registrados: mapper da apresentação requer preservação futura de metadados para evitar dupla paginação; qualificações preparadas têm assertions nullable e alcance concorrente limitado a um interleaving RR. Não houve remediação.

Último currentAccount revalida sessão e autorização persistente por callback, separadamente do snapshot da página; não garante revogação instantânea. Sobrenome ausente/foto opcional e convites pendentes/falhos não bloqueiam por si; tombstones e falta de perfil por writer legado causam recusa global, sem omissão ou status inventado. Ordem C por ID é decisão técnica nova, com contas antes de intenções; aceite da composição UX e tratamento de históricos não representáveis permanecem pendentes antes de operação.

Evidências anteriores reutilizadas: 164 PASS (81 novos +83 relacionados), zero falhas/skips, typecheck/lint PASS com dois avisos históricos; sem reexecução. SQL e uma spec NOT_EXECUTED. Proposta: oito caminhos, incluindo sete novos e somente as seções deste leitor no roadmap, preservando R2 e demais alterações excluídas. Mensagem: `feat(accounts): implement contained administrative user list reader`. Próxima intervenção única: commit local seletivo mediante autorização expressa. Sem staging/commit/push, acesso remoto, serviços ou alteração funcional. RN-01 a RN-09 e findings anteriores preservados; ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários NOT_EXECUTED, ambiente integrado e L-02F suspensos; F07 não iniciado.


## Edição administrativa de usuários — incremento parcial em 09/12/2026

`ADMIN_USER_EDIT = PARTIAL`. [Arquitetura, matriz de estados e limites](admin-user-edit-contained.md): leitura individual por ID canônico, edição de nome/sobrenome e composição com função na mesma transação, reutilizando manage_account_contained. Conta ativa/desativada admite perfil/foto sem ativação; função efetiva muda somente em conta ativa sob proteção existente. Próprio nome/foto permitidos; própria função protegida. Email/identidade imutáveis. Originais dos nomes e histórico preservados; versão invalidada por mudanças de perfil, conta e membership, sem presumir cobertura automática da versão anterior.

Substituição fotográfica separada preserva o ponteiro anterior até associação confirmada, com reserva privada e gateway exclusivamente sintético; stored-unassociated/indeterminação não afirmam rollback ou preservação sem evidência. Remoção é desassociação persistente, sem exclusão física. Migration incremental preserva hooks/ACL/RLS e torna o histórico terminal compatível com remoção na projeção, sem mudar ordem/busca/paginação ou editar migrations históricas. Nenhum binding, endpoint, Storage real, grant ou serviço criado.

Bloqueadas até decisão específica: mutações de intenções/contas pendentes e salvamento conjunto de foto com nome/função. RN-09 não foi estendida à edição; sucesso parcial não foi aprovado implicitamente. Alternativas e consequências constam do documento. Não promover a IMPLEMENTED_CONTAINED enquanto faltar contrato obrigatório.

68 testes novos PASS; rodada afetada 269 PASS (68 novos +201 relacionados), zero falhas/skips; typecheck geral/novo teste e lint PASS com dois avisos históricos, whitespace conferido. Qualificação SQL e duas specs (três interleavings) PREPARED/NOT_EXECUTED. Mocks não demonstram garantias PostgreSQL, atomicidade distribuída, Storage ou concorrência reais. Gates de owner/Auth/RLS/ACL, triggers/writers, ICU, escala, temporalidade/ALS e reconciliação preservados; qualificações históricas não modificadas.

ADMIN_USER_LIST_READER_COMMIT SUCCESS e todos os findings anteriores preservados. RN-01 a RN-09 intactas; ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários integrados NOT_EXECUTED, preparação integrada e L-02F suspensas, F07 não iniciado. Sem consulta remota, ambiente, staging, commit ou push. Próxima intervenção única recomendada: revisão técnica dirigida do incremento PARTIAL, incluindo decisões de produto necessárias antes de completar as composições bloqueadas.


## RN-10 e RN-11 — complementação efetivamente executada em 09/12/2026

`ADMIN_USER_EDIT = IMPLEMENTED_CONTAINED`. RN-10 e RN-11 expressamente aprovadas pelo proprietário e implementadas nesta retomada. A seção PARTIAL anterior e suas decisões pendentes são histórico superado, não classificação vigente. [Contratos atuais e evidências novas](admin-user-edit-contained.md): intenção não vinculada e conta pending admitem nomes/foto no perfil canônico, sem mudar email/identidade/papel pretendido/estado/convite ou admissão. Função pretendida continua protegida. Trigger incremental projeta o nome corrente na vinculação, mantendo as precondições de segurança de convite/ativação.

Save único recebe patch e foto opcional (omitida preserva; File substitui; null desassocia). Validação completa antes de escrita; nomes/função na transação PostgreSQL existente; foto somente após confirmação ou dispensa legítima da etapa cadastral. Revalidação do mesmo subject/autoridade e alvo/perfil/versão/status/papel/email, com descriptor/recibo de continuação vinculado à solicitação original. Nenhuma adoção de versão concorrente ou atualização cadastral artificial em photo-only. Resultados distinguem sucesso integral, no-change, falhas, parcial, parcial com indeterminação e reconciliação. Sem atomicidade distribuída, retry, delete de compensação ou extensão de RN-09.

Evidência nova: suíte da edição com 104 PASS (36 casos adicionais líquidos; expectativas de dois bloqueios obsoletos substituídas). Rodada final afetada 356 PASS (104 edição +252 relacionados), zero falhas/skips; typecheck geral/novo teste e lint PASS com dois avisos históricos; whitespace PASS. Os 68/269 anteriores permanecem históricos, sem soma de reexecuções. Qualificação SQL complementada e duas specs com seis interleavings PREPARED/NOT_EXECUTED, incluindo vínculo/ativação e foto versus vínculo. Não se executou PostgreSQL.

Nove caminhos modificados na retomada: os oito arquivos da edição já não rastreados e este roadmap; nenhum contrato compartilhado ou migration consolidada editado. Findings históricos e gates de SQL/owner/Auth/RLS/ACL/triggers, Storage/recuperação, writers, temporalidade/ALS, ICU e escala preservados. RN-01 a RN-11, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários NOT_EXECUTED, preparação integrada e L-02F suspensas. Sem ambiente, remoto, grants, endpoints, staging, commit ou push. Próxima intervenção única: revisão técnica dirigida desta complementação, antes de nova remediação ou versionamento.


## Remediação delimitada da edição administrativa — 09/12/2026

Histórico preservado: a revisão da edição completa concluiu `ADMIN_USER_EDIT_REVIEW = REMEDIATION_REQUIRED` por F01 MEDIUM (perda da indeterminação do armazenamento no finish recusado), F02 LOW (timeout após no-change com reconciliação artificial) e F03 LOW (assertions sem garantia de existência). RN-10 e RN-11 permanecem aprovadas.

Remediação efetivamente realizada: evidências separadas de reserva/armazenamento/finalização/recusa e pendência, também nos aliases; resultado parcial indeterminado preservado e sem dados protegidos após revogação. No-change confirmado sem escrita fotográfica retorna unavailable sem indeterminação artificial; efeitos possíveis continuam conservadores. INTO STRICT/EXISTS e validações de estado distinguem linha ausente de ponteiro legitimamente NULL nas qualificações da edição, preservando fixtures e seis interleavings.

`ADMIN_USER_EDIT_REMEDIATION = PASS`; F01/F02 REMEDIATED e F03 REMEDIATED estaticamente, dinâmica NOT_EXECUTED. `ADMIN_USER_EDIT_REVIEW = READY_FOR_CONTAINED_COMMIT`; `ADMIN_USER_EDIT = IMPLEMENTED_CONTAINED` preservada. [Evidências, limites e proposta seletiva](admin-user-edit-contained.md#remediação-delimitada-f01f02f03--09122026). 25 testes novos: antes da correção, 24 falharam e um contraste passou; após, 129 testes da edição PASS. Rodada afetada 183 PASS (129 edição +54 perfil), zero falhas/skips; typecheck geral/estrito e lint exit 0, somente dois avisos históricos; whitespace PASS. Os 104/356 anteriores são históricos; não repetida campanha de 356. Sem alteração de migration, adapter, UI ou contrato compartilhado.

Proposta documental: oito arquivos novos da edição e somente as três seções autorizadas (implementação inicial, RN-10/RN-11 e esta remediação) do roadmap, excluindo R2 e demais hunks/documentos anteriores. Mensagem: `feat(accounts): implement contained administrative user editing`. Próxima intervenção única: commit seletivo mediante revisão e autorização expressa. Sem staging/commit/push. Uma qualificação SQL e duas specs com seis interleavings NOT_EXECUTED; findings/gates operacionais históricos preservados. RN-01 a RN-11, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários integrados NOT_EXECUTED, preparação ambiental e L-02F suspensas; F07 não iniciado. Nenhum remoto, serviço ou Storage real acessado.



## Ciclo de vida administrativo RN-12 a RN-15 — incremento contido em 09/12/2026

`ADMIN_USER_LIFECYCLE = PARTIAL`. As quatro regras foram aprovadas expressamente; [implementação, limites e evidências](admin-user-lifecycle-contained.md). RN-12/RN-15 implementadas em fonte por ledger terminal privado imutável (deleted/cancelled), CAS, autorização persistente e recibos; estados/constraints e identidades históricas preservados. Guardas impedem writes/reabertura pelos coordenadores anteriores; editor recusa terminal e diretório o exclui explicitamente antes de contagens. Cancelamento distingue terminalidade CMS de envio/link/objeto externo pendente, sem afirmar invalidação Auth ou cancelamento de envio em curso. Sem UI ou exclusão física/anonimização.

RN-13 permanece bloqueada: email_key UNIQUE global e intenção imutável/identidade Auth não permitem novo ciclo por simples reserva; avaliação privada/sintética nunca libera email, UUID ou privilégios. RN-14 tem preparação persistente, mas nenhuma mudança para active/membership: currentAccount não qualifica nova autenticação distinta de sessão/refresh anterior; admission-blocked explícito, sem fallback. Aprovações de produto não foram reabertas, constraints não foram enfraquecidas e não se iniciou investigação Auth/ambiental.

57 testes novos PASS; rodada afetada 365 PASS (57 novos +308 relacionados), zero falhas/skips. Typecheck geral/estrito e lint exit 0, dois avisos históricos; whitespace PASS. Uma qualificação SQL e uma spec (cancelamento versus edição) PREPARED/NOT_EXECUTED; sem prova dinâmica de atomicidade/triggers/ACL ou concorrência. Gates de Auth/ALS, ciclos/identidade, writers, owner/RLS/ACL, retenção e reconciliação permanecem.

HEAD eed29ba76ddf6d94cc5b8ecb4258783c566696a6 e classificações anteriores preservados. Confirmação humana de último deployment Vercel 16/11/2026 recebida; sem consulta remota. RN-01 a RN-15, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados NOT_EXECUTED, preparação ambiental e L-02F suspensas. Sem staging/commit/push, serviços ou integração operacional. Próxima intervenção única recomendada: revisão técnica dirigida deste incremento PARTIAL e de suas guardas/consumidores, preservando os bloqueios RN-13/RN-14.


## Revisão técnica de ADMIN_USER_LIFECYCLE — 10/12/2026

`ADMIN_USER_LIFECYCLE_REVIEW = READY_FOR_CONTAINED_COMMIT`; `ADMIN_USER_LIFECYCLE = PARTIAL` preservada. [Resultados A–J, matriz de escritores e evidências](admin-user-lifecycle-contained.md#revisão-técnica-dirigida--10122026). Sem defeito material impeditivo ou finding CRITICAL/HIGH identificado no recorte estático. RN-12/RN-15 coerentes em fonte; RN-13 mantém reutilização bloqueada por unicidade/identidade/proveniência/concorrência não qualificadas, RN-14 mantém status/membership/admissão inalterados por falta de prova de autenticação nova versus refresh. Aprovações RN-01 a RN-15 vigentes, sem alternativa implementada ou investigação Auth.

Três LOW não impeditivos: L01 classificação de email não reconcilia fontes sobrepostas (sempre reuse=blocked); L02 adapters antigos podem mapear 22024 terminal para uncertain, conservadoramente; L03 correção de cobertura documental: a qualificação SQL não prepara foto/finish, embora a descrição anterior mencionasse foto. Spec prepara somente cancel/edit; riscos foto/terminal, vínculo/ativação e reserva/reenvio precisam de qualificação proporcional antes de exposição, sem ampliação nesta revisão. Proteção persistente depende dos triggers/FKs e protocolos examinados; cobertura global de writers e execução dinâmica não foram afirmadas.

57 testes novos e 365 resultados PASS permanecem evidências históricas reportadas, sem reexecução. Snapshots/logs temporários anteriores indisponíveis nesta sessão; novo snapshot pré-alterações registrado para a integridade desta revisão. Qualificação SQL/spec e 21 integrados NOT_EXECUTED. Alterações exclusivamente nas seções de revisão dos dois documentos; fontes, migrations, testes, hunks R2/exclusões, 244 anteriores e proteção de deployment preservados. ACCESS_LOCAL_QUALIFICATION BLOCKED, ambiente integrado e L-02F suspensos. Sem remoto, serviço, SQL, testes, staging, commit ou push. Próxima intervenção única: commit seletivo da fonte PARTIAL mediante revisão e autorização expressa; nenhuma liberação operacional.


## Viabilidade consolidada dos contratos Auth e identidade — 10/12/2026

`AUTH_CONTRACT_FEASIBILITY = ARCHITECTURE_RECOMMENDED`. [Matriz dos seis eixos, fontes, decisões e plano](auth-contract-feasibility-and-architecture.md). Análise documental dirigida: SDK supabase-js/auth-js 2.117.2, CLI 2.120.0, pg 8.23.0; Auth local histórico v2.197.0 apenas documental, versão/configuração dos projetos não consultadas. APIs oficiais viabilizam autenticação e operações básicas; proveniência por tentativa, senha inicial comprovada, autoridade assíncrona e admissão exigem composição CMS. Idempotência externa, entrega e invalidação de links anteriores não estão estabelecidas; JWT pode sobreviver ao signout até exp.

Recomendação: único autenticador Supabase, ciclo CMS independente do sujeito Auth, posse única de email vigente e histórico imutável; ledger de convite/desafio e reconciliação explícita; password grant observado pelo backend, época e admissão exata por sessão, com revalidação comum a todos os canais. RN-13 exige mudança estrutural de unicidade/FKs; RN-14 exige prova de grant novo e barreira persistente, sem ativar antecipadamente. Alternativas limitadas a distribuição nativa com correlação qualificada ou prova de login direto ainda não estabelecida. Aprovação arquitetural pendente, sem execução.

Plano ordenado: (1) ciclo/posse vigente e L01, coordenando reserva legada; (2) proveniência/tentativas e L02 antes do binding, sem apagar efeitos externos/indeterminação; (3) grant/ativação/reativação/admissão comum; (4) fechamento de canais e qualificação modular, incluindo L03 foto/terminal, cancelamento/ativação, reserva/reenvio e concorrência de época/email. Próxima intervenção única: aprovação da arquitetura e autorização delimitada do incremento 1.

`ADMIN_USER_LIFECYCLE = PARTIAL`, `RN-13 = BLOCKED`, `RN-14 = ADMISSION_BLOCKED`, `ADMIN_USER_LIFECYCLE_COMMIT = SUCCESS` preservados. RN-01 a RN-15 e findings históricos mantidos; `ACCESS_LOCAL_QUALIFICATION = BLOCKED`; 21 integrados e qualificações SQL/concorrentes NOT_EXECUTED; ambiente integrado e L-02F suspensos, F07 não iniciado. Sem código, migrations, testes, serviços, projetos remotos, staging, commit, push ou liberação operacional. Hunks R2 e exclusões anteriores preservados; documento novo acrescenta um arquivo aos 244 não rastreados preexistentes.


## Incremento 01 — ciclo cadastral e posse vigente de email — 10/12/2026

`REGISTRATION_CYCLE_AND_EMAIL_OWNERSHIP = IMPLEMENTED_CONTAINED`. DA-01 a DA-04 expressamente aprovadas; somente o primeiro incremento autorizado e executado em fonte. [Modelo, consumidores, limitações e evidências](registration-cycle-and-email-ownership-contained.md). Ciclo canônico = profile_id existente, identidade independente de Auth; view privada e registro de posse com unicidade transversal para ciclos não terminais. Terminal libera posse cadastral com CAS na mesma transação e conserva histórico. Migration aditiva substitui somente UNIQUE histórico de email da intenção após backfill validado; PK/FK Auth, uniques de vínculo e demais constraints preservados. Reutilização do mesmo sujeito em outro ciclo ainda recusada; depende da reconciliação controlada e evolução explícita dos vínculos, sem liberação operacional.

L01 remediado em fonte: reconciliação de todas as fontes e snapshot validado na fronteira; intenção terminal não oculta conta vigente distinta. CurrentAccount, catálogo, diretório/editor e coordenadores recebem guardas; writers antigos sem ciclo não podem confirmar COMMIT. Tabela legada opcional com histórico impede migration sem reconciliação; se vazia, novas operações são recusadas. Não se afirma coordenação de todo writer externo ou de instalação DDL posterior.

46 testes novos e 561 relacionados = 607 PASS, zero falhas/skips; typecheck geral/estrito e lint exit 0, dois avisos históricos; whitespace aprovado. SQL de qualificação, harness de backfill e quatro specs de uma permutação cada PREPARED/NOT_EXECUTED. Sem prova dinâmica de PostgreSQL, RLS/ACL, triggers/cascatas ou concorrência. Sem execução de migration/backfill, serviços, remoto, staging, commit, push ou binding.

RN-01 a RN-15 mantidas; `RN-13 = BLOCKED`, `RN-14 = ADMISSION_BLOCKED`, `ADMIN_USER_LIFECYCLE = PARTIAL`, `ADMIN_USER_LIFECYCLE_COMMIT = SUCCESS`; L02 antes de binding e L03 fotográfico pendentes; ACCESS_LOCAL_QUALIFICATION=BLOCKED, 21 integrados NOT_EXECUTED, ambiente integrado/L-02F suspensos e F07 não iniciado. Hunks R2, exclusões, 244 não rastreados originais e migrations históricas preservados. Próxima intervenção única: revisão técnica dirigida deste incremento contido. Aguardar revisão e autorização; não iniciar Incremento 02.


## Revisão técnica do Incremento 01 — 10/12/2026

`REGISTRATION_CYCLE_AND_EMAIL_OWNERSHIP_REVIEW = READY_FOR_CONTAINED_COMMIT`; implementação `IMPLEMENTED_CONTAINED` mantida no recorte estrutural. `INCREMENT_02_STRUCTURAL_READINESS = CONDITIONAL`. [Revisão A–J, finding, compatibilidade e inventário exato](registration-cycle-and-email-ownership-contained.md#revisão-técnica-dirigida--10122026). Sem defeito material impeditivo CRITICAL/HIGH/MEDIUM identificado no recorte estático; sem qualificação PostgreSQL. profile_id é identidade canônica proporcional, estável no link e independente de Auth; claim transversal/CAS/terminalidade e substituição de unicidade histórica coerentes em fonte. L01=REMEDIATED_IN_SOURCE, qualificação dinâmica NOT_EXECUTED.

Separar ciclo e posse não conclui RN-13: PK/FK accounts.user_id, uniques de perfis/links e guardas terminais ainda impedem usar o mesmo sujeito em outro ciclo. Evolução persistente do mapeamento conta/sujeito/ciclo é necessária antes dessa vinculação, além da prova Auth; não é inviabilidade demonstrada da decisão arquitetural nem exigência de executar os demais incrementos agora. Writers incompatíveis e principals não qualificados continuam bloqueados; nenhuma cobertura global de manutenção/DDL/legado afirmada.

I01-Q01 LOW: backfill.sql usa conta independente e intenções, com links vazios, sem cenários negativos de rollback da migration. Preparação precisa ser complementada antes de qualificar/aplicar/integrar, sem impedir commit contido ou desenvolvimento contido do próximo incremento. Nenhuma remediação executada. 607 PASS e checks são evidências históricas relidas, sem reexecução; dois SQL/quatro specs e 21 integrados continuam NOT_EXECUTED.

Inventário candidato: núcleo de 16 caminhos (dez novos do incremento, cinco fontes/testes modificados, roadmap somente nas seções de implementação/revisão do Incremento 01); documento arquitetural é 17º candidato separado, novo desde análise anterior. Seu caminho inteiro incluiria também aquela análise e depende de autorização expressa do futuro lote. Preservar/excluir R2, demais hunks anteriores, cms-local-database-validation.md e 244 originais. Alterações desta revisão somente em apêndices documentais autorizados, com fontes/migrations/testes/qualificações intactos, branch/HEAD/índice e proteções preservados.

RN-01..15 e DA-01..04 mantidas; RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE PARTIAL, L02/L03 e findings históricos preservados; ACCESS_LOCAL_QUALIFICATION BLOCKED, ambiente integrado/L-02F suspensos e F07 não iniciado. Sem remoto, testes, SQL, serviços, staging, commit ou push. Próxima intervenção única: commit local seletivo deste incremento mediante autorização expressa do escopo; não iniciar o Incremento 02.


## Incremento 02 — proveniência Auth e tentativas de convite — 10/12/2026

`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS = IMPLEMENTED_CONTAINED`. [Modelo, contratos, consumidores, inventário e evidências](auth-identity-provenance-and-invitation-attempts-contained.md). DA-01..04/RN-01..15 preservadas, sem iniciar 03/04. Proprietário confirmou pós-push nenhum deployment novo, último em 16/11/2026 e proteções intactas; nenhuma consulta Vercel/remota nesta intervenção.

Tratada em fonte a condição estrutural de I-02: cycle_accounts por profile_id e cycle_auth_links preservam linhas/PKs/FKs/uniques históricas e permitem vários vínculos históricos do mesmo sujeito, somente um vigente. Nova conta é pending, sem herança de memberships, função, perfil, foto, convites, recibos ou sessões. Reconciliação C/D exige comando privado explícito com prova sintética e revalidação; email/SDK/ausência de resposta não constituem identidade ou ausência qualificada. RN-13 continua operacionalmente BLOCKED.

Desafio CMS de 256 bits, hash contextual, handoff único, TTL limitado por parâmetros de contrato e verificação com relógio controlável; nenhum bruto persistido/logado/projetado. Tentativa/efeito/desafio/cadastro têm estados distintos; supersessão não revoga link externo. Verificação não consome/ativa; consumo/recibo positivo exigem futura transação I-03. RN-14 ADMISSION_BLOCKED; sem grant observado, época de admissão ou segundo autenticador.

L02=REMEDIATED_IN_SOURCE, DB pendente: recusa 22024 classificada por etapa com ROLLBACK reconhecido, sem apagar efeito externo anterior, associação incerta ou armazenamento confirmado. Sem retry/compensação. CurrentAccount resolve apenas vínculo vigente; canais antigos incompatíveis são bloqueados e a progressão antiga de convite/ativação fica desabilitada na nova migration, sem fallback permissivo. Prontidão estrutural I-03 CONDITIONAL, com consumidores/autoridade/qualificação ainda necessários antes de exposição.

697 PASS =90 novos +607 relacionados, zero falhas/skips; typecheck geral/estrito, lint final e whitespace aprovados, somente dois avisos históricos. Houve falha intermediária de fixture anti-replay e um aviso novo de expressão sem efeito, ambos corrigidos antes do fechamento, sem somar resultados intermediários. Dois SQL e seis specs PREPARED/NOT_EXECUTED; spec de consumo é somente negativa do gate I-03, sem prova positiva de consumo/ativação. I01-Q01 permanece para qualificação do Incremento 04, L03 e findings independentes preservados; nenhum backfill anterior aprovado.

ADMIN_USER_LIFECYCLE PARTIAL, L01 remediado em fonte/DB pendente, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados NOT_EXECUTED, ambiente integrado/L-02F suspensos e F07 não iniciado. Original 244, hunks R2/exclusões, migrations históricas e proteção de deployment preservados. Sem remoto, Auth/Storage real, serviços, SQL, grants operacionais, endpoints, staging, commit ou push. Próxima intervenção única: revisão técnica dirigida do Incremento 02. Aguardar revisão e autorização expressa.


## Revisão técnica do Incremento 02 — 10/12/2026

`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS_REVIEW = REMEDIATION_REQUIRED`.
`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS = PARTIAL` após revisão estática.
`INCREMENT_03_STRUCTURAL_READINESS = CONDITIONAL`.

[Revisão A–M, findings, compatibilidade e inventário seletivo](auth-identity-provenance-and-invitation-attempts-contained.md#revisão-técnica-dirigida-do-incremento-02--10122026). Dois findings MEDIUM no escopo próprio impedem commit contido; nenhum CRITICAL/HIGH confirmado no recorte. I02-M1: o gate de expiração/revogação do desafio também recusa record/resolve de efeitos externos; tentativa processing/uncertain/partial permanece sem resolução pelo coordenador mesmo com evidência nova qualificada, bloqueando nova reserva. Separar reconciliação auditável de elegibilidade do desafio, sem renovar/reativar nem permitir resend antes de resolver. I02-M2: resolve de partial/NULL com observação blocked/NULL e 22024 devolve efeito indeterminate, degradando o conhecimento anterior; L02 passa a PARTIAL, embora adapters/foto mantenham as correções em fonte examinadas. Nenhuma remediação executada.

Modelo aditivo por cycle_id mantém PK/FK/uniques e conta terminal anteriores e permite vínculo atual separado, sem UUID fictício, associação por email ou herança. Não foi demonstrada inviabilidade da arquitetura. Nova ativação continua barrada por guardas de estado/membership; futura composição precisa adaptar ponte com membership/generation/ALS, leitores/gestão e contrato CurrentAccount/ciclo/sessão/época, coordenando ativação/consumo/recibo. Essas implementações previstas no I-03 são distintas dos dois defeitos atuais e não foram exigidas antecipadamente. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED e ADMIN_USER_LIFECYCLE PARTIAL mantidas.

697 PASS e checks aprovados permanecem evidências históricas, sem reexecução. Dois SQL/seis specs NOT_EXECUTED, backfill negativo e interleavings completos pendentes; consumo preparado é somente negativo, não prova ativação atômica. I01-Q01 continua na qualificação I-04, L03 e demais findings/gates preservados. Sem Auth/Storage real, SQL, testes, lint/typecheck, serviços ou remotos.

Somente seções de revisão deste roadmap e do documento I-02 alteradas; inventário candidato permanece 28 caminhos (14 novos/14 modificados). Seleção documental futura somente hunks I-02/esta revisão; R2, exclusões, cms-local-database-validation.md, 244 originais e migrations históricas preservados. HEAD 89a0f266955dd8c49b499e2034b2b6b5c5ed8079, branch staging/current-account, índice vazio, 258 não rastreados e proteções versionadas intactos. Sem staging/commit/push ou autorização operacional/release. ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados NOT_EXECUTED, ambiente/L-02F suspensos, F07 não iniciado.

Próxima intervenção única recomendada: remediação delimitada de I02-M1/I02-M2 com regressões dirigidas e nova revisão, somente após autorização expressa. Não iniciar I-03/I-04 ou outra frente.


## Remediação e reavaliação de I02-M1/I02-M2 — 10/12/2026

`AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS_REMEDIATION = PASS`; `I02-M1 = REMEDIATED_IN_SOURCE`; `I02-M2 = REMEDIATED_IN_SOURCE`; `L02 = REMEDIATED_IN_SOURCE`, com qualificação dinâmica pendente. Incremento volta a `IMPLEMENTED_CONTAINED` e revisão a `READY_FOR_CONTAINED_COMMIT`; histórico PARTIAL/REMEDIATION_REQUIRED acima preservado. `INCREMENT_03_STRUCTURAL_READINESS = CONDITIONAL`.

[Remediação, reprodução, comandos, reavaliação e inventário atualizado](auth-identity-provenance-and-invitation-attempts-contained.md#remediação-e-reavaliação-dirigida-de-i02-m1i02-m2--10122026). M1 separa registro/reconciliação auditável da tentativa vigente de elegibilidade do desafio. Expired/revoked não são restaurados, digest/prazo não são estendidos; bind/verify/consumo permanecem bloqueados, inclusive pela guarda direta de vínculo reforçada. Evidência nova ainda exige autoridade, CAS/tupla/proveniência e validade próprias. Resultado reconciled não significa convite preparado ou nova reserva; partial/indeterminate continuam bloqueando substituição. Terminal/substituída continuam recusadas, sem escrita genérica em histórico ou alteração da tentativa atual. RN-05 preservada, sem retry/resend automático ou alegação de revogação de links externos.

M2 compõe snapshot anterior e observação qualificada: partial-effect não vira confirmação integral ou indeterminação genérica; contradição com no-effect conserva o fato conhecido, sinaliza evidenceConflict e bloqueia progressão. ACK incerto não apaga efeito nem correlação. Adapters 22024 e caminho fotográfico preservados e cobertos por regressões.

Reprodução inicial teve três contrastes M1 estáticos/sintéticos e três falhas M2 invalidadas por fixture com chaves extras. Fixture corrigida; contraste controlado da expressão anterior M2 reproduziu três falhas esperadas, com fonte corrigida restaurada antes da validação final. Sem reprodução dinâmica do gate PostgreSQL. Rodada final: **234 PASS =39 novos +195 relacionados, zero FAIL/SKIP**, sem repetir os 697 históricos. Typechecks geral/estrito, lint e whitespace exit 0; somente dois avisos históricos. qualification.sql e revocation-verification.spec estendidos preservando cenários anteriores; dois SQL/seis specs continuam NOT_EXECUTED, consumo somente negativo. I01-Q01 e L03 não remediados.

Reavaliação dirigida não identificou defeito material impeditivo no recorte afetado ou mudança das DA/modelo/PK/FK/ACL/RLS. I-03 ainda depende de guardas de ativação, membership/generation/ALS, consumidores e admissão por ciclo/SID/época com grant observado; não iniciado. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE PARTIAL preservados.

Nove caminhos alterados nesta intervenção; inventário candidato continua 28 (14 novos/14 modificados). No roadmap, futuros hunks exclusivamente implementação/revisão/remediação I-02, excluindo R2/anteriores independentes. 244 originais com hashes intactos, total 258 não rastreados, exclusões/cms-local-database-validation.md, migrations históricas e deployment versionado preservados. HEAD 89a0f266955dd8c49b499e2034b2b6b5c5ed8079, árvore e branch staging/current-account inalterados, índice vazio. Sem remoto, SQL, serviços, Auth/Storage real, instalação, grant/binding, staging/commit/push ou autorização operacional/release. ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados NOT_EXECUTED, ambiente/L-02F suspensos e F07 não iniciado.

Próxima intervenção única recomendada: commit local seletivo dos 28 caminhos/hunks, somente após revisão do proprietário e autorização expressa. Não iniciar outra frente.


## Incremento 03 — ativação, admissão e reativação contidas — 11/12/2026

`ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION = IMPLEMENTED_CONTAINED`. [Implementação, inventário e evidências](account-activation-admission-and-reactivation-contained.md). Slot/vínculo por ciclo preservam conta/perfil terminal; membership retido, generation e época independentes da versão cadastral. Ativação automática compõe consumo único e recibo local; conclusão inicial sem grant não admite sessão. Reativação administrativa abre B e aguarda nova autenticação, sem novo convite ou restauração de S1/refresh. DA-04 somente contrato sintético, sem Auth real.

CurrentAccount e catálogo exigem admissão por SID/ciclo/generation/época; comandos privados de gestão revalidam administrador admitido. Leitores/writers antigos incompatíveis não recebem fallback ou binding; fechamento global depende de I-04. Migration aditiva não aplicada e backfill sem sessões/evidências fabricadas. 699 PASS (77 novos), zero falhas/skips; typecheck geral/estrito, lint e whitespace exit 0; dois avisos históricos. Dois SQL e seis specs preparados/NOT_EXECUTED, sem parser/execução PostgreSQL.

RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; ADMIN_USER_LIFECYCLE PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 integrados NOT_EXECUTED. L01/L02/I02-M1/M2 em fonte/DB pendente; L03, I01-Q01, TTL e demais findings preservados. Ambiente integrado/L-02F suspensos, F07/I-04 não iniciados. Sem remoto, serviço, grant/binding, staging/commit/push ou release. 244 originais presentes, mais 16 novos; comparação de hashes desde o início não repetível por indisponibilidade do snapshot temporário, preservação desde retomada conferida. R2/exclusões e proteções preservados desde retomada; migrations históricas/vercel sem diff no HEAD. Próxima intervenção única: revisão técnica dirigida I-03, mediante autorização expressa.


## Revisão técnica dirigida do Incremento 03 — 11/12/2026

`ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION_REVIEW = REMEDIATION_REQUIRED`; incremento reavaliado como `PARTIAL`; `INCREMENT_04_STRUCTURAL_READINESS = BLOCKED` até correção/revisão de I03-M1. Arquitetura DA-01..04 preservada, sem inviabilidade demonstrada. [Doze eixos, findings, consumidores, evidências e integridade](account-activation-admission-and-reactivation-contained.md#revisão-técnica-dirigida-do-incremento-03--11122026).

I03-M1 MEDIUM: autorização de conclusão verifica autoridade/prazo e versão em EXISTS independentes; aprovação antiga ainda válida e aprovação da versão atual com emissor revogado podem satisfazer partes distintas do gate, sem uma autorização integralmente elegível. Defeito em fonte impede recomendação de commit contido. I03-L1 LOW: novo 22024 terminal sem detail vira conflict no adapter. I03-L2 LOW: rollback preparado usa P0002 compartilhado com NO_DATA_FOUND, sem confirmar a origem da injeção. Nenhum CRITICAL/HIGH confirmado no recorte. Nenhuma remediação executada.

Vínculo/slot por ciclo, retenção de histórico/membership, distinção de generation/época/versão, composição local de consumo/recibo e A/S1→disable→B/S2 estão representados em fonte, com ressalva da autorização inicial. DA-04 somente contrato sintético; sem gateway Auth ou atomicidade distribuída. CurrentAccount/catálogo e comandos novos adaptados; fontes UID-only incompatíveis recusam, outros contratos privados permanecem contidos sem grants/bindings. Fechamento global/REST/RPC/Storage pertence ao I-04, não iniciado.

699 PASS históricos =77 novos (66+6+5) +622 relacionados, zero FAIL/SKIP; comandos/checks exit 0 e dois avisos históricos relidos, sem reexecução. Dois SQL/seis specs NOT_EXECUTED; preparação positiva I-03 difere do gate negativo I-02, mas não prova atomicidade real. Lacunas de interleavings/assertions/provedor preservadas.

30 candidatos mantidos (16 novos/14 modificados), sem aprovação de commit. 260 não rastreados; 244 nomes/hashes correspondem aos manifestos recuperáveis da retomada/fechamento I-03. Nenhum manifesto I-02 anterior recuperado na busca delimitada: integridade desde o início permanece retrospectivamente não comprovável, sem reconstrução artificial. Snapshot novo verifica esta revisão, que modifica somente os dois apêndices documentais autorizados. Fontes, migrations, testes, qualificações, R2/exclusões, documento local de validação e proteção vercel preservados. HEAD 4988e08f2fa537cc3e3612ac45c145e5f244cb86/branch/árvore esperados, índice vazio.

RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, lifecycle PARTIAL, ACCESS_LOCAL_QUALIFICATION BLOCKED e 21 integrados NOT_EXECUTED. L01/L02/I02-M1/M2 em fonte/DB pendente; L03/I01-Q01/TTL e findings independentes preservados. Ambiente integrado/L-02F suspensos; F07 não iniciado. Sem testes/typecheck/lint, SQL, serviços, remotos, staging/commit/push ou autorização operacional/release. Próxima intervenção única: remediação dirigida de I03-M1 e nova revisão, mediante autorização expressa; LOW somente se incluídos pelo proprietário.


## Remediação e reavaliação I03-M1/I03-L1/I03-L2 — 11/12/2026

`ACCOUNT_ACTIVATION_ADMISSION_AND_REACTIVATION_REMEDIATION = PASS`; `I03-M1 = REMEDIATED_IN_SOURCE`; `I03-L1 = REMEDIATED_IN_SOURCE`; `I03-L2 = REMEDIATED_IN_PREPARED_QUALIFICATION`. Incremento volta a `IMPLEMENTED_CONTAINED` e revisão a `READY_FOR_CONTAINED_COMMIT`; histórico PARTIAL/REMEDIATION_REQUIRED preservado. `INCREMENT_04_STRUCTURAL_READINESS = CONDITIONAL`, sem iniciar I-04. [Causas, correções, reprodução, comandos, reavaliação e inventário nominal](account-activation-admission-and-reactivation-contained.md#remediação-e-reavaliação-dirigida-de-i03-m1i03-l1i03-l2--11122026).

M1: captura e conclusão usam o mesmo predicado integral por autorização: identidade da operação de bind/recibo/executor, ciclo/versão/perfil/intenção/tentativa/proveniência e autoridade/prazo/gerações atuais no mesmo registro. Retirado EXISTS independente por versão; não há escolha arbitrária da primeira/última autorização. RN-06 mantém ativação válida sem nova aprovação. L1: coordenador novo informa cycle-terminal para o adapter existente; outros 22024 permanecem conflitos e COMMIT/rollback sem ACK continuam indeterminados. L2: SQL preparado usa I3F01 exclusivo, mensagem/operação exatas, comprovação do ponto de injeção e snapshot integral de efeitos, sem aceitar NO_DATA_FOUND prematuro.

Reprodução anterior: 86 PASS/4 FAIL esperados/0 SKIP, exit 1, por contrastes estáticos e adapter sintético. Contraste lógico z1/z2 executado; nenhuma reprodução PostgreSQL. Final: **327 PASS =27 novos +300 relacionados**, zero FAIL/SKIP, exit 0. Typecheck geral/estrito, lint e whitespace exit 0, somente dois avisos históricos. Não repetidos automaticamente os 699 anteriores. qualification.sql inclui matriz de autorizações; activation-revoked.spec inclui executor revogado e nova autorização qualificada. Dois SQL/seis specs permanecem NOT_EXECUTED, sem execução/parser de banco.

Reavaliação dirigida não encontrou novo defeito material impeditivo no recorte; sem alteração arquitetural, ampliação de privilégios ou enfraquecimento de terminalidade/generation/época/consumo. I-04 continua condicionado à qualificação PostgreSQL/Auth/owner/RLS e fechamento de todos os canais. RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; lifecycle PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 integrados NOT_EXECUTED; L03/I01-Q01/TTL e findings históricos preservados, L01/L02/I02-M1/M2 em fonte/DB pendente. Ambiente integrado/L-02F suspensos; F07/I-04 não iniciados.

Seis caminhos alterados nesta remediação; inventário candidato mantém 30 caminhos (16 novos/14 modificados), sem staging. 244 originais por hash preservados; 260 não rastreados, R2/exclusões/documento local de validação e migrations históricas/deployment intactos. HEAD 4988e08f2fa537cc3e3612ac45c145e5f244cb86, branch/árvore e índice vazio preservados. Snapshot próprio desta intervenção; manifestos I-03 recuperáveis conferidos, sem repetir busca I-02; limitação retrospectiva desde o início permanece. Nenhum remoto, credencial, Auth/Storage real, serviço, SQL, instalação, grant/binding, staging/commit/push ou release. Próxima intervenção única: commit local seletivo dos 30 caminhos/hunks, somente após revisão e autorização expressa do proprietário.


## Incremento 04 — fechamento de canais e consolidação arquitetural — 11/12/2026

`ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION = IMPLEMENTED_CONTAINED`; `ACCOUNT_ARCHITECTURE_SOURCE_CLOSURE = COMPLETE` no catálogo conhecido de fonte, sujeito à revisão técnica posterior. [Matriz de consumidores, contenções, L03/I01-Q01, evidências e inventário](account-authorization-channel-closure-and-qualification-contained.md). Canais incompatíveis efetivamente contidos em fonte não são funcionalidades operacionalmente entregues.

Guard antigo de parceiros/ofertas não retorna allowed após CurrentAccount: bloqueio explícito até writer transacional qualificado. Migration incremental preparada revoga privilégios de schema/função/tabela/coluna/sequência; policies restrictive false contêm quatro tabelas públicas e triggers contêm mutações Storage de objetos e bucket de logos, sem alterar dados/public delivery. Código I-03 e catálogo mantidos; privados históricos owner-only/sintéticos, sem grants/bindings. Contenção ainda não aplicada em ambiente real. Parceiros/ofertas preservam regras de disponibilidade, publicação, agenda e cascatas, sem segmentação estudantil ou herança entre ciclos.

L03 e I01-Q01 REMEDIATED_IN_PREPARED_QUALIFICATION. Fotos: reserva/finalização, CAS/revogação, cancel e exclusão preparados; exclusão recusa 55001 enquanto houver foto pendente, sem fabricar terminalidade incompatível. Backfill: link/recibo/foto não vazios e três negativos da migration exata com origem/SQLSTATE e rollback de catálogo/dados. Todos NOT_EXECUTED, incluindo I-03 dois SQL/seis specs intactos. Nenhuma prova de atomicidade/concorrência PostgreSQL ou distribuída.

422 PASS =38 novos +384 relacionados, zero FAIL/SKIP; typecheck geral/estrito, lint e whitespace finais exit 0; dois avisos históricos. Primeira invocação estrita sem tipos Node corrigida com --types node, sem instalar dependências. L01/L02/I02-M1/M2/I03-M1/L1 em fonte e I03-L2 preparado preservados, dinâmica pendente.

PRESENTATION_COMPLEMENT_READINESS CONDITIONAL; OPERATIONAL_INTEGRATION_READINESS BLOCKED. RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; lifecycle PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 integrados NOT_EXECUTED; TTL pendente. Etapas apresentação, integração, dinâmica PostgreSQL/Auth/Storage, integrada e release não iniciadas; MVP não pronto para produção. F07/L-02F e ambiente suspensos.

17 candidatos (12 novos/5 modificados); futuro staging documental somente apêndices I-04, preservando R2/exclusões. 244 originais por hash preservados; baseline comparada ao registro persistente do push, novo diretório persistente I-04 com manifestos/metadados; HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE sem reconstrução retrospectiva. HEAD ddc832cc2707054c4b1d1823c0a8190a99dbbb94/árvore/branch/índice vazio preservados; migrations históricas, documento local de validação e deployment versionado intactos. Sem remoto, credenciais, SQL, serviços, grant/binding operacional, staging/commit/push, mudança de apresentação ou release. Próxima intervenção única: revisão técnica dirigida I-04, mediante autorização expressa.


## Revisão técnica dirigida do Incremento 04 — 11/12/2026

`ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION_REVIEW = REMEDIATION_REQUIRED`; incremento `PARTIAL`; `ACCOUNT_ARCHITECTURE_SOURCE_CLOSURE = PARTIAL`; `PRESENTATION_COMPLEMENT_READINESS = CONDITIONAL`; `OPERATIONAL_INTEGRATION_READINESS = BLOCKED`. [Sete eixos, findings, apresentação, integração e inventário](account-authorization-channel-closure-and-qualification-contained.md#revisão-técnica-dirigida-do-incremento-04--11122026). Classificações COMPLETE/IMPLEMENTED_CONTAINED acima preservadas como histórico anterior à revisão.

I04-M1 MEDIUM: triggers Storage cobrem somente I/U/D; gate/revogações/qualificação não tratam TRUNCATE já concedido a papel não-owner. Esse catálogo é aceito e a instrução não dispara os row triggers nem é protegida por RLS. Contraste estático, sem alegar grant real ou ataque HTTP demonstrado. I04-M2 MEDIUM: cadeia histórica escolhida para L03 pode devolver 23514 por CAS antes de alcançar guard terminal, enquanto o harness espera 22024; relatório atribui a I-01 um gate precoce ausente nessa função. I04-L1 LOW: falta reserva versus exclusão com estado disabled/sem foto pendente, distinto da recusa 55001 para foto já pendente. Nenhuma remediação ou reprodução dinâmica executada.

L03 reavaliado como PARTIAL_IN_PREPARED_QUALIFICATION; I01-Q01 mantido REMEDIATED_IN_PREPARED_QUALIFICATION no recorte preparado examinado, dinâmica pendente. 422 PASS históricos (38 novos/384 relacionados), checks exit 0 e dois avisos históricos relidos, sem reexecução. Artefatos SQL/specs/harnesses continuam NOT_EXECUTED; I-03 dois SQL/seis specs intactos. Não se tratou ausência de execução como defeito de fonte.

Guard legado de parceiros/ofertas efetivamente bloqueado; regras/estado persistentes históricos preservados. Integração futura é por entrada privada transacional session-aware e privilégios mínimos, reutilizando tabelas/constraints/triggers/negócio, sem reconstrução ou restabelecimento de RPC/REST por membership. I-03/catálogo preservados; papéis owner-only/sintéticos não são funcionalidades operacionais. Falta de fechamento Storage reduz a conclusão de fonte; não há nova decisão arquitetural necessária demonstrada.

Matriz objetiva de apresentação no relatório: cadastro, estados/motivos, reenvio/reconciliação, cancel/delete, reativação, edição/foto, resultados parciais e área do aluno. Componentes isolados podem ser complementados sinteticamente sob autorização futura; controller atual de reativação visual não representa ainda pending/grant, e área do aluno ainda usa aviso em vez do catálogo isolado. Não houve alteração UI ou imposição de UX. Integração requer correções/revisão, TTL, owner/ACL/RLS, Auth observado/bearer/SID/época, canais persistentes mínimos, Storage/efeitos e 21 integrados/release autorizados.

Inventário mantém 17 candidatos (12 novos/5 modificados), sem aprovação de commit. Baseline persistente I-04 confere; revisão tem diretório exclusivo de evidências e modifica somente estes dois apêndices. 244 anteriores por hash, R2/exclusões, documento local de validação, fontes/migrations/testes/qualificações preservados; 256 não rastreados, HEAD ddc832cc2707054c4b1d1823c0a8190a99dbbb94/árvore/branch e índice vazio intactos; deployment versionado false. HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE. RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; lifecycle PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 NOT_EXECUTED; TTL/dinâmica pendentes; ambiente/F07/L-02F não retomados. Sem testes, SQL, serviços, remotos, staging/commit/push ou integração. Próxima intervenção única: remediação dirigida I04-M1/M2 e complemento I04-L1, mediante autorização expressa e nova revisão.

## Remediação e reavaliação dirigida do Incremento 04 — 11/12/2026

`ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION_REMEDIATION = PASS`; revisão `READY_FOR_CONTAINED_COMMIT`; incremento `IMPLEMENTED_CONTAINED`; fechamento arquitetural `COMPLETE` exclusivamente no catálogo conhecido em fonte. [Correções, cadeia efetiva L03, testes, limites e inventário nominal de 18 caminhos](account-authorization-channel-closure-and-qualification-contained.md#remediação-e-reavaliação-dirigida-do-incremento-04--11122026). Histórico dos findings e classificações anteriores preservado.

I04-M1 remediado em fonte/qualificação preparada: gate recusa TRUNCATE efetivo nos dois objetos Storage para papéis API/cms e todos os alcançáveis; PUBLIC/heranças/SET ROLE contemplados, sem revogações amplas ou grants novos. I04-M2 remediado na qualificação preparada: CAS 23514, projeção terminal 23514, autoridade 42501 e trigger terminal 22024 distinguidos por mensagem, identidade, cardinalidade, binding, versão e snapshots; retirada a atribuição de gate terminal precoce inexistente na cadeia histórica selecionada. I04-L1 remediado na qualificação preparada: novo photo-reserve-delete.spec cobre ambas as ordens sobre conta nativa disabled sem foto pendente, locks 55P03, reconciliação 55001 após reserva e terminal 22024 com CAS atual após exclusão. Sem mudar contratos históricos corretos.

L03 REMEDIATED_IN_PREPARED_QUALIFICATION; I01-Q01 preservado com mesma classificação e artefatos intactos. Cinco specs L03, SQL, backfill e qualificações I-03 continuam NOT_EXECUTED. Nenhuma comprovação PostgreSQL/Storage/concorrência real. Pré-correção: 38 PASS/3 FAIL/0 SKIP estáticos; wrapper com tail exit 0, exit Node não capturado separadamente. Final: 50 PASS =12 novos +38 regressões, zero FAIL/SKIP, exit 0; typecheck geral/estrito, lint e whitespace exit 0, dois avisos históricos. Recorte proporcional, sem repetir os 422 históricos.

Reavaliação não identificou novo impedimento material no recorte. PRESENTATION_COMPLEMENT_READINESS CONDITIONAL e OPERATIONAL_INTEGRATION_READINESS BLOCKED; matrizes anteriores preservadas. RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; lifecycle PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 integrados NOT_EXECUTED; TTL/dinâmica PostgreSQL/Auth/Storage pendentes; ambiente integrado/F07/L-02F suspensos. Canais contidos não se tornam funcionalidades operacionais.

18 candidatos (13 novos/5 modificados), um novo caminho justificado diretamente por I04-L1. 244 originais por nome/hash e R2/exclusões preservados; 257 não rastreados; migrations históricas, deployment false, HEAD/árvore/branch e índice vazio intactos. Evidências exclusivas: `~/.local/share/cms-integrity-evidence/2026-12-11-i04-remediation-8777affa-f328-4244-bead-3f39efd47092/`. HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE. Nenhum remoto, SQL, serviço, instalação, grant/binding, staging/commit/push ou integração. Próxima intervenção recomendada: commit local seletivo dos 18 caminhos/hunks após revisão/autorização expressa; preservar R2 e demais exclusões.

## AP-01 — formulários e feedback por etapa — 16/12/2026

AP_01_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC; AP_01_LOCAL_VALIDATION = PASS; AP_01_HUMAN_VISUAL_VALIDATION = PASS. Backlog e UX-01..05 aprovados pelo Product Designer. [Contratos, escopo, validações, inventário e prévia](ap01-forms-and-stage-feedback.md). Cadastro/edição preservam nomes separados, email imutável na edição, fotografia opcional, uma ação e resultados independentes; RN-09/10/11 respeitadas. Toast simples de cinco segundos com pausa/foco/hover; Dialog de ressalvas/indeterminação e destinos seguros equivalentes em X/Escape/principal. Evidências em memória preservadas ao listar/reabrir; nenhuma persistência operacional.

72 PASS =38 novos +34 regressões, zero falhas/skips; typechecks geral/estritos, lint e whitespace aprovados com dois avisos históricos. Chrome local: 12 recortes cadastro/edição ×três larguras ×dois temas, teclado, destinos e Toast conferidos; aprovação humana concluída: cadastro 8/8, edição 8/8, feedback/interação 6/6, responsividade/temas 6/6 e preservação da experiência 2/2; total 30/30 PASS, zero ajustes/pendências/observações e UX-01..05 aprovadas. 19 caminhos AP-01 (8 novos/11 modificados), somente apresentação, contratos sintéticos, testes e documentação. 244 originais por nome/hash, R2/exclusões, migrations históricas e deployment false preservados; HEAD cde40a9310686188e418f5b1c8fd99b693117c7b, branch/árvore/índice vazio intactos. HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE. Sem remoto, Auth/Storage/SQL, instalação, staging/commit/push ou Figma/Spectra.

PRESENTATION_COMPLEMENT_READINESS CONDITIONAL: AP-01 sintético aprovado pelo Product Designer, restante do backlog sem implementação. OPERATIONAL_INTEGRATION_READINESS BLOCKED; RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; lifecycle PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 integrados e qualificações dinâmicas NOT_EXECUTED, TTL pendente. AP-02, preparação integrada, F07/L-02F não iniciados/retomados. Commit seletivo único do AP-01 autorizado; registrar hash/parent/árvore no relatório de evidências externo. Nenhum código ou verificação técnica/visual repetida neste encerramento. Aguardar autorização expressa para push, sem avançar outra frente.

## AP-02, AP-04 e AP-05 — estados, gerenciamento e reativação — 16/12/2026

AP_02_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC; AP_04_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC; AP_05_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC; AP_02_04_05_LOCAL_VALIDATION = PASS (sintética); AP_02_04_05_HUMAN_REVIEW = READY. [Matriz, contratos, limitações, inventário e URLs de revisão](ap02-ap04-ap05-state-management.md). Design informado aprovado 36/36 e refinamento 3/3; implementação ainda não validada humanamente nem versionada. AP-01 permanece CLOSED_PASS.

53 novos testes +86 regressões =139 PASS, zero FAIL/SKIP. Chrome: 37 verificações em fonte estável +6 após ajuste do título indeterminado; sete larguras e dois temas, foco, destinos, Toasts, loading e reabertura cobertos. Typecheck geral/estrito, lint e whitespace aprovados; dois avisos históricos. Oito estados e ações usam fatos explícitos sintéticos, sem autorização por badge. Cancelamento/exclusão só removem após terminalidade confirmada; reativação preserva função e Inativo/pendência. Incerteza mantém bloqueio ao fechar/listar/reabrir, sem retry ou resolução por remontagem.

Lacuna preservada: DTO administrativo não oferece comprovação global de admissão pós-reativação. Prova de sessão I-03 não foi promovida a essa evidência; cenário positivo global permanece indisponível/NOT_EXECUTED. Memória da fixture é limitada à aba, sem persistência operacional. 15 caminhos (8 novos/7 modificados), sem modificar contratos/migrations/vendor ou listagem existente. Baseline e evidências externas exclusivas no relatório; 244 originais por nome/hash, R2, alterações independentes, proteções e índice vazio preservados; HEAD bcbd5ffdc8d74c8beedc55cfa8c5c6f0ef1bc007.

PRESENTATION_COMPLEMENT_READINESS = READY_FOR_SYNTHETIC_HUMAN_REVIEW neste recorte; OPERATIONAL_INTEGRATION_READINESS = BLOCKED. HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE; RN-13 BLOCKED; RN-14 ADMISSION_BLOCKED; lifecycle PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED; 21 integrados/SQL/concorrência/Auth/Storage NOT_EXECUTED e TTL pendente. Preparação integrada/F07/L-02F suspensas; demais APs não iniciados. Sem staging, commit, push, remotos ou integração. Fixture somente loopback disponível para revisão; aguardar aprovação humana e autorização expressa de versionamento.

### Aprovação humana e commit seletivo AP-02/AP-04/AP-05 — 16/12/2026

AP_02_04_05_HUMAN_REVIEW = PASS: A 8/8, B 8/8, C 7/7, D 10/10, E 9/9; total 42/42 PASS, zero ajustes/pendências. UX-01..13, Figma 36/36, 139 testes e 43 verificações Chrome aprovados; evidências técnicas anteriores reutilizadas, sem alteração funcional ou repetição. [Registro humano e proposta AP-03](ap02-ap04-ap05-state-management.md#aprovação-humana-e-autorização-de-commit-seletivo--16122026).

Reenvio após falha confirmada, feedback após falha recorrente e alternativas de nova tentativa/cancelamento são proposta não aprovada para AP-03; bloqueio em indeterminação preservado. Nenhum limite de tentativas ou regra nova estabelecido. Comprovação administrativa global de admissão após reativação segue dependente da integração operacional futura; estado conservador Inativo/pendência mantido.

Um único commit local seletivo dos 15 caminhos/hunks autorizado; resultado/hash/tree/parent na evidência exclusiva externa indicada no relatório. R2/exclusões, 244 originais, migrations/proteções e bloqueios operacionais preservados; HISTORICAL_WORKTREE_INTEGRITY NOT_VERIFIABLE. Sem push, deploy, integração, AP-03/06/07. Aguardar autorização expressa para push.


## AP-03 e AP-06 — implementação sintética e validação local (2026-12-18)

AP_03_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC

AP_06_IMPLEMENTATION = IMPLEMENTED_SYNTHETIC

AP_03_06_LOCAL_VALIDATION = PASS

Figma humano: CLOSED_PASS, 42/42; UX-01 a UX-32 aprovadas. React: 54 testes novos e 148 regressões PASS (202/202), zero falhas/skips; Chrome local 151 verificações PASS, desktop/tablet/mobile em Light/Dark. Typechecks geral/estrito e whitespace aprovados; lint mantém dois avisos históricos. Validação humana no navegador e versionamento ainda pendentes. AP-01 e AP-02/04/05 preservados.

Relatório e inventário: [AP-03 e AP-06](ap03-ap06-invitation-management-and-completion.md). Reconciliação, política efetiva de senha, continuidade durável e comprovação global de admissão após reativação continuam dependências operacionais. Sem integração, qualificações dinâmicas, staging, commit ou push. Qualificação integrada 0/21 NOT_EXECUTED; ACCESS_LOCAL_QUALIFICATION = BLOCKED; preparação integrada e L-02F suspensas. HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE.


## AP-07 — experiência estudantil e UX39 em fonte contida

AP_07_HUMAN_REVIEW = CLOSED_PASS. Figma 28/28 PASS; React inicial 33/40, complementar 7/7 e consolidado 40/40 PASS, zero ajustes ou pendências finais. Grupos A 6/6, B 6/6, C 5/5, D 6/6, E 4/4, F 3/3, G 5/5, H 5/5; complementação administrativa aprovada. UX01–UX40 aprovadas; UX39/UX40 implementadas em fonte/simulação. [Relatório dedicado](ap07-student-experience.md) com escopo, referências, inventário e evidências. AP-07 não formalmente encerrado antes de push e conferência humana da Vercel.

Resultados históricos preservados por campanha, sem somar reexecuções: implementação Node 352 PASS/dois SKIP e Chrome 36 PASS; refinamento cinco regressões PASS/Chrome 68 PASS. Zero falhas finais; typechecks/whitespace PASS, dois avisos históricos de lint; leitor de tela físico não testado. Preservação verificada nos limites documentados. Nenhuma repetição técnica nesta intervenção. Migration preparada, não aplicada; SQL/qualificação persistente NOT_EXECUTED; integrada 0/21 NOT_EXECUTED; canal operacional bloqueado. R2, proteções, exclusões e alterações independentes preservados; L-02F suspenso. HISTORICAL_WORKTREE_INTEGRITY = NOT_VERIFIABLE. Um único commit local seletivo autorizado, sem push; MVP operacionalmente pronto não estabelecido.
