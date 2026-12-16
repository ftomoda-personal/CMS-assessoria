# Cadastro unificado de usuários — apresentação isolada aprovada

Encerramento documental em2026-12-02. **Apresentação isolada concluída e aprovada; integração operacional pendente.**

## Aprovação humana consolidada

**31/31 critérios aprovados.** A revisão inicial de30/31 foi complementada pela revisão tipográfica final de6/6:

1. Barlow Condensed corretamente aplicada aos títulos.
2. Inter corretamente aplicada aos textos e componentes.
3. Pesos e tamanhos aderentes ao Figma.
4. Tipografia correta em claro e escuro.
5. Layout e espaçamentos preservados.
6. Ausência de overflow ou sobreposição com zoom de200%.

O designer não apresentou observações adicionais. Funcionalidades, estados sintéticos, responsividade, temas, teclado e zoom150%/200% foram aprovados pelo usuário. São verificações humanas, distintas dos testes automatizados; não representam conformidade integral com normas de acessibilidade ou prontidão de release.

## Decisões de produto e escopo concluído

Um formulário compartilhado, título “Adicionar usuário”, para **Aluno** e **Administrador**. Aluno é a função inicial; identificadores internos `student`/`administrator` preservados. Cadastro exclusivamente no painel administrativo e restrito a administradores devidamente autorizados na futura integração. **Sem autocadastro público no login.** A seleção de função representa intenção sintética, não autenticação, autorização ou concessão real de privilégios.

Nome e sobrenome separados na apresentação, e-mail, foto opcional, Radio de função, Cancelar e Salvar. Layout fluido com dados/foto à esquerda e função à direita, empilhado no mobile; componentes PageHeader, Input, Radio e Button existentes, ícone Upload de lucide-react já instalado e tokens semânticos preservados. Nenhuma alteração de header/menu ou do catálogo aprovado.

## Compatibilidade e limites

A adaptação compõe `firstName.trim()` e `lastName.trim()` com espaço em um único `displayName` do contrato existente, preservando nomes compostos/acentos. Não decompõe nomes completos, não cria campos de banco. Nome e e-mail obrigatórios; sobrenome opcional, porque o contrato anterior não o tornava obrigatório. Nome composto completo: até200 unidades JavaScript e sem controles U+0000–001F/U+007F. E-mail: trim, até254 e regex existente `^[^\s@]+@[^\s@]+\.[^\s@]+$`; sem case folding ou transformação de pontos/plus. Frontend não substitui validação do backend.

O validador server-side original é privado; `form.ts` espelha suas regras sem importar orquestrador no browser. `UserRegistrationForm` permanece no caminho `StudentRegistrationForm.tsx` para limitar renomeações. Recebe `initialValues`, `submitSynthetic` e `onCancel`. Driver capturado na montagem; uma nova instância troca o cenário. Não existe criação operacional de administrador neste incremento: tipos/RPCs preparados não são um serviço qualificado. Nenhuma factory de cadastro é ligada à UI.

Estados inicial/parcial, erros, pending, confirmed, rejected, failed e uncertain disponíveis. Salvar desabilitado enquanto inválido, pending, confirmed ou uncertain; hints e erros associados a campos permanecem acessíveis. Trava síncrona evita duplicatas. Failed/rejected preservam dados/função e permitem recuperação manual sintética, sem replay automático. Exceções/resultados desconhecidos são uncertain, sem afirmar criação ou não criação de conta e sem liberar novo envio. Confirmed informa somente conclusão da simulação, sem conta ou convite reais.

Cancelar usa callback explícito; na fixture desmonta o formulário e mostra abandono sintético sem nova URL. Pending/uncertain impedem cancelamento para não sugerir abandono seguro de operação não resolvida. Reset do painel cria cenário independente em memória. Política de alterações não salvas/cancelamento na aplicação real continua pendente.

## Foto exclusivamente local

Seleção por chooser ou drag/drop, prévia, substituição e remoção em memória de PNG/JPEG fictício, até2MiB (2×1024×1024bytes). Extensão/MIME/assinatura são conferidos e erro de decodificação descarta a prévia. **SVG e upload real fora do escopo.** Texto da UI informa somente os formatos suportados, sem promessa de SVG.

O limite é de prévia local, coerente com a referência de logo existente, não novo contrato de domínio/perfil. Arquivo/object URL nunca integram o payload de cadastro. Object URLs são revogadas ao substituir/remover/desmontar; leituras assíncronas antigas não substituem seleção nova. Sem storage, persistência, rede ou biblioteca nova. Isso não constitui pipeline seguro de upload para integração futura.

## Fontes oficiais locais e preservação

A divergência tipográfica anterior decorria de tokens corretos sem arquivos/@font-face na entrada isolada. Resolvida pela obtenção autorizada de WOFF2 oficiais **Google Fonts CSS2 → fonts.gstatic.com**, sem conversão local. Arquivos em `public/fonts/`:

