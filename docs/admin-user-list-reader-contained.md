# Leitor administrativo de usuários — implementação contida

09/12/2026. `ADMIN_USER_LIST_READER = IMPLEMENTED_CONTAINED`.

Leitor privado completo em fonte no escopo autorizado: autorização, projeção canônica, busca, filtros, contadores e paginação no banco; contrato seguro para apresentação e adapter de leitura. Sem endpoint, binding, conexão operacional, edição, exclusão, reativação ou alteração visual. Não é qualificação dinâmica PostgreSQL, performance, acesso integrado, deployment ou release.

## Arquitetura

- `server/cms/adminUserListReader.ts`: contrato de requisição/página, validação estrita, serviço privado e adaptação à UserListState aprovada.
- `server/cms/postgresAdminUserListReader.ts`: adapter inerte com PostgresConnector/Session já existentes; sem DSN/credencial/env, pooling, troca de papel, retry ou fallback.
- `supabase/migrations/20261209020000_admin_user_list_reader.sql`: normalizador privado e função STABLE de leitura, somente em fonte. Migration é necessária para encapsular acesso mínimo aos dados protegidos e executar projeção/supressão/busca/contadores/página em um único snapshot, sem grants de tabelas ao futuro runtime.

Não foram modificados apresentação, reducers, handlers, guards, readers existentes, migrations históricas ou regras de mutação. Nenhuma coleção inteira de usuários é enviada ao cliente para filtragem; há uma consulta de negócio com LIMIT 10, sem N+1. A verificação global de integridade e contagem/busca pode percorrer todo o conjunto **no servidor**, limitação de performance a qualificar.

## Autoridade e fronteira de entrega

O comando recebe apenas query, filter e page. Actor, role, estado, SQL, pageSize e dados de autoridade não são aceitos no input. Usa currentAccount existente com bearer original, sua verificação de identidade e conta/membership; não cria autenticação paralela. HeaderFields é capturado uma vez, preservando duplicatas e permitindo reutilização segura mesmo se o chamador fornecer generator.

A identidade validada de administrador ativo é parâmetro do SQL. A função privada consulta novamente accounts+cms_admins para o actor exato no mesmo snapshot da projeção. Ausência/incoerência ou revogação nesse ponto produz denied, sem página/contadores. O actor UUID passado à função é afirmação da composição confiável, **não autenticação por UUID**; não conceder EXECUTE a clientes/API como se isso bastasse.

Antes de entregar a página, o serviço faz uma nova consulta currentAccount pelo mesmo bearer, exige a mesma identidade e papel administrativo. Isso permite recusar revogação/expiração observadas entre a leitura e a entrega, conforme testes sintéticos. É observação pontual, não garantia de revogação linearizável: ainda existe janela entre a última verificação e o retorno. Não resolve definitivamente a pendência temporal do bearer, logout/ALS ou cancelamento retroativo da informação lida.

Cada operação administrativa futura deverá revalidar autoridade e estado, independentemente de label Ativo, roleNature, ID ou recibo de leitura. Não há cache de autoridade, sessão nova de autenticação ou fallback sintético operacional.

## Projeção canônica e identificadores

A projeção parte de user_profiles e seus vínculos explícitos, não de uma união ingênua de todas as intenções com todas as contas:

- Perfil com intenção ainda sem vínculo: entity.kind=intent e ID `intent:<registration UUID>`. Papel pretendido, status interno pending_invitation e estado do convite preservados. Não é conta, membership ou UUID Auth fabricado.
- Perfil com conta viva: entity.kind=account e ID `account:<user UUID>`. Conta é canônica; intenção fica suprimida, mantendo apenas sua correlação persistente no banco.
- Conta histórica sem intenção: perfil correspondente à conta, nomes incompletos explícitos, email obtido por identidade da conta em fonte autorizada.

Supressão está na CTE canonical **antes** de searched, counts, filtered, ordenação e selected. Não se deduplica por email, nome ou semelhança. Pessoas distintas com mesmo email aparente não são fundidas para esconder um problema; vinculação é por IDs/constraints. A leitura não cria ou corrige vínculos.

