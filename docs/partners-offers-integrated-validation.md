# Partners/Offers — validação integrada sintética

2026-12-03. Implementações existentes reutilizadas; validação técnica local concluída. Revisão humana pendente. Nenhuma prontidão operacional ou de release declarada.

## Encerramento da frente de versionamento

Push anterior concluído como `PUSH_COMPLETED_AND_REMOTE_VERIFIED`, branch `staging/current-account`, HEAD local/remoto observado `2e441c0c0e0408fe1014c6c50355d65eea149ef1`. Segundo inspeção posterior do proprietário no painel Deployments do Vercel, nenhum novo deployment estava visível; o último observado era de **16/11/2026**.

O conjunto de proteções contra publicação automática foi **bem-sucedido no push observado**. Não se atribui causalidade individual à regra `git.deploymentEnabled` nem ao Ignored Build Step. Ambas permanecem preservadas; não houve nova consulta a GitHub/Vercel nem alteração de painel nesta rodada. A observação não comprova universalmente comportamento futuro de todas as integrações ou modalidades de deployment.

## Registro histórico da campanha inicial

As seções abaixo até “Refinamento R1–R6” registram a campanha anterior (60/60 e 36/36). Seus limites e pendências são atualizados pela seção final; não representam novas execuções.

## Inventário dirigido e reaproveitamento

- `src/app/App.tsx`, `routes.tsx`, AppLayout/CmsNavigation/ThemeProvider: composição e navegação atuais das seis páginas, sem criar CRUD paralelo.
- `src/app/CmsData.tsx`, `jointData.ts`, `useCmsData.ts`, `durableCreateGuard.ts`: leitura conjunta, consistência de associação, coordenação de mutações, refresh, estados e guardas locais já existentes.
- Partners: `pages/{PartnerListPage,CreatePartnerPage,EditPartnerPage}`, `components/{PartnersTable,PartnerForm,PartnerMutationNotice,PartnerLogoPlaceholder}`, `list`, `mappers`, `partnerMutation`, read/write repositories e contratos existentes.
- Offers: `pages/{OfferListPage,CreateOfferPage,EditOfferPage}`, `components/{OffersTable,OfferForm}`, `creation`, `list`, `mappers`, `offerCommands`, read/write repositories e contratos existentes.
- Spectra 0.1.1: Navbar, Input, Select, Textarea, Radio, Checkbox, Button/IconButton, Table, StatusBadge, FilterGroup, Pagination, Dialog e Toast. Inter/Barlow Condensed locais aprovadas, sem novo download.
- Laboratório preexistente: `tests/browser/fakeClient.ts`, `fakeCurrentAccount.ts`, `config.ts` reutilizados sem alterações. A sessão fictícia é apresentada como tal; não prova autenticação/autorização real.

Leitura documental dirigida das fases de listagem/edição, README e contratos; documentos históricos sobre mocks/logos são superados pelo código e bloqueios atuais. L02F64 permanece suspensa. Não foi iniciada auditoria ambiental, reconstrução de CRUD ou alteração de regras.

## Prévia isolada e fronteira

**http://127.0.0.1:4181/tests/browser/partners-offers/fixture.html**

Servidor próprio, preservando as prévias existentes de catálogo/usuários. Inicialização na raiz apenas com dependências já disponíveis:

```sh
env -i HOME="$HOME" PATH="$PATH" node node_modules/vite/bin/vite.js --config tests/browser/partners-offers/vite.config.ts --mode browser-lab
```

A configuração dedicada usa loopback/porta estrita 4181, envDir=false/envPrefix vazio, CSP same-origin, fontes self e bloqueio de `/api`, `/auth`, `/rest`, `/storage`, `/functions`, `/realtime` e `/fake-only`. Apenas neste servidor, importações do client/config/current-account são redirecionadas para fixtures. Rotas locais `/partners` e `/offers` abrem a entrada da prévia para navegação/reload; nenhuma rota, guard, contrato ou configuração operacional foi alterada. A entrada importa o App original com os mesmos providers/componentes sob essas substituições.

PostgREST builders instalados usam uma função fetch em memória; nunca chamam fetch de rede. O endereço virtual 127.0.0.1:4179/fake-only é somente uma chave reconhecida pelo fakeFetch anterior, **não uma conexão com outro servidor**. Nenhum SDK Auth/Storage operacional é criado pela composição substituída. Não há leitura de credenciais, env real ou dados reais.

Extensão nova `client.ts` compõe o transporte antigo, cobre `soft_delete_offer` e preserva o marcador histórico de associação após o salvamento. A exclusão representa a projeção visível removendo a linha da coleção sintética; não valida soft-delete persistido. Também ordena respostas por ID, conforme contrato de leitura keyset já exigido pelos repositórios. Sem isso, a primeira versão da fixture confirmava a escrita e falhava no refresh por ordenação incoerente; corrigido somente no laboratório e coberto por regressão. A fixture anterior não foi alterada.

Seed: três parceiros (com ofertas, livre e histórico sem ofertas atuais) e seis ofertas com estados explícitos draft/active/scheduled/expired/inactive, incluindo rascunho sem parceiro. Dados fictícios e sites example.invalid. Datas de seed explícitas coerentes com a referência de 03/12/2026; status não são calculados no cliente. Regras temporais SQL, concorrência ou comportamento de relógio não são demonstrados. O transporte herdado é uma simulação simplificada e não substitui o domínio do banco.

Controles externos à interface de produto: reiniciar, abrir parceiros/ofertas, leitura preenchida/vazia/falha/incompleta, resultado confirmado/rejeitado/incerto, manter/liberar processamento, carregamento e falha de leitura após escrita. Registro mostra somente operações fictícias. Reiniciar recarrega a origem isolada e remove apenas a chave de guarda de criação desta origem; não concorre com promessas antigas nem limpa guardas operacionais de outras origens. Qualquer incerteza real exigiria reconciliação; reset de fixture não é modelo de recuperação operacional.

## Matriz de validação

Todos os resultados abaixo são exclusivamente sintéticos.

| Frente | Resultado | Evidência e limite |
|---|---|---|
| Leitura conjunta Partners/Offers | Validada | Repositórios/mappers/loader atuais; associação coerente e falha fechada para dados incompletos, sem mocks na camada de produção. |
| Listagem, busca, filtros e paginação | Validada | Busca por parceiro, filtro Ativos, reset de página, resumo/página 2 e listas vinculadas. Busca sem caixa/acentos permanece a implementação existente. |
| Cadastro/edição/cancelamento Partner | Validada | Nome/site obrigatórios; edição e cancelamento sem aplicar; dados em memória, sem logo mutável. |
| Cadastro/edição/publicação Offer | Validada | Publicação incompleta bloqueada; parceiro + título + descrição válidos publicam sinteticamente; título editado; draft incompleto/sem parceiro aceito. |
| Integração de associação | Validada | Novo parceiro aparece no Select; publicação associa; renomeação propaga à oferta; parceiro de oferta publicada fica bloqueado; histórico impede excluir parceiro após remover oferta. |
| Status e exclusão | Validada nos caminhos exercitados | Oferta ativa não excluível, desabilitar, excluir com confirmação/cancelamento; ativar agendada; Partner nunca associado pode excluir por teclado. Habilitar novamente/expiração em tempo real não receberam campanha própria de navegador. |
| Processamento, duplicatas, rejeição e incerto | Validada | Botões bloqueados enquanto pending; rejeição preserva campos; incerto bloqueia repetição; testes do controller cobrem duplicatas, sessão e refresh-failed. |
| Carregamento, vazio e erro | Validada | Estados de leitura conjunta nos testes; navegador cobre carregamento, vazio e refresh com falha, preservando informação de dados anteriores e bloqueios. |
| Coupon, expiração e agendamento completo por formulário | Parcial | Controles existentes renderizados/responsivos e contratos reaproveitados; não foi repetida campanha exaustiva de todas combinações/datas. Incluir na revisão humana e autorizar novos testes focados se houver achado. |
| Responsividade e temas | Validada tecnicamente | Seis superfícies × 375/768/1400 × claro/escuro: 36/36. Filtros de ofertas rolam localmente, acessíveis por foco; sem overflow horizontal da página. |
| Acessibilidade/aderência visual | Parcial | Labels, foco, Radio/Select e confirmação de exclusão por teclado exercitados; screenshots locais inspecionados. Sem auditoria por leitor de tela, contraste ou zoom real nesta rodada; revisão humana pendente. |
| Logos/verificação | Indisponibilidade preservada | Placeholder “Em breve”, sem picker/upload/storage; nenhuma função reintroduzida com base em documentos antigos. |
| Persistência/integração/autorização reais | Pendentes e fora de escopo | Nenhuma prova de banco, RLS, atualidade, concorrência ou release; L-02F não retomada. |

Preservado o MVP obrigatório: painel; gestão de alunos/administradores; área autenticada do aluno; todo aluno ativo deve visualizar **todas** as ofertas ativas/publicadas, sem segmentação por aluno ou grupo. Esta prévia é administrativa e não liga o catálogo estudantil ao provider administrativo nem substitui sua futura leitura autorizada. Os quatro incrementos de apresentação aprovados continuam intactos.

## Resultados automatizados

### Testes dirigidos existentes

`node --test tests/joint-data.test.ts tests/offer-commands.test.ts tests/partner-mutation-ui.test.ts`: **55/55 PASS**. Leitura conjunta/vazio/falha/incompletude/associação inválida, comandos de ofertas, imutabilidade de associação publicada, exclusão/status, coordenação de mutações, rejeição, duplicatas/incerteza e refresh-failed. Não foram repetidas suítes de catálogo/cadastro/listagem/edição de usuários nem campanhas ambientais.

### Testes da extensão de fixture

`node --test tests/partners-offers-fixture.test.ts`: **5/5 PASS**. Exclusão fictícia bloqueada para ativo, histórico preservado, rejeição/incerteza sem remoção, destinos externos recusados, configuração isolada e ordenação depois de criação anexada. Esses testes validam o laboratório, não SQL real.

### Navegador integrado

`tests/browser/partners-offers/integration.cjs`, Playwright já disponível e Chrome headless: ciclo Partner create/edit → Offer publish/edit → rename refletido → disable/delete → histórico de Partner; exclusão de Partner livre; cancelamentos sem persistência; rascunho incompleto; ativação agendada; rejeição/incerto; processamento; leitura vazia/falha/carregamento. PASS.

**36/36 composições PASS**, seis superfícies existentes: listas, cadastro e edição de Partners e Offers; três referências de largura e dois temas. Assertivas de geometria não tratam a rolagem local dos filtros como overflow da página; foco em Expirados torna o item visível no Mobile. Zero pageerrors e zero requisições externas observados na instrumentação do navegador. Verificações esperam o fim de refresh/pending antes da próxima navegação, sem alterar o comportamento de produto.

Screenshots representativos de Offer create Mobile, Partners list Tablet e Partner create Desktop inspecionados pelo agente; não substituem aprovação do designer. Os controles de demonstração foram ocultos só durante medições/capturas, permanecendo disponíveis na prévia humana.

### Typecheck

`npm run typecheck` e `node node_modules/typescript/bin/tsc -p tests/browser/partners-offers/tsconfig.json --noEmit`: PASS; configuração inclui também o novo teste de fixture.

### Lint

`npm run lint`: exit 0, dois avisos no-control-regex preexistentes em `server/cms/studentProvisioning.ts:120` e `server/cms/postgresStudentProvisioning.ts:19`. Lint direcionado dos novos arquivos: sem avisos. Nenhum build, migration, instalação ou script de deployment foi executado.

## Spectra e decisões pendentes

Não foi identificada incompatibilidade de API que exija alterar componentes Spectra. Permanecem diferenças documentadas anteriormente: resumo de Pagination usa Body/SM 14/21 versus Caption 12/18 no design do CMS (`README.md`), e gutters da Navbar usam 32 px versus 48 px do frame (`docs/navbar-actions-integration.md`). Não se criou override ou nova variante para corrigir isso sem autorização. A referência atual do Figma não foi consultada nesta rodada; aderência pixel a pixel não é declarada.

Não foi criada nova regra de negócio. Preservados comportamentos documentados: Partner com qualquer oferta corrente pode aparecer Ativo mesmo com zero ofertas ativas; histórico de associação impede exclusão mesmo após zero ofertas correntes; ofertas inativas aparecem em Todos, sem nova tab. Se o proprietário desejar mudar nomenclatura/filtros, trata-se de decisão de produto separada.

