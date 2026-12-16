# Edição unificada de usuários — apresentação isolada

Encerramento em 2026-12-03. **Apresentação isolada concluída e aprovada pelo designer: 47/47.** Commit local único autorizado. Integração operacional e prontidão de release não estabelecidas. Os registros de pendências nas seções históricas abaixo são superados pelo encerramento final ao fim deste documento.

## Escopo e preservação

Branch `staging/current-account`, base `c0e436ae19c6fc2326d79643ac071e990b694eef`. Catálogo `3021d9d84d2b9c832fe9a96fe7ad4a88659f3b78`, cadastro `ebd20ee5e443df7dc03b7325d7e0743acd0442e9` e listagem encerrados preservados. Implementação apenas em arquivos novos; nenhum arquivo rastreado alterado. Os 240 arquivos não rastreados preexistentes permaneceram fora do trabalho. Roadmap sem vínculo inequívoco, não alterado.

## Referências oficiais e composição

[Portfolio](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio), [CMS 818:156](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=818-156). Contextos e screenshots obtidos na preparação anterior reutilizados, sem nova consulta externa nesta implementação. Figma e Spectra não modificados. Aviso de sincronização Figma anteriormente identificado continua não resolvido.

| Estado | Desktop | Tablet | Mobile |
|---|---|---|---|
| Ativo | [1120:11932](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1120-11932) | [1183:28750](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1183-28750) | [1158:13545](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1158-13545) |
| Inativo | [1123:12125](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1123-12125) | [1183:28841](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1183-28841) | [1160:16543](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1160-16543) |
| Reativado | [1126:12288](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1126-12288) | [1183:28795](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1183-28795) | Não localizado |
| Confirmação de exclusão | [1126:12453](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1126-12453) | [1183:28886](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1183-28886) | [1160:16730](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1160-16730) |
| Retorno após salvar | [1126:12637](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1126-12637) | [1183:28712](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1183-28712) | [1160:16194](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1160-16194) |
| Retorno após excluir | [1126:13043](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1126-13043) | [1183:28731](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1183-28731) | [1160:16863](https://www.figma.com/design/AZGV9uAHOqYfKEcJ0Ifntr/Portfolio?node-id=1160-16863) |

Desktop acima de 1063 px: dados/foto à esquerda e status/função à direita, margens 48 px e gap 64 px. Tablet 601–1063 px: duas colunas, margens 24 px e gap 32 px. Mobile até 600 px: status, campos/foto, função, ações, margens 16 px. Limites existentes de listagens/Navbar reutilizados, não larguras dos frames. DOM acompanha a ordem visual com matchMedia e uma única composição, sem duplicar campos ou lógica. Inputs lg (48 px) no Desktop/Tablet e md (40 px) no Mobile. Formulário cresce em fluxo, sem rodapé fixo.

Reutilizados Spectra Input, Radio, Button, StatusBadge, Dialog (com IconButton interno) e Toast, PageHeader e UserList aprovado nos retornos. Tokens de espaçamento, borda, cores, raios e tipografia existentes; Inter/Barlow Condensed carregadas pelas fontes locais aprovadas. Nenhuma fonte, dependência ou asset externo novo.

Correções aprovadas em relação às ilustrações: título EDITAR USUÁRIO em todas resoluções, sobrenome opcional, e-mail somente leitura, somente Aluno/Administrador, mensagens com “usuário”, totais coerentes e remoção efetiva do registro apenas em memória. Confirmações de função, descarte e status, motivos dos bloqueios e resultado incerto são extensões de produto autorizadas, ausentes dos frames originais. Textos auxiliares aumentam a altura dos painéis e da página. Botões finais sm (32 px) no Mobile e md (40 px) nas demais resoluções, conforme os frames. Toasts de estado ficam em fluxo, sem cobrir campos. Retrato da fixture é um avatar ilustrativo neutro embutido, não a foto de pessoa usada no Figma. Upload aceita somente PNG/JPEG; o avatar inicial não é um arquivo enviado.

## Arquitetura e regras de produto

Controller próprio `createEditController`, sem reutilizar o controller de cadastro. Estado inicial capturado na montagem; fixture remonta por cenário. Callbacks explícitos `save`, `disable`, `reactivate`, `delete`, `onReturn`, `onConfirmed`, exclusivamente sintéticos. Não são contratos de RPC/backend. `save` recebe apenas `displayName` e `role`; e-mail e foto não entram no payload. Foto permanece no draft local e no registro de memória da fixture após confirmação.

`adaptUserRegistration` e `validatePreviewPhoto` são importados sem modificar seus arquivos. Nome obrigatório, sobrenome opcional, trim, nome completo composto com espaço, até 200 unidades JavaScript e sem controles. E-mail existente readOnly, selecionável e copiável, identificado por label e ajuda; não fica disabled. Não há alteração de identidade. Partes do nome são explícitas nas fixtures; origem contratual de nome/sobrenome reais continua dependência futura, sem split automático ou schema novo.

Política aprovada para correção de e-mail: desativar a conta anterior, excluir respeitando integridade e cadastrar nova conta com endereço correto, convite, senha e ativação normais. Esse fluxo não é implementado aqui. Exclusão física versus lógica continua pendente. Contas com convite pendente exigem cancelamento seguro de convite futuro antes de permitir esse caminho.

Foto: existente ou ausente, substituição e remoção locais, PNG/JPEG até 2 MiB. Validador anterior verifica extensão/MIME/assinatura/tamanho; novo invólucro controlado verifica decodificação antes de substituir e mantém foto anterior quando rejeita. Object URLs de validação revogadas em finally; de exibição revogadas na troca/remoção/desmontagem. Geração invalida leituras antigas; resultados recebidos durante operação bloqueada não aplicam foto. Arquivo não sai do navegador, nenhum upload/storage/persistência. Apenas recursos de prévia local pertencem ao componente; File confirmado fica em memória na fixture até reiniciar/fechar.

Função: Aluno/Administrador. Mudança exige diálogo ao salvar, com função anterior e nova; cancelar/fechar/Escape preserva draft sem aplicar. Própria função e função do último administrador ativo bloqueadas, mantendo edição cadastral permitida. Contexto sintético explícito `ownAccount`/`lastActiveAdministrator` é injetado; não é inferido de IDs, role visual ou contagem e não constitui autorização.

Estados internos preservados:

- `active`: Ativo; desativação elegível com confirmação; exclusão bloqueada.
- `disabled`: Inativo com motivo administrativo; reativação e exclusão elegíveis, cada uma com confirmação e callback próprio.
- `pending_invitation`: Inativo com explicação de convite/senha ainda não concluídos; reativação manual e exclusão direta bloqueadas. Não vira disabled e não simula aceitação administrativa de convite.
- Desconhecido: Estado desconhecido; ações de ciclo de vida bloqueadas.

Própria conta não pode ser desativada/excluída. Último administrador ativo não pode ser removido do conjunto ativo. As verificações são demonstrações locais; backend futuro terá de garantir autorização, concorrência, integridade e proteção transacional.

Salvar só fica disponível com draft válido diferente do inicial/último confirmado. Alterações revertidas deixam de contar como pendentes. Foto participa da detecção por identidade do recurso local; validação de nomes usa regras existentes. Trava síncrona bloqueia submissões duplicadas e operações concorrentes. Failed/rejected preservam draft e permitem tentativa manual; exceptions/resultados desconhecidos tornam-se uncertain. Uncertain não afirma sucesso, bloqueia edição, cancelamento e novas operações até reconciliação futura. Nenhum retry automático.

Cancelar limpo chama retorno; com alterações abre confirmação de descarte, permite continuar e não aplica draft descartado. Status/exclusão são independentes de Salvar: com draft pendente ficam bloqueados e orientam salvar ou descartar. Confirmação de status atualiza baseline em memória e permanece no editor com feedback; salvar/excluir retorna à UserList com Toast e dados atualizados/removidos em memória. Cancelar retorna sem mutação. Nenhuma rota operacional nova.

## Cenários e revisão humana

[Prévia local](http://127.0.0.1:4180/tests/browser/user-edit-fixture.html). Servidor isolado existente na porta 4180 reutilizado; prévias anteriores preservadas. Para iniciar somente se não estiver ativo:

```sh
env -i HOME="$HOME" PATH="$PATH" node node_modules/vite/bin/vite.js --config tests/browser/student-catalog.vite.config.ts --mode browser-lab --port 4180
```

Configuração aprovada sem alterações: envDir false/envPrefix vazio, loopback, CSP local e backend paths bloqueados. Não usar servidor operacional para a revisão.

Controles de demonstração em aside separado: aluno ativo/desativado/aguardando ativação, administrador elegível, própria conta administrativa, último administrador ativo, sem foto e estado desconhecido. Todos usam nomes/IDs fictícios e `example.invalid`. Resultado confirmed/rejected/failed/uncertain pode ser selecionado; “Manter processamento” + “Concluir processamento” demonstra espera. “Reiniciar cenário” cria instância independente e invalida promessa anterior com uncertain, sem afirmar reconciliação real. Tema pode ser alternado.

Roteiro curto para o designer:

1. Revisar Desktop 1400, Tablet 768 e Mobile 375 px em claro/escuro, incluindo transições e zoom real 150%/200%.
2. Editar nome, limpar sobrenome, reverter mudanças; conferir e-mail somente leitura e cópia por teclado.
3. Alterar função de outro usuário e salvar; conferir anterior/nova, cancelar confirmação e depois confirmar.
4. Conferir motivos dos bloqueios em própria conta, último administrador, convite pendente e estado desconhecido.
5. No aluno ativo, confirmar desativação; depois reativação; no desativado, confirmar exclusão e conferir lista vazia. Com alterações pendentes essas ações devem ficar indisponíveis.
6. Substituir foto por PNG/JPEG fictício, tentar arquivo inválido e remover; conferir preservação da foto nas rejeições.
7. Cancelar sem alterações; cancelar com alterações, continuar editando e descartar. Conferir retornos sem aplicar descartes.
8. Demonstrar os quatro resultados e processamento mantido. Falha/rejeição preservam dados; incerto bloqueia repetição. Conferir Tab/Shift+Tab, Escape, contenção e retorno de foco nos diálogos.

## Testes direcionados — PASS

`node --test tests/user-edit.test.ts`: **19/19 PASS**. E-mail fora do payload/readonly, sobrenome opcional, nome composto/inválido, dirty/reversão/baseline/foto removida, confirmação de função, próprias/último administrador, pending/desconhecidos, confirmações e callbacks de ciclo de vida, descarte, bloqueio de ações com draft, duplicatas/concorrência, failed/rejected, uncertain/exception/unknown, validador de foto e grafo de imports sem backend/transport/auth/storage/env.

## Navegador e responsividade — PASS

`tests/browser/responsive-user-edit.cjs`, Playwright do runtime já instalado e Chrome headless. **14/14 combinações PASS**: 375, 600, 601, 768, 1063, 1064, 1400 px × claro/escuro. Checa overflow da página, limites dos controles, posição/ordem DOM de painéis/campos, ações abaixo do conteúdo e transições.

Fluxos PASS: e-mail readOnly por teclado, dirty/reversão, confirmação de descarte com contenção de Tab/Escape/retorno de foco; seleção de função por Space e confirmação com funções anterior/nova; salvar retorna lista em memória; desativar/reativar/excluir; bloqueios dos quatro contextos restritos; foto PNG válida, rejeição por assinatura e por decodificação preservando imagem, remoção; resultados failed/rejected/uncertain; processamento mantido; retorno limpo e descarte sem aplicar.

Zero pageerrors e zero requisições externas observados pela instrumentação. Screenshots locais das três referências inspecionados pelo agente, sem sobreposição observada; não equivalem a aprovação humana nem comparação pixel a pixel. **Leitor de tela, contraste medido e zoom real 150%/200% não validados nesta rodada**; cores seguem tokens aprovados. Não foram feitas afirmações de auditoria universal de acessibilidade. Foco/diálogos usam o componente Spectra existente sem alterações.

## Typecheck — PASS

`node node_modules/typescript/bin/tsc -p tests/browser/tsconfig.user-edit.json --noEmit` e `npm run typecheck`: PASS.

## Lint — PASS com avisos preexistentes

`npm run lint`: exit 0, apenas dois avisos no-control-regex preexistentes em `server/cms/studentProvisioning.ts:120` e `server/cms/postgresStudentProvisioning.ts:19`, não modificados. Lint direcionado dos novos arquivos de implementação/testes: exit 0, sem avisos. Nenhuma dependência instalada.

## Arquivos e limites

12 arquivos novos: `src/features/user-edit/{edit.ts,UserEdit.tsx,EditPhoto.tsx,user-edit.css}`, `tests/user-edit.test.ts`, `tests/browser/{user-edit-data.ts,user-edit-fixture.tsx,user-edit-fixture.html,user-edit-fixture.css,tsconfig.user-edit.json,responsive-user-edit.cjs}` e este documento. Cadastro/listagem/catálogo/componentes/tokens/fontes não foram alterados; por isso as suítes anteriores não foram repetidas. Comparação Git com o commit-base confirmou preservação dos arquivos rastreados aprovados; índice permanece vazio.

Bloqueios operacionais permanecem explícitos: autorização real, proteção transacional do último administrador, revogação/reconciliação de sessões, cancelamento seguro de convites, identidade/e-mail, persistência/segurança de fotos e política/contrato de exclusão. Existência de `update_account` **não constitui autorização para uso operacional**. Nenhum enum ou contrato persistente novo, backend/auth/guard/route/migration/RLS/RPC modificado. Sem Supabase/GitHub/Vercel, contas/convites reais, upload/storage, Colima/Lima/Docker, fontes adicionais, commit/push/deployment. L-02F suspensa. Revisão humana e autorização de commit pendentes; prontidão de release não estabelecida.

## Refinamento visual após revisão humana — 2026-12-03

**Revisão humana: 43/47**. Categorias: visual/responsividade 4/8, dados 7/7, função/proteções 8/8, status/ciclo de vida 9/9, salvar/cancelar/feedback 10/10, acessibilidade/interação 5/5. Todos os comportamentos funcionais foram aprovados. Pendências apontadas: posicionamento de Desativar usuário nas três resoluções e Toasts de confirmação. Composição final e zoom real 150%/200% ainda aguardam revisão do designer. Este registro complementa, sem apagar, os resultados da implementação inicial acima.

### Consulta Figma e diagnóstico

Reconsulta autorizada em leitura dos 14 frames pertinentes: ativos `1120:11932`, `1183:28750`, `1158:13545`; inativos `1123:12125`, `1183:28841`, `1160:16543`; reativação `1126:12288`, `1183:28795`; modificação `1126:12637`, `1183:28712`, `1160:16194`; exclusão `1126:13043`, `1183:28731`, `1160:16863`. Links permanecem na tabela de referências deste documento. Contextos e screenshots obtidos; nenhum arquivo Figma/Spectra alterado.

Causa do botão: a composição inicial colocou badge, explicação e ação em blocos sucessivos, com espaçamentos independentes e padding padrão do Button. Figma agrupa status e ação: Desktop/Tablet em coluna, alinhados à esquerda, com gap spacing/2 (8 px); Mobile em uma mesma linha com justify-between. Button Tertiary Small tem 32 px e não apresenta recuo horizontal nessa composição. O bloco de exclusão mostra explicação antes do botão.

Correção: `edit-status-heading` agrupa badge e ação. Desktop/Tablet: ação logo abaixo, gap 8 px; Mobile: ação à direita do status. Somente padding horizontal desta instância foi ajustado, sem alterar o Button Spectra. Reativar segue a mesma composição; Excluir permanece em bloco separado depois de sua explicação. Mensagens de motivos e aria-describedby foram preservados. Controller, elegibilidade, confirmações, callbacks e contratos não mudaram.

Causa do Toast: o componente Spectra não oferece propriedade de ancoragem nem container de viewport; ele recebe className/ref e renderiza no local escolhido pelo consumidor. O editor o inseria no fluxo após o contexto; a fixture o inseria antes de main ao retornar. Assim, os dois callsites não tinham uma superfície local de posicionamento. Não é defeito do componente compartilhado.

Desktop: frames mostram Toast de 484 px no topo direito do conteúdo, cerca de 5 px abaixo da navegação e margem direita próxima de 48 px. Correção local posiciona os Toasts de sucesso nesse canto da superfície sintética, abaixo dos controles da fixture. A fixture não simula a navegação global; a origem é a superfície de produto após o aside. Mobile: frames de retorno mostram topo 72 px (64 px de navegação + 8 px) e margens laterais próximas de 16 px. Aplicado topo 8 px da superfície e gutters 16 px. Há reserva dinâmica de altura via ref/ResizeObserver para não cobrir título/controles; difere da sobreposição ilustrativa do título no screenshot Mobile, em favor da ausência de perda de conteúdo solicitada. Nenhum Toast compartilhado, token ou outra página foi alterado. Feedback de falha/incerteza permanece em fluxo, preservando sua interação aprovada.

**Ambiguidade Tablet — NÃO RESOLVIDA:** os três frames Tablet de sucesso (`1183:28795`, `1183:28712`, `1183:28731`) contêm Toast em `left=866 px`, `width=484 px`, fora dos frames de 768 px. Screenshots não exibem a mensagem. Não é possível inferir daí margem ou ancoragem Tablet. Foi solicitada orientação explícita ao designer; enquanto não houver resposta, o Toast Tablet permanece em fluxo no posicionamento anterior. Não se declara a correção Tablet concluída nem aderência desse Toast ao Figma. Variante Mobile de reativação continua não localizada; o mesmo slot dos retornos Mobile foi aplicado ao feedback de sucesso do editor, sujeito à revisão humana.

### Revalidação técnica

- Testes existentes: **19/19 PASS**.
- Navegador: **14/14 combinações PASS**, mesmas sete larguras × dois temas; fluxos funcionais aprovados reexecutados sem falhas.
- Acrescentadas verificações geométricas no teste responsivo existente: ação de status com 32 px e sem recuo horizontal, gap 8 px e alinhamento no Desktop/Tablet, mesma linha no Mobile; ativo e inativo. Toasts após salvar, reativar e excluir conferidos em 375/1400 px: dentro do viewport, Desktop 484 px/margem direita 48 px, Mobile margens 16 px e espaço reservado sem cobrir título. Tablet conferido quanto a layout/overflow, **sem aprovação do posicionamento do Toast**.
- Typecheck geral e direcionado: PASS.
- Lint geral: exit 0, apenas os mesmos dois avisos preexistentes do servidor. Nenhum componente compartilhado ou dependência alterada; suítes dos incrementos anteriores não repetidas.
- Screenshots locais 375/768/1400 inspecionados pelo agente; não substituem revisão humana nem zoom real. Não houve validação por leitor de tela ou nova medição de contraste.

Arquivos deste refinamento: `src/features/user-edit/UserEdit.tsx`, `user-edit.css`, novo `feedback.ts` (mede somente a reserva local da notificação), `tests/browser/user-edit-fixture.tsx`, `responsive-user-edit.cjs` e este documento. Não houve alteração de `edit.ts`, `EditPhoto.tsx`, fixtures de dados, contratos ou arquivos dos três incrementos encerrados. O lote passa a conter 13 arquivos novos no total, ainda sem commit. Índice permanece vazio; arquivos preexistentes não relacionados preservados.

Aguardar definição do Toast Tablet, revisão visual final Desktop/Tablet/Mobile e zoom 150%/200%. Nenhum commit, push, deployment, acesso operacional, instalação ou retomada de L-02F. Limitações de sincronização e de integração operacional anteriormente registradas permanecem.

## Alinhamento final dos painéis — 2026-12-03

Intervenção pontual solicitada após o designer considerar os demais elementos visualmente alinhados. Não havia screenshot efetivamente disponível nesta mensagem; a execução seguiu as instruções explícitas e as referências já consultadas, sem nova consulta ou modificação do Figma.

### Painel de status

Causa: status e bloco de campos compartilhavam a primeira linha do grid, cujo início incluía o label Nome. A borda do painel alinhava ao label, não ao contorno do campo.

Correção estrutural: no Desktop/Tablet, o label Nome ocupa uma linha própria do grid, associado ao input por htmlFor/id. Input Spectra existente usa showLabel=false nessas resoluções para evitar duplicação; no Mobile conserva seu label nativo. Campos e painel começam juntos na linha seguinte, de modo que as bordas renderizadas coincidem. Espaço label/campo conserva spacing/2 (8 px) do Input, e a distância entre painéis usa spacing/6 (24 px). Nenhuma margem negativa, offset medido em JavaScript ou compensação por resolução foi adicionada ao alinhamento. Mobile mantém a composição empilhada anterior.

Padding superior do status explicitamente fixado em `var(--spacing-6)`, 24 px, preservando o padding que já vinha do painel compartilhado local. Botões, variantes, alturas e agrupamento da rodada anterior mantidos. Mesma composição para ativo e inativo.

### Label Função

Causa confirmada: o legend nativo do fieldset interrompia a borda e renderizava o texto sobre ela. Preservados fieldset, legend “Função”, disabled, nome de grupo e radios Spectra. Legend fica apenas visualmente oculto e fora do fluxo; texto equivalente visível dentro do painel recebe aria-hidden para não duplicar o nome acessível. Borda superior contínua. Texto usa tokens Label/LG (família, tamanho, peso e line-height), com padding existente spacing/6 vertical e spacing/4 horizontal. Nenhuma alteração no componente Radio ou nos contratos/callbacks.

### Revalidação

19/19 testes existentes PASS. Typecheck geral e direcionado PASS. Lint geral exit 0, apenas os dois avisos preexistentes no-control-regex do servidor; lint direcionado sem avisos.

14/14 combinações resolução/tema PASS (sete larguras anteriores × claro/escuro), verificando ambos os estados ativo/inativo em cada combinação. Asserções adicionais no teste responsivo existente medem: borda do painel versus `.spectra-input__field` (tolerância inferior a 1 px em Desktop/Tablet), padding-top computado 24 px e token spacing/6, label visível integralmente dentro da borda de Função, legend preservado e exatamente um grupo acessível chamado Função. Verificações anteriores de botões, Toasts Desktop/Mobile, teclado, função por Space, foco/diálogos e fluxos funcionais mantidas e aprovadas. Screenshots locais inspecionados, sem equivaler a revisão humana. Zoom real e leitor de tela não foram revalidados.

Arquivos alterados nesta rodada: `src/features/user-edit/UserEdit.tsx`, `user-edit.css`, `tests/browser/responsive-user-edit.cjs` e este documento. Controller, foto, feedback/Toast, fixture e dados não foram modificados. Os três incrementos encerrados permanecem intactos; nenhum arquivo rastreado foi alterado, índice vazio. Nenhum commit/push/deployment ou acesso operacional. Toast Tablet permanece sem definição e sem alteração de posicionamento. Aguardar aprovação visual humana final.

## Decisão definitiva do Toast Tablet e revisão complementar — 2026-12-03

**Revisão humana complementar: 11/11 critérios aprovados**, incluindo **zoom real de 150% e 200%**, conforme evidência fornecida pelo designer. A única pendência remanescente era o Toast Tablet. Esta seção substitui o estado de indefinição registrado no histórico acima; não altera os resultados históricos nem afirma aprovação humana antecipada desta última correção.

Orientação definitiva: **canto SUPERIOR DIREITO**, margem direita **24 px (`spacing/6`)**. Qualquer orientação anterior de canto inferior direito é um erro de digitação e fica expressamente substituída. Não houve nova consulta nem alteração do Figma.

Correção somente na composição local, no breakpoint Tablet existente de **601–1063 px**: Toast de sucesso absoluto no topo direito, largura de 484 px limitada à área disponível, margem direita spacing/6 e afastamento superior igual ao Desktop (`spacing/1 + stroke/default`, 5 px no tema atual). A superfície de produto começa após os controles da fixture; a fixture não desenha uma navegação global. Em uma superfície após navegação de 64 px, esse afastamento corresponde a 69 px do topo da tela. A regra usa a mesma origem vertical do Desktop, sem confundir os controles de demonstração com navegação.

Aplicada a editor e retornos sintéticos à listagem. No editor, desconta-se somente o padding já existente de main para alcançar a mesma origem da superfície; nos retornos, a referência é a própria superfície externa. Desktop/Mobile e reserva de altura Mobile não foram alterados. Toast Spectra, callbacks, regras, controllers, contratos, backend e demais elementos visuais intactos.

### Validação direcionada do posicionamento — PASS

Novo `tests/browser/user-edit-toast.cjs`, usando Playwright existente e Chrome headless. **22 verificações PASS**:

- Reativação no formulário, retorno após salvar e retorno após excluir, em 375/768/1400 px × claro/escuro: 18 verificações.
- Limites Tablet 601/1063 px no formulário × claro/escuro: 4 verificações.

Medições: Toast inteiramente dentro da viewport, ausência de overflow horizontal, margem direita Tablet 24 px e token spacing/6, topo relativo à superfície 5 px, largura limitada; regressões Desktop com margem 48 px/largura 484 px e Mobile com margens 16 px/topo 8 px preservadas. Zero pageerrors observados. Não se repetiram os 19 testes nem toda a campanha responsiva/funcional, pois a alteração foi exclusivamente CSS e a validação ficou restrita ao problema corrigido.

### Typecheck — PASS

Typecheck direcionado `tsconfig.user-edit.json` e `npm run typecheck`: PASS.

### Lint — PASS com avisos preexistentes

`npm run lint`: exit 0, apenas os mesmos dois avisos no-control-regex preexistentes no servidor. Lint direcionado do novo teste: sem avisos.

Arquivos desta rodada: `src/features/user-edit/user-edit.css`, novo `tests/browser/user-edit-toast.cjs` e este documento. Comparação Git com a base confirmou ausência de alterações em arquivos rastreados e preservação dos três incrementos encerrados; índice vazio. Nenhuma instalação, serviço externo, conta/convite real, Colima/Lima/Docker, commit/push/deployment ou retomada de L-02F.

[Prévia local preservada](http://127.0.0.1:4180/tests/browser/user-edit-fixture.html). Toast Tablet tecnicamente corrigido e validado; aguardar **aprovação humana final antes do commit**. Permanecem as limitações de integração operacional, sincronização Figma e anúncio por leitor de tela anteriormente registradas. Não se declara prontidão de release.


## Encerramento definitivo da apresentação isolada — 2026-12-03

### Aprovação humana consolidada

- Revisão inicial: **43/47**.
- Revisão complementar: **11/11**.
- Correção final do Toast Tablet no **canto superior direito** expressamente aprovada pelo designer.
- Aprovação humana consolidada: **47/47**.
- **Zoom real 150% e 200% aprovado** em revisão humana.
- Nenhum ajuste visual ou funcional adicional solicitado.

O incremento está **encerrado exclusivamente no escopo de apresentação isolada**. Histórico, decisões de produto e referências do Figma foram preservados. As pendências visuais de etapas anteriores estão resolvidas pela aprovação final; não representam pendências atuais. Aprovação humana não equivale à qualificação operacional ou de release.

### Evidências técnicas e integridade

Última campanha completa, antes da correção exclusivamente CSS do Toast Tablet: **19/19 testes PASS**, **14/14 combinações resolução/tema PASS**, typecheck aprovado e lint sem erros, com dois avisos preexistentes. Esses resultados são históricos e não foram reapresentados como nova execução.

Última alteração: Toast Tablet com margem direita spacing/6 e origem vertical consistente com Desktop. Última validação direcionada: **22/22 verificações PASS** em `tests/browser/user-edit-toast.cjs`, cobrindo formulário/reativação, retorno após salvar e retorno após excluir em claro/escuro, regressões Desktop/Mobile e limites Tablet. Typecheck geral/direcionado PASS; lint geral exit 0 com os mesmos dois avisos preexistentes e lint direcionado sem avisos. Resultados conferidos nos registros desta sessão e no conteúdo final dos arquivos; nenhuma alteração funcional ou de testes posterior foi identificada. Não se repetiram testes, typecheck, lint ou campanhas de navegador neste encerramento, pois somente esta documentação foi consolidada.

Arquivos do incremento ainda estavam não rastreados; não existia hash histórico versionado para comparação com a validação. A conferência estática usa os conteúdos e alterações registrados nesta sessão. Snapshot local de hashes antes do encerramento permite conferir preservação de todos os demais arquivos durante esta rodada. `git diff` contra `c0e436a` estava vazio e o índice estava vazio. Nenhuma alteração desconhecida que comprometesse as evidências foi identificada.

### Commit local e lote explícito

Branch `staging/current-account`; mensagem `feat(cms): add responsive user edit presentation`. Um único commit local autorizado, com hash entregue no relatório final para evitar autorreferência. **14 arquivos** selecionados nominalmente:

- `docs/user-edit-presentation.md`.
- `src/features/user-edit/EditPhoto.tsx`, `UserEdit.tsx`, `edit.ts`, `feedback.ts`, `user-edit.css`.
- `tests/user-edit.test.ts`.
- `tests/browser/responsive-user-edit.cjs`, `user-edit-toast.cjs`, `tsconfig.user-edit.json`, `user-edit-data.ts`, `user-edit-fixture.css`, `user-edit-fixture.html`, `user-edit-fixture.tsx`.

Os 240 arquivos preexistentes não relacionados permanecem fora do commit, sem staging indiscriminado. Catálogo `3021d9d`, cadastro `ebd20ee` e listagem `c0e436a` preservados como ancestrais, sem alterações em seus arquivos. Nenhum push, deployment ou consulta a serviços externos.

### Consulta documental breve e próxima frente

Consultado em leitura o relatório persistente L02F64 em `/Users/fabianotomoda/.local/share/cms-staging-https/vm-provisioning-evidence/L02F64_CONTROLLED_DIAGNOSTIC_SUSPENSION_AND_CMS_RESUMPTION.md`, a documentação dos três incrementos anteriores e as rotas locais. Não foi localizado documento de roadmap com versão/identificadores inequívocos; a própria L64 registra essa ausência. `ROADMAP_LINKAGE = UNRESOLVED`; nenhum identificador inventado nem roadmap alterado. A auditoria antiga não prevalece sobre os requisitos obrigatórios da L64.

Contemplado na camada de apresentação: catálogo do aluno e seus estados/detalhes, cadastro unificado, listagem unificada e edição/ações sintéticas de alunos e administradores. O shell administrativo e fluxos Partners/Offers já existem; não se recomenda reconstruir CRUD ou repetir Batch1. Todo aluno ativo continua devendo visualizar todas as ofertas ativas/publicadas, sem segmentação.

Ainda pendentes no MVP operacional: ligação segura da gestão de usuários às rotas administrativas e autoridade real; área autenticada do aluno com leitor próprio mínimo e autorização server-side/SQL; provisionamento/convite/ativação e reconciliação reais; qualificação atual dos fluxos de Partners/Offers e qualificação integrada de release. Apresentações aprovadas não demonstram persistência, autenticação, atualidade de dados ou enforcement.

L-02F segue suspensa. A L64 registra G0 sem identidade confirmada dos recursos de recuperação, adequação da restauração e qualificação ambiental/runtime pendentes; também enforcement, integração e framing HTTP real ainda pendentes. Estratégia C continua direção preferencial suspensa e B contingência suspensa. Essas informações são documentais, sem nova inspeção de VM/discos, execução de comandos ambientais ou requalificação histórica.

**Próxima frente independente recomendada:** revisão/validação integrada estritamente sintética dos fluxos administrativos Partners/Offers já existentes, conforme a frente independente de validação apontada pela L64. Confirmar roteiro e escopo em nova autorização, reutilizando fixtures e componentes existentes, sem ligar repositories reais, mudar rotas operacionais ou reconstruir funcionalidades. Justificativa: as quatro apresentações de catálogo/usuários agora estão aprovadas; esse trabalho cobre a pendência de validação atual do painel e seus fluxos sem depender de retomar L-02F. Nada foi implementado ou executado dessa próxima frente.

Após o commit desta edição, os quatro commits locais de apresentação (catálogo, cadastro, listagem e edição) ficam à frente da referência **local** `origin/staging/current-account` em `52759e6`. Nenhum fetch foi realizado: a referência pode estar desatualizada e não prova o estado remoto atual. Os quatro continuam sem push nesta sessão; envio/risco de deployment automático exige decisão separada, não incluída no encerramento.

### Limitações preservadas

Continuam pendentes: autorização qualificada e garantias transacionais para própria conta/último administrador; revogação e reconciliação de sessões; aceitação/cancelamento seguro de convites; persistência/segurança de foto; origem contratual das partes do nome; política de exclusão física/lógica e integridade de contas; reconciliação de operações incertas. `update_account` não autoriza uso operacional. **Anúncio por leitor de tela não foi especificamente validado**. Aviso de sincronização do Figma permanece não resolvido.

Sem backend/auth/contratos/migrations/RLS/RPC alterados, operações reais de conta, convites, upload/storage, instalações, Colima/Lima/Docker, Supabase/GitHub/Vercel ou retomada de L-02F. Nenhuma prontidão operacional/de release declarada. Aguardar nova autorização antes de qualquer implementação futura.

## AP-01 — edição e resultados independentes — 16/12/2026

[AP-01 implementado e validado localmente](ap01-forms-and-stage-feedback.md), revisão visual humana PASS: aprovação consolidada de 30/30 critérios do AP-01, UX-01..05 integralmente aprovadas, sem ajustes, pendências ou observações. Uma ação Salvar conserva nomes separados e intenções keep/replace/remove; email ausente do contrato de mutação sintética e somente leitura. Somente foto dispensa escrita cadastral; no-op não escreve. O callback histórico displayName/role e o sucesso genérico foram substituídos nesta composição por resultado por etapa, sem alterar contratos operacionais. Dados confirmados sobrevivem a falha/incerteza da foto; disponibilidade/associação/armazenamento são distintos. Toast/Dialogs e destinos seguem UX-01..05; reabertura conserva evidências em memória. Layout, componentes, proteções e descarte preservados. AP-02/lifecycle, reenvio/reconciliação completos e integração não iniciados. Sem Figma/Spectra, staging/commit/push ou promoção dos bloqueios.
