# Listagem unificada de usuários — apresentação isolada

Encerramento em 2026-12-03. **Apresentação isolada concluída e aprovada pelo designer; integração operacional pendente.**

## Histórico e referências oficiais

A revisão humana original aprovou **32/34 critérios**: Desktop, tipografia, temas, pesquisa, filtros, paginação, estados, acessibilidade e zoom. Tablet e Mobile ficaram pendentes. A representação do convite pendente foi reaberta por decisão de produto. Após os refinamentos responsivos e da projeção visual dos status, a revisão humana final consolidada foi **23/23**, com verificação complementar **5/5, sem observações**.

- [Portfolio — arquivo oficial](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio).
- [Página CMS — 818:156](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=818-156).
- [Desktop — 1112:16210 — 1400 × 909](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1112-16210).
- [Tablet — 1175:54384 — 768 × 909](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1175-54384).
- [Mobile — 1154:14330 — 375 × 909](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1154-14330).

Consulta anterior ao Figma/Spectra informada como concluída pelo designer; nesta rodada foram relidos somente contextos e screenshots Tablet/Mobile necessários. Desktop aprovado preservado. Figma e biblioteca não foram modificados. **A limitação de sincronização pendente observada anteriormente continua registrada como não resolvida**; não há evidência local suficiente para especificar sua causa ou declarar sincronização concluída.

## Composição e componentes

Uma única Table, coleção, reducer, pesquisa, filtro, contagem, paginação e conjunto de callbacks. Reutilizados PageHeader e Spectra Table/Header/Row/Cell, StatusBadge, FilterGroup, Pagination, Input, Button e IconButton; ícones Lucide existentes. Sem alteração de componentes compartilhados ou tokens.

- Desktop acima de 1063 px: E-mail, Nome, Sobrenome, Status, Função, Ações; margens 48 px e composição anterior preservadas.
- Tablet de 601 a 1063 px: Usuário, Status, Função, Ações; margens 24 px. Nome completo acima do e-mail, intervalo 4 px, nome 14/21 e e-mail 12/18.
- Mobile até 600 px: Usuário, Status, Ações; margens 16 px. Função permanece no modelo e célula, oculta por CSS. Adicionar abaixo do título; busca ocupa largura disponível; resumo e paginação empilhados. E-mails truncados mantêm texto integral na árvore acessível, aria-label e title; Tab revela o endereço completo em fluxo, sem depender de hover. Nomes extensos quebram para preservar legibilidade.

Breakpoints reutilizados de `src/components/listings.css` e Navbar, sem escolha provisória baseada nas larguras dos frames. Ocultação de células/colunas preserva a ordem semântica. O estado vazio usa uma célula abrangente sem duplicar tabelas. Rodapé usa “usuários”, corrigindo o texto ilustrativo “ofertas”. Os cinco registros por página continuam sendo configuração sintética, com totais coerentes, não os números ilustrativos dos frames. Header global e navegação permanecem fora deste incremento.

Inter, Barlow Condensed, fontes/licenças locais, temas claro/escuro e estados loading/error/empty foram preservados. Pesquisa NFD, sem acentos/caixa, por nome, partes e e-mail; filtro/pesquisa reiniciam página e páginas são limitadas após redução da base. Não há split automático de displayName: partes ausentes no Desktop mostram “—”.

## Produto e projeção visual

O domínio existente (`src/features/accounts/domain.ts`) permite acesso somente a contas `active`. Logo `pending_invitation` é comprovadamente uma conta ainda não habilitada.

- `active`: Ativo, variante success, tab Ativos.
- `disabled`: Inativo, variante error, tab Inativos.
- `pending_invitation`: Inativo, variante error, tab Inativos; valor interno original integralmente preservado.
- Estado desconhecido: Estado desconhecido/warning, somente Todos; não recebe classificação implícita.

A função local `userStatusFilter` governa contadores e filtro pela mesma projeção. Tabs continuam Todos/Ativos/Inativos. Fixture inicial: 18/7/11, incluindo quatro convites pendentes entre os inativos. Busca antecede contadores e filtro; paginação usa o resultado projetado. Nenhum enum, contrato gerado ou estado persistido mudou.

**Requisito futuro, não implementado operacionalmente:** administrador cadastra; cadastro bem-sucedido dispara convite automático; conta aguarda ativação sem acesso; usuário conclui convite e define senha; conclusão válida e autorizada ativa automaticamente a conta. Desativação administrativa continua distinta e não pode ser revertida por redefinição de senha ou convite antigo. Demais condições de domínio devem ser preservadas e analisadas explicitamente quando surgirem.

