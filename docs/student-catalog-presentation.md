# Catálogo do aluno — apresentação isolada

2026-12-02. Incremento de produto autorizado após L64; não é uma etapa L-02F.

## Identificação e preflight

Frente: área do aluno / catálogo de ofertas / camada de apresentação. Nenhum arquivo de roadmap foi localizado no repositório ou no inventário documental local consultado; vínculo numérico permanece **não confirmado**. Não se inventou um ID nem se modificou roadmap. L64 já registrava essa limitação. A decisão atual fornece o escopo executável, sem conflito material encontrado.

L64 SHA-256 confirmado: `776f5687fa3c30d430d6af3ef466ce6931dd449d64bc07676f2b0e020e8c9691`. Leitura dirigida de rotas, domínio de contas, tipos/mappers de ofertas, PageHeader, tokens/Spectra0.1.1, laboratório e convenções de testes. Working tree continha documentos, experimentos, scripts e testes não rastreados; preservados. Único arquivo existente modificado: `tests/browser/vite.config.ts`, para não injetar controles de sessão sintética **nesta fixture**. Os demais usos do laboratório mantêm o comportamento existente.

## Entrega

Componente somente leitura, com seleção local para detalhamento, dados recebidos via `StudentCatalogState`: carregando, erro, indisponível ou conjunto pronto (incluindo vazio). Não retém catálogo anterior quando recebe erro/carregando. Cards exibem parceiro, título, subtítulo opcional e descrição. Não há busca, filtros, favoritos, resgate, links externos ou mutações. O refinamento autorizado acrescenta “Ver oferta” e detalhamento em Dialog.

`CatalogOffer` reutiliza `Pick<PersistedOffer, ...>` para campos públicos de apresentação e acrescenta `partnerName`. O adaptador puro `presentStudentCatalog` reutiliza `isStudentOfferEligible`: identidade correspondente e conta student/active; status explícito active e publicação não vazia. Não calcula datas/status nem segmenta por aluno/grupo. Isso é elegibilidade de apresentação, **não autenticação, autorização ou sanitização de dados vindos do servidor**. Um futuro leitor deverá entregar somente a projeção autorizada e atual. O componente não importa fixtures, Supabase, providers ou transports.

Dados fictícios separados: três ofertas elegíveis, conteúdo curto/longo e sem espaços, além de observações não elegíveis para validar exclusão. Dois registros fictícios de aluno recebem a mesma lista completa; não há sessão ou token simulado, AuthProvider ou bypass. Estados são controlados exclusivamente na fixture.

## Arquivos

Criados:

- `src/features/student-catalog/{presentation.ts,StudentCatalog.tsx,student-catalog.css}`: tipos, adaptação pura e apresentação.
- `tests/browser/{student-catalog-data.ts,student-catalog-fixture.tsx,student-catalog-fixture.html,student-catalog-fixture.css}`: dados e entrada local separada.
- `tests/student-catalog.test.ts`: contratos e renderização real do TSX por compilação em memória com TypeScript e Spectra ESM instalados; nenhum build é produzido.
- `tests/browser/tsconfig.student-catalog.json`: typecheck focado em componente, fixture e testes, herdando as opções do frontend.
- Este documento.

Modificado: `tests/browser/vite.config.ts` somente na seleção da injeção dos controles antigos. Na entrega inicial não houve alteração de arquivos existentes de produção; no refinamento atual foram modificados somente o componente/CSS próprios, os testes focados e este documento. Domínio compartilhado, mapper, autenticação, guard, SQL, configuração de deploy e dependências permanecem intocados.

## Decisão visual provisória

Sem especificação local de tela estudantil identificada: grade fluida com cards. Aderência ao Figma e tema escuro da apresentação anterior foram confirmados pelo designer, conforme decisão humana deste incremento. O refinamento atual foi aprovado na decisão humana final de14/14 critérios. Reutiliza PageHeader, Button e Dialog do Spectra (também Button nos controles do laboratório) e tokens semânticos existentes de cor, superfície, borda, raio, espaçamento e tipografia. Não há componente novo de Design System, imagem externa ou fonte remota; usam-se fallbacks locais das famílias já definidas. Temas light/dark seguem os tokens. Cards são artigos nomeados por h2 dentro de lista; feedback usa status/alert e carregamento usa aria-busy. Conteúdo estático não cria paradas artificiais de tabulação; controles de revisão usam foco/teclado do Button existente.