Pontos a confirmar na revisão, sem implementação unilateral: necessidade de confirmação ao cancelar formulário modificado (Partners/Offers atualmente retornam sem diálogo de descarte); política/limites adicionais de nome/site/textos, caso desejados; prioridade para reconciliar diferenças de tokens/medidas do Spectra. Não há autorização implícita para ampliar esses comportamentos. Datas/expiração efetivas, persistência, logos/verificação, reconciliação real e garantias de segurança continuam dependências distintas.

## Checklist objetivo para revisão humana

1. Abrir a URL da prévia, revisar Ofertas e Parceiros via botões da fixture ou Navbar; conferir listas, pesquisa, filtros, totais, paginação e vazio.
2. Criar parceiro fictício, editar nome/site e cancelar uma alteração; conferir placeholder de logo sem upload.
3. Criar oferta: testar publicação incompleta, salvar rascunho sem parceiro, publicar com parceiro/título/descrição; revisar coupon, agendamento e expiração com datas fictícias.
4. Renomear o parceiro e verificar atualização na oferta. Conferir associação bloqueada após publicação, contadores de ofertas totais/ativas e histórico de associação.
5. Testar oferta ativa com exclusão bloqueada, desabilitar, confirmar/cancelar exclusão; ativar agendada; conferir parceiro histórico impedido e parceiro livre excluível.
6. Demonstrar Rejeitado/Incerto e Manter/Liberar processamento. Incerto não deve virar sucesso ou liberar nova tentativa por refresh. Reiniciar apenas abandona a simulação local.
7. Demonstrar leitura vazia/falha/incompleta e falha de leitura após escrita; conferir feedback distinto e ausência de repetição automática.
8. Revisar 375/768/1400 px, dois temas, transições, Tab/Shift+Tab/Enter/Space/Escape e zoom real 150%/200%; registrar divergências antes de qualquer refinamento.

## Arquivos e preservação

Somente **9 arquivos novos**: `tests/browser/partners-offers/{client.ts,fixture.tsx,fixture.html,fixture.css,vite.config.ts,tsconfig.json,integration.cjs}`, `tests/partners-offers-fixture.test.ts` e este documento. Nenhum arquivo preexistente modificado. Snapshot local de hashes conferido no encerramento para preservar os 240 não rastreados e os arquivos rastreados, incluindo os quatro incrementos aprovados e vercel.json. Proteção versionada e configuração remota relatada pelo proprietário preservadas.

Sem Supabase/Vercel/GitHub, credenciais/dados reais, backend/auth/contratos operacionais, migrations, Spectra compartilhado, Docker/Colima/Lima, L-02F, commit ou push. Aguardar revisão humana antes de refinamentos ou commits. Prontidão operacional/de release não estabelecida.


## Refinamento R1–R6 — 03/12/2026

Revisão humana anterior: **40/43**. Refinamentos implementados e validados tecnicamente; nova aprovação humana pendente. Resultados históricos de 60/60 testes e 36/36 composições permanecem acima, separados desta rodada.

### Causas e resultados

| Ajuste | Causa identificada | Correção e fronteira |
|---|---|---|
| R1 — Publicação imediata | O transporte fictício herdado atribuía 14/10/2026 à publicação. | Extensão do laboratório usa relógio atual e calendário America/Sao_Paulo, preservando publicação original em edições. Testes injetam relógio determinístico, inclusive mudança de dia UTC/SP. Nenhuma fonte temporal operacional alterada. |
| R2 — DatePicker | OfferForm usava Input nativo type=date. | DatePicker React existente do Spectra nos campos de início/expiração, adaptando Date local para YYYY-MM-DD com calendarDate existente. Mantidas validações, mensagens, limite mínimo de expiração e início bloqueado após publicação. Botões explícitos de limpeza porque onChange do componente não aceita null. Seleção/edição pelo calendário; entrada textual livre não é oferecida pela API instalada. Sem implementação paralela nem alteração compartilhada. |
| R3 — Paginação | PAGE_SIZE=4 pertencia à implementação de Offers, não à fixture. | Offers passa a dez linhas por página; demais listas intactas. Seed ampliado de seis para dezesseis ofertas com dez rascunhos adicionais sem parceiro; busca, filtros, contadores e última página preservados. |
| R4 — Parceiro desabilitado | Contratos existentes não têm comando/campo de disponibilidade administrativa do parceiro; status visual era derivado das associações. | Contexto opt-in exclusivo da prévia implementa confirmação com contagem e transição atômica em memória: parceiro desabilitado + suas ofertas ativas inativadas. Rejeição/incerto não produzem sucesso parcial. Reativação do parceiro não reativa ofertas. Histórico continua impedindo exclusão; rascunhos, inativas e agendadas não são reescritos. Publicação/ativação vinculada ao parceiro desabilitado bloqueada na UI e no transporte sintético. Fora da fixture, controle não é exposto. |
| R5 — Feedback | Salvamento era coordenado pelo provider, que navegava sem acionar onSaved do formulário; não existia Toast de sucesso propagado à listagem. | Aviso de apresentação no provider somente após escrita confirmada e refresh bem-sucedido. Toast Spectra único, dispensável e removido ao navegar novamente; processamento, rejeição, incerteza e falha de refresh preservados. Mesmo posicionamento nos formulários e listas. |
| R6 — Cancelamento | Cancelar navegava diretamente, sem comparação com os valores iniciais. | Quatro formulários com comparação de conteúdo (campos, datas e associação); retorno aos valores originais volta a ser limpo. Dialog Spectra permite permanecer preservando dados ou descartar; cancelamento limpo direto. Sem interceptação global/fechamento de aba. Processamento/incerteza continuam conservadores. Imagem segue placeholder sem edição/upload. |

### Decisões e limites

**Confirmado pelo proprietário:** dez ofertas por página; permitir desabilitação de parceiros com desativação de ofertas ativas; exclusão apenas sem qualquer associação histórica; confirmar descarte de mudanças não salvas. Comportamentos complementares autorizados para a apresentação: confirmação com quantidade afetada, operação sintética consistente, não reativar ofertas automaticamente e bloquear publicação/ativação enquanto parceiro desabilitado.

A disponibilidade administrativa simulada é explícita e separada do status legado derivado de associação. Não existe novo contrato operacional de parceiro nem alteração de RPC/RLS/migration. Implementação futura precisará persistência, autorização, atomicidade transacional e tratamento de concorrência. Agendadas permanecem agendadas, sem aparecer como oferta ativa/disponível, e sua ativação está bloqueada enquanto parceiro desabilitado. **Política de execução futura de agendamentos permanece pendente**: não se decidiu cancelamento, reagendamento ou mutação persistida. Reativação individual posterior segue as regras existentes.

Toasts: Desktop superior direito; Tablet superior direito com spacing/6 (24 px); Mobile em fluxo conforme referência aprovada. Reutilizados spacing/1, spacing/4, spacing/6, spacing/12 e stroke/default, com breakpoints existentes 600/1063. DatePicker reutiliza componente e estilos Spectra instalados; sem alteração compartilhada. Não foi identificada lacuna impeditiva para seleção, substituição, limpeza e limites exercitados; edição textual livre não é afirmada. Leitor de tela, zoom real e aprovação visual desta rodada ainda dependem de revisão humana; não se declara prontidão operacional ou de release.

### Novas validações

- `node --test tests/partners-offers-fixture.test.ts tests/offer-form-contracts.test.ts tests/offer-commands.test.ts tests/partner-mutation-ui.test.ts`: **77 aprovados, 2 skipped preexistentes, zero falhas (79 casos)**. Inclui relógio controlado, cascata consistente, preservação de estados/histórico e rejeição/incerto sem aplicação parcial. Skips não são contabilizados como aprovação.
- `tests/browser/partners-offers/integration.cjs`: nova execução **PASS**, incluindo **36/36** composições em 375/768/1400 px e dois temas; ciclo integrado, busca/filtros/paginação, processamento/rejeição/incerto, vazio/falhas e descarte atualizado.
- `tests/browser/partners-offers/refinements.cjs`: **PASS** nos seis ajustes. Dez/seis registros nas duas páginas; cancelamento nos quatro formulários, permanência/reversão/descarte; Toast após edição ativa, limpeza por navegação e geometria nas três larguras; desabilitação/reativação preservando agendamento e sem reativação automática; data SP determinística; DatePicker por teclado, seleção/limpeza/retorno de foco e popup dentro da viewport em seis combinações de tema/largura.
- Ambos os scripts de navegador: **zero pageerrors e zero requisições externas observadas**.
- `npm run typecheck` e typecheck dedicado da fixture: **PASS**.
- `npm run lint`: **sem erros**, mesmos dois avisos preexistentes no-control-regex em server/cms/studentProvisioning.ts:120 e server/cms/postgresStudentProvisioning.ts:19. Lint direcionado: PASS.

### Arquivos desta rodada

Modificados rastreados: src/app/CmsData.tsx, src/app/useCmsData.ts, src/features/offers/components/OfferForm.tsx, src/features/offers/list.ts, src/features/partners/components/PartnerForm.tsx, src/features/partners/components/PartnerMutationNotice.tsx, src/features/partners/pages/PartnerListPage.tsx.

Novos de apresentação: src/features/partners/presentation/availability.ts, feedback.ts e feedback.css. Atualizados os arquivos novos da campanha anterior: tests/browser/partners-offers/client.ts, fixture.tsx, integration.cjs, tests/partners-offers-fixture.test.ts e este relatório. Novo teste: tests/browser/partners-offers/refinements.cjs. Demais arquivos do laboratório anterior preservados. Comparação SHA-256 com o snapshot anterior: somente os sete rastreados acima mudaram entre os 503 arquivos originais; os 240 não rastreados preexistentes permanecem presentes e idênticos. Os quatro incrementos aprovados e vercel.json permanecem intactos. HEAD/branch preservados: 2e441c0c0e0408fe1014c6c50355d65eea149ef1 em staging/current-account. Nenhum commit ou push realizado.

### Checklist complementar humano

1. Publicar oferta fictícia imediatamente e conferir a data atual de São Paulo; editar sem alterar a publicação original.
2. Em claro/escuro e Mobile/Tablet/Desktop, selecionar/substituir/limpar início e expiração pelo DatePicker, conferir erros, limites, foco e início bloqueado após publicação.
3. Conferir 10/6 registros nas páginas, busca/filtros e resumo após mudança do conjunto.
4. Editar Parceiro histórico: confirmar quantidade afetada, cancelar e depois desabilitar; conferir apenas ativas inativadas e histórico preservado. Reativar parceiro sem reativação automática; tentar publicar/ativar com parceiro desabilitado. Agendadas devem permanecer preservadas e bloqueadas.
5. Salvar edição de oferta ativa e conferir Toast único, superior direito no Desktop/Tablet (24 px à direita no Tablet), padrão Mobile e ausência de resíduo ao navegar; conferir também feedback no formulário ao desabilitar parceiro. Rejeitado/incerto não devem mostrar sucesso.
6. Nos quatro formulários, cancelar limpo, permanecer com alterações, reverter valores e descartar; revisar Escape/foco e bloqueios durante processamento/incerto.

Prévia preservada: http://127.0.0.1:4181/tests/browser/partners-offers/fixture.html . Aguardar revisão humana antes de commit ou push. Mantidas todas as restrições da campanha; nenhum serviço externo consultado.

## Refinamento complementar C1–C7 — 04/12/2026

Entrada: revisão humana complementar **33/37**, baseline informado de 77 PASS, dois skipped, zero falhas, 36/36 composições, typecheck aprovado e lint com dois avisos anteriores. Esses números permanecem históricos. Esta seção registra novas execuções sintéticas e substitui as conclusões anteriores sobre elegibilidade e consistência de disponibilidade. Revisão humana continua pendente; nenhuma prontidão operacional ou de release é declarada.

### C1 — Toasts

Causa: `ToastProps` do Spectra 0.1.1 não tem duração; sua declaração documenta persistência até dispensa/desmontagem. A integração anterior apenas tratava o X.

Correção local `SuccessToast`: mantém o Toast original, classes e posicionamento e aplica **5.000 ms somente a sucessos simples confirmados**. Cleanup cancela timers ao substituir/desmontar; o X cancela antes de dispensar. O callback atual fica em ref, sem reiniciar a duração a cada render. Hover e foco suspendem a contagem restante; ela só retoma quando ambos terminam. Nenhuma mudança no componente compartilhado. Erros, resultados incertos, refresh-failed e mensagens críticas permanecem persistentes.

Navegador: fechamento automático, X por teclado, substituição antes do vencimento, pausa em hover/foco, retomada e desmontagem exercitados com relógio controlado. A campanha R1–R6 também verificou a geometria do Toast em 375/768/1400 px. Erros/incerteza são exercitados separadamente, sem alegação de sucesso.