roleNature=intended para intenção e conta pending, sem atribuir privilégio à função pretendida. Para active/disabled, effective significa **papel persistido da conta**, não prova de autoridade/membership elegível no momento de outra ação. Active administrator exige membership; active student exige ausência de membership. Disabled/pending exigem ausência de membership no modelo coordenado. Pending vinculada deve concordar com função/email da intenção. Para active, papel atual pode diferir da atribuição original após gestão administrativa legítima.

## Integridade e estados não qualificáveis

Estados coerentes continuam somente Ativo/Inativo pela projeção aprovada: active vira Ativo; intenção e pending/disabled ficam Inativo. Convites awaiting/processing/confirmed/failed/partial/uncertain/expired/blocked permanecem distintos internamente, sem novo status visual. Uma confirmação de processamento de convite não ativa a intenção.

A função verifica integridade do conjunto autorizado inteiro **antes de busca/filtros**: perfis ausentes, vínculo divergente, membership incoerente, email obrigatório ausente/inválido, estado desconhecido, nomes incoerentes e referência fotográfica inconsistente recusam a resposta inteira. Não retorna resultados parciais nem contadores aparentemente completos. O marcador é inconsistent, sem publicar detalhes privados das linhas problemáticas.

Tombstone (vínculo cuja conta foi excluída, perfil sem conta/intenção viva ou outra entidade sem classificação coerente) não vira intenção nova ou Inativo por default. Atualmente bloqueia a leitura inteira. Antes de operar sobre base com esses registros, será necessário tratamento/reconciliação ou decisão explícita sobre representação histórica; não foi introduzido status visual novo nem exclusão automática para contornar isso.

O gate exige visibilidade completa pelo owner das tabelas utilizadas. A função verifica row_security_active para accounts, cms_admins, profiles, tentativas, intenções, links e auth.users em cada chamada. Filtro RLS ativo não é tratado como prova de dataset completo. Falta de privilégio/objeto ou configuração incompatível é erro/indisponibilidade, nunca lista vazia.

## Contrato destinado à apresentação

Cada item contém somente presentation (UserListItem existente), entity discriminada, profileId, roleNature, invitationState, namesComplete e estado mínimo de foto. Nomes completos são preservados, surname vazio conhecido permanece ''. Para histórico desconhecido, firstName/lastName são omitidos na apresentação; displayName é o original e namesComplete=false. Não se divide o nome ou inventa sobrenome.

A função retorna JSON mínimo e o serviço valida shape, actor, eco dos parâmetros, estados, contadores, limites, ordenação e IDs únicos, produzindo objetos imutáveis por allowlist. Dados adicionais desconhecidos, metadata incoerente ou linhas/contadores parciais impedem ready. Não há tokens, senhas, provas Auth, recibos de ativação completos, IDs de tentativas, provenance references, Storage objectKey, hash, URL pública/privada ou links secretos na página.

Email de intenção vem da intenção; email de conta vem de auth.users por JOIN **exato ao ID de accounts**. Somente id/email são usados, sem listar identidades Auth sem conta ou ler metadata/credenciais. Não se cria SELECT amplo para o runtime: owner existente precisa já ter visibilidade/colunas qualificadas; a migration recusa o contrário. Se email obrigatório não estiver disponível/coerente, inconsistent e integração afetada bloqueada, sem inventar valor ou ocultar o usuário.

`adminUserListPresentation` prepara UserListState ready com as linhas da página, ou error sem dados para qualquer recusa/falha. Metadados de paginação/contadores seguem no contrato do reader. Nenhum componente/layout/ação/callback foi alterado ou conectado. IDs e estados orientam apresentação futura, não autorizam editar/desativar/excluir/reenviar.

## Foto e RN-09

Foto não participa de elegibilidade, filtro Ativos/Inativos ou autorização de convite. RN-01 a RN-09 e os comandos anteriores permanecem inalterados.