## Testes focados — PASS

`node --test tests/student-catalog.test.ts`: **8/8 passaram**. Cobertura: igualdade do conjunto entre alunos ativos; conta ausente/pendente/desabilitada/administrativa ou identidade divergente; estados não elegíveis e ausência de publicação; loading/error/empty/unavailable sem itens antigos; escaping de conteúdo e semântica; grafo de imports da entrada isolada sem providers, clientes ou chamadas de rede próprias. Não é prova de backend, RLS ou autenticação.

## Typecheck focado — PASS

`node node_modules/typescript/bin/tsc -p tests/browser/tsconfig.student-catalog.json --noEmit`

Inicialmente detectou um parêntese extra na fixture e uma união que não discriminava os estados individuais. Corrigidos antes da verificação final. Nenhum typecheck global ou campanha histórica executado.

## Lint direcionado — PASS

`node_modules/.bin/oxlint src/features/student-catalog tests/student-catalog.test.ts tests/browser/student-catalog-data.ts tests/browser/student-catalog-fixture.tsx tests/browser/student-catalog.vite.config.ts`

A fixture exporta seu componente conforme o padrão de Fast Refresh existente; aviso inicial resolvido. Nenhuma instalação de ferramenta.

## Prévia e revisão local

Usar o mecanismo de laboratório já existente. Na raiz do repositório, com Node24 instalado:

```sh
env -i HOME="$HOME" PATH="$PATH" node node_modules/vite/bin/vite.js --config tests/browser/student-catalog.vite.config.ts --mode browser-lab
```

Abrir **somente a fixture** em `http://127.0.0.1:4179/tests/browser/student-catalog-fixture.html`. Controles de revisão alternam dois alunos fictícios, carregando, vazio, erro, conta desabilitada e tema. Não são funções do produto. Encerrar com Ctrl+C no terminal após a revisão. Se houver um servidor anterior na porta4179, encerrá-lo no terminal original antes de iniciar o comando acima; este encerramento validou a configuração sem iniciar outro servidor.

A configuração desabilita leitura de env e prefixo VITE, fixa loopback/porta4179, nega arquivos env/Git, mantém CSP de origem local e middleware que recusa rotas backend. A configuração própria não injeta `controls.ts`/`fakeClient.ts` e não cria sessão sintética. Não usar `npm run dev` para esta revisão nem abrir a área operacional. Não é nova rota de produção.

Prévia aberta e conferida no navegador local: lista de três ofertas idêntica para A/B; transição de lista para erro remove cards; vazio, carregando e conta desabilitada; ativação de tema por Enter e foco por teclado no Button; modos claro/escuro e quebra de texto longo. Geometria observada sem overflow horizontal em375/768/1400px no escuro e375/1400px no claro. A amostra intermediária clara retornou375 durante redimensionamento, portanto não é registrada como validação de768px claro. Nenhum erro/aviso de console observado. Foco visível segue o box-shadow do Button Spectra; não foi criada cópia do seu estilo. Isso não é auditoria completa de acessibilidade/contraste nem aprovação visual humana. Sem captura integral de tráfego; ausência de transport próprio sustentada pelo grafo e configuração, não alegada como prova de firewall.

A primeira tentativa de servidor em sandbox recebeu EPERM ao bind local; abertura de loopback foi autorizada pela revisão automática e o mesmo comando iniciou corretamente. Nenhuma conexão externa ou investigação ambiental foi usada para resolver isso.

## Integração futura e preservação

Continuam pendentes: vínculo exato ao roadmap se disponibilizado; leitor estudantil com projeção mínima segura, identidade/conta atual e autorização server-side/SQL; integração autenticada do catálogo; testes reais e qualificação de release sob autorização própria. Não conectar a lista administrativa, não passar dados privilegiados e confiar em filtro no React, não ligar fixtures ao produto.

Painel, cadastro/gestão de alunos e administradores e área autenticada dos alunos continuam requisitos obrigatórios do MVP. Todo aluno ativo deve ver todas as ofertas ativas/publicadas, sem segmentação. Este incremento entrega apenas a apresentação sintética.

