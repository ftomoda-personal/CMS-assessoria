# Leitor estudantil contido do catálogo

07/12/2026 — **STUDENT_CATALOG_READER = IMPLEMENTED_CONTAINED**.

Implementação em fonte concluída no escopo contido e verificações locais aprovadas. Não é aprovação PostgreSQL dinâmica, Auth, RLS, canal, integração, operação ou release. `ACCESS_LOCAL_QUALIFICATION = BLOCKED`, os 21 cenários integrados NOT_EXECUTED e a suspensão ambiental/L-02F permanecem.

## Arquitetura e fronteira de autoridade

`server/cms/studentCatalog.ts` exporta `createStudentCatalogReader`, desconectado de HTTP, ambiente, SDK e credenciais. A chamada pública aceita somente headers e AbortSignal, nunca aluno, papel ou estado escolhidos no request. A composição confiável deve fornecer o serviço existente de conta atual, que verifica o bearer original com Auth. O leitor só prossegue para aluno ativo cuja projeção própria tenha shape válido; administrador não recebe acesso estudantil presumido. Dependências injetadas são server-only; respostas sintéticas dos testes não são prova de Auth/admissão.

O segundo estágio executa a consulta exata e parametrizada de `server/cms/studentCatalogQuery.ts` através de `readSnapshot`. Essa dependência deve ser vinculada futuramente a um canal estudantil qualificado e retornar somente após execução completa/confirmada da consulta, sem truncamento. Não há binding concreto nem privilégio novo. Sem dependências, o leitor retorna unavailable, sem fallback. O canal atual de conta própria, que só executa sua função privada, **não** foi ampliado para ler tabelas ou reutilizado para o catálogo.

Uma única instrução SELECT reavalia conta/membership e lê a coleção no mesmo snapshot. O ator verificado é o único parâmetro SQL e só seleciona sua conta; não filtra/segmenta ofertas. Conta inexistente, pending_invitation, disabled, administrador, identidade divergente ou membership administrativa conflitante não podem produzir catálogo estudantil. Resposta inválida, status desconhecido, fonte incompleta por contrato, timeout/cancelamento ou erro ficam indisponíveis; nenhuma resposta anterior é armazenada ou reaproveitada.

O resultado da consulta é um envelope interno: ator, projeção mínima de conta/membership e ofertas com flags necessárias à verificação. Esse envelope não é o DTO do aluno. O leitor valida o snapshot e produz uma allowlist nova, sem spread de objetos de banco/conta. A decisão vale para essa leitura/snapshot, não é autorização reutilizável nem garantia de cancelamento retroativo após revogação concorrente.

## Elegibilidade cumulativa e temporal

A consulta exige conta student/active sem membership administrativa, parceiro `available IS TRUE`, oferta não excluída, enabled, published_at não nulo e `public.offer_effective_status(o) = 'active'`. Essa função SQL existente continua sendo a única fonte de status temporal, incluindo datas e fuso contratados. Não foi criado relógio/status estudantil alternativo. Datas agendadas passadas sem published_at continuam rascunho/não publicadas; não há ativação automática por passagem de data.

A validação server-side adicional exclui flags explicitamente incompatíveis mesmo se um adapter retornar uma linha indevida. Estado desconhecido ou ausência de prova obrigatória falha fechado para o conjunto, em vez de presumir elegibilidade. Publicação precisa ter representação válida de timestamp, sem usar a data para recalcular elegibilidade. Registros duplicados ou conteúdo obrigatório incoerente tornam o resultado indisponível. Campos opcionais respeitam o DTO existente: subtitle null vira undefined; não se inventa substituto visual.

Dois alunos ativos devem receber o mesmo conjunto completo de ofertas elegíveis, ordenado por id pela consulta, sem aluno/turma/grupo na seleção de ofertas. O cumprimento real depende de um canal cujo RLS/privilégios não oculte ou amplie dados indevidamente; callback e array sintéticos não provam isso.

## Projeção autorizada e apresentação