| Evidência persistente | Projeção de leitura |
| --- | --- |
| none, sem operação | not-requested; fallback, sem disponibilidade. |
| requested, sem operação | requested; não confirmada. |
| Perfil aponta para operação confirmed da mesma entidade | associated; availability=not-checked e fallback=true. Não prova presença/acesso atual do arquivo. |
| Última operação failed | failed; ausência de efeito comprovada pelo contrato de escrita, tratamento administrativo posterior. |
| processing/uncertain sem associação | indeterminate; storedUnassociated=possible, sem foto disponível. |
| Pedido histórico ou outro caso sem prova suficiente | reconciliation-required; não transformar referência/solicitação em foto salva. |

stored-unassociated pode ter sido apenas classificação em memória antes de crash; o schema atual não guarda esse rótulo durável separado. Portanto o leitor não inventa certeza de objeto armazenado: informa possibilidade em indeterminação e exige reconciliação privada futura. Uma operação duravelmente confirmed sem ponteiro canônico em estado incompatível é inconsistência, não associação reparada pelo reader.

Não há download, acesso Storage, signed URL, upload, substituição, remoção ou reconciliação operacional. Futuro resolver deve autenticar/autorizar e verificar referência/versão/disponibilidade atuais. A resposta atual permite fallback visual e aviso mínimo sem expor chaves nem afirmar imagem decodificada/segura/disponível.

## Busca e equivalência

A semântica TypeScript espelha a apresentação aprovada: NFD, remover somente U+0300–U+036F, lowercase pt-BR e trim. Busca por firstName, lastName, displayName, composição das partes e email. Preserva espaços internos e dados originais. Vazio/espaços nas extremidades normalizados a busca vazia. Não é fuzzy, não remove aliases/pontos de email e não estabelece equivalência de identidade por normalização de busca.

O termo normalizado é parâmetro; SQL usa strpos, portanto %, _, aspas e sequências SQL são substrings literais. Não há interpolação de entrada em SQL ou LIKE não escapado.

No banco, normalização de campo usa UTF8 NFD, remoção do mesmo intervalo e lower com collation **existente** pg_catalog."pt-BR-x-icu". A migration tem gate explícito de UTF8/collation; não instala extensão, não cria collation e não presume unaccent. Não há fallback silencioso para ASCII/locale diferente. Trim do termo ocorre no servidor TypeScript; espaços nas bordas dos campos não mudam a busca de substring por termo sem bordas. Equivalência universal de Unicode/ICU entre Node e PostgreSQL não foi demonstrada: qualificar versões e matriz de acentos/case/Unicode antes de binding. Se ICU não estiver disponível, a aplicação da migration permanece bloqueada até decisão ambiental específica, sem instalação nesta etapa.

Parâmetros: query até 512 unidades JS, normalizado até 2048, filter somente all/active/disabled, page inteiro positivo até 2147483647. Entrada fora do contrato é invalid-data, sem consulta. Esses são limites técnicos do reader, sem modificação do campo visual. Nenhum parâmetro aceita actor, papel, SQL ou pageSize.

## Contadores, ordem e paginação

Contadores aprovados são **dependentes da busca**, não globais: counts.all/active/disabled medem o conjunto canônico já pesquisado, antes do filtro e de LIMIT/OFFSET. Total mede o filtro selecionado, e nunca apenas a página. Dados e contadores vêm do mesmo snapshot.

A apresentação não define sort explícito: deriveUserList mantém a ordem fornecida. Decisão técnica autorizada: ID administrativo discriminado em ordem lexicográfica C, com UUID estável; é chave única e desempate determinístico, sem pressupor equivalência de collation para ordenação de nomes. Contas precedem intenções pelo prefixo. Não se adicionou controle de ordenação.