L-02F permanece suspensa; B/C, backups e entrypoints operacionais preservados sem acesso mutador. Nenhum Colima/Lima/Docker, Supabase/Vercel, credencial, autenticação real, schema/migration/RLS/RPC, instalação, push/deployment, Development ou Production. O commit local foi autorizado no encerramento documental abaixo. Nenhuma aprovação de release.

CATALOG_PRESENTATION = COMPLETED
SYNTHETIC_DATA_INTEGRATION = IMPLEMENTED
LOCAL_PREVIEW = AVAILABLE
LOCAL_VALIDATION = PASS
HUMAN_DESIGN_REVIEW = APPROVED
BACKEND_INTEGRATION = NOT_IMPLEMENTED
AUTHENTICATION_INTEGRATION = NOT_IMPLEMENTED_IN_THIS_INCREMENT
AUTH_DIAGNOSTIC = SUSPENDED
MVP_SCOPE = PRESERVED
RELEASE_READINESS = NOT_ESTABLISHED


## Refinamento aprovado — cards e detalhamento

Arquivos modificados neste refinamento: `src/features/student-catalog/StudentCatalog.tsx`, `src/features/student-catalog/student-catalog.css`, `tests/student-catalog.test.ts` e este documento. Fixtures e barra de controles preservadas.

Parceiro, título e subtítulo ocupam até duas linhas cada; descrição até quatro. CSS line-clamp mantém o texto original no DOM e mostra reticências visuais. Cada área reserva a quantidade correspondente de unidades `lh`, derivadas da tipografia, sem altura total arbitrária em pixels. Subtítulo ausente mantém a área vazia. Flex e margem automática mantêm Button na base. Na amostra atual, todos os cards mediram352px e o botão ocupou a mesma posição relativa, inclusive com descrição extensa. Esse valor foi observado, não fixado no CSS. Hover altera somente a cor da borda, sem expansão/transição ou informação exclusiva. Sequências sem espaços continuam quebrando.

Cada Button “Ver oferta” tem nome acessível que inclui o título e anuncia `aria-haspopup=dialog`. Dialog Spectra usa modal nativo, título acessível “Detalhes da oferta”, foco inicial no cabeçalho, contenção de Tab/Shift+Tab, fechamento por X, Button Fechar ou Escape, bloqueio da rolagem de fundo e retorno ao acionador. Corpo contém parceiro, título integral, subtítulo opcional e descrição integral sem clamp. O título real fica no corpo rolável, evitando cabeçalho desmedido em telas baixas. A composição usa superfície/foreground semânticos para os dois temas. Em altura até420px, o próprio modal rola para manter todo conteúdo e fechamento alcançáveis; nas demais alturas, rola o corpo. Nenhuma alteração no Dialog do DS.

Seleção não constitui autorização e não altera dados. Troca de estado/dataset limpa a seleção; detalhes deixam de ser expostos em erro/carregamento/indisponibilidade. Nenhum limite de caracteres, regra de negócio ou persistência foi adicionado.

## Regressões do refinamento — PASS no escopo executado

A suíte Node agora tem8 testes aprovados. Além dos seis contratos preservados, verifica conteúdo curto/longo original e ação correspondente para cada oferta, e subtítulo ausente sem substituição textual ou perda da ação. Renderiza Button/Dialog reais usando o pacote Spectra ESM já instalado; o primeiro ensaio com require CJS foi corrigido para respeitar os exports existentes. Não foram instaladas dependências.

Verificações com automação do navegador local, separadas da suíte Node: abertura do terceiro card com todo o texto longo (811 caracteres de descrição) e do segundo sem subtítulo; fechamento explícito e Escape; abertura por Enter; Tab do último Button retorna ao fechar do cabeçalho e Shift+Tab retorna ao footer; foco permanece dentro e retorna ao Button selecionado. ScrollY observado741 ao abrir e741 após fechar. A rolagem automática do navegador para alcançar um Button fora da tela antes da abertura não é atribuída ao fechamento do modal.

Cards uniformes e sem overflow observados em375/768/1400px; a medição768 foi repetida separadamente porque redimensionamentos consecutivos no mesmo bloco retornaram largura anterior. Modos claro/escuro conferidos; tablet768 escuro inspecionado por screenshot. No celular375×300, modal337,5×262,5px, rolagem interna disponível e nenhum overflow horizontal. CSS computado confirma clamps2/2/2/4. Nenhum novo erro de console identificado durante a conferência anterior; não foi feita auditoria abrangente de tráfego ou acessibilidade.