- Inter v20 variável400–700, subsets Latin e Latin-ext.
- Barlow Condensed v13 estática500/600/700, cada peso nos subsets Latin e Latin-ext.
- Licenças completas SIL OFL1.1 de ambas as famílias, com copyrights originais, obtidas do repositório oficial google/fonts.
- `fonts.css`, com8 @font-face, pesos/unicode-range oficiais e caminhos locais; `README.md`, com URLs oficiais, tamanhos e SHA-256.

WOFF2:205868bytes; diretório completo:221418bytes. Cobertura inclui caracteres precompostos de português, acentos e cedilha. Outros alfabetos e itálicos não fazem parte deste lote.

Somente a fixture de usuários carrega `/fonts/fonts.css`. Tokens e estratégia de carregamento da aplicação principal e do catálogo permanecem intocados. Assets podem ser adotados de forma compartilhada somente sob autorização específica.

## Últimos resultados automatizados e revisão local

### Testes direcionados — PASS

`node --test tests/student-registration.test.ts`: **15/15**, zero falhas. Preservados os dez testes anteriores com expectativas afetadas ajustadas e adicionadas regressões para composição do nome, funções, Salvar e validação de fotos. Cobertura inclui validação, não despacho inválido, pending/duplicatas, quatro resultados, recuperação, uncertain, mensagens seguras e grafo sem clientes Auth/backend/storage. Usa componentes reais instalados.

### Typecheck direcionado — PASS

`node node_modules/typescript/bin/tsc -p tests/browser/tsconfig.student-registration.json --noEmit`: exit0.

### Lint direcionado — PASS

`node_modules/.bin/oxlint src/features/student-registration tests/student-registration.test.ts tests/browser/student-registration-data.ts tests/browser/student-registration-fixture.tsx`: exit0, sem avisos.

Os resultados acima são os da última rodada de implementação/fontes. **Não foram repetidos no encerramento**, porque arquivos funcionais, testes e assets permanecem inalterados desde essa validação; somente este documento foi consolidado.

### Evidências de navegador já obtidas

Conferidos seleção por teclado, pending, rejeição preservando valores/função, uncertain bloqueado, callback de Cancelar e sucesso sintético para Aluno. PNG fictício2×2 foi selecionado, decodificado em blob URL e removido; arquivo temporário excluído e fora do lote. Substituição por chooser/drag-drop não tiveram campanha própria de navegador; cleanup está no componente. Nenhum dado/credencial real foi usado.

Com fontes locais: inventário observou downloads de Inter Latin variável e Barlow Condensed Latin500 em127.0.0.1:4180; FontFaceSet.status=loaded. Check retornou true para Inter400/500/600/700 e Barlow500 com “João Conceição açúcar ação São Luís ÀÉÍÓÚ ÂÊÔ ÃÕ Ç ç”. Barlow600/700 permanecem lazy, disponíveis mas não usados pelo título atual. Body/input Inter14px400, labels/botões Inter14px600, título Barlow Condensed32px500, confrontados com recursos efetivos e screenshots. Não houve instrumentação de fonte de plataforma por glifo nem auditoria universal de Unicode.

Sem overflow observado em375px claro/escuro,768px escuro e1400px claro; zero recursos externos no inventário da página e zero erros/avisos de console. Inventário não é captura integral de tráfego do host. Revisão humana final de tipografia/layout/zoom200% complementa essas evidências.

## Prévia preservada

http://127.0.0.1:4180/tests/browser/student-registration-fixture.html

Na raiz do projeto com Node24 e dependências já disponíveis:

```sh
env -i HOME="$HOME" PATH="$PATH" node node_modules/vite/bin/vite.js --config tests/browser/student-catalog.vite.config.ts --mode browser-lab --port 4180
```

Configuração isolada existente, sem alterá-la: env/prefixo VITE desabilitados, loopback, CSP local e rotas backend recusadas. Não usar `npm run dev` ou configuração genérica. O painel “PRÉVIA SINTÉTICA — SOMENTE DADOS FICTÍCIOS — SEM BACKEND” é exclusivo da fixture; ambos os papéis usam o mesmo driver. Ctrl+C no terminal original encerra. Nenhuma rota operacional/Auth foi habilitada.

## Revisão final e commit local

Branch esperada confirmada: `staging/current-account`. Commit aprovado do catálogo `3021d9d84d2b9c832fe9a96fe7ad4a88659f3b78` preservado como ancestral. Um único commit local autorizado, mensagem `feat(cms): add unified user registration presentation`; hash entregue no relatório final para evitar autorreferência no commit. **Sem push ou deployment; nenhum acesso GitHub/Supabase/Vercel nesta etapa.**

Lote de24 arquivos, selecionados explicitamente:

- Este documento.
- `src/features/student-registration/`: `StudentRegistrationForm.tsx`, `form.ts`, `student-registration.css`, `ProfilePhotoPreview.tsx`, `photo.ts`.
- `tests/student-registration.test.ts`.
- `tests/browser/`: `student-registration-data.ts`, `student-registration-fixture.tsx`, `student-registration-fixture.html`, `student-registration-fixture.css`, `tsconfig.student-registration.json`.
- `public/fonts/`: `fonts.css`, `README.md`; `inter/OFL.txt` e2 WOFF2 variáveis; `barlow-condensed/OFL.txt` e6 WOFF2 estáticos, identificados nominalmente no README de proveniência.

Revisão de escopo satisfatória: apenas arquivos do incremento; sem credenciais/dados de usuários reais, arquivos temporários ou imagens de teste. Notices públicos dos autores das fontes preservados conforme as licenças. Integridade dos assets conferida contra hashes existentes. A checagem de whitespace apontou apenas espaços finais presentes nos dois OFL oficiais; preservados para manter bytes/hashes originais. Demais arquivos sem erros de whitespace. Nenhuma alteração em Auth/guards/backend/schema/migrations, estratégia principal de fontes ou catálogo. Índice inicialmente vazio, arquivos rastreados sem modificações. Os240 arquivos preexistentes não rastreados de outras frentes ficaram fora do lote e preservados. Nenhum git add indiscriminado, force push ou alteração de histórico.

## Roadmap e próxima recomendação

ROADMAP_LINKAGE=UNRESOLVED. Frente funcional inequívoca: cadastro de alunos/administradores, **somente apresentação**. Nenhuma referência numérica de roadmap local foi localizada; não se inventou identificador nem se marcou cadastro/gestão operacional como concluído.

Recomendação única: **listagem unificada somente leitura de usuários com dados sintéticos**, como próximo passo visual de gestão. Reutilizar Table/StatusBadge/PageHeader, AccountRole/AccountStatus, contratos de nome/e-mail e as fontes locais já disponíveis. Escopo proposto: nome, e-mail, função e estado da conta, com loading/vazio/erro e ambas as funções, sem ações mutadoras ou integração de navegação autenticada. Critérios: conteúdo fictício seguro e explícito, sem segmentação arbitrária; distinção de estados; responsividade, temas, teclado e mensagens acessíveis; nenhuma consulta, criação, edição/exclusão, convite ou concessão real. Dados injetados permitem implementação independente de L-02F, sem dependência ambiental nova.

Decisões necessárias antes do próximo escopo: confirmar colunas/ordem e referência visual, rótulos dos estados e necessidade de busca/filtros/paginação. Esses recursos não estão implicitamente aprovados. Listagem real e qualquer gestão mutadora dependem de autoridade administrativa, projeção autorizada, backend e qualificação próprios. Nenhuma implementação iniciada neste encerramento.

## Limitações preservadas e classificação

Integração operacional, autorização, backend, armazenamento, criação real de contas, entrega de convites e release **não concluídos**. Sem L-02F ou alteração de recursos ambientais; diagnóstico permanece suspenso. MVP integral preservado: painel administrativo, cadastro/gestão de alunos e administradores, área autenticada de alunos e todas as ofertas ativas/publicadas visíveis a todo aluno ativo, sem segmentação.

USER_REGISTRATION_PRESENTATION = COMPLETED
HUMAN_REVIEW = 31_OF_31_APPROVED
HUMAN_TYPOGRAPHY_REVIEW = 6_OF_6_APPROVED
LOCAL_VALIDATION = PASS
ROADMAP_LINKAGE = UNRESOLVED
LOCAL_COMMIT = AUTHORIZED_SINGLE_COMMIT
PUSH = NOT_EXECUTED
BACKEND_INTEGRATION = NOT_IMPLEMENTED_IN_THIS_INCREMENT
REAL_ACCOUNT_CREATION = NOT_EXECUTED
INVITATION_DELIVERY = NOT_EXECUTED
AUTH_DIAGNOSTIC = SUSPENDED
MVP_SCOPE = PRESERVED
RELEASE_READINESS = NOT_ESTABLISHED

## AP-01 — contratos sintéticos e feedback por etapa — 16/12/2026

[AP-01 implementado e validado localmente](ap01-forms-and-stage-feedback.md), revisão visual humana PASS: aprovação consolidada de 30/30 critérios do AP-01, UX-01..05 integralmente aprovadas, sem ajustes, pendências ou observações. O formulário agora usa gateway sintético por etapa e conserva nome/sobrenome separados; a descrição histórica do callback displayName e fotografia fora da solicitação não descreve esta composição nova. Nomes compostos, sobrenome/foto opcionais, função, validações e layout preservados. Toast simples e Dialog de ressalvas/indeterminação seguem UX-01..05; cadastro confirmado retorna à lista, incerto mantém bloqueio. Foto não impede convite elegível (RN-09); envio aceito não prova entrega/ativação/admissão. Nenhuma integração real, autorregistro, alteração Figma/Spectra ou versionamento executados. Bloqueios operacionais preservados.