Não há envio/reenvio/expiração/aceitação de convite, ativação/desativação, criação/edição real ou persistência. `onAdd` e `onEdit(id)` são intenções injetadas. Fixture contém 18 usuários fictícios `example.invalid`. Integração administrativa, contrato para partes de nomes e autorização reais continuam pendentes.

## Testes direcionados

`node --test tests/user-list.test.ts`: **14/14 PASS**, os 12 originais com expectativas afetadas adaptadas e duas regressões adicionais para identidade compacta, preservação do estado pendente e exclusão de desconhecidos dos filtros. Grafo de imports verifica ausência de transporte/backend/escrita. SSR verifica tabela única, nomes acessíveis e dados omitidos ainda presentes.

## Validação automatizada no navegador

`tests/browser/responsive-user-list.cjs`, Playwright já disponível no runtime local, Chrome headless: **14/14 combinações PASS** (375, 600, 601, 768, 1063, 1064, 1400 px × claro/escuro). Verifica colunas computadas, margens, ausência de overflow da página/tabela e ações dentro do viewport. Também passou foco no e-mail com revelação integral, Tab até edição, Enter disparando callback sintético, callback Adicionar e filtro Inativos com resumo 1–5 de 11 e cinco badges Inativo. Zero pageerrors observados; requisições fora do loopback bloqueadas pelo teste.

Inspeção de screenshot local Mobile feita; nomes sintéticos extremos expandem linhas em fluxo, sem sobreposição. Ajustada largura de Ações para manter cabeçalho legível. A automação não realizou zoom real nem validou anúncio por leitor de tela.

## Aprovação humana final — encerramento

Evidências fornecidas pelo designer: revisão original **32/34**, revisão final consolidada **23/23** e verificação complementar **5/5, sem observações**. Desktop preservado, Tablet, Mobile, aderência aos frames do Figma, temas claro/escuro, transições, pesquisa, filtros, contadores, paginação, zoom real **150% e 200%** e ausência de sobreposição/perda de conteúdo foram aprovados em revisão humana.

A verificação complementar confirmou:

1. João Pedro da Conceição (`pessoa1@example.invalid`, `synthetic-user-1`), internamente `pending_invitation`, aparece como Inativo na tab Inativos.
2. O e-mail truncado recebe foco usando exclusivamente Tab.
3. O endereço completo é exibido ao receber foco.
4. O próximo Tab direciona o foco para Editar.
5. A expansão não causa sobreposição nem perda de conteúdo.

Essas evidências humanas complementam os testes existentes, cujo foco inicial no e-mail é programático. **Anúncio por leitor de tela não validado**; aprovação não equivale a conformidade universal de acessibilidade. O incremento de apresentação isolada está encerrado, sem pendência de aprovação visual neste escopo.

## Typecheck

`npm run typecheck` e `node node_modules/typescript/bin/tsc -p tests/browser/tsconfig.user-list.json --noEmit`: PASS.

## Lint

`npm run lint`: exit 0, dois avisos preexistentes no-control-regex em `server/cms/studentProvisioning.ts` e `server/cms/postgresStudentProvisioning.ts`, não alterados. Lint direcionado dos arquivos da listagem/testes: PASS sem avisos.

## Arquivos alterados neste refinamento

`src/features/user-list/{UserList.tsx,list.ts,user-list.css}`, `tests/user-list.test.ts`, novo `tests/browser/responsive-user-list.cjs`, este documento e referências oficiais no README. Arquivos não rastreados preexistentes preservados; nenhum incremento encerrado foi modificado.

## Prévia e limites