### C2 — DatePicker: investigação e bloqueio parcial

**Chevrons: falha relatada não reproduzida.** No Spectra instalado, os handlers de anterior/próximo chamam a aritmética de meses do próprio componente. O teste dirigido confirmou dezembro/2026 → janeiro/2027 → dezembro/2026 → novembro/2026 nas três larguras e nos dois temas. Também confirmou PageDown pela grade, seleção em janeiro, apresentação `04/01/2027`, limpeza pelo controle existente, retorno ao acionador e ausência de overflow. Não foi aplicado remendo aos handlers.

**Entrada manual: limitação confirmada do componente compartilhado.** `DatePickerProps` herda atributos de botão, expõe `value: Date | null` e `onChange(Date)`, sem API de texto, parser ou limpeza por null. A renderização é um botão com valor formatado e input hidden, não um campo editável. Assim, digitação, edição textual, datas incompletas e sua validação acessível **continuam bloqueadas neste incremento**, conforme a restrição de não alterar o Spectra. Não há DatePicker paralelo.

Proposta para autorização específica no Spectra: adicionar entrada textual controlada com formato localizado, parsing estrito de dia/mês/ano, estado intermediário de texto incompleto, erro acessível, limpeza, limites min/max e sincronização com seleção/foco de calendário. Manter o contrato de calendário local `Date` e adaptar para `YYYY-MM-DD` apenas pela integração existente, sem conversão UTC de um dia civil. Essa mudança afeta consumidores compartilhados e precisa de regressões próprias antes de atualizar o pacote. Não implementada.

As validações existentes do OfferForm e os contratos de datas/timezone foram preservados: anos bissextos, datas inexistentes, mês inválido e ano zero têm testes dirigidos; expiração anterior ao início e restrições atuais de publicação permanecem. Isso não comprova validação de digitação manual, que a API não oferece. Se os chevrons continuarem falhando na revisão humana, registrar navegador, campo, valor inicial e sequência para reprodução; não se atribui uma causa não demonstrada.

### C3 — Largura da ação de disponibilidade

Causa: botão como filho direto de painel flex em coluna com alinhamento stretch. Correção: classe local `partner-availability-action` com `align-self: flex-start`, equivalente ao alinhamento já usado nas ações de exclusão/edição de usuários. Sem largura fixa nem alteração de padding, altura, tipografia ou tokens. Geometria conferida em 375/768/1400 px, claro/escuro.

### C4 — Elegibilidade e publicação sintéticas

Causa: a lista derivava Inativo da ausência de ofertas, mas o bloqueio anterior só consultava IDs explicitamente desabilitados. Livre/Histórico apareciam Inativos sem estarem nesse conjunto. O seletor apresentava todos os parceiros; o fake herdado podia atribuir `active` a uma publicação. A checagem anterior do transporte também ocorria antes de uma possível espera.

Correção: disponibilidade **explícita e opt-in da fixture**, com IDs habilitados conhecidos e consulta viva `isEligible`. Aurora inicia habilitado; Livre e Histórico iniciam inativos. Um novo parceiro sem informação confiável de disponibilidade permanece inativo e exige reativação explícita antes de nova associação. Contagens de ofertas não decidem a disponibilidade nesta composição. Fora da fixture, contratos e comportamento operacional não recebem um novo campo de status.

Proteções distintas:

- **Interface:** novas opções excluem inativos; associação histórica permanece visível, sem troca automática; publicação/ativação ficam indisponíveis e exibem erro ao desativar o selecionado.
- **Coordenador da apresentação sintética:** consulta a elegibilidade atual imediatamente antes de despachar publicação, ativação, habilitação ou nova associação. Mesmo um handler com seleção anterior é rejeitado com mensagem clara; nenhuma confirmação de sucesso é emitida.
- **Transporte sintético:** revalida após a espera, antes de qualquer escrita em memória. Rejeita nova associação/publicação/ativação para inativo, ausente ou desconhecido. Uma oferta não é apresentada ativa por um salvamento de parceiro inelegível. Teste reproduz desativação durante espera, sem criação parcial.

Edição de rascunhos históricos com a mesma associação continua permitida. Desabilitar preserva rascunhos/inativas/agendadas e histórico e inativa somente ofertas ativas; reativar não reativa ofertas. **Nenhuma política nova para agendamentos** foi implementada. Nenhuma RPC, migration, RLS, autenticação ou autorização operacional alterada.

### C5 — Consistência de status

Causa: status da Tag vinha das contagens; o texto da ação vinha de ausência no conjunto de desabilitados, inferindo habilitado. Lista, badge da edição, ações e transporte agora consultam a mesma disponibilidade explícita da fixture. Inativo oferece Reativar; ativo oferece Desabilitar, mesmo sem ofertas. Estado muda apenas após resultado confirmado. Testados status na lista e na edição após reativação, cascata, preservação de histórico e rejeição/incerteza sem sucesso parcial.

### C6 — Teclado

Não foi reproduzida uma exclusão geral dos botões disponíveis da ordem de Tab no Chrome usado. Os componentes existentes são botões nativos; ações indisponíveis têm `disabled` e são omitidas da sequência. Parte da inconsistência de ações disponíveis era consequência de C5. Não foi inserido `tabIndex` positivo, handler alternativo de teclado nem alteração compartilhada para mascarar o relato.

O novo script `complementary.cjs` **move o foco apenas com Tab/Shift+Tab e teclas nativas** nos cenários de teclado; `evaluate` só observa o elemento ativo. Exercita edição a partir da lista, desabilitar/reativar, exclusão e confirmação, Enter/Espaço, foco inicial dentro do modal, contenção durante vários Tabs, Escape permitido e retorno ao acionador. Os quatro diálogos de descarte são abertos/percorridos/confirmados por teclado. Ações indisponíveis conservam os bloqueios existentes. O indicador visual do Spectra é `box-shadow` com o token de foco, não necessariamente outline.

Sem auditoria por leitor de tela, configuração de navegação do sistema do proprietário ou matriz completa de navegadores. A ausência relatada permanece um ponto explícito de revisão humana caso persista no ambiente do proprietário.

### C7 — Os dois skipped

Ambos são `test.skip` declarados em `tests/offer-form-contracts.test.ts`, sem função de teste: marcadores explícitos de lacunas, não testes operacionais omitidos por credenciais.

| Nome exato | Motivo e condições | Relação/impacto |
|---|---|---|
| `NOT TESTED: delete dialog keyboard, focus, cancellation and real form submission require browser/DOM validation` | A suíte Node extrai expressões/contratos e não monta DOM. Exige implementar cenário montado de navegador com a fixture sintética e verificar comportamento. | Diretamente relacionado a C6. O novo script cobre navegação natural, diálogos, foco, cancelamento e submissão sintética. O marcador histórico não foi apagado nem contado como PASS. |
| `NOT TESTED: mounted provider marker release and real cross-tab Web Locks require browser validation` | Exige cenário específico com provider montado, armazenamento compartilhado e pelo menos duas abas na mesma origem, exercitando Web Locks e liberação exata dos marcadores duráveis. | Mantém uma lacuna de coordenação entre abas; os fluxos atuais de criação usam provider/locks, mas não comprovam concorrência real entre abas. Não bloqueia por si só a revisão visual sintética; limita qualquer conclusão de integridade operacional. Não executado nem removido. |

### Novas validações

- `node --test tests/joint-data.test.ts tests/offer-commands.test.ts tests/partner-mutation-ui.test.ts tests/partners-offers-fixture.test.ts tests/offer-form-contracts.test.ts`: **91 PASS, dois skipped, zero falhas (93 testes)**. Inclui dois novos casos dirigidos de transporte C4 e os contratos existentes de datas inválidas. Não soma nem substitui silenciosamente os 77 do baseline informado.
- `tests/browser/partners-offers/complementary.cjs`: regressão dirigida C1–C6, incluindo seis combinações de largura/tema para ações afetadas e seis para calendário. **PASS**, incluindo reativação de oferta por Espaço, exclusões confirmadas por teclado e persistência de erros/incerteza além de cinco segundos. Nenhuma nova campanha global de 36 superfícies declarada.
- `CMS_FUNCTIONAL_ONLY=1 ... node tests/browser/partners-offers/integration.cjs`: **PASS** nos fluxos vinculados de criar/editar/reativar/publicar/renomear/desabilitar/excluir/histórico, rascunho, ativação, rejeição/incerteza e estados de leitura. A opção pula somente a matriz responsiva global, já coberta historicamente. Nova elegibilidade exigiu reativar explicitamente o parceiro recém-criado no cenário.
- `tests/browser/partners-offers/refinements.cjs`: **PASS** na execução final de regressão R1–R6, já com a instrumentação corrigida para importar o caminho real emitido pelo Vite; ver limite histórico abaixo.
- `npm run typecheck`: **PASS**. Typecheck dedicado `tsc -p tests/browser/partners-offers/tsconfig.json --noEmit`: **PASS**.
- `npm run lint`: **exit 0**, sem erros e mesmos dois avisos `no-control-regex` em `server/cms/studentProvisioning.ts:120` e `server/cms/postgresStudentProvisioning.ts:19`.

Os scripts de navegador instrumentam recusa de destinos externos e captura de pageerrors. As execuções finais dirigidas e funcional integrada observaram **zero pageerrors e zero requisições externas**. O Chrome exigiu permissão específica fora do sandbox; não houve instalação, build, serviço externo ou mudança global de sandbox.

Achado na instrumentação: um import dinâmico fixo de `/client.ts` podia instanciar um segundo módulo sem o identificador HMR `?t=...` utilizado pela fixture. Isso falseava observações de disponibilidade/relógio. Os três scripts agora resolvem o import emitido pelo próprio Vite. A nova campanha e o fluxo integrado usaram essa resolução. Isso não é uma prova retroativa de toda a instrumentação histórica; resultados anteriores ficam preservados com esse limite. Tentativas intermediárias de teste falharam por importação ESM/CJS do harness, margens do relógio, asserção incorreta de outline e sincronização/instrumentação; foram corrigidas nos testes, sem mudar o Spectra para obter PASS.

### Arquivos deste incremento e preservação

Criados: `src/features/partners/presentation/SuccessToast.tsx`, `tests/browser/partners-offers/complementary.cjs`.

Modificados nesta rodada: `src/app/CmsData.tsx`; `src/features/offers/components/OfferForm.tsx`; `src/features/offers/pages/OfferListPage.tsx`; `src/features/partners/components/PartnerForm.tsx`; `src/features/partners/components/PartnerMutationNotice.tsx`; `src/features/partners/create-partner.css`; `src/features/partners/pages/PartnerListPage.tsx`; `src/features/partners/presentation/availability.ts`; `tests/browser/partners-offers/client.ts`; `fixture.tsx`, `integration.cjs`, `refinements.cjs` no mesmo diretório; `tests/partners-offers-fixture.test.ts`; este relatório.

Snapshot SHA-256 inicial mantido apenas em `/tmp`, cobrindo os 516 arquivos versionados/não rastreados presentes no início desta rodada. Conferência final distingue somente os arquivos acima; nenhum arquivo original removido. Os demais arquivos preexistentes, incluindo o conjunto anterior de não rastreados fora do escopo, permanecem preservados. Não houve clean, reset, stash, commit ou push. Spectra, quatro incrementos aprovados, `vercel.json`, contratos operacionais e política de agendamentos preservados; L-02F não retomada.

### Prévia e checklist humano dirigido

Servidor mantido em **http://127.0.0.1:4181/tests/browser/partners-offers/fixture.html**, com configuração dedicada, dados exclusivamente sintéticos e bind em loopback. Os testes carregaram a página e seus formulários; a checagem HTTP final retornou **200**, com escuta confirmada exclusivamente em `127.0.0.1:4181`. Reiniciar cenário restaura o seed; alterações sintéticas não são persistência operacional.

1. Salvar uma alteração confirmada: Toast fecha após cinco segundos; X funciona; hover/foco suspendem; verificar posição nas três larguras e nos dois temas. Rejeição/incerto devem permanecer sem Toast de sucesso.
2. Nos calendários, testar anterior/próximo repetidamente, dezembro/janeiro, seleção, limpeza e PageUp/PageDown. Confirmar apresentação brasileira e limites existentes. Entrada manual continua pendente de autorização no Spectra.
3. Comparar Livre/Histórico na lista e edição: Inativo/Reativar. Reativar explicitamente, conferir Ativo/Desabilitar na lista/edição e largura por conteúdo. Um parceiro recém-criado também requer reativação antes de associação.
4. Conferir que inativos não aparecem como novas opções; desabilitar parceiro após seleção e tentar prosseguir. Mensagem clara, nenhuma nova oferta ativa nem sucesso. Revisar histórico e rascunhos existentes sem troca automática de associação.
5. Desabilitar Aurora: somente ativas inativadas; agendadas/drafts/histórico preservados e disponibilização bloqueada. Reativar: nenhuma oferta automaticamente reativada.
6. Usar apenas Tab/Shift+Tab, Enter/Espaço para chegar às edições, status, exclusão e descarte dos quatro formulários; conferir foco visível, contenção, Escape permitido e retorno ao acionador. Registrar navegador/sequência se o problema humano persistir.