Página fixa de dez itens. Página inválida é recusada; acima da última é ajustada como na apresentação para max(1,totalPages). Conjunto vazio mantém currentPage=1, totalPages=0, start/end=0. Redução do conjunto ajusta a página. Leitura é stateless: a mudança de busca/filtro deve continuar usando o userListReducer existente, que volta para página 1; o backend não inventa histórico de requisições para inferir mudança. IDs podem mudar de intent para account após vínculo; não se promete estabilidade de offsets entre requisições concorrentes ou após mutações.

## Persistência, snapshot e falhas

Uma função SQL STABLE contém a consulta de negócio inteira. Adapter abre transação READ COMMITTED READ ONLY, configura timeout/search_path locais, confirma papel dedicado e executa apenas SELECT parametrizado da função. Owner/identidade/visibilidade/ACL precisam de qualificação futura. Não há SELECT FOR UPDATE, DML, grants, mudança de conta ou reserva de revogação.

Somente conclusão completa e COMMIT reconhecido com ReadyForQuery idle liberam o resultado ao serviço. Erro SQL com ROLLBACK reconhecido produz failed; falha de identidade/conexão antes da leitura produz unavailable; transporte/COMMIT/resultado sem confirmação produz indeterminate. Inconsistência declarada da projeção é inconsistent; autoridade negativa é forbidden/unauthenticated. Vazio legítimo é ready com counts reais zero. Falhas nunca são []. Nada é repetido automaticamente, e erro não faz fallback para fixture.

A verificação final de currentAccount é separada do snapshot de negócio, por definição. Ela pode descartar uma página lida sob autorização anterior, mas não torna a operação linearizável nem bloqueia alterações posteriores. Mesmo dentro da transação, não há estabilidade prometida entre requisições. Não se introduz segundo modelo ALS ou se encerra ACCESS_LOCAL_QUALIFICATION.

## PostgreSQL e contenção

Migration incremental só cria duas funções privadas, sem alterar migrations históricas. Requer migrations selecionadas até perfil, owner comum/RLS coerentes e Auth id/email qualificados. SECURITY DEFINER apenas na projeção; helper normalizador é invoker, search_path vazio. Objetos fixos qualificados, valores parametrizados. Configuração FORCE RLS incompatível é gate, não removida. A checagem de visibilidade por chamada impede confundir RLS filtrada com lista completa, sem afirmar qualificação dinâmica dos cenários reais.

PUBLIC/anon/authenticated/service_role/cms existentes têm EXECUTE revogado nos novos objetos e pós-condição recusa defaults inesperados. Nenhum LOGIN, policy, GRANT, bucket ou endpoint criado. cms_user_list_runtime é nome proposto, não provisionado. Futuro principal mínimo: conexão/TLS qualificados, USAGE do schema privado e EXECUTE somente da projeção; não SELECT de tabelas/Auth, membership em outro papel, super ou bypass. Não conceder nada nesta etapa. A função usa o owner para ler campos necessários, não service_role como identidade administrativa.

Não há logs novos contendo dados pessoais, chaves ou páginas; exceções são sanitizadas. A página contém nomes/email por necessidade funcional e somente após autoridade atual, portanto futura telemetria não deve registrar payload completo. Não foram usados dados/fotos/credenciais reais.

## Testes executados