Cards e modal `StudentCatalog.tsx` foram conferidos em fonte: usam nome textual do parceiro, título, subtítulo e descrição. `CatalogOffer` também requer identificador e observações de status/publicação. Saída exata:

| Campo | Origem/finalidade |
|---|---|
| id | UUID da oferta, chave pública da coleção |
| partnerName | Nome textual do parceiro no card/modal |
| title | Título |
| subtitle | Subtítulo opcional |
| description | Descrição/conteúdo de utilização já exibido |
| status | Sempre active em resultado ready, observação autoritativa validada |
| publishedAt | Timestamp de publicação do contrato existente |

Não incluídos: partner_id, conta/membership/identidade do aluno, e-mail, audit/journal/histórico, flags internas, credenciais, campos de administração ou ofertas não elegíveis. Logo/imagens/website/links/cupom/datas adicionais não são consumidos pelo catálogo aprovado e não foram inventados. Se forem desejados no produto, precisam de decisão própria; não foram omitidos silenciosamente de uma interface que os utilizasse.

`studentCatalogPresentation` adapta ready para o `StudentCatalogState` existente; indisponibilidade vira error e negações viram unavailable, sempre sem ofertas. Sem alteração visual, layout, cards/modal, Spectra ou componentes existentes. A rota /student e endpoints não foram conectados; fixtures não são fallback de produção.

## Persistência e contenções

Não foi necessária migration: a fonte contém somente SELECT parametrizado sobre o schema existente. Não se criaram funções de banco, SECURITY DEFINER, views, triggers, policies ou default privileges. Logo não há novo EXECUTE implícito de PUBLIC. Nenhum grant para PUBLIC/anon/authenticated/service_role/runtime. I-01 e RPC de disponibilidade continuam contidos e intocados.

O SQL não é o reader administrativo que lê tudo e filtra no browser. A filtragem/projeção ocorre no servidor/banco e a saída é novamente reduzida no serviço. Não há seleção `*`. A callback readSnapshot não define sozinha uma autorização: futuramente é necessária decisão explícita sobre principal e acesso às contas/negócio, com mínimos privilégios e RLS, sem ampliar o reader atual nem usar owner/service_role como substituto operacional.

## Verificações executadas

| Natureza | Execução/resultado | Limite |
|---|---|---|
| Unitária/sintética e estática direcionada | `node --test tests/student-catalog-reader.test.ts tests/student-catalog.test.ts`: **42 PASS, 0 FAIL, 0 SKIP** | Inclui serviço com dependências sintéticas, renderer real existente em memória e inspeções de fonte; não Auth ou SQL real |
| Regressão da fronteira reutilizada | `node --test tests/cms-current-account.test.ts`: **35 PASS, 0 FAIL, 0 SKIP** | Identidade/HTTP sintéticos; não canal operacional |
| Typecheck produto/server | `npm run typecheck`: PASS | Fonte e tipos, não execução de SQL |
| Typecheck dos novos testes | tsc 6 com --ignoreConfig e flags explícitas para os dois novos arquivos de teste: PASS | Primeira invocação sem --ignoreConfig parou por TS5112, antes de analisar os arquivos; comando ajustado sem mudança de produto |
| Lint | `npm run lint`: PASS, mesmos dois avisos no-control-regex preexistentes em studentProvisioning/postgresStudentProvisioning | Nenhum aviso novo |
| Whitespace e preservação | PASS para arquivos do incremento; nenhuma migration histórica alterada | Inspeção local |

**77 testes locais executados e aprovados** nos dois grupos disjuntos. Não se executou campanha histórica completa. Casos novos cobrem: ativo/elegível; ausência/pending/disabled/admin/identidade/membership; estados e flags desconhecidos; parceiro inativo; rascunho/inativa/agendada/expirada/excluída; data passada sem publicação; igualdade para dois alunos; allowlist/remoção de extras administrativos; fonte falha, cancelamento/deadline e resposta tardia; default indisponível; nenhuma vinculação HTTP/rota e nenhum grant/DDL no SQL. A classificação estática e sintética desses casos não foi promovida a operação.