Aguardar revisão humana antes de commit ou push.

## Complemento C4 — política confirmada de agendamentos — 04/12/2026

**Regra vigente, confirmada pelo proprietário.** Esta seção substitui exclusivamente as referências anteriores a política pendente/preservação de ofertas agendadas ao desabilitar parceiro. Os registros das campanhas anteriores e as demais restrições permanecem preservados. Escopo: apresentação e transporte sintético; revisão humana pendente.

### Contratos inspecionados e lacuna operacional

Inspecionados `src/features/offers/{model,mappers,offerCommands,supabaseWriteRepository}.ts`, `src/lib/supabase/database.types.ts` e a migration fundacional local `20261006000000_initial_cms_foundation.sql`, sem conexão a banco. O dispatcher admite salvar, habilitar/desabilitar, ativar agendada e excluir. Não há comando de cancelamento para rascunho nem operação atômica de disponibilidade de Partner. `save_offer` preserva `published_at` existente; `cms_private.guard_offer` torna esse timestamp e a associação de publicação imutáveis. Só mudar `effective_status` visualmente deixaria uma publicação/data agendada vigente e o formulário ainda trataria a oferta como publicada.

Portanto, os contratos atuais **não representam adequadamente a transição operacional confirmada**. Nenhuma alteração foi feita a esses contratos, migrations, RPCs, RLS, repositórios ou autorização. A futura implementação precisa resolver explicitamente a representação de cancelamento/rascunho sem apagar o histórico, autorização e atomicidade da mudança do parceiro e ofertas, bem como invalidar o agendamento e coordenar execuções concorrentes do mecanismo de publicação. O laboratório não comprova essas garantias.

### Implementação sintética

Na confirmação de desabilitação, `setPartnerEnabled` prepara integralmente as próximas ofertas e o histórico antes de publicar o novo snapshot em memória:

| Estado anterior | Resultado |
|---|---|
| Ativa | Inativa, `enabled=false`, mantendo publicação, conteúdo, ID e associação. |
| Agendada | Rascunho, sem publicação/data agendada vigentes: `published_at=null`, `starts_on=null`, `publication_mode=now`, `enabled=true` (representação de rascunho já usada pelo contrato). |
| Rascunho, inativa ou expirada | Linha preservada integralmente. |
| Oferta de outro parceiro | Preservada. |

O estado anterior completo de cada agendada é copiado para `scheduleCancellationHistory`, com momento do cancelamento, ID, parceiro, data original, publicação e demais campos. O registro e seus snapshots são congelados; os dados históricos não são sobrescritos por reativação ou republicação posterior. A coleção de parceiros, os IDs e as associações existentes não mudam. O marcador `ever_associated` continua impedindo exclusão do parceiro. O histórico pode ser inspecionado no controle externo **Ver registro sintético**, junto às requisições fictícias. É um registro em memória da fixture, apagado ao reiniciar cenário, sem alegação de auditoria persistida.

A reativação muda somente a disponibilidade do parceiro. Não habilita ofertas, não restaura datas nem publica rascunhos. Uma nova publicação ou agendamento exige intenção explícita pelo fluxo existente. O transporte sintético também rejeita comandos antigos de ativação/habilitação para a oferta devolvida a rascunho, mesmo depois de reativar o parceiro. Os bloqueios C4 de publicação/ativação enquanto o parceiro está inativo permanecem.

O diálogo Spectra informa separadamente **quantas ativas serão desativadas** e **quantas agendadas retornarão ao rascunho**. Explica preservação de histórico/associações e aplicação conjunta. A confirmação de reativação informa a ausência de restauração automática. Cancelar só fecha o diálogo; nenhuma mutação é disparada.

### Validações deste complemento

- `node --test tests/partners-offers-fixture.test.ts`: **14 PASS, zero falhas, zero skipped**. Transição com estados mistos; conteúdo/IDs/associações/histórico; ausência de sucesso parcial em rejeição, incerteza e estímulo de falha de leitura; operação pendente sem alterações antecipadas; bloqueios enquanto inativo; data original ultrapassada; reativação sem restauração; recusa de comando antigo e publicação explícita posterior com histórico preservado.
- `tests/browser/partners-offers/schedule-policy.cjs`: **6/6 combinações dirigidas PASS** (375/768/1400 px × claro/escuro, com tema efetivamente conferido). Injeta duas ativas e três agendadas para distinguir as contagens. Confere cancelar sem efeitos, confirmar, preservar linhas não afetadas, formulário de rascunho sem data/agendamento vigente, publicação bloqueada, data controlada de **21/12/2026** após a original de **20/12/2026**, histórico e exclusão protegida, reativação sem restauração e necessidade de nova publicação explícita. Operações e confirmação acessadas por Tab/Enter; zero foco programático nesses cenários. **Zero pageerrors e zero requisições externas observados**.
- `npm run typecheck`: **PASS**. Typecheck dedicado `tsc -p tests/browser/partners-offers/tsconfig.json --noEmit`: **PASS** após corrigir uma inferência de tipo no próprio teste (ordem das assertivas, sem alteração da transição).
- `npm run lint`: **exit 0**, zero erros, mesmos dois avisos anteriores `no-control-regex` em `server/cms/studentProvisioning.ts:120` e `server/cms/postgresStudentProvisioning.ts:19`. `git diff --check`: sem erros.

Não houve repetição da campanha global de 36 superfícies nem dos outros refinamentos C1–C7. As expectativas antigas do teste R1–R6 foram atualizadas para cancelamento de agendamento; esse script completo não foi reexecutado neste complemento. Os resultados históricos não são recontados como novos. A fixture não possui scheduler: a passagem da data testa preservação do snapshot, remoção dos campos vigentes e bloqueio de comandos antigos, **não valida um scheduler operacional**.

### Arquivos deste complemento

Criado: `tests/browser/partners-offers/schedule-policy.cjs`.

Modificados: `tests/browser/partners-offers/client.ts`, `tests/browser/partners-offers/fixture.tsx`, `tests/browser/partners-offers/refinements.cjs`, `tests/partners-offers-fixture.test.ts`, `src/features/partners/components/PartnerForm.tsx` e este relatório. Nenhum arquivo original removido. Demais arquivos preexistentes preservados por comparação SHA-256 com snapshot inicial deste complemento, mantido somente em `/tmp`.

Spectra e contratos operacionais intactos. Sem serviços externos, dependências, builds, Docker/Colima/Lima, commit, push ou retomada de L-02F.

### Checklist humano do complemento

1. Abrir a prévia e **Reiniciar cenário**. Editar Aurora e desabilitar: conferir **1 ativa** e **1 agendada** no seed padrão, em contagens separadas. Revisar o diálogo em claro/escuro e Mobile/Tablet/Desktop.
2. Cancelar pelo botão e conferir que parceiro, ofertas e histórico não mudaram; reabrir e confirmar por teclado.
3. Conferir oferta ativa → Inativa e agendada → Rascunho, sem data de início/agendamento vigente. Rascunhos, inativas, conteúdo, associações e restrição de exclusão do parceiro devem permanecer.
4. Abrir **Ver registro sintético**: conferir data originalmente agendada e snapshot anterior preservados. Revisar a evidência automatizada de passagem de 20 para 21/12/2026; não há relógio/scheduler operacional ativado na prévia.
5. Enquanto inativo, tentar publicar/ativar: bloqueio e nenhum sucesso. Reativar: conferir que inativas continuam inativas, canceladas continuam rascunhos e datas não reaparecem. Somente uma nova ação explícita pode publicar/agendar.

Prévia mantida em **http://127.0.0.1:4181/tests/browser/partners-offers/fixture.html**, exclusivamente sintética e em loopback. Aguardar revisão humana; nenhuma prontidão operacional ou de release declarada.

## Interação e navegação D1–D5 — 04/12/2026

Entrada: revisão humana **25/36**, após atualização de 24/36 pelo posicionamento aprovado dos Toasts. Regras de Partners/Offers e política de cancelamento de agendamentos aprovadas e preservadas. Esta seção não declara D1/D4 resolvidos nem transforma ausência de reprodução em aprovação.

### D1 — Fechamento pelos chevrons: não reproduzido

Foi aberta a **prévia integrada**, com seus formulários, providers, transporte e layout reais da composição sintética, no Chrome conectado do proprietário. Cliques reais em Agendar publicação → Início → Próximo mês mantiveram o calendário aberto e mudaram dezembro/2026 para janeiro/2027. Não foi usado componente isolado nem chamada de handler para obter esse resultado.

Sondagem adicional com mouse (`move`, `down`, pausa de 100–120 ms, `up`) atingiu SVG/path dos chevrons, inclusive em 375 px. A sequência observada foi pointerdown/mousedown → blur do dia e foco no botão → click. O alvo estava dentro do wrapper; o popover permaneceu aberto, sem alteração do valor até seleção explícita. Não houve submit na sequência observada. Cliques anterior/próximo foram repetidos nas três larguras no novo script dirigido.

Inspeção estática: chevrons são `type=button`; o handler muda o mês interno sem chamar `onChange`. O popover nativo permanece filho do wrapper, sem portal React. Fechamento externo usa containment em pointerdown; blur fecha somente quando `relatedTarget` está fora; Escape, disabled e desmontagem também podem fechar o componente. O CMS controla valor/disabled, não o estado interno de abertura. Nenhuma dessas hipóteses foi demonstrada como causa do relato humano.

**Resultado: não reproduzido, sem correção aplicada a D1.** Nenhum handler foi suprimido/substituído e o Spectra não foi alterado. O relato permanece pendente de uma sequência humana reproduzível; não foi atribuído ao ambiente por inferência. A proposta compartilhada abaixo consolida o diagnóstico que deve preceder qualquer mudança adicional.

### D2 — Limites: corrigidos na integração local

Causa: o OfferForm validava datas no envio, mas não passava limite mínimo ao calendário de início; a expiração recebia apenas `startsOn`, ausente no modo Publicar agora. A relação inversa início ≤ expiração também não limitava novas escolhas de início.

Regras inspecionadas: primeira publicação agendada exige hoje/futuro no dia de negócio de São Paulo; publicação imediata atribui início hoje; expiração não pode anteceder o início. Início de uma oferta já publicada permanece bloqueado. Não existe máximo arbitrário de ano ou obrigatoriedade de expiração estritamente futura: início e expiração podem coincidir. Nenhuma nova regra foi inventada.

Correção com props já disponíveis no Spectra:

- Início de uma nova programação: mínimo no dia atual de **America/Sao_Paulo**; máximo na expiração selecionada, quando aplicável.
- Expiração de primeira publicação imediata: mínimo hoje. Agendada ainda não publicada: mínimo no maior entre hoje e início selecionado. Oferta já publicada: mínimo no início histórico existente, inclusive quando passado.
- Intervalo vazio (expiração anterior a hoje): o calendário de início fica indisponível com mensagem para ajustar/limpar expiração; não se passam min/max invertidos ao Spectra.
- `useBusinessToday` atualiza o dia na meia-noite de São Paulo, ao recuperar foco/visibilidade e em verificação periódica de 30 s. Timers/listeners são cancelados ao desmontar. Não deriva status de ofertas e não altera valores históricos.

Dias inelegíveis usam o estado visual/`aria-disabled` do próprio Spectra e recusam clique. A validação de envio preexistente continua complementar, calculando o dia atual novamente. Strings civis/timezone e a possibilidade de preservar rascunhos incompletos permanecem. Valores históricos carregados não são corrigidos silenciosamente; os limites orientam novas seleções. As regras para rascunho e publicação continuam distintas conforme os contratos existentes.

Testados: mínimo, máximo, dias visualmente distintos, cliques recusados sem alteração, dependência/limpeza entre campos, dezembro/janeiro, faixa vazia, histórico intacto e passagem de **23:59:59 para 00:00:00 de São Paulo** com relógio controlado. D2 não exigiu alteração compartilhada.

### D3 — Proposta estática, sem implementação compartilhada