## Typecheck do refinamento — PASS

`node node_modules/typescript/bin/tsc -p tests/browser/tsconfig.student-catalog.json --noEmit`

## Lint do refinamento — PASS

`node_modules/.bin/oxlint src/features/student-catalog tests/student-catalog.test.ts tests/browser/student-catalog-data.ts tests/browser/student-catalog-fixture.tsx tests/browser/student-catalog.vite.config.ts`

## Limitações e revisão humana

A ampliação por atalhos de zoom não teve efeito verificável no navegador disponível. A limitação anterior de zoom real foi posteriormente encerrada pela revisão humana explícita de150% e200%; ampliação exclusiva de texto e leitores de tela não têm validação integral registrada; a composição usa áreas em `lh`, quebra de palavras e modal rolável para acomodá-los, sem alegar validação completa dessas tecnologias. Nenhuma investigação ambiental foi iniciada. Limites2/2/2/4 são a decisão visual inicial aprovada e podem ser revisados pelo designer, sem alterar conteúdo/domínio.

Prévia mantida em `http://127.0.0.1:4179/tests/browser/student-catalog-fixture.html`, com o mesmo comando descrito acima. Refinamento implementado e aprovado na decisão humana final, com14/14 critérios; essa aprovação é declarada pelo usuário e não é resultado de automação. Vínculo numérico ao roadmap continua não confirmado. Backend/autenticação não integrados; L-02F suspensa; bloqueios operacionais preservados. RELEASE_READINESS=NOT_ESTABLISHED.


## Encerramento aprovado — decisão humana final

CATALOG_PRESENTATION = COMPLETED. Aprovação humana explícita de14/14 critérios:

1. Cards com altura uniforme.
2. Truncamento com reticências.
3. Botões alinhados à base.
4. Hover sem deslocamento.
5. Conteúdo integral da oferta selecionada no Dialog.
6. Hierarquia visual e espaçamentos.
7. Rolagem de conteúdo extenso.
8. Fechamento e retorno ao catálogo.
9. Teclado e Escape.
10. Desktop, tablet e mobile.
11. Temas claro e escuro.
12. Zoom real de150%.
13. Zoom real de200%.
14. Ausência de sobreposição ou perda de conteúdo.

HUMAN_DESIGN_REVIEW=APPROVED e HUMAN_ZOOM_REVIEW=APPROVED são resultados humanos informados pelo usuário. Não representam conformidade integral com normas de acessibilidade. A implementação visual aprovada não foi alterada no encerramento.

### Revisão final e empacotamento do commit

Branch local: `staging/current-account`. Remote: `origin`, repositório GitHub `ftomoda-personal/CMS-assessoria`. Convenção de commits existente: conventional commits. Commit local autorizado; push bloqueado porque não há confirmação local de ausência de proteção/deployment automático, e a branch está associada à composição de Preview em `server/cms/currentAccountPreview.ts`. Não houve consulta externa de configuração ou tentativa de push. Não se criou branch nova, PR ou deployment.

A configuração original `tests/browser/vite.config.ts` e seus fake clients/controles são trabalho preexistente não rastreado. Para não incorporá-los ao commit deste incremento, foi adicionada `tests/browser/student-catalog.vite.config.ts`, usando o mesmo Vite instalado, loopback/porta, CSP e env desabilitado, sem aliases/Auth/session controls e com rotas backend recusadas. Não é nova infraestrutura ou funcionalidade do produto. A documentação, teste de fronteira e include de typecheck passam a referenciar somente essa configuração própria. O arquivo antigo permanece intacto neste encerramento e fora do commit. O endereço da fixture é preservado.

Arquivos selecionados explicitamente para o commit: este documento; os três arquivos em `src/features/student-catalog`; `tests/student-catalog.test.ts`; e os seis arquivos próprios de `tests/browser`: `student-catalog-data.ts`, `student-catalog-fixture.tsx`, `student-catalog-fixture.html`, `student-catalog-fixture.css`, `student-catalog.vite.config.ts`, `tsconfig.student-catalog.json`. Nenhum diretório inteiro de testes/evidências foi selecionado.