[Prévia sintética local](http://127.0.0.1:4180/tests/browser/user-list-fixture.html), servidor isolado iniciado na porta solicitada. Para reproduzir, com dependências existentes:

```sh
env -i HOME="$HOME" PATH="$PATH" node node_modules/vite/bin/vite.js --config tests/browser/student-catalog.vite.config.ts --mode browser-lab --port 4180
```

Sem leitura de env/VITE, fontes externas ou acesso operacional; CSP local e bloqueio de rotas backend preservados. Nenhuma dependência instalada. Nenhum acesso a Supabase/GitHub/Vercel, schema/migration/RLS/RPC, conta real, backend/auth ou Colima/Lima/Docker. Um único commit local foi autorizado para este incremento, sem push/deployment. L-02F continua suspensa. MVP preservado; prontidão de release não estabelecida. Aprovação humana final recebida; edição de usuários depende de nova autorização.


## Integridade e commit local

Branch `staging/current-account`; commits anteriores `3021d9d` (catálogo) e `ebd20ee` (cadastro) preservados como ancestrais. Inspeção de escopo não identificou alterações desconhecidas nos arquivos da implementação/testes em relação à última validação aprovada nesta conversa. Não havia snapshot histórico de hashes desses arquivos ainda não rastreados; a conferência usa os conteúdos e as alterações registradas na sessão. Nenhum teste, typecheck ou lint foi repetido no encerramento; somente este documento foi consolidado.

Seleção explícita de **12 arquivos** para o commit `feat(cms): add responsive user list presentation`:

- `README.md` (somente referências oficiais de design).
- `docs/user-list-presentation.md`.
- `src/features/user-list/UserList.tsx`, `list.ts`, `user-list.css`.
- `tests/user-list.test.ts`.
- `tests/browser/user-list-data.ts`, `user-list-fixture.tsx`, `user-list-fixture.html`, `user-list-fixture.css`, `tsconfig.user-list.json`, `responsive-user-list.cjs`.

Arquivos não relacionados ficam fora do índice. Snapshot local de hashes de todos os arquivos não ignorados permite conferir que somente este documento mudou durante o encerramento. Hash do commit é entregue no relatório final, evitando autorreferência.

## Roadmap e próximo incremento recomendado — somente leitura

`ROADMAP_LINKAGE = UNRESOLVED`: não foi localizado item com vínculo inequívoco; roadmap não alterado nem identificador inventado. Próximo incremento recomendado: **edição unificada de usuários, apresentação isolada com dados sintéticos**, sem implementação nesta rodada.

Base consultada: `docs/student-registration-presentation.md`, `src/features/student-registration/StudentRegistrationForm.tsx`, `form.ts`, `ProfilePhotoPreview.tsx` e `src/features/accounts/domain.ts`. O formulário aprovado recebe `initialValues`, mas título, mensagens e controller são específicos de cadastro; reutilização direta sem adaptação não representa edição. Recomenda-se reaproveitar composição, Input/Radio/Button, tokens, validações e prévia local de foto, preservando o cadastro encerrado. Estratégia de composição deve ser decidida na próxima etapa, sem refatoração implícita autorizada agora.

Escopo mínimo proposto: carregar usuário sintético por ID injetado, exibir valores existentes, editar nome/sobrenome fornecidos explicitamente, Salvar/Cancelar por callbacks sintéticos; sem decompor `displayName`. ID e metadados de criação/atualização não editáveis; senha fora do formulário. E-mail inicialmente somente leitura como recomendação conservadora: `update_account` não inclui e-mail e `AccountRow` não o contém. A política final de edição de e-mail depende de produto e contrato próprios. O contrato inclui display_name, role e status, mas não autoriza mutações nem decide quais controles a UI deve oferecer. Edição de função e ações de status exigem confirmação explícita; preservar estado interno pendente versus desativação administrativa e não reativar por convite antigo/redefinição de senha. Foto permanece apenas prévia local opcional, sem contrato de persistência.

Estados propostos para decisão: loading, usuário ausente, erro de leitura, formulário preenchido/alterado/inválido e resultados sintéticos pending/confirmed/rejected/failed/uncertain; bloquear duplicatas, preservar valores em falhas e não repetir após resultado incerto. Não herdar automaticamente regras de cancelamento do cadastro: definir alterações não salvas e retorno à listagem. Ativar/desativar, alterar função, excluir e reenviar convite não integram implicitamente o mínimo; qualquer ação visual futura precisa de definição e referência próprias, sempre sem operação real neste escopo.

Na próxima etapa, consultar em leitura o Portfolio e página CMS `818:156`, localizar e confirmar com o designer os node IDs de edição de usuários (Desktop/Tablet/Mobile e estados/ações) e relacionar ao ponto de entrada nas listagens `1112:16210`, `1175:54384`, `1154:14330`. Não foram encontrados node IDs locais inequívocos de edição; os de listagem não são substitutos. Nenhuma consulta externa foi realizada neste encerramento.

Pendências: autorização do próximo incremento, referências específicas, campos editáveis, política de função/status, cancelamento, dados de nomes separados, foto, mensagens e callbacks. Integração operacional, autenticação/autorização, contrato administrativo real e sincronização Figma permanecem separados. Nenhuma operação real de conta/convite foi implementada. L-02F suspensa; prontidão de release não estabelecida.