Documento consolidado: [Proposta de evolução do DatePicker](spectra-datepicker-evolution-proposal.md).

Inclui API instalada, ausência de input/parser/limpeza anulável, modo editável opt-in com DD/MM/AAAA, validação estrita e estado de texto intermediário, sincronização/dirty state, compatibilidade dos callbacks antigos, foco, limites, impactos em React/Storybook/Figma e regressões necessárias. D1 fica incluído como investigação pendente, sem atribuição de causa não provada. O CMS não recebeu DatePicker paralelo, e pacote, Storybook e Figma não foram modificados.

### D4 — Divergência de teclado: não reproduzida, ambiente parcialmente não verificável

Ambiente observado: **Google Chrome 158.0.8127.108, macOS 27.2.1**. Houve verificação na aba do Chrome conectado ao perfil do proprietário e em Chrome headless com perfil temporário do Playwright. Nenhuma configuração do navegador/sistema foi alterada; não há flags de emulação de navegação adicionadas pela campanha.

Na aba conectada, recarregar `/offers/new` estabeleceu o foco inicial existente em `main-content`. Onze Tabs reais, sem clique prévio nos controles, percorreram: Parceiro (button/combobox) → Título → Subtítulo → Descrição → Cupom → Radio Publicar agora → Checkbox de expiração → Cancelar → Salvar rascunho → Publicar agora → corpo/documento. Isso mostra que os botões estavam alcançáveis **na sequência observada**, sem comprovar a causa da divergência relatada.

No script dirigido, cada cenário começa por navegação normal à URL, conservando o foco inicial da aplicação. Somente Tab/Shift+Tab movem foco até ações de edição nas listas, disponibilidade de parceiro, habilitar/desabilitar ofertas e exclusão disponível. Enter abre a edição; Espaço/Enter abrem confirmações. Foco visual do Spectra, contenção, Escape e retorno ao acionador foram observados. Os quatro diálogos de descarte também foram abertos e percorridos por teclado, sem foco programático do teste como substituto da navegação natural. Nenhum tabindex positivo ou atalho foi criado.

A tentativa de abrir a página interna de acessibilidade do Chrome foi **bloqueada pela política da ferramenta de navegador**. Não houve tentativa de contornar esse bloqueio por outro mecanismo. A leitura anterior da chave global macOS `AppleKeyboardUIMode` não encontrou valor; ausência de chave não permite concluir que a navegação está ativada ou desativada. Logo, a configuração efetiva relevante do proprietário **não foi confirmada**. Não se assume que ela cause o defeito.

**Resultado: D4 não reproduzido; sem correção artificial aplicada e sem aprovação do comportamento relatado.** Procedimento humano dirigido encontra-se no checklist final.

### D5 — Retorno ao topo após salvamento: corrigido

Causa reproduzida: o fluxo confirmava escrita/refresh e navegava por `pushState`, sem reset específico de scroll. O layout atual usa **`document.scrollingElement` (`HTML`)** como proprietário real do scroll; não foi observado main interno rolável. Na reprodução Mobile antes da correção, o formulário estava em **749 px**; a listagem ficou em **798 px**, com o Toast em **y=-217**, fora da viewport.

Correção: o aviso de sucesso marca chegada à listagem **somente para create/update** de Partner/Offer. Cada listagem consome esse aviso uma única vez após sua montagem pronta. O hook local zera os ancestrais efetivamente roláveis e o documento, após commit e no quadro seguinte para estabilização de foco/scroll anchoring. O foco existente continua usando `preventScroll`; não foi adicionado novo destino de foco. O aviso consumido não provoca novo reset por atualização, paginação, busca, filtros ou retorno comum à rota.

Não há listener/reset global de navegação. Exclusão/status não recebem essa marca; erros/incerteza/refresh-failed não geram chegada confirmada. Toast, posicionamento, fechamento manual e timer de **5.000 ms** permanecem os existentes, sem duplicação.

Testes começam com wheel real **dentro do intervalo rolável**, aguardando repouso antes do clique. Foi necessário separar o retorno da aplicação da inércia/overscroll gerada por um wheel artificial além do fim do documento; o teste não usa scroll programático para produzir o resultado final. Alturas foram reduzidas no Desktop/Tablet para garantir que o formulário de fato pudesse rolar.

| Viewport | Criar Partner | Editar Partner | Criar Offer | Editar Offer |
|---|---|---|---|---|
| 375×909 | 331 → 0 | 740 → 0 | 450 → 0 | 743 → 0 |
| 768×700 | 241 → 0 | 265 → 0 | 358 → 0 | 477 → 0 |
| 1400×620 | 250 → 0 | 274 → 0 | 333 → 0 | 483 → 0 |

**12/12 cenários dirigidos passaram**: posição final zero estável e Toast único inteiramente visível. Um Toast observado após o último salvamento desapareceu na janela aproximada de cinco segundos (detecção do teste em 5.475 ms; duração configurada preservada em 5.000 ms). Rejeição manteve formulário e scroll sem sucesso. Paginação foi exercitada e não disparou reset global. Sem nova matriz completa de temas/superfícies; nenhum CSS visual foi alterado nesta rodada.

### Resultados das novas validações

- `tests/browser/partners-offers/interaction-navigation.cjs`: execução dirigida completa concluída, com D1/D4 **não reproduzidos**, D2 e D5 com assertivas aprovadas. A opção `CMS_INTERACTION_PHASE=dates|keyboard|save` permite repetir somente a frente afetada.
- Após refinar o timer de meia-noite, repetida **somente a fase dates**: limites, histórico, faixa vazia, ano e meia-noite passaram; D1 continuou não reproduzido. Zero pageerrors e zero requisições externas observados nas execuções finais.
- `node --test tests/offer-form-contracts.test.ts`: **25 PASS, dois skipped, zero falhas**. Ambos os marcadores históricos permanecem inalterados; não foram executados testes operacionais/cross-tab dependentes de serviço.
- `npm run typecheck`: **PASS**. Typecheck dedicado `tsc -p tests/browser/partners-offers/tsconfig.json --noEmit`: **PASS**.
- `npm run lint`: **exit 0**, zero erros, mesmos dois avisos `no-control-regex` em `server/cms/studentProvisioning.ts:120` e `server/cms/postgresStudentProvisioning.ts:19`. `git diff --check`: sem erros.

Tentativas intermediárias de teste detectaram um ID incompleto em uma URL do próprio script, observações antes de estabilizar o wheel e a necessidade de observar o quadro após commit/foco. Foram corrigidos o harness e a estabilização local de D5; não se alteraram regras de negócio ou componentes compartilhados para produzir PASS. Resultados históricos permanecem registrados separadamente. Não foram repetidas campanhas de política de agendamento ou outras regras aprovadas, cujos arquivos permaneceram idênticos.

### Arquivos e preservação

Modificados: `src/features/offers/components/OfferForm.tsx`, `src/features/offers/pages/OfferListPage.tsx`, `src/features/partners/pages/PartnerListPage.tsx`, `src/features/partners/presentation/feedback.ts` e este relatório.

Criados: `src/features/offers/useBusinessToday.ts`, `src/features/partners/presentation/useConfirmedListScroll.ts`, `tests/browser/partners-offers/interaction-navigation.cjs`, `docs/spectra-datepicker-evolution-proposal.md`.

Snapshot SHA-256 inicial desta rodada mantido somente em `/tmp`; os arquivos preexistentes fora da lista acima foram preservados. Nenhum arquivo original removido. Transporte sintético, política de cancelamento, dados seed, quatro incrementos anteriores, contratos operacionais, Spectra e `vercel.json` intactos. Sem instalação/build, serviços externos, Docker/Colima/Lima, commit, push ou retomada de L-02F.

### Checklist humano restrito às pendências

1. **D1:** na prévia integrada, reiniciar cenário → Nova oferta → Agendar publicação → Início. Sem escolher uma data, clicar diretamente no desenho do próximo mês e depois no anterior. O esperado é calendário aberto e valor inalterado. Se fechar, registrar navegador/versão, largura, campo/valor, posição de scroll e se houve retorno de outra aba/janela antes do clique; informar também se falha em Início, Expiração ou ambos.
2. **D4:** abrir `/partners`, recarregar e não clicar no conteúdo. Pressionar apenas Tab até Adicionar parceiro, busca, filtros e ícones Editar; Shift+Tab deve reverter a sequência. Na edição de Aurora, recarregar e usar Tab até Desabilitar parceiro (Excluir deve permanecer indisponível por histórico). Repetir na edição de Livre, onde Reativar e Excluir estão disponíveis. Registrar o último elemento alcançado e o próximo que foi pulado; comparar se botões dos controles sintéticos também são pulados. Essa comparação ajuda a distinguir uma restrição geral de navegação de um defeito localizado, mas não atribui causa ambiental por si só. Não alterar configurações para obter aprovação.
3. **D2/D5, confirmação humana complementar:** conferir dias indisponíveis sem seleção e limites após mudar início/expiração; salvar cada um dos quatro formulários efetivamente rolado e confirmar topo/Toast visível por cinco segundos. A apresentação ainda aguarda aprovação humana, apesar das assertivas técnicas.
4. **D3:** entrada manual permanece indisponível. Revisar a proposta compartilhada antes de autorizar qualquer mudança no Spectra; não tratar essa limitação como corrigida.

Prévia mantida em **http://127.0.0.1:4181/tests/browser/partners-offers/fixture.html**, exclusivamente sintética e em loopback. Aba de revisão mantida no Chrome conectado. Aguardar revisão humana; sem declaração de prontidão operacional/release.

## Integração do Date Picker aprovado — 04/12/2026

**Estado atual: integração técnica local concluída; revisão humana do CMS pendente. Sem encerramento operacional, commit, push ou release.** Esta seção atualiza D1–D5; as campanhas e revisões anteriores acima permanecem históricas e não são recontadas como novas execuções.

### Baseline e consumo seletivo

- Commit Spectra confirmado **localmente**, por `git show`/conteúdo: **`56000b3d0f0ae28059a934edc0d29b9c4715dcbd`** (`feat(date-picker): support manual date entry and cross-browser calendar interactions`). Nenhuma operação remota foi realizada nesta integração.
- Aprovação na origem: 56 cenários iniciais de navegador, 20 testes iniciais, 1.152 transições de posicionamento, oito testes focados executados nessa etapa e 160 transições de compatibilidade, em campanhas separadas; revisões humanas 36/36, 7/8 e **14/14 no Safari real**. Não se somam campanhas nem se alega que sejam casos distintos. A revisão Safari foi humana, não automação; a causa exata do primeiro relato Safari não foi comprovada.
- O CMS já consumia Spectra 0.1.1 por `file:vendor/ftomoda-spectra-design-system-0.1.1.tgz`. Esse arquivo foi preservado. O pacote antigo coincide em JavaScript/CSS emitidos com o baseline local Spectra `c11c397d0426d5845ff97813b757894aa6dc7599`. A biblioteca atual completa também alteraria Button/IconButton/Select, acrescentaria Tag e mudaria tokens: esses conteúdos não foram incorporados.
- Foi reconstruído **somente em `/private/tmp`**, a partir do baseline antigo, um artefato seletivo com DatePicker.tsx, DatePicker.css e dateInput.ts do commit aprovado, acrescido exclusivamente do patch autorizado abaixo. As dependências de build já existentes foram reutilizadas, sem instalar ferramentas ou modificar o repositório Spectra durante o empacotamento. Sourcemaps foram normalizados para caminhos relativos.
- Novo arquivo: `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-56000b3-boundary-focus.tgz`. `package.json`/lock apontam para esse arquivo e sua integridade. A versão interna permanece 0.1.1; **não é uma nova versão publicada**, nem se afirma que todo o pacote seja o HEAD completo do Spectra. A atualização offline, com scripts/audit desabilitados, alterou apenas a dependência Spectra existente; nenhuma dependência nova ou acesso ao registry.
- `DATE_PICKER_PROVENANCE.json`, dentro do pacote, identifica baseline, hashes dos fontes, hash do tarball anterior e correção local não versionada. Teste verifica que todos os demais módulos JS, blocos CSS e declarações permanecem iguais aos do pacote anterior. Todos os tokens utilizados já existiam, sem alteração global.

### Achado D1 adicional e autorização específica

A primeira validação integrada do artefato aprovado reproduziu um caso antes não coberto: **voltar ao mês mínimo** desabilita o chevron que está focado. O Chrome emitiu blur/focusout com `relatedTarget` nulo após a atualização; o activeElement deixou o wrapper e o popup fechou. O mesmo risco existe no máximo. A sequência foi capturada com cliques reais e observada após estabilização do DOM. Avançar normalmente manteve o calendário aberto. Isso é evidência deste caso de limite, **não comprovação da causa exata do antigo relato Safari**.