- Rodada relacionada `node --test tests/admin-user-list-reader.test.ts tests/user-list.test.ts tests/cms-current-account.test.ts tests/student-catalog-reader.test.ts`: **164 PASS, 0 FAIL, 0 SKIP** — 81 novos e 83 diretamente relacionados.
- Rodada final `node --test tests/admin-user-list-reader.test.ts`: **81 PASS, 0 FAIL, 0 SKIP** após gate de visibilidade por chamada e ajuste de sintaxe do fixture de headers que lança erro. Não somar reexecuções como cobertura nova.
- Cobrem administrador, aluno/pending/disabled/ausente, autoridade indeterminada, identidade/membership divergentes, currentAccount real com Auth/DB sintéticos, revogação observada antes da entrega, captura de headers, IDs/estados/roles, históricos incompletos, busca/acentos/case, filtros/contadores dependentes da busca, páginas 0/1/10/11/múltiplas, clamp, empates, reducer reset, dados maliciosos parametrizados, foto/reconciliação, privacidade e falhas/sem retry.
- Oracle sintético reutiliza deriveUserList aprovado para páginas/contadores; não é banco em memória de produção nem execução do SQL novo. Supressão, integridade global e snapshot reais precisam da qualificação SQL preparada; testes estáticos e mocks não são prova de concorrência PostgreSQL.
- Adapter simulado valida READ ONLY, query única de negócio, COMMIT+idle, rollback, perda de ACK e sessão herdada descartada sem rollback alheio.
- `npm run typecheck`: PASS final; typecheck explícito do novo teste PASS.
- `npm run lint`: PASS final, somente dois avisos históricos em studentProvisioning.ts/postgresStudentProvisioning.ts. Aviso require-yield do fixture novo foi corrigido antes da rodada final.
- Whitespace do diff rastreado e arquivos novos conferido no encerramento. Nenhuma campanha histórica integral foi repetida.

## Qualificação preparada — NOT_EXECUTED

`supabase/tests/admin-user-list/qualification.sql`: fixtures sintéticas, administrador com perfil histórico explícito, 12 intenções, acentos/case, busca literal, contadores/página, supressão após vínculo, papel pretendido/efetivo, recusa de aluno, foto failed/indeterminate/associated sem Storage, privacidade, inconsistência fora da busca e ACLs. Transação com rollback em base oficial descartável; requer todas as migrations e ICU qualificados. ACKs fotográficos são assertions sintéticas, não objetos reais.

`snapshot-revocation.spec`: concorrência de revogação com snapshot antigo e nova leitura negada após COMMIT. Usa REPEATABLE READ **somente no teste** para manter snapshot por duas consultas, sem novo instrumento de pausa na função. Produção continua uma consulta STABLE em READ COMMITTED, mais rechecagem final pelo serviço. O cenário demonstra o contrato esperado de snapshot, não revogação imediata nem comportamento do serviço inteiro em banco real.

psql/isolationtester convencionais e base descartável por spec, sem inicializar nada agora. Não foram executados SQL, parser PostgreSQL, Storage, collation gate, migrations ou serviços. Não há expected-output dinâmico aprovado. Fonte preparada pode exigir correções na campanha autorizada; performance/Unicode/ACLs/RLS/TLS continuam sem qualificação dinâmica.

## Findings e gates operacionais

1. **Média — Unicode/ICU:** equivalência Node/PostgreSQL e presença/versão da collation precisam de qualificação. Sem ela, gate explícito, sem instalar/fallback.
2. **Média — visibilidade/autoridade:** owner e acesso id/email Auth precisam ser qualificados; runtime nunca deve receber acesso amplo nem EXECUTE público por actor arbitrário. Fonte não comprova ambiente real.
3. **Média — dados inconsistentes/históricos:** tombstones, email obrigatório ausente e vínculos inválidos bloqueiam toda a leitura; tratamento de uma base real pode exigir reconciliação ou decisão de representação histórica antes de binding.
4. **Média — escala:** integridade global/contadores/busca podem fazer scans no banco. Dez linhas de saída não comprovam performance operacional; índices e plano devem ser qualificados com dados sintéticos proporcionais.
5. **Média — temporalidade/revogação:** a rechecagem final melhora a observação, mas continua a pendência do bearer/ALS e a janela após retorno. Nenhuma autorização de ação deriva da lista.
6. **Média — Storage/reconciliação:** associated é confirmação persistente passada, não disponibilidade; stored-unassociated pode ser só possibilidade. Resolver/reconciliação e segurança integral de imagem continuam fora do reader.

Nenhuma decisão de produto foi presumida para novo status, filtro, exclusão ou permissão. Se houver dados não representáveis em Ativo/Inativo, o comportamento atual é falhar fechado; exibi-los de outro modo exigirá aprovação. Demais findings anteriores permanecem, incluindo legado unilateral, hooks/cascatas/FORCE RLS e ausência de atomicidade distribuída.