## PostgreSQL preparado, não executado

`tests/integration/local-access/student-catalog-postgres.test.ts` está preparado e **NOT_EXECUTED** nesta intervenção. Exige autorização futura, banco descartável exato `cms_student_catalog_test`, host fixo 127.0.0.1/porta explícita e senha sintética, com Auth oficial e as três migrations selecionadas previamente aplicadas. Só executa quando `CMS_STUDENT_SQL_RUN=authorized-local`; não prepara ambiente, cria banco, aplica migrations ou altera grants. Fixtures e mutações de setup ficam em transação/ROLLBACK, preservando guards.

Quatro grupos preparados: igualdade do conjunto e agendamento sem publicação; pending/disabled; parceiro/oferta inativos; conta ausente/membership conflitante. Importam a consulta real da implementação, sem duplicá-la ou substituir offer_effective_status. Exercitam SQL como owner de setup, **não** qualificam RLS/principal operacional, fluxo Auth ou ativação. Não houve teste SQL dinâmico nesta intervenção; inclusive o preparo pode exigir correção futura por um resultado real, sem presumir PASS.

## Exposição futura e limitações

Antes de qualquer exposição: aprovar canal/principal estudantil restrito e protocolo de leitura completa; qualificar sua identidade/TLS/ACL/RLS e parâmetros por ambiente; executar os testes PostgreSQL e negativos de acesso direto; demonstrar status/conta/membership do mesmo snapshot; medir conjunto completo e ausência de segmentação; qualificar Auth/admissão/revogação e composição integrada; só então autorizar rota/canal e release separadamente. RLS que devolve subconjunto vazio não pode ser interpretada como catálogo completo sem esse contrato qualificado. A conta atual prévia não basta para autorizar uma leitura posterior sem a revalidação SQL.

Nenhum ambiente iniciado, certificado gerado, dependência instalada, remote acessado, migration aplicada ou contenção removida. Preparação ambiental integrada permanece suspensa. Cadastro administrativo sem signup público, convite automático, senha inicial/ativação válidas, não reativação por convite antigo/reset, gestão e proteções da própria conta/último admin continuam obrigatórios e não foram implementados por este incremento.

Próxima intervenção única recomendada: revisão técnica do incremento contido e decisão do contrato de canal/principal estudantil antes de qualquer binding, mantendo a suspensão ambiental. Não iniciar nova infraestrutura, ampliar grants ou alegar R5 operacional automaticamente. Aguardar revisão antes de commit/push ou outra intervenção.

## Estado final do repositório

Branch `staging/current-account`, HEAD `141bf85f7a3a71e1fe99f1ba7c6b3c5c2f4a880d`, índice vazio. Cinco arquivos novos: este documento, dois módulos server e dois arquivos de testes. Atualizados pontualmente somente roadmap e estratégia nesta intervenção. Os 244 não rastreados preexistentes permanecem (agora 249); nenhum código/instrumento preexistente ou migration alterado, nenhum arquivo removido. A alteração anterior de docs/cms-local-database-validation.md permanece preexistente e não foi editada aqui. Sem commit/push; nenhum serviço ou ambiente iniciado.


## Revisão técnica final e contrato de canal recomendado — 07/12/2026

### Resultado e findings

Revisão estática dos dois módulos, dos dois testes novos, desta documentação e das parcelas de estratégia/roadmap do incremento. Nenhum teste, typecheck, lint, SQL ou serviço foi executado novamente. Os 77 PASS, typecheck/lint e teste PostgreSQL NOT_EXECUTED são evidências da intervenção anterior, não desta revisão. `STUDENT_CATALOG_READER = IMPLEMENTED_CONTAINED` preservado, sem aprovação operacional.

Não foi identificado finding crítico/alto no escopo **contido e sem binding**. Pendências abaixo bloqueiam exposição e não devem ser ocultadas pelo commit:

| Severidade | Achado estático / evidência | Menor encaminhamento recomendado, não implementado |
|---|---|---|
| Média — contrato antes de binding | `studentCatalog.ts:64,72,86`: currentAccount verifica o bearer durante sua própria consulta; depois readSnapshot só está limitado pelo deadline/abort. A validade temporal do bearer não é carregada ou revalidada até o fim da leitura de catálogo. Não há prova de sessão viva continuamente nem teste cobrindo expiração nesse intervalo | Tornar explícito o instante de autenticação/autorização. Antes de expor, preservar os controles existentes e avaliar revalidação do bearer original pela fronteira existente antes de publicar o dataset, rejeitando identidade/papel divergentes e descartando o resultado se falhar. Não decodificar JWT localmente para inventar autoridade ou prometer liveness. Essa adaptação e seu orçamento/teste precisam de autorização futura |
| Média — canal não implementado | `studentCatalogQuery.ts` lê accounts/cms_admins/partners/offers diretamente; I-01 contém accounts e o principal da conta atual só executa sua função privada. Portanto não se pode plugar o reader atual nesse SELECT, nem tratar callback injetada como privilégio qualificado | Manter default unavailable. Recomendar canal A com principal estudantil distinto e função privada restrita, sob revisão/qualificação próprias. A interface readSnapshot não autoriza tradução silenciosa do SQL ou ampliação do principal existente |
| Baixa — seleção documental para commit | Roadmap/estratégia acumulam campanhas e propostas anteriores; incluir o arquivo inteiro indiscriminadamente carregaria escopo alheio e links a documentos excluídos | Selecionar apenas as parcelas diretamente do leitor no roadmap; excluir a estratégia acumulada inteira do commit contido. Relação exata abaixo; nenhum staging realizado |

Não foi demonstrado defeito operacional explorável, pois o canal está indisponível e não existe exposição. Isso não dispensa as pendências médias antes de qualquer binding. Não se alterou código/contrato para resolver findings nesta revisão.

### Confirmação da implementação e limites do snapshot

Separação administrativa/estudantil confirmada: não há import de readDataset/CmsDataProvider nem driver/cliente administrativo no serviço. Headers chegam à fronteira atual confiável; o único UUID SQL deriva da conta validada. parseCurrentAccount valida formato, mas **não autentica**; a autenticação depende da composição server-side existente, jamais de função/estado do frontend. Administrador é negado como aluno; ativo sem membership conflitante é requisito cumulativo.

O SELECT revalida conta/membership e a coleção dentro de um snapshot único; o snapshot da consulta Auth/conta anterior é diferente. A consulta não usa locks de serialização e não cancela respostas retroativamente: uma revogação confirmada antes do snapshot deve ser observada por nova instrução READ COMMITTED na composição correta; uma revogação depois do snapshot pode coexistir com dados daquele instante. Isso é semântica esperada a provar dinamicamente, não resultado de teste PostgreSQL ou de corrida já obtido. Expiração de token, invalidação de refresh/sessão e disabled são controles distintos.

Parceiro disponível, oferta enabled/não excluída/publicada e status ativo da função SQL existente são cumulativos. Agendamento passado sem publicação não qualifica. O ator só seleciona a conta; não há segmentação de ofertas. Estados desconhecidos e erros não concedem; falta de binding não carrega fixtures, HTTP/RPC ou grants. Fonte define single-statement/full-result, mas execução completa e comportamento de RLS só poderão ser comprovados no canal real.

### Projeção final revisada

| Campo | Necessidade atual | Decisão |
|---|---|---|
| id | Key/seleção estável do item; UUID da oferta, não da conta/parceiro | Manter |
| partnerName | Texto dos cards e modal | Manter |
| title | Cabeçalho do card/modal e nome da ação | Manter |
| subtitle | Texto opcional do card/modal; null da fonte é normalizado a undefined | Manter sem placeholder novo |
| description | Conteúdo integral no card/modal, inclusive instruções já fornecidas no texto | Manter |
| status | Não é texto visível, mas integra CatalogOffer/presentStudentCatalog e comprova elegibilidade explícita; resultado ready somente active | Manter para compatibilidade de contrato, não inventar badge |
| publishedAt | Não é exibido; integra o contrato/filtro de publicação existente e evita considerar data de início como publicação | Manter como observação validada; sem nova formatação/regra temporal |