A restrição original de não alterar o Spectra foi respeitada até a autorização adicional explícita do proprietário: “Autorizar uma correção pontual no Spectra, preservando a API, com regressão do chevron nos limites.” Não se aplicou monkeypatch/contorno de foco no CMS.

Correção na origem: `navigateMonth` transfere foco para o dia ativo dentro dos limites somente quando a navegação vai desabilitar o chevron acionado. O efeito de foco existente, com preventScroll, ocorre antes da decisão de blur nulo. Navegação comum mantém o foco no chevron; API, seleção, entrada manual, máscara, validação, regras de min/max e estilos permanecem.

O novo patch **não foi commitado nem enviado**. O artefato integrado é o baseline `56000b3...` **mais** `vendor/spectra-datepicker-boundary-focus.patch` (SHA-256 `d71c224ff6cadc76270dd905916ea4a2352316e59289f676dbf529125411192f`). O teste reverte apenas esse patch e recupera o SHA-256 exato do DatePicker.tsx aprovado (`5f911cc4d3143a8a9450c72ed28acd4383695a7b7320cc04a0f4d5cb80e76918`), impedindo alterações funcionais extras disfarçadas. O tipo público permanece o aprovado.

### Migração dos consumidores

Inventário: **dois DatePickers**, ambos em `src/features/offers/components/OfferForm.tsx` (Início e Expiração); nenhum outro consumidor foi encontrado. Os callbacks agora convertem Date local válido pelo `calendarDate` existente e tratam null como undefined no domínio. Refs são `HTMLInputElement`. São mantidos `YYYY-MM-DD`, o adapter local ao meio-dia e a referência de negócio America/Sao_Paulo; não há parsing permissivo nem `toISOString` para armazenar dia civil.

O texto temporário continua pertencendo ao Spectra. Invalidar/incompletar uma data remove a data validada anterior do estado e do hidden; limpar permite vazio. Como o formulário usa **noValidate** para rascunhos e possui publicação por botão explícito, somente a validade nativa automática não bastaria. Antes de mutação, o CMS consulta as refs dos campos editados: texto não vazio inválido chama reportValidity e bloqueia rascunho/publicação. Alteração parcial de um campo inicialmente vazio também participa da confirmação de descarte. Não há DatePicker/parser paralelo. O rastreamento da edição usa onInputCapture e refs, sem provocar render do pai durante a captura e interferir na máscara controlada. Um teste adicional isolou texto parcial como única alteração de um rascunho previamente agendado e vazio.

O teste isolado também reproduziu uma particularidade da integração: no primeiro clique em Cancelar, o blur de texto inválido inseria a mensagem e deslocava o botão entre mousedown/mouseup, fazendo o click atingir o contêiner. A ação Cancelar do próprio OfferForm agora adia esse blur apenas para botão primário do mouse quando o foco está em um dos inputs de data inválidos. No click, foca o acionador com preventScroll antes de abrir o diálogo; o teste confirma um único clique, Escape e retorno ao mesmo botão. Teclado e demais ações mantêm seus caminhos; nenhum componente compartilhado foi modificado para esse ajuste local.

Campos vazios de rascunhos continuam permitidos; obrigatoriedade de publicação e regras temporais anteriores permanecem no save existente. Datas históricas carregadas e não editadas não são coerçadas nem submetidas a nova regra de elegibilidade: continuam sob as validações já existentes. Um valor histórico fora do limite visual permanece no input e no estado civil, embora o novo hidden do Spectra corretamente fique vazio enquanto inválido. O CMS salva pelo seu estado, não por esse hidden; testes confirmam a preservação após uma edição não temporal, em oferta publicada e rascunho histórico. Limites D2, faixa vazia, valores congelados de início publicado e o relógio de negócio não foram modificados.

### Resultado individual D1–D5

| Pendência | Resultado técnico atual | Aprovação humana/limite |
|---|---|---|
| D1 — Calendário/chevrons | Chrome integrado: ambos os sentidos, meses com diferentes semanas, seleção, geometria, overflow/scroll e Escape verificados. Regressão nova min/max corrigida após autorização e aprovada tecnicamente na origem e no CMS. | Revisão Safari **integrada**, inclusive min/max após este novo patch, ainda pendente. Os 14/14 da origem são históricos. |
| D2 — Limites | Dependências início/expiração, bloqueio de cliques/texto fora do intervalo, faixa vazia, datas históricas e meia-noite de São Paulo passaram. Sem regras novas. | **4/4 humanos anteriores preservados**; nenhuma nova aprovação inferida. |
| D3 — Entrada manual | Implementada e aprovada no Spectra; integrada ao CMS: máscara, cursor/substituição, colagem real, limpeza, invalidade estrita, callbacks anuláveis, limites e bloqueio de envio passaram em seis combinações. | Aceitação humana na prévia do CMS pendente. Proposta histórica marcada como implementada, com o contrato final efetivo. |
| D4 — Acessibilidade | Chrome: Tab/Shift+Tab naturais, ícones Editar, status/exclusão disponível, Enter/Espaço, diálogos de confirmação/descarte, contenção, Escape e retorno de foco passaram. Sem tabindex positivo ou atalhos artificiais. | **1/8 humanos anteriores preservados; sete critérios pendentes**. Option+Tab funcionando no Safari é influência provável das preferências de navegação, não aprovação dos demais critérios. Nenhuma configuração foi alterada. |
| D5 — Retorno ao topo | Regressão dirigida dos quatro tipos de salvamento em três larguras: 12/12, topo zero estável e Toast único visível. Duração observada de 5.477 ms, timer existente 5.000 ms. Rejeição/paginação sem reset global indevido. | **8/8 humanos anteriores preservados**. A campanha D5 ocorreu na primeira integração; o patch subsequente altera apenas navegação interna do calendário. Os salvamentos novos de ofertas também passaram com o patch. |

A baseline humana do CMS continua **13/20** (D2 4/4, D4 1/8, D5 8/8). Resultados automatizados novos não alteram esse placar; D1/D3 aguardam aceitação integrada.

### Validações direcionadas e preservação

- `TZ=America/Sao_Paulo node --test tests/offer-form-contracts.test.ts tests/spectra-datepicker-integration.test.ts`: **29 PASS, dois skipped, zero falhas** (25 testes anteriores + quatro testes de integração). Os dois skips históricos foram preservados literalmente; esta rodada não reivindica resolução dos testes operacionais/cross-tab.
- Quatro testes de integração também passaram com `TZ=America/Los_Angeles`; são repetições dos mesmos casos, não quatro casos únicos adicionais. Hashes/proveniência, nenhuma alteração JS/CSS/tipos fora do Date Picker, adapters reais e null dos dois consumidores verificados.
- `tests/browser/partners-offers/datepicker-integration.cjs`: **6/6 combinações** (375/768/1400 × Light/Dark) passaram após o patch. Digitação, substituição de trecho/cursor, colagem real, limpeza, datas impossíveis/parciais/fora do intervalo, rascunho e publicação sem mutações inválidas, leap day, Enter sem submissão, seleção, limites dinâmicos, posicionamento, colunas inteiras, scroll vertical e salvamento com datas canônicas. Teste de min/max detectou a falha antes do patch e passou depois. Zero pageerrors e requisições externas.
- A fase opcional `CMS_DATEPICKER_PHASE=historical` executou somente os complementos: edição não temporal preservando datas de oferta publicada e rascunho histórico, descarte de texto parcial e min/max. Não repetiu as seis combinações. Zero pageerrors/requests externos.
- `CMS_INTERACTION_PHASE=dates` no script existente, adaptado aos seletores de input: **PASS** após o patch. Inclui mínimo/máximo, dezembro/janeiro, hidden vazio para histórico fora do intervalo sem perda do texto, faixa vazia e atualização à meia-noite de São Paulo.
- Fases `keyboard` e `save` executadas separadamente: **PASS**, com os caminhos D4 e 12 salvamentos D5 descritos acima, sem repetir a campanha ampla de negócios. Zero pageerrors/requests externos nas execuções finais.
- Spectra: `tests/date-picker-bounds-focus.browser.mjs`: **oito transições min/max PASS em Light/Dark**, seleção/posição/scroll/foco/Escape/teclado preservados. TypeScript e build local seletivo de biblioteca/declarações passaram. Isso não substitui revisão Safari real.
- CMS: `npm run typecheck`, typecheck dedicado de `tests/browser/partners-offers/tsconfig.json`, `npm run lint` e `git diff --check`: **PASS**. Lint mantém os mesmos dois avisos no-control-regex dos módulos server preexistentes, sem erros. Não houve build operacional do CMS ou leitura de env real; a prévia usa a configuração isolada já existente.

Não foram repetidas campanhas de cancelamento de agendamentos, regras de parceiros, catálogo/usuários ou os quatro incrementos anteriores. Seus arquivos/contratos ficaram intactos. Evidências de retorno ao topo/Toast/paginação e comparação de hashes são regressões direcionadas, não nova aprovação operacional. As proteções de deploy, vercel.json, migrations/RPCs/RLS, fixture de disponibilidade e política/histórico de agendamentos foram preservados. Sem Supabase/Vercel remoto, credenciais/dados reais, Docker/Colima/Lima, dependências novas, publicação, commit, push ou retomada de L-02F.

### Arquivos deste incremento

CMS modificados: `package.json`, `package-lock.json`, `src/features/offers/components/OfferForm.tsx`, `tests/browser/partners-offers/interaction-navigation.cjs`, este relatório e `docs/spectra-datepicker-evolution-proposal.md`.

CMS criados: `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-56000b3-boundary-focus.tgz`, `vendor/spectra-datepicker-boundary-focus.patch`, `tests/spectra-datepicker-integration.test.ts`, `tests/browser/partners-offers/datepicker-integration.cjs`.

Exceção Spectra expressamente autorizada: modificado `src/components/DatePicker/DatePicker.tsx`, acrescentada nota em seu README e criado `tests/date-picker-bounds-focus.browser.mjs`. Nenhum outro componente, token ou API alterado; não versionados.

O snapshot inicial registrou **260 arquivos não rastreados** no checkout atual (além dos 240 citados no pedido), todos preservados; arquivos da própria frente evoluíram somente onde listado. A conferência final por SHA-256 verifica o restante contra o snapshot `/private/tmp/cms-datepicker-baseline.json`. Nenhum arquivo preexistente removido; o tarball anterior continua disponível. A prévia existente foi reiniciada somente para invalidar o cache de dependência, mantendo a mesma configuração isolada e porta.

### Revisão humana final direcionada

Prévia: **http://127.0.0.1:4181/tests/browser/partners-offers/fixture.html** — loopback, exclusivamente sintética, sem backend. Reiniciar cenário antes de cada percurso. Chrome automatizado não equivale a Safari real; automação Safari não foi habilitada e WebKit não foi instalado.

**D1/D3:** Nova oferta → Agendar publicação → Início: digitar/editar/colar/limpar, conferir erro de data impossível/parcial e ausência de salvamento indevido. Selecionar data e alternar calendário/input. Com início/expiração limitando o intervalo, navegar até **ambos os meses-limite**: deve permanecer aberto, transferir foco para o dia ativo quando o chevron ficar indisponível e preservar a seleção. Conferir dezembro/janeiro e abril/maio, janela curta/estreita, sete colunas, rolagem apenas vertical, input descoberto e página sem deslocamento involuntário. Repetir Light/Dark no Safari real.

**D4 — sete verificações propostas para as pendências humanas** (agrupam os caminhos solicitados; a numeração do checklist humano anterior não foi fornecida):

1. Da entrada normal em Partners/Offers, Tab/Shift+Tab devem percorrer controles e ícones Editar na ordem natural, com nome e foco visíveis; registrar a sequência do Safari sem alterar preferências.
2. Acionar Editar por Enter e conferir a ordem reversa por Shift+Tab; não usar clique ou foco programático como substituto do percurso.
3. Alcançar Desabilitar/Reativar parceiro e Habilitar/Desabilitar oferta; Enter/Espaço devem abrir/acionar o fluxo existente conforme disponibilidade, sem ativar ações indisponíveis.
4. Onde Excluir estiver disponível, abrir a confirmação pelo teclado, cancelar e conferir retorno ao acionador; exclusão protegida por histórico deve continuar indisponível.
5. Nos diálogos de confirmação de status/exclusão, Tab/Shift+Tab devem ficar contidos, com foco visível e leitura dos textos/ações; Escape cancela e retorna ao acionador.
6. Nos quatro formulários, alterar um campo e Cancelar: diálogo de descarte contido, opção Continuar editando funcional, Escape com retorno coerente; sem perda silenciosa de texto parcial de data.
7. No calendário e na transição entre diálogos/formulários/listas, conferir Escape, Enter/Espaço e retorno do foco apropriado, sem saltos artificiais ou fechamento por clique interno; registrar qualquer diferença entre Tab e Option+Tab. O funcionamento de Option+Tab sozinho não aprova o conjunto.