## Preservação e próximo passo

Preservados RN-01 a RN-09, classificações anteriores de cadastro/convites/ativação/perfil e seus commits/revisões, PARTNERS_OFFERS_PRESENTATION CLOSED_PASS, PARTNERS_OFFERS_PERSISTENCE IMPLEMENTED_AND_LOCAL_DB_VALIDATED e ACCESS_LOCAL_QUALIFICATION BLOCKED. Permanecem 21 cenários integrados NOT_EXECUTED, ambiente integrado suspenso, L-02F suspensa e exposição operacional bloqueada.

Branch staging/current-account e HEAD 351b251b4c1711f698ee0be1e72db1c2dce03d99 preservados; relação 0/0 e remoto igual são históricos, sem consulta. Confirmação humana de nenhum deployment após push/último 16/11/2026 foi recebida; checkpoint de publicação encerrado, sem acesso Vercel nesta tarefa. Todas as autorizações históricas de push continuam encerradas.

Sete arquivos novos: serviço, adapter, migration, teste local, qualification SQL, spec e este documento; somente o roadmap existente recebe acréscimo do incremento. Índice vazio, 244 não rastreados anteriores e hunks documentais excluídos de R2 preservados. Sem teste visual novo por não haver alteração de UI. Nenhum serviço, ambiente, instalação, acesso remoto, Storage, identidade real, email, migration aplicada, grant, commit ou push.

**Próxima intervenção única recomendada:** revisão técnica dirigida do reader contido, especialmente integridade/supressão no SQL, visibilidade Auth/RLS, semântica Unicode e contrato mínimo da página, antes de versionamento. Aguardar revisão; não iniciar remediação, binding ou novo incremento.


## Revisão técnica dirigida — 09/12/2026

`ADMIN_USER_LIST_READER_REVIEW = READY_FOR_CONTAINED_COMMIT`.

Revisão exclusivamente estática e documental dos sete arquivos novos, seção do roadmap e dependências diretas. Baseline local confirmado: branch staging/current-account, HEAD 351b251b4c1711f698ee0be1e72db1c2dce03d99, índice vazio, 251 não rastreados (244 anteriores + sete novos). Sem consulta remota, execução de testes, banco, typecheck ou lint nesta revisão. Não há finding crítico/alto ou bloqueador identificado para versionamento contido. Isso não libera aplicação da migration ou exposição operacional.

### Resultados A a I