Cards/modal não consomem logo, URL, cupom ou datas extras. Não há campo necessário à apresentação aprovada omitido nesta revisão, nem dado administrativo exposto. Nenhuma correção de projeção recomendada agora. Separar futuramente DTO visual e evidência de elegibilidade só faria sentido mediante mudança explícita de contrato, não nesta revisão.

### Alternativas pertinentes ao canal

Compartilhar infraestrutura não significa compartilhar papel/senha, função SQL, autorização ou permissão administrativa.

| Alternativa | Identidade / fronteira | Principal, grants e RLS | Revalidação / revogação / isolamento | Transporte e qualificação | Complexidade e conclusão |
|---|---|---|---|---|---|
| **A — operação estudantil no canal server-side existente** | Reusar origem same-origin/handler e getClaims/getUser com bearer original; despacho estrito separa current-account de student-catalog. Body não escolhe ator/papel | Manter principal da conta atual inalterado; principal novo e restrito só para catálogo. Necessária função privada de projeção por owner confiável para não conceder SELECT de accounts/tabelas ao runtime. Nenhum grant implementado agora | Conta/membership/parceiro/oferta no snapshot da função; operação estudantil fora da allowlist administrativa. Aplicam-se limites de snapshot/expiração acima | Reusar factory de transporte TLS/checagem de identidade, com configuração e papel próprios; não copiar exceção staging. Mesmo bloqueio TLS/integração continua pendente; local e destino precisam qualificação | Menor duplicação de entrada/configuração; **recomendada**, condicionada às decisões/qualificações abaixo |
| **B — entrada server-side dedicada ao catálogo** | Mesma verificação do bearer, outro endpoint/handler. Não elimina o contrato de Auth | Exige o mesmo principal/função restritos de A; separar URL não reduz permissões por si só | Pode isolar tráfego/deadlines, mas ainda revalida snapshot e não garante revogação contínua. Não usar reader administrativo | Mesmas dependências TLS, catálogo e destino de A; mais wiring/headers/erros para qualificar | Tecnicamente possível, sem benefício demonstrado que justifique duplicação agora; não recomendada |
| **C — RPC/RLS direta pela API** | Identidade derivada do JWT validado por PostgREST e auth.uid(), jamais UUID arbitrário do cliente | Hoje policies são administrativas e accounts permanece contida. Precisaria nova superfície EXECUTE/policies/função revisadas; invoker não supera I-01 e SECURITY DEFINER exposta requer outro contrato | Precisaria account/role/membership atuais em cada chamada e projeção própria. Não equivale automaticamente à verificação getClaims/getUser do backend nem às garantias ALS | Depende de Auth/PostgREST/RLS reais e qualificação de grants do destino; não resolve bloqueios atuais por hipótese | **Inviável com as contenções atuais sem mudanças autorizadas específicas**; maior nova superfície e incompatível com continuidade contida agora |

### Contrato candidato recomendado — alternativa A

Recomendação documental, não autorização para criar endpoint, operação, papel, SQL ou grant:

- **Entrada futura:** POST same-origin /api/cms, Content-Type application/json, body exato `{operation:"student-catalog"}`, Authorization Bearer original em header. Sem userId, role, account, filtros de aluno/grupo, SQL, segredo ou configuração no body/query. Reusar limites de método/body/redirect/erros existentes; orçamento explícito do catálogo a revisar, sem inventar duração produtiva.
- **Saída:** 200 `{offers:[...]}` somente com os sete campos revisados, coleção completa elegível; 200 vazio somente para aluno elegível e ausência confirmada de ofertas. Falha/incompletude não é catálogo vazio. 401 autenticação inválida/ausente; 403 ator autenticado inelegível; 503 indisponibilidade/timeout/resultado inválido. Erros de método/body nos contratos existentes. Cache-Control no-store, sem eco de token/erros brutos; nenhuma conta/membership na saída.
- **Origem da identidade:** composição server-side vinculada explicitamente ao projeto/issuer/audience e chave pública corretos; getClaims/getUser no bearer exato, UUID coerente e conta vigente. Preservar a distinção autenticação/admissão/autorização. A conta atual não é capability durável; readSnapshot revalida elegibilidade e não aceita ator escolhido pelo browser.
- **Principal candidato:** `cms_student_catalog_runtime` LOGIN, credencial de servidor exclusiva, NOINHERIT/NOSUPERUSER/NOCREATEROLE/NOCREATEDB/NOREPLICATION/NOBYPASSRLS; zero memberships/delegações/ownership de objetos. Nome é proposta, não papel existente. Manter `cms_current_account_runtime` e papéis administrativos com seus contratos originais e credenciais distintas.
- **Privilégio candidato mínimo:** CONNECT no banco autorizado, USAGE no schema privado e EXECUTE em uma função privada estudantil de assinatura restrita (por exemplo read_student_catalog(uuid)), sem grant option. Nenhum SELECT direto de accounts/negócio/Auth, sequência, escrita, CREATE ou função alheia. Revogar implicit EXECUTE de PUBLIC e API roles na criação futura antes de commit; nunca conceder EXECUTE a anon/authenticated/service_role. Catálogo privado fora dos schemas expostos por PostgREST.
- **Necessidade da função privada:** a consulta atual exige leitura de accounts e negócio. Para evitar grants amplos ao runtime, a opção proporcional é projeção fixa por função privada SECURITY DEFINER sob owner comum confiável e qualificado, reutilizando a lógica SELECT atual em um snapshot, SQL qualificado/search_path fixo e sem SQL dinâmico/mutação. Essa necessidade só fundamenta a proposta; não introduz SECURITY DEFINER agora. RLS/owner/NO FORCE e ACLs precisam ser examinados na futura qualificação; a exceção de owner dentro da projeção precisa ser deliberada, não bypass concedido ao LOGIN. Sem precondições compatíveis, não expor.
- **Adaptação futura explícita:** a fonte atual exige execução do texto STUDENT_CATALOG_SQL. Uma função privada não pode ser mapeada escondidamente por readSnapshot fingindo executar o mesmo texto. Sua implementação futura deve reutilizar a lógica no corpo SQL e ajustar declaradamente o statement/adapter de chamada e testes, preservando identidade, snapshot, projeção e default indisponível. Não é binding pronto ou simples troca de variável.
- **Autorização:** somente student active sem membership administrativa conflitante; entidade/role desconhecidas negam; p.available e oferta ativa/publicada pelo helper existente. Nenhuma operação administrativa despachada por essa permissão. Credencial do runtime é autoridade confiável do backend: proteger contra execução arbitrária e nunca disponibilizá-la ao aluno; o UUID da função é fornecido pelo backend após Auth, não por JWT decodificado sem verificação ou pelo usuário.
- **Revogação/concorrência:** dados representam um snapshot, não lock ou autorização futura. Nova leitura após COMMIT de disabled/mudança de função deve negar; requisição já em voo pode refletir estado anterior ao COMMIT. Não prometer suspensão retroativa, liveness universal ou revogação imediata de JWT. Tratar explicitamente o finding de validade do bearer durante a segunda leitura antes de binding, sem enfraquecer controles atuais.
- **Falhas/contenções:** qualquer erro de Auth/banco/shape/limite/cancelamento gera negação ou indisponibilidade, sem stale dataset, fixture fallback ou retry automático. Não truncar um conjunto para declarar completo. Default permanece sem binding; I-01, RPC de disponibilidade, policies administrativas e demais contas não recebem acesso novo. Alteração operacional e implantação exigem autorização própria.

### Decisões do proprietário e critérios antes da exposição