Leitores de tela e navegadores móveis reais continuam não validados; tamanhos Mobile/Tablet aqui são viewports do Chrome desktop. A prévia não comprova persistência, backend, atualidade operacional, concorrência, RLS ou release. Aguardar revisão humana e autorização explícita antes de encerramento, commit ou push do CMS; o patch local do Spectra também não foi versionado/publicado.

## Acessibilidade final — comparação e reprodução dos controles de ação — 04/12/2026

Entrada: revisão humana consolidada **33/36**; D4 permanece **5/8**. O proprietário confirmou os demais comportamentos, inclusive o DatePicker com entrada manual recém-integrado e sua compatibilidade Safari. Esta rodada não reabre essas aprovações nem reutiliza as limitações antigas de entrada manual como estado atual.

### Diagnóstico comparativo

Inspecionados os componentes locais, a implementação emitida **atualmente instalada** de Button/IconButton do Spectra e o DOM efetivamente renderizado na prévia integrada. O pacote/tgz atual de DatePicker foi tratado como baseline preexistente e não foi modificado.

| Aspecto | Edição nas listagens | Status e exclusão nos formulários |
|---|---|---|
| HTML/semântica | `IconButton` → `<button type="button">` nativo, nome por aria-label | `Button` → `<button type="button">` nativo, nome pelo texto |
| Variante/tamanho | tertiary / small | Status: tertiary / sm; exclusão: destructive / sm |
| Tabindex quando elegível | Atributo ausente; propriedade DOM `tabIndex=0` | Atributo ausente; propriedade DOM `tabIndex=0` |
| Bloqueio quando elegível | `disabled=false`, `:disabled=false`; sem aria-disabled | Idêntico: `disabled=false`, `:disabled=false`; sem aria-disabled |
| Ancestrais em estado normal | Sem inert/hidden | Sem inert/hidden. Offer tem fieldset, observado `disabled=false`; Partner não tem fieldset. |
| Foco visual | Token Spectra em `:focus-visible`/box-shadow | Mesmo mecanismo; visualmente observado também no Safari para Desabilitar parceiro |
| Eventos | onClick de navegação, acionável nativamente por Enter/Espaço | onClick da ação/abertura de Dialog; nenhum handler local de teclado suprime Tab/Enter/Espaço |

Os wrappers de painel/grid não têm tabindex negativo, inert ou handlers que removam apenas esses três grupos da sequência. `aria-busy` informa processamento, sem substituir o disabled real. `App` aplica o foco de rota já existente em main com preventScroll; isso não foi alterado. O gerenciamento modal/nav é comum e restaura inert ao fechar; não foi encontrado inert residual nos cenários examinados.

**Ordem importante observada:** os painéis de status/exclusão vêm **antes dos campos** no DOM, embora sejam desenhados à direita no Desktop. Ao entrar no formulário pelo botão Editar, a próxima posição elegível é a ação de status; em Livre/Inativa, a seguinte é Excluir. Se a navegação começar no campo Nome/Título, essas ações já estarão antes do ponto atual e são reencontradas por navegação reversa. Essa diferença é demonstrável, mas **não demonstra que seja a causa do relato humano**, nem justifica reordenar unilateralmente o layout já aprovado.

### Disponibilidade legítima versus defeito

Foram distinguidos e mantidos os bloqueios existentes:

- Parceiro Aurora/Histórico: exclusão indisponível por associação/histórico, mesmo quando não há ofertas correntes no Histórico.
- Parceiro Livre: exclusão elegível; reativação elegível no seed padrão.
- Oferta ativa: desativação elegível; exclusão indisponível até desativar.
- Oferta inativa publicada com parceiro elegível: habilitação e exclusão elegíveis.
- Alteração não salva em Nome/Link: o controle de disponibilidade de Partner fica legitimamente disabled, acompanhado de “Salve ou descarte as alterações antes de mudar a disponibilidade.” Essa guarda foi reproduzida por digitação natural e preservada. Não explica, por si só, os controles de Offer.
- Processamento, incerteza, refresh-failed e parceiro inelegível preservam os bloqueios aprovados; nenhuma ação foi tornada artificialmente interativa.

Uma propriedade DOM `tabIndex=0` em botão disabled **não** o torna elegível para Tab. O teste usa também `matches(':disabled')` para incluir eventual bloqueio herdado do fieldset.

**Conclusão causal:** não foi demonstrado um defeito local ou compartilhado comum aos três grupos. Os seis controles elegíveis foram alcançados nas sequências abaixo, inclusive no Safari instalado. A evidência humana de falha continua registrada; não se atribui integralmente o problema à configuração do Safari e não se declara o relato resolvido.

### Reprodução nativa no Safari instalado

**Safari 27.2 / macOS 27.2.1**, janela Desktop. Utilizada uma aba temporária na mesma prévia loopback. Foram enviados comandos nativos de teclado, sem SafariDriver, sem habilitar automação remota, sem instalar WebKit/ferramentas e sem mudar configurações. Não houve chamadas de focus() para alcançar controles. A aba original do proprietário foi preservada e reapareceu ao fechar apenas a aba temporária.

Sequências observadas:

| Percurso | Foco/resultado observado |
|---|---|
| `/partners` → Option+Tab | Adicionar parceiro → busca → região de filtros → Todos → Ativos → Inativos → Editar Aurora → Editar Histórico → Editar Livre |
| Editar Histórico por Enter | Foco de rota em main → Option+Tab: **Reativar parceiro** → Nome → Link → Cancelar → Salvar. Excluir ficou legitimamente disabled. Quatro Option+Shift+Tab desde Salvar retornaram a Reativar. Espaço abriu o diálogo. |
| Editar Aurora por Enter | main → primeiro Option+Tab: **Desabilitar parceiro**, com indicador de foco visível inspecionado em screenshot. Enter abriu confirmação; Escape devolveu foco a Desabilitar parceiro. |
| Editar Livre por Enter | main → Option+Tab: **Reativar parceiro** → Option+Tab: **Excluir parceiro**. Espaço abriu a confirmação de exclusão com foco inicial em Cancelar; não foi confirmada a exclusão nessa sequência nativa. |
| `/offers` → Option+Tab → Enter em Editar active 2 | main → primeiro Option+Tab: **Desabilitar**. Espaço executou a desativação sintética e a lista mostrou Inativo. Excluir estava disabled antes da operação. |
| Reabrir a mesma oferta pela listagem/Enter | main → Option+Tab: **Habilitar** → Option+Tab: **Excluir oferta**. Enter abriu exclusão; Escape retornou ao acionador. Option+Shift+Tab voltou a Habilitar; Enter reativou a oferta e a lista mostrou Ativo. |

Assim, o salto informado pelo proprietário **não foi reproduzido nesses percursos nativos**. Essa observação é específica à sequência/estado registrados, não uma nova aprovação humana nem uma prova para todo estado possível do Safari. Não houve suíte WebDriver automatizada no Safari; a evidência Safari é observação nativa via interface, separada do script repetível em Chrome. Os diálogos, descarte e DatePicker já aprovados não foram submetidos a nova campanha integral.

### Testes automatizados direcionados

Novo script `tests/browser/partners-offers/final-action-accessibility.cjs`, com Playwright já disponível e **Chrome 158.0.8127.108** em perfil temporário. Executa apenas seis percursos, em 1400 e 375 px:

1. Listagem de parceiros → Editar Aurora pelo teclado → Desabilitar parceiro.
2. Listagem → Editar Livre → Reativar parceiro.
3. Listagem de ofertas → Editar ativa → Desabilitar.
4. Listagem → Editar inativa → Habilitar.
5. Listagem → Editar Livre → Excluir parceiro elegível, com confirmação por teclado.
6. Listagem → Editar oferta inativa → Excluir oferta elegível, com confirmação por teclado.

**12/12 percursos PASS**, mais a guarda intencional de Partner com campos alterados. A entrada é a listagem, não URL direta do formulário. Tab/Shift+Tab movem foco naturalmente; Enter/Espaço abrem a edição e acionam controles. São registrados os passos de foco, DOM comparativo, disabled efetivo, ancestrais, classes e foco visual. Confirmações exercitam contenção, Escape, retorno e acionamento final por teclado. Exclusões indisponíveis permanecem fora da sequência. As operações alteram somente dados descartáveis da fixture.

**Zero pageerrors e zero requisições externas observados.** Resultado/trace local em `/tmp/cms-final-action-accessibility.json`, com nomes exclusivamente sintéticos. Não se usa o PASS do Chrome como substituto de aprovação no Safari.

### Correção e arquivos

Conforme a instrução de não fazer alterações especulativas, **nenhum código de produto foi alterado**. Não se substituiu Button por IconButton, não se adicionou tabindex/atalho/user-agent, não se mudou ordem DOM, regra de negócio, token, foco ou elegibilidade. Também não há evidência que sustente neste momento uma correção específica do Button compartilhado na origem.

Modificado nesta rodada: **este relatório**.

Criado: **`tests/browser/partners-offers/final-action-accessibility.cjs`**.

Snapshot SHA-256 inicial: **527 arquivos** versionados/não rastreados. A comparação final preserva todos os arquivos anteriores fora deste relatório, sem remoções, incluindo os 260 não rastreados e quaisquer alterações preexistentes. Package/package-lock/tgz, Spectra instalado, DatePicker integrado/manual/máscara, regras/limites, overflow, scroll, Toasts, paginação, descarte, política de agendamentos, histórico e contratos operacionais permanecem intactos.

### Checks desta rodada

- `npm run typecheck`: PASS.
- Typecheck dedicado `tsc -p tests/browser/partners-offers/tsconfig.json --noEmit`: PASS.
- `npm run lint`: exit 0, sem erros, mesmos dois avisos no-control-regex preexistentes em `server/cms/studentProvisioning.ts:120` e `server/cms/postgresStudentProvisioning.ts:19`.
- `git diff --check`: sem erros.
- Dois skips históricos preservados sem alteração; não foram removidos nem recontados como PASS. Nenhuma campanha integral das funcionalidades já aprovadas foi repetida.

Sem Supabase/Vercel/GitHub, dados reais, instalação, alteração de configurações/automação remota, Docker/Colima/Lima, commit, push ou retomada de L-02F.

### Checklist humano — somente os três critérios pendentes

1. **Status de parceiros:** iniciar na listagem e chegar a Editar por teclado; Enter e, **antes de entrar em Nome/Link**, Option+Tab deve alcançar Desabilitar em Aurora ou Reativar em Livre. Conferir foco e abrir/cancelar confirmação. Se começar nos campos, usar a navegação reversa até a ação. Campo alterado mantém o bloqueio aprovado.
2. **Status de ofertas:** pela listagem, abrir active 2 por Enter; o primeiro controle elegível deve ser Desabilitar. Após desativar e reabrir pela lista, deve ser Habilitar. Confirmar acesso e acionamento com Enter/Espaço sem trocar configurações para obter aprovação.
3. **Exclusão:** Livre e oferta inativa publicada são os cenários elegíveis; a ação vem após Reativar/Habilitar. Abrir a confirmação por teclado e cancelar. Aurora/Histórico e oferta ativa devem continuar indisponíveis. Se houver salto em cenário elegível, registrar o último foco antes do salto, estado do registro, campos alterados/processamento e a sequência exata — sem concluir que é apenas configuração do Safari.

A aprovação humana permanece **33/36**, aguardando o proprietário para os três critérios. Prévia mantida em **http://127.0.0.1:4181/tests/browser/partners-offers/fixture.html**, exclusivamente sintética e em loopback. Aguardar revisão humana antes de encerramento/versionamento.

## Encerramento definitivo da apresentação e sincronização Spectra — 04/12/2026

**PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS**

Classificação restrita à apresentação/interação **no ambiente sintético**. Não aprova integração operacional, release, deployment do CMS ou conclusão do MVP. Nenhuma frente operacional foi iniciada.

### Aprovação humana consolidada

O proprietário informou conclusão da revisão complementar Safari: **Parceiros — Status APROVADO; Ofertas — Status APROVADO; Exclusão APROVADO; 3/3, sem observações**. A aprovação humana consolidada passa de 33/36 para **36/36**:

| Frente | Aprovação humana vigente |
|---|---|
| D1 — Calendário integrado | 8/8 |
| D2 — Limites de datas | 4/4 |
| D3 — Entrada manual | 8/8 |
| D4 — Acessibilidade | 8/8 |
| D5 — Retorno ao topo | 8/8 |

Os 12/12 percursos dirigidos no Chrome e a navegação nativa Safari 27.2 permanecem registrados na campanha anterior. Não foi demonstrada necessidade de alterar os botões ou seus componentes compartilhados. Não se reescreveram retroativamente os resultados pendentes ou não reproduzidos: cada seção anterior continua sendo o registro de sua etapa. A aprovação humana atual é a informada pelo proprietário, não uma nova aprovação inferida dos testes automatizados desta rodada.

### Commit definitivo disponível localmente

- Commit: **`74b9fbc99377905be09372b731a5fe6fa5e6e0f7`**.
- Mensagem: `fix(date-picker): preserve calendar focus at navigation limits`.
- Confirmado com `git show` no repositório local `../spectra-design-system`; HEAD local naquele commit e worktree limpo, preservados durante a reconstrução.
- Fontes DatePicker.tsx, DatePicker.css e dateInput.ts obtidos diretamente dos objetos Git do commit. Nenhum patch funcional não versionado foi aplicado na geração definitiva.
- O push em origin/main e o deployment Production do spectra-storybook concluídos são **informações do proprietário**. Não houve fetch, GitHub, Vercel ou outra consulta remota para confirmá-los ou obter código.

### Artefato definitivo e equivalência

Pacote: **`vendor/ftomoda-spectra-design-system-0.1.1-datepicker-74b9fbc.tgz`**, 88.303 bytes.

SHA-256:

```text
22c501ccab819b73cff1d13d54b621d7aff8d2b29f18911519ed3dad87a40584
```

Integridade do lockfile:

```text
sha512-MtKGTgnqqMhXzaM4yDcULPyczunhpTiRQb/e4/DgueCS87/VnWxCyJigTSh0ociJmoUooK/9Zk6I+YViBy1VPw==
```

Empacotamento seletivo reproduzível: `scripts/package-spectra-datepicker-final.py --output /private/tmp/ftomoda-spectra-design-system-0.1.1-datepicker-74b9fbc.tgz`. O script extrai para scratch o baseline `c11c397d0426d5845ff97813b757894aa6dc7599` e substitui somente os três fontes DatePicker pelos objetos do commit definitivo. Reutiliza Vite 7.3.6/TypeScript já instalados no repositório local, com config runner e outputs somente em `/private/tmp`; não instala ferramentas nem escreve no repositório Spectra. Normaliza sourcemap conforme o procedimento anterior e exige igualdade de todo o dist **antes** de produzir o pacote. Uma divergência interrompe a geração, antes da referência do CMS ser substituída.

| Fonte versionado | SHA-256 (igual ao fonte do artefato aprovado) |
|---|---|
| DatePicker.tsx | `8a419700d06f5217e8702e0ea2cccd91e610f987aab34467cef9715e26f0a2f7` |
| DatePicker.css | `32e62d15b8bc1be7586c195994fc353f2f34851226cbd9e8a50cdd8e8075a7f9` |
| dateInput.ts | `ec81deda335b25f53cfeb5166098e020f4cbe2b2f28d6aac29ed044fcead5730` |

**86/86 arquivos de distribuição byte a byte idênticos ao pacote humano aprovado**, incluindo JavaScript, sourcemap com todos os módulos/fontes, CSS/tokens, declarações públicas e mapas. O package.json interno também é byte idêntico. Não há mudança funcional, de API, de dependências ou de outros componentes. A biblioteca completa do commit não foi incorporada, pois ela contém evoluções alheias ao consumo seletivo aprovado.

A única diferença de payload é `DATE_PICKER_PROVENANCE.json`: aponta ao commit definitivo, inclui blob IDs/hashes dos fontes, hashes de cada arquivo funcional, referência ao artefato aprovado e correção marcada como versionada. Tar/gzip têm metadados legítimos diferentes; por isso não se exige identidade binária dos arquivos .tgz. O pacote anterior `...56000b3-boundary-focus.tgz` e `spectra-datepicker-boundary-focus.patch` foram preservados, com os registros históricos. O patch é usado apenas para auditoria histórica do teste; não é aplicado no build ou requerido pelo funcionamento do pacote corrente.

`package.json` e lockfile apontam ao novo arquivo, sem mudança nas versões das demais dependências. A tentativa de atualização por npm offline não resolveu os peers (reportou react@undefined apesar de React/ReactDOM 19.2.7 já instalados). Não foram usados force/legacy-peer-deps, registry ou relaxamento de dependências. Como **todos os arquivos funcionais instalados já coincidiam** com o pacote definitivo, foi sincronizada somente sua proveniência instalada e os campos de referência/integridade do Spectra nos locks. O teste lê arquivo por arquivo do tgz, instalação e referência aprovada, e verifica os hashes reais do lock. Nenhum outro pacote foi instalado/atualizado.

### Validações finais dirigidas

- **Integridade/proveniência/equivalência:** reconstrução seletiva offline aprovada; 86 dist + manifest interno iguais; repositório Spectra preservado. Avisos de build sobre `use client` de lucide foram os avisos da ferramenta reutilizada; não produziram diferenças de bytes.
- **Consumidores/API:** `node --test tests/spectra-datepicker-integration.test.ts`: **5 PASS, zero falhas**. Inclui prova da origem versionada e histórico, preservação de JS/CSS/tipos/dependências, equivalência do pacote e instalação/locks, adapters civis e callbacks anuláveis dos dois consumidores reais.
- **Navegador pontual:** `tests/browser/partners-offers/datepicker-final-sync.cjs`: **PASS**, em Chrome desktop 1400×700, origem única loopback. Entrada/máscara DD/MM/AAAA e ISO; recusa de datas inexistentes, incompletas e anteriores ao mínimo sem gravação; limites dinâmicos Início/Expiração; chevrons reais ao atingir min/max com calendário aberto e foco transferido para dia; seleção, Escape e retorno ao input; tentativa de clicar dia inelegível recusada; um salvamento real sintético de rascunho com datas canônicas, topo e Toast único. **Zero pageerrors e zero requisições externas observados**. A primeira tentativa do harness parou porque o locator corretamente não clica `aria-disabled`; o cenário foi exercitado depois com mouse real, sem mudar a aplicação.
- **Typecheck:** `npm run typecheck` e typecheck dedicado da fixture: PASS.
- **Lint:** exit 0, sem erros; mesmos dois avisos no-control-regex preexistentes em `server/cms/studentProvisioning.ts:120` e `server/cms/postgresStudentProvisioning.ts:19`.
- **Diff:** `git diff --check`: sem erros.

Não foram repetidas as matrizes extensas, os 12/12 de acessibilidade, os testes de negócio ou novas revisões humanas. Os arquivos funcionais são idênticos; logo os **36/36 humanos existentes permanecem válidos**, sem necessidade de uma revisão humana adicional por mudança funcional. Os dois skips históricos continuam presentes e não foram contados como novos PASS.

### Arquivos desta sincronização e preservação

Modificados nesta rodada: `package.json`, `package-lock.json`, `tests/spectra-datepicker-integration.test.ts`, este relatório e `docs/spectra-datepicker-evolution-proposal.md`.

Criados: `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-74b9fbc.tgz`, `scripts/package-spectra-datepicker-final.py`, `tests/browser/partners-offers/datepicker-final-sync.cjs`, `docs/partners-offers-commit-proposal.md` e `docs/partners-offers-versioning-inventory.json`.

Snapshot SHA-256 no início: **528 arquivos**, dos quais 265 não rastreados. O snapshot anterior de 260 não rastreados também foi identificado; todos permanecem presentes, sem remoção. Arquivos de produto aprovados, quatro incrementos anteriores, fixture de negócio/política de agendamentos, tokens, vercel.json e todos os arquivos fora do escopo autorizado da rodada permanecem idênticos. Não houve staging, commit ou push.

### Preparação de versionamento — sem executar

Detalhes completos, com resumo por arquivo e lista exata dos não rastreados excluídos:

- [Proposta de commit exclusivo](partners-offers-commit-proposal.md).
- [Inventário Git e candidatos em JSON](partners-offers-versioning-inventory.json).

Estado conhecido localmente: branch **`staging/current-account`**, HEAD **`2e441c0c0e0408fe1014c6c50355d65eea149ef1`**; referência local `origin/staging/current-account` no mesmo hash. `origin/main` e `origin/HEAD` conhecidos localmente em `c7bb50aa48c9eeff10abc758e2510dcc6c2befe8`. Nenhuma nova consulta remota.

**Staged: zero. Unstaged rastreados: 11. Não rastreados: 270**, sendo 30 candidatos ao incremento e 240 excluídos conservadoramente. Proposta exata: **41 candidatos** (11 rastreados + 30 não rastreados), sem globs de staging. A mensagem sugerida é `feat(partners-offers): finalize validated synthetic presentation`.

**Pré-requisito de fronteira de commit:** `tests/browser/config.ts`, `fakeClient.ts` e `fakeCurrentAccount.ts` são fixtures compartilhadas preexistentes, ainda não rastreadas, das quais a prévia/testes dependem. Estão destacadas entre as exclusões, não incorporadas silenciosamente. Para um commit exclusivo autossuficiente em checkout limpo, precisam de baseline separado anterior ou autorização explícita de inclusão como suporte. Nenhuma opção foi executada. Essa pendência de versionamento não altera o resultado da apresentação local; requer decisão antes de staging/commit, cuja autorização continua pendente.

`vercel.json` está idêntico ao HEAD, com `git.deploymentEnabled.staging/current-account=false`; o HEAD é o commit anterior de proteção. O Ignored Build Step remoto fica preservado conforme o registro anterior, sem nova consulta. Não se afirma comprovação universal atual contra todas as formas de deployment. Os quatro incrementos anteriores não receberam alterações.

### Limitações operacionais preservadas

- Integração operacional com backend pendente; contratos necessários às regras aprovadas continuam sujeitos a implementação/validação próprias.
- Desativação de Partner e efeitos sobre ofertas, cancelamento de agendamentos para rascunho, atomicidade, autorização, integridade, scheduler real e preservação auditável de histórico não são garantidos pela simulação.
- Dois skips históricos, leitores de tela e navegadores móveis reais continuam não validados.
- **L-02F formalmente suspensa**; não retomada. Sem autorização de release ou conclusão do MVP.

Prévia mantida em **http://127.0.0.1:4181/tests/browser/partners-offers/fixture.html**, exclusivamente sintética e em loopback. A frente de apresentação está encerrada como CLOSED_PASS; aguardar autorização explícita e resolução da fronteira de fixtures antes de qualquer commit ou push do CMS.

## Resolução da fronteira e autorização de commit local — 04/12/2026

A fronteira anteriormente pendente foi inspecionada conforme nova autorização condicional do proprietário. **A: config.ts, fakeClient.ts e fakeCurrentAccount.ts**, todos em tests/browser. São configurações/transporte/conta exclusivamente sintéticos exigidos pela prévia integrada; têm consumidores em laboratórios anteriores, sem funcionalidade operacional nova ou modificação desses consumidores. Não há classificação B/C nem duplicação/refatoração. Conteúdo sem segredos, credenciais reais ou caminhos pessoais; import do SDK usa fetch em memória, recusando destinos fora de fake-only.

Manifesto final: **44 candidatos**, 11 rastreados e 33 não rastreados, com **237 não rastreados excluídos**. A lista nominal, justificativas/dependências/consumidores e limitações estão em partners-offers-commit-proposal.md e no JSON de inventário. O grafo estático de 83 módulos/258 imports não requer outros arquivos locais excluídos. Configs/assets/fonts rastreados conferidos; execução depende dos tools já instalados, sem novas dependências. Não se afirma execução em checkout limpo. Testes locais direcionados: 14 de fixture + 5 de integridade/adapters PASS.

Nenhuma função aprovada mudou. Pacote definitivo, 36/36 humanos, quatro incrementos anteriores, proteções locais de deploy, pendências operacionais, dois skips e suspensão de L-02F preservados. Hooks padrão inspecionados: nenhum ativo. Índice vazio antes da adição explícita; branch staging/current-account e parent esperado `2e441c0c0e0408fe1014c6c50355d65eea149ef1`. Autorizado apenas um commit local com a mensagem acordada após revisão integral do staged e diff-check. O resultado/hash será reportado ao proprietário após execução, sem autorreferência ou commit adicional. **Push não autorizado.**