| Área | Conclusão em fonte e limite |
| --- | --- |
| A — autorização | currentAccount verifica claims, getUser, subject, conta ativa e membership coerente; headers originais são capturados uma vez e reutilizados. O input aceita somente query/filter/page. A função reconsulta accounts+cms_admins no snapshot da página. A verificação final chama currentAccount novamente: revalida tanto sessão quanto autorização persistente por seu callback DB, não apenas o bearer. Exige o mesmo subject/admin. São observações separadas: permanece intervalo entre snapshot, verificação final e entrega, sem revogação instantânea, equivalência ALS ou autoridade para ações futuras. A composição confiável deve conservar esse contrato, sem callback cacheado ou fonte distinta. |
| B — canonicidade | UNIQUE de registration_id/account_user_id em profiles e links, FK e triggers incrementais sustentam uma linha por perfil. Conta vinculada substitui intenção antes de busca/count/filtro/order/page; nenhum merge por email/nome. Perfis históricos são preenchidos pela migration anterior sem exigir intenção. Falta de perfil em conta criada posteriormente por writer legado causa recusa explícita global, não omissão silenciosa. Não há unicidade global demonstrada entre protocolos nem correção automática de conflitos. |
| C — estados | Sobrenome conhecido vazio, partes históricas desconhecidas, foto opcional e convite pendente/falho/expirado são representáveis e não bloqueiam por si. Nome original não é dividido. Pending/disabled agrupam-se visualmente em Inativo; desconhecido não recebe essa classificação. Vínculo, membership, email obrigatório, foto referenciada ou nomes incoerentes recusam a página. Tombstones preservados não têm representação aprovada e também bloqueiam globalmente: decisão conservadora com impacto administrativo amplo, pendente de tratamento antes de operação sobre esse histórico. Falhas não viram vazio. |
| D — email/foto | Intenção usa email da reserva; conta vinculada ou histórica usa somente id/email Auth por accounts.user_id. Não há SELECT amplo concedido ao runtime. Owner preexistente precisa ter visibilidade qualificada, sem grant antecipado. Allowlist omite chaves, URLs, provas, recibos, tokens e dados de log; foto associada é referência passada com disponibilidade not-checked. Incerteza mantém possibilidade de objeto não associado, sem acesso Storage. RN-09 permanece intacta. not-applicable significa ausência de tentativa associada neste protocolo, não prova de inexistência de convite histórico. |
| E — busca | NFD, remoção U+0300–036F, lowercase pt-BR, trim do termo, espaços internos e dados originais preservados; nome/email, vazio e caracteres literais por strpos parametrizado. UTF8 e collation existente pt-BR-x-icu são gates; não há extensão criada. Correspondência de intenção em fonte não demonstra equivalência Unicode universal entre versões de Node/ICU/PostgreSQL. |
| F — página | Contadores após busca e antes de filtro/página; dez registros, clamp, vazio com página 1 e totalPages 0, parâmetros limitados e IDs discriminados. ORDER BY ID COLLATE C é decisão técnica nova: apresentação existente preservava ordem de entrada. Justificativa: unicidade/desempate sem collation de nomes; impacto UX: contas antes de intenções e ordem sem significado alfabético/cronológico. ID muda de intent para account após vínculo; offsets não são estáveis entre requisições. Reducer existente reinicia página na busca/filtro. |
| G — PostgreSQL | Adapter privado exige sessão nova idle, transação RC READ ONLY, identidade dedicada e uma consulta SQL STABLE para autoridade/integridade/contagens/linhas. COMMIT+idle confirmado precede liberação; falhas de transporte/encerramento são conservadoras, sem retry/fallback. Owner comum, RLS sem FORCE e visibilidade Auth são gates; row_security_active é rechecado para todas as tabelas. Funções têm search_path vazio e EXECUTE revogado, sem papel/grant operacional. Futuro principal privado requer connector compatível, schema USAGE e EXECUTE apenas da projeção, sem SELECT Auth/tabelas. Tudo isso depende de qualificação efetiva PostgreSQL antes de binding. |
| H — proporcionalidade | Uma consulta de negócio e saída limitada, sem N+1 de rede ou filtragem integral no cliente. Há subconsultas correlacionadas no banco para últimas tentativas e validação global; base/canonical/searched/filtered materializados podem gerar scans e consumo de memória. PK/UNIQUE existentes cobrem IDs, vínculos e invitation(registration_id,version); índice parcial de foto cobre somente processing/uncertain, não necessariamente a busca da última tentativa geral. Plano, escala, índices e custo de OFFSET continuam não medidos; nenhuma otimização especulativa proposta. |
| I — qualificação | SQL prepara histórico sem partes, intenções, vínculo/ativação, busca, contadores/página, aluno negado, foto sintética, inconsistência fora da busca e EXECUTE negado. Spec prepara snapshot antigo e nova leitura negada após revogação. RR é apenas mecanismo do teste; não demonstra a execução RC/serviço inteiro ou alteração durante uma única instrução. Ambos permanecem NOT_EXECUTED, sem evidência de parser/runner/owner/RLS reais. |

### Findings classificados