Decisões pendentes: aprovar alternativa A com principal distinto e projeção privada (incluindo necessidade fundamentada de SECURITY DEFINER); aprovar orçamento/instante de validação de credencial e tratamento do intervalo entre Auth e leitura; aceitar explicitamente os limites de leitura em voo versus COMMIT de revogação; autorizar futuramente somente os arquivos/ACLs necessários, sem retomar ambiente suspenso automaticamente. Acesso administrativo ao catálogo não é presumido: permanece negado, salvo decisão de produto futura distinta. Nenhuma decisão pendente é necessária para liberar uma operação agora, pois ela permanece contida.

Critérios necessários: revisão do statement/função/owner/RLS/ACL; gate de menor privilégio dedicado com testes negativos de funções/tabelas indevidas; execução SQL dinâmica e completude do conjunto; canal TLS com identidade/CA e pg_stat_ssl correlacionado; Auth real e expiração entre etapas; negação em REST/RPC/tabelas e revogação/corridas relevantes; HTTP/guards/clientes e 21 cenários integrados efetivamente executados; qualificação específica de cada destino, não só local; autorização separada de operação/release. Não executar qualquer etapa nesta revisão nem iniciar outra cadeia ambiental.

### Proposta de commit seletivo

**Pronto para proposta de versionamento contido**, com findings/limites documentados; não para binding. Mensagem sugerida: `feat(student-catalog): add contained student reader`. Aguardar autorização explícita. Conjunto exato proposto de **seis caminhos**:

1. `server/cms/studentCatalog.ts` — novo serviço e adaptação de apresentação.
2. `server/cms/studentCatalogQuery.ts` — novo SELECT parametrizado, sem DDL/grants.
3. `tests/student-catalog-reader.test.ts` — novos casos unitários/sintéticos/estáticos.
4. `tests/integration/local-access/student-catalog-postgres.test.ts` — teste preparado, NOT_EXECUTED.
5. `docs/student-catalog-contained-reader.md` — este documento, inclusive revisão/canal/findings/proposta.
6. `docs/mvp-readiness-and-prioritized-roadmap.md` — **somente** seções diretamente do leitor: “Revisão final do leitor estudantil — canal e continuidade” e “R5 — leitor estudantil contido”. Não incluir as outras adições acumuladas.

O roadmap inteiro no worktree mistura o incremento com R2/ambiente/modularização anteriores. Na etapa autorizada de staging, o conteúdo candidato desse arquivo deve ser construído a partir de HEAD mais somente essas duas seções; não selecionar automaticamente todo o hunk inicial, que pode conter histórico adjacente. Esta revisão não criou patch staged, não executou git add ou mudou índice. Os demais parágrafos permanecem no worktree.

**Excluir do commit:** docs/access-qualification-strategy.md inteiro (arquivo local preexistente com grande histórico e somente parágrafo do leitor; não adicionar automaticamente); docs/access-local-qualification-results.md; alterações acumuladas de docs/cms-local-database-validation.md e demais seções do roadmap; instrumentos/resultados/configs ambientais em tests/integration/local-access diferentes do novo teste PostgreSQL; todos os outros não rastreados preexistentes e qualquer /tmp, logs, certificados ou credenciais. A estratégia pode ficar atualizada localmente sem integrar este lote; as decisões necessárias também constam neste documento incluído. Não adicionar diretórios inteiros.

**Autocontenção estática:** inspecionados 21 arquivos na cadeia de imports relativos dos quatro novos fontes/testes e das apresentações/testes reutilizados; nenhuma dependência relativa ausente ou local excluída. Os dois módulos novos se importam; parseCurrentAccount, tipos de conta/CatalogOffer, domain, mappers/model, tipos de banco e helpers de Auth são rastreados no HEAD. Imports type-only não carregam o backend de Auth no runtime do catálogo. Fixtures/tests de apresentação, PageHeader/CSS e entradas api/cms/AuthRouteBoundary lidas pelos testes já estão rastreadas. package.json/package-lock.json contêm pg, TypeScript, React e Spectra/vendor existentes. Nenhuma dependência de SQL aplicado, driver local secreto, instrumento ambiental ou documento excluído é necessária para importar/testar o lote contido. Isso é verificação de fonte, não execução de checkout limpo. Antes de commit futuro, rever somente o conteúdo selecionado e suas referências; não alegar teste limpo executado agora.