Revisão de escopo: sem credenciais reais/dados pessoais; dados fictícios locais; sem temporários no lote; sem alteração de Auth/guards/backend/schema/migrations/RLS/RPC ou segmentação; artefatos L-02F/recuperação intocados. Alterações preexistentes permanecem fora do índice. Não foram repetidas campanhas históricas. Os8 testes, typecheck e lint anteriores correspondem ao componente final aprovado. Somente as verificações afetadas pelo empacotamento da configuração foram repetidas no encerramento, com resultados abaixo.

### Roadmap e próxima frente recomendada

ROADMAP_LINKAGE=UNRESOLVED. Correspondência funcional: área do aluno / catálogo de ofertas / apresentação isolada. Não há identificação numérica inequívoca nas fontes locais consultadas; não se inventou ID nem se alterou roadmap. A funcionalidade completa não é marcada concluída: dados reais, autenticação e autorização continuam pendentes.

Única recomendação: **formulário isolado de cadastro de aluno com estados sintéticos, sem envio de convite**. A matriz L64 registra UI de gestão ausente e domínio/provisionamento server-side já preparados/desabilitados. A apresentação do formulário contribui diretamente para o cadastro obrigatório do MVP, reutiliza Input/Button e os contratos de estados existentes, sem depender de L-02F. Dependências: definir projeção de apresentação a partir dos campos existentes de e-mail/nome e dos estados de provisionamento; reutilizar componentes e laboratório local. Não ativar composição server-side.

Próximo escopo proposto: formulário local isolado com nome/e-mail fictícios e estados de apresentação idle/pending/confirmed/rejected/failed/uncertain, com driver sintético separado. Critérios: campos rotulados e teclado/foco; validação de entrada conforme contratos existentes; estados distintos e mensagens seguras; submissão duplicada bloqueada enquanto pending; uncertain não tratado como sucesso nem autorização para retry; mesmas capacidades para atores fictícios equivalentes; nenhum Auth, convite, persistência, chamada backend ou rota operacional. Confirmed significa somente cenário sintético, sem declarar conta criada/ativa. Revisão visual em temas e tamanhos existentes e verificações locais focadas após nova autorização. Listagem/gestão completa, política administrativa e integração/convites reais permanecem pendentes. Não foi implementado nesta etapa.

Oportunidades futuras de UX, sem aprovação de implementação: avaliar limites de caracteres no cadastro de ofertas, contador no formulário administrativo e preview do card durante cadastro/edição.

Painel administrativo, cadastro/gestão de alunos e administradores e área autenticada dos alunos permanecem obrigatórios. Todo aluno ativo deve poder visualizar todas as ofertas ativas/publicadas, sem segmentação. Backend, autenticação e release não foram aprovados. L-02F permanece suspensa e os bloqueios preservados.

CATALOG_PRESENTATION = COMPLETED
HUMAN_DESIGN_REVIEW = APPROVED
HUMAN_ZOOM_REVIEW = APPROVED
LOCAL_VALIDATION = PASS
ROADMAP_LINKAGE = UNRESOLVED
COMMIT = COMPLETED (hash entregue no relatório final, sem autorreferência no commit)
PUSH = BLOCKED
BACKEND_INTEGRATION = NOT_IMPLEMENTED
AUTHENTICATION_INTEGRATION = NOT_IMPLEMENTED_IN_THIS_INCREMENT
AUTH_DIAGNOSTIC = SUSPENDED
MVP_SCOPE = PRESERVED
RELEASE_READINESS = NOT_ESTABLISHED


### Verificações do empacotamento final

- Testes focados:8/8 PASS, incluindo a fronteira da configuração dedicada.
- Typecheck focado:PASS; include da configuração dedicada validado.
- Lint direcionado:PASS, sem avisos.
- Resolução local da configuração Vite:PASS; envDir=false, envPrefix vazio, host127.0.0.1, porta4179 e strictPort=true. Não iniciou serviço nem conexão externa.
- Componente visual, CSS e fixtures aprovados permanecem iguais à versão validada no refinamento. As verificações repetidas decorrem somente da alteração de empacotamento/teste de fronteira, não de nova campanha visual.