Os seis findings médios de implementação permanecem: **M1 Unicode/ICU; M2 owner/Auth/RLS e principal privado; M3 integridade histórica/writers legados; M4 escala; M5 temporalidade/ALS; M6 Storage/reconciliação**. São gates de exposição operacional e/ou limitações de qualificação, não bloqueadores de commit contido. M3 exige decisão explícita sobre representação/tratamento de tombstones se encontrados; não autoriza saneamento, omissão ou novo status. A recusa global protege completude, mas um único registro não representável indisponibiliza a listagem administrativa inteira, inclusive buscas por outras pessoas. Ausência legítima de sobrenome/foto não dispara essa recusa.

**L1 — integração futura da apresentação (baixo; gate de binding):** adminUserListPresentation retorna somente as linhas da página como UserListState, sem transportar contadores/metadados. Conectá-lo diretamente à derivação local existente paginaria novamente e recalcularia contagens a partir de até dez itens. Hoje não há binding, portanto não há regressão operacional; futura composição deve consumir AdminUserListPage como página remota, preservando o contrato aprovado. Não alterar UI nesta intervenção.

**L2 — força das qualificações preparadas (baixo; limitação dinâmica):** o SQL usa comparações <> em JSON extraído; valores NULL inesperados podem não acionar alguns IFs. A spec cobre um interleaving RR e não a rechecagem final real do serviço. Faltam casos dinâmicos específicos de links divergentes/tombstones, writers legados após backfill, sobrenome vazio, diversidade Unicode além do exemplo, FORCE RLS/ACL efetivo com principal futuro e falhas de encerramento reais. Mocks cobrem parte desses contratos, mas não equivalem a banco. Revisar assertions e selecionar casos proporcionais na autorização de qualificação; não ampliar ou corrigir testes agora. As fixtures usam dados sintéticos e pressupõem base descartável exclusiva por spec; não são seed de ambiente operacional.

Sem bloqueador de versionamento identificado. Bloqueadores operacionais e findings históricos permanecem. Decisões pendentes: tratamento explícito de históricos não representáveis e aceite da ordem técnica na futura composição de UX; nenhuma permissão, ação ou status novo foi aprovado por esta revisão.

### Evidências e proposta seletiva

Reutilizadas, sem reexecução: 81 novos + 83 relacionados = 164 PASS, zero falhas/skips; typecheck PASS, lint PASS com dois avisos históricos e whitespace PASS. Qualificação SQL e uma spec concorrente NOT_EXECUTED. Whitespace documental conferido nesta revisão não representa nova campanha funcional.

Proposta de **oito caminhos**, sem staging:

1. server/cms/adminUserListReader.ts
2. server/cms/postgresAdminUserListReader.ts
3. supabase/migrations/20261209020000_admin_user_list_reader.sql
4. tests/admin-user-list-reader.test.ts
5. supabase/tests/admin-user-list/qualification.sql
6. supabase/tests/admin-user-list/snapshot-revocation.spec
7. docs/admin-user-list-reader-contained.md
8. docs/mvp-readiness-and-prioritized-roadmap.md — somente as seções de implementação e revisão deste leitor; preservar hunks R2 e demais alterações excluídas.

Mensagem proposta: `feat(accounts): implement contained administrative user list reader`.

Dependências importadas diretamente e migrations incrementais anteriores estão no HEAD; os objetos novos estão neste lote. Inspeção restrita não encontrou credenciais, links secretos ou dados pessoais reais no lote: fixtures usam UUIDs e endereços example.invalid sintéticos. Proteção versionada git.deploymentEnabled[staging/current-account]=false e código funcional permanecem intactos. Integridade dos 244 anteriores e alterações excluídas conferida por hashes; somente os dois documentos autorizados recebem alterações nesta revisão. Sem staging, commit ou push.

**Próxima intervenção única recomendada:** commit local seletivo dos oito caminhos sob autorização expressa, preservando hunks excluídos e todos os findings/gates. Não remediar ou iniciar qualificação, serviços, bindings, L-02F ou F07. RN-01 a RN-09, ACCESS_LOCAL_QUALIFICATION=BLOCKED, 21 cenários NOT_EXECUTED e preparação integrada suspensa permanecem inalterados.