Testes a registrar no commit: 42 PASS leitor/apresentação + 35 PASS fronteira da conta atual da campanha anterior, tipos/lint/whitespace aprovados e dois avisos históricos; PostgreSQL preparado e 21 cenários integrados NOT_EXECUTED. Não incluir testes existentes sem alteração, nem promover mocks a banco/Auth.

### Continuidade e próxima intervenção única

O binding pode permanecer pendente enquanto evoluem fontes contidas de cadastro/convite/ativação e gestão; não pode permanecer pendente para afirmar uso operacional ou MVP concluído. Composição de cadastro student já existe desabilitada e depende de prova de convite novo/usuário existente; generalizar para admin ou ativar por senha sem correlação segura seria prematuro. Recuperação não deve reativar disabled e pending deve ser apresentado como inativo. Esses requisitos continuam MVP obrigatório, sem envio manual substituindo convite automático.

**Após revisão e eventual commit seletivo, recomendar somente implementação contida do comando de gestão de contas para mudança de função/desativação com proteção autoritativa da própria conta e do último administrador ativo.** Reusar o editor/contratos existentes; não refazer interface ou implementar exclusão física pendente. É trabalho funcional de R4 com semântica já aprovada, independente de envio de convite/SMTP ou binding do catálogo. Fonte SQL/serviço privados, sem exposição/grants, deve revalidar ator e alvo e serializar a invariância do último admin, em vez de confiar nas flags ownAccount/lastActiveAdministrator do frontend ou no update_account básico. Testes locais focados e schedules PostgreSQL preparados podem fornecer evidência de fonte; concorrência real só poderá ser aprovada em execução futura autorizada. Não inventar novo transporte, Auth ou política de revogação para viabilizá-lo.

Escopo dessa próxima intervenção precisa de autorização própria para implementar/testar somente o comando contido e manter defaults bloqueados; não está iniciado aqui. Cadastro administrativo exclusivo, convite automático, definição de senha e ativação válida, não reativação por convite antigo/reset, gestão, catálogo autenticado e qualificação integrada continuam requisitos obrigatórios. Nenhuma classificação histórica é alterada.


## Aprovação arquitetural e de versionamento — 08/12/2026

O proprietário aprovou o versionamento seletivo da implementação contida e adotou como direção futura a alternativa A: operação estudantil no canal server-side existente, reaproveitando Auth/transporte, com principal PostgreSQL separado, privilégios mínimos/projeção privada restrita e isolamento dos leitores. A direção deixou de ser somente recomendação; desenho detalhado de função/owner/RLS, orçamento e qualificação continuam dependentes de revisão/autorização específicas.

São requisitos obrigatórios da implementação futura: reavaliar a validade do bearer original após a segunda leitura e antes da entrega dos dados pelos mecanismos confiáveis do contrato de autenticação; falhar conservadoramente se inconclusiva; bloquear novas operações após revogação efetiva; definir e qualificar explicitamente limites de concorrência/revogação; não prometer efeito retroativo sobre dados legitimamente entregues antes da revogação. O snapshot existente não satisfaz integralmente esses requisitos. As duas pendências médias ficam abertas e bloqueiam exposição operacional, sem impedir o commit contido.

Esta aprovação autoriza um único commit local com os seis caminhos e a seleção parcial de roadmap descritos acima, mensagem `feat(student-catalog): implement contained student catalog reader`. Não autoriza remediação funcional, principal/função/endpoint/binding/grant/policy, execução de testes ou push. Nenhuma dessas ações foi introduzida no incremento por esta decisão. Resultados anteriores permanecem históricos; STUDENT_CATALOG_READER IMPLEMENTED_CONTAINED, ACCESS_LOCAL_QUALIFICATION BLOCKED, PostgreSQL e 21 cenários integrados NOT_EXECUTED, preparação ambiental e L-02F suspensas. Aguardar revisão após o commit antes de qualquer nova implementação ou sincronização.
