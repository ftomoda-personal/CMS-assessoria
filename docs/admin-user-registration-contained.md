# Cadastro administrativo de usuários — implementação contida

Data: 08/12/2026. `ADMIN_USER_REGISTRATION = IMPLEMENTED_CONTAINED`.

Implementação completa em fonte do subconjunto autorizado de cadastro, com testes locais independentes de infraestrutura. Não representa aprovação PostgreSQL dinâmica, integrada, operacional ou de release. Convite e ativação continuam pendentes. Sem commit ou push.

## Arquitetura e compatibilidade

`accounts.user_id` é PK/FK obrigatória para `auth.users(id)`. Uma conta CMS não pode ser criada antes de uma identidade Auth real. A migration incremental `20261208010000_admin_user_registration.sql`, apenas em fonte, cria `cms_private.user_registration_intents`: intenção privada com UUID próprio, executor, email, chave de conflito, nome, função pretendida, estado `pending_invitation`, versão 1, indicação de foto solicitada e data. O UUID da intenção nunca é um UUID Auth inventado. Não há cópia do modelo completo de contas, alteração de FK ou modificação de migrations históricas.

Intenção registra uma solicitação; identidade Auth identifica um usuário autenticável; conta CMS define função/estado; elegibilidade requer as condições existentes de conta ativa e membership coerente. A intenção não cria nenhum dos três últimos elementos. Administrador pretendido permanece inativo, fora da contagem de administradores ativos e sem acesso administrativo ou estudantil. Nenhum login, confirmação de email ou reset de senha é consumido como ativação.

`server/cms/adminUserRegistration.ts` oferece comando sem binding padrão, valida entrada, consulta a autoridade existente com o bearer original, exige administrador ativo, recebe observação confiável de identidade e envia uma escrita imutável para persistência. O cliente não fornece executor, estado, Auth UUID, senha ou privilégios. A observação confiável distingue ausência, existência CMS, existência apenas Auth, inconclusão e indisponibilidade; exige correlação com o email consultado. Não é resultado fornecido pelo frontend nem ausência deduzida de lista paginada incompleta. Sua implementação operacional não foi conectada.

`server/cms/postgresAdminUserRegistration.ts` é adapter inerte, com connector obrigatório e papel dedicado apenas proposto (`cms_user_registration_runtime`), não criado nem autorizado. Exige conexão própria inicialmente idle, READ COMMITTED READ WRITE, identidade sem privilégios administrativos/memberships, search_path e timeout locais; não faz pooling, troca de papel ou retry. Só publica resultado persistente após recibo correspondente à intenção e COMMIT reconhecido com ReadyForQuery idle. Perda de confirmação produz resultado indeterminado com identificador para reconciliação. Recusa SQL exige rollback reconhecido; fechar conexão não prova rollback.

## Autorização e concorrência

A função privada revalida conta ativa, função administrativa e membership após locks `SHARE ROW EXCLUSIVE NOWAIT` em `cms_admins` e `accounts`, nessa ordem, e locks das linhas do executor. Essa ordem acompanha o contrato administrativo existente; revogação concorrente resulta em conflito ou recusa após revalidação. Os locks são conservadores, serializam cadastros e não aguardam silenciosamente nem geram retry automático. A pendência de revalidação temporal do bearer/admissão permanece. Não se declara autoridade durável derivada da consulta inicial.

A constraint UNIQUE da chave de email e a consulta transacional de contas/intenções impedem duplicação no novo comando. Contas ativas, pendentes e desativadas são igualmente conflitantes. Nenhuma duplicata altera dados, função, estado, vínculo Auth ou convite. A intenção é preservada por trigger contra UPDATE/DELETE/TRUNCATE; transições futuras exigirão implementação específica. O recibo confirma apenas esta operação, sem revelar os identificadores de outra conta.

Há consulta defensiva às reservas estudantis antigas, caso a tabela privada exista, sem alterá-las. A proteção é unilateral: o protocolo antigo não consulta a nova intenção. Não é seguro expor simultaneamente ambos os protocolos sem coordená-los ou retirar o antigo. Ele permanece contido. A garantia UNIQUE entre administradores refere-se ao novo comando.

## Dados e identidade Auth

Reutiliza o formulário aprovado: nome obrigatório, sobrenome opcional, nome composto até 200 caracteres conforme validação existente, email obrigatório até 254, funções Aluno/Administrador. A função Aluno continua padrão na apresentação, que não foi modificada. A fronteira confiável valida novamente. Foto opcional usa a validação existente de PNG/JPEG, assinatura e 2 MiB. Somente o indicador de solicitação é persistido; bytes, upload, armazenamento e foto de perfil não são implementados.

Email de entrega recebe trim e preserva caixa. A chave de conflito replica a convenção conservadora anterior: dobra somente ASCII A–Z, preservando pontos, aliases e demais caracteres. Não introduz regras específicas de provedores. A chave bloqueia conflitos e não prova equivalência de identidades Auth. Equivalência Unicode/provedor não foi qualificada; o futuro binding deverá demonstrar consulta completa e normalização compatível antes da exposição. Não se restringiu adicionalmente o formulário a ASCII nem se associou identidade por equivalência presumida.

Além da observação prévia, a função reconsulta `auth.users` oficial na transação. Identidade apenas Auth retorna reconciliação administrativa necessária. Falha ou visibilidade filtrada não se tornam ausência. A migration exige owner comum qualificado, SELECT id/email completo e `row_security_active(auth.users)=false`; a função verifica novamente a ausência de filtro RLS, inclusive na tabela legada opcional. Não há criação, associação, alteração ou exclusão de identidade Auth.

A consulta não torna PostgreSQL e futuras operações Auth atômicas. Outra identidade pode surgir depois da checagem. Antes de um futuro convite será necessária nova verificação e coordenação conservadora; não associar identidade preexistente e não interpretar resposta ambígua do provedor como novo convite comprovado. Reconciliação operacional permanece pendente.

## RN aprovadas e situação

| Regra | Implementação, preparação e pendência |
| --- | --- |
| RN-01 — email já no CMS | Bloqueio no comando e SQL para todos os estados, sem sobrescrita ou reativação. SQL ainda não executado. |
| RN-02 — email apenas Auth | Recusa conservadora e resultado de reconciliação; nenhuma associação automática. Reconciliação operacional pendente. |
| RN-03 — falha de convite | Preparação contratual: intenção permanece pendente. Envio e tratamento administrativo da falha não implementados. |
| RN-04 — convite expirado | Contrato prevê correlação por tentativa/versão e reenvio autorizado. Expiração e reenvio operacional pendentes. |
| RN-05 — envio indeterminado | Cadastro distingue commit confirmado de indeterminação e não repete automaticamente. Reconciliação antes de repetir convite é requisito futuro; envio não implementado. |
| RN-06 — conclusão válida ativa automaticamente | Requisito obrigatório futuro. Contrato identifica necessidade de prova confiável; ativação automática não implementada. |
| RN-07 — convite antigo não reativa revogado | Este comando não altera contas nem ativa. Verificação da conclusão antiga contra revogação é requisito futuro, não implementação do fluxo. |
| RN-08 — reset mantém revogado | Este comando não recebe reset nem altera conta. Integração de reset sem reativação permanece requisito futuro. |

Cadastro segue exclusivamente administrativo, sem autocadastro público. Convite automático após cadastro válido permanece obrigatório quando o fluxo completo estiver operacional. Pendente deve ser apresentado como Inativo. Própria conta e último administrador ativo permanecem protegidos pelos contratos já existentes; este incremento não escreve em contas ou memberships e não resolve caminhos privilegiados legados.

## Contratos para convite e ativação

A tupla mínima preparada correlaciona registrationId, versão, attemptId, email e função pretendida. A observação futura distingue falha conhecida, indeterminação, expiração e conclusão que exige prova confiável vinculada à identidade Auth posteriormente confirmada. São tipos de dados, não construtores de prova ou handlers operacionais. A versão persistente atual é fixa em 1; tentativas, versões seguintes, reconciliação, reenvio e ativação precisam de implementação e persistência revisadas.

Conclusão antiga, duplicada ou incompatível deverá ser recusada após verificação de tentativa/versão, identidade e elegibilidade/revogação atuais. Sessão válida, email confirmado ou alteração de senha isolados não são prova suficiente. Nenhuma decisão de produto adicional foi necessária neste subconjunto; a origem verificável da prova de conclusão e sua integração são decisões técnicas pendentes da futura etapa.

## Contenções

SECURITY DEFINER é limitado à reserva e necessário para ler I-01 e catálogo Auth sem conceder acesso de tabela ao runtime. Usa owner existente qualificado, referências explícitas e search_path vazio; entradas não formam identificadores SQL. SQL dinâmico limita-se à tabela legada fixa e revogações com identificador escapado. Trigger de preservação é INVOKER. Não se criam LOGINs, grants, policies positivas, endpoints ou bindings. PUBLIC, anon, authenticated, service_role e papéis cms existentes têm privilégios revogados nos novos objetos; pós-condição recusa ACLs padrão inesperadas. Nenhuma RLS/FORCE RLS é removida. Configuração incompatível é recusada, não corrigida silenciosamente. Compatibilidade dinâmica com FORCE RLS não foi demonstrada.

A UI validada permanece sintética e desconectada; não há fallback operacional. Resultado aceito informa cadastro pendente e convite ainda não enviado; há mensagens para duplicidade, Auth preexistente, dados inválidos, autorização insuficiente, conflito, indisponibilidade e indeterminação.

## Evidências locais executadas

- `node --test tests/admin-user-registration.test.ts tests/student-registration.test.ts tests/admin-account-protection.test.ts`: **107 PASS, 0 FAIL, 0 SKIP**. Inclui validação, ambos os papéis pretendidos, executores inelegíveis/inconsistentes, duplicidade sintética nos três estados, Auth preexistente/inconclusivo/falha, foto, ausência de associação/ativação/envio, snapshot imutável, timeout, confirmação/indeterminação e protocolo simulado de COMMIT/ROLLBACK. Os mocks não demonstram concorrência nem persistência PostgreSQL reais.
- `npm run typecheck`: PASS.
- Typecheck explícito do novo teste (`tsc --ignoreConfig --noEmit ...`): PASS.
- `npm run lint`: PASS, com os dois avisos preexistentes em studentProvisioning.ts e postgresStudentProvisioning.ts.
- Whitespace: conferido no encerramento, incluindo fontes novas não rastreadas.

## PostgreSQL preparado — NOT_EXECUTED

`supabase/tests/admin-user-registration/qualification.sql`: autorização efetiva, duplicidade ativa/pendente/desativada, Auth-only, intenção única, rollback, imutabilidade, ausência de elegibilidade prematura e ACLs. Fixtures exclusivamente sintéticas em transação com rollback.

`same-email.spec`: dois administradores, conflito NOWAIT e tentativa explícita posterior que observa duplicidade, sem segundo registro. `actor-revoked.spec`: revogação concorrente pelo contrato I-01 existente, conflito e recusa após commit da revogação. Cada spec requer banco descartável próprio, fixtures oficiais Auth e descarte integral posterior; a intenção é imutável e não se propõe desabilitar trigger para limpeza. O harness e expectativas SQLSTATE/resultados precisam de qualificação na execução autorizada. A tentativa posterior na spec é uma ação explícita do cenário, não retry do produto.

Dependências futuras: PostgreSQL/Supabase local qualificado, foundation/I-01 e migration incremental com owner/visibilidade completos, psql e isolationtester/harness já usado no projeto. As specs não criam identidades reais nem enviam convites. Nenhum SQL, migration ou teste PostgreSQL foi executado nesta intervenção. Fonte preparada não equivale a validação sintática/dinâmica pelo servidor.

## Preservação e próximo passo

Mantidos: STUDENT_CATALOG_READER e ADMIN_ACCOUNT_PROTECTION = IMPLEMENTED_CONTAINED; ADMIN_ACCOUNT_PROTECTION_REVIEW = READY_FOR_CONTAINED_COMMIT; PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS; PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED; ACCESS_LOCAL_QUALIFICATION = BLOCKED. As pendências anteriores, os 21 cenários integrados NOT_EXECUTED, a preparação ambiental integrada suspensa, L-02F suspensa e a exposição operacional bloqueada não mudam.

Nenhum serviço, acesso remoto, instalação, migration aplicada, identidade Auth real, email, grant operacional, commit ou push. HEAD/branch e índice preservados; os 244 não rastreados anteriores e alterações documentais alheias são preservados. O roadmap recebe somente uma seção nova referente a este incremento.

**Próxima intervenção única recomendada:** revisão técnica dirigida deste cadastro contido antes de qualquer versionamento, incluindo protocolo legado unilateral, normalização/visibilidade Auth, contenções e preparação dos testes SQL. Não iniciar ambiente, binding ou convite sem autorização própria.


## Revisão técnica dirigida — 08/12/2026

`ADMIN_USER_REGISTRATION_REVIEW = READY_FOR_CONTAINED_COMMIT`.

Revisão exclusivamente estática e documental, limitada ao cadastro e seus contratos/dependências diretos. Não foram repetidos testes, typecheck, lint ou campanhas anteriores; os 107 PASS e as verificações locais permanecem evidências da implementação anterior. SQL e duas specs seguem NOT_EXECUTED. Nenhuma remediação foi feita. Não se identificou defeito crítico/alto ou bloqueador do versionamento contido no escopo examinado. A classificação não autoriza aplicação da migration, execução operacional, convite, ativação ou release.

### Findings por severidade e impacto

| ID | Severidade | Evidência e impacto | Gate |
| --- | --- | --- | --- |
| REG-M1 | Média | Reserva legada em `server/cms/sql/provision-student-operations.sql`, ramo `reserve`, escreve sua própria UNIQUE sem consultar `user_registration_intents`. O novo comando observa a tabela antiga, mas o antigo pode reservar após o commit do novo. I-01 `public.create_account` e manutenção direta pelo owner também não usam a chave da intenção. Não existe unicidade global entre todos esses caminhos. | Impede exposição simultânea não coordenada; não bloqueia fonte contida sem binding/grants. |
| REG-M2 | Média | A dobra ASCII é consistente entre comando/constraint nova e chave de conflito legada, mas não qualifica equivalência Unicode/provedor. A consulta oficial Auth é pontual e não bloqueia criação/alteração posterior de identidade externa. `inspectIdentity` é dependência confiável ainda não ligada. | Exige qualificação antes de exposição/convite; nenhuma identidade é associada agora. |
| REG-M3 | Média | A intenção guarda somente display_name composto, não nome/sobrenome separados nem identidade de transição para uma futura conta. Uma união ingênua com accounts duplicaria o usuário visualmente e não permitiria reconstruir sobrenome corretamente. | Requisito para futuro leitor/transição, fora do cadastro contido autorizado. |
| REG-L1 | Baixa | Locks SHARE ROW EXCLUSIVE NOWAIT em tabelas inteiras serializam inclusive cadastros de emails distintos. Contenção gera conflito explícito e não retry. | Limitação de disponibilidade/escala a medir posteriormente; sem perda de integridade demonstrada em fonte. |

A qualificação dinâmica PostgreSQL/ACL/RLS, a validade dos SQLSTATE/resultados das specs no harness e os gates de configuração são pendências de validação, não evidência de execução bem-sucedida. A revisão não converteu ausência de execução em finding funcional confirmado.

### Garantias estáticas e caminhos concorrentes

A intenção não possui FK apontando para um Auth UUID fictício nem dispara criação de conta/membership. O actor_user_id é referência histórica do executor, validada na rotina e sem FK que apague a intenção em cascata. A integridade da conta I-01 é preservada. Não há leitor de admissão que use intenções; helpers exigem conta ativa, identidade e, para administrador, membership. A contagem do último administrador nas proteções existentes usa accounts ativas associadas a cms_admins, não a intenção.

A identidade do executor deriva do serviço existente: bearer original, claims verificados e getUser correspondente, leitura coerente da conta/membership; não vem do payload. A função SQL exige novamente a elegibilidade após locks. O adapter aceita somente sessão própria idle e inicia transação READ COMMITTED; o contrato de conexão dedicado e sua futura concessão ainda precisam de qualificação. A assinatura SQL p_actor é dado fornecido pelo servidor confiável, não prova criptográfica: conceder EXECUTE publicamente permitiria forjar esse dado e continua vedado.

Ordem compatível no caminho novo: cms_admins → accounts → linhas do executor → tabela legada opcional. Administração contida segue membership antes de accounts; o protocolo legado claim/complete também segue essa ordem. O ramo reserve legado não segue a coordenação nova. Não se alteram memberships nem se invocam triggers de revogação por DML no comando novo. Revogação que disputa membership/account pode causar conflito ou impedir a escrita após revalidação. As pendências anteriores de Auth cascade/ordens privilegiadas, caminhos legados, owner/FORCE RLS e revalidação temporal do bearer não são resolvidas.

Inserção e decisão ocorrem na mesma transação; o recibo correlaciona intenção, executor, email, nome, função, foto, versão e estado. Só COMMIT reconhecido e estado idle permitem confirmação. Se a resposta se perder, o estado é indeterminado e não há nova tentativa automática. UNIQUE protege intenções novas entre si; um erro de UUID da operação, ausência de confirmação ou falha de rollback não é convertido em sucesso. Não há recibo durável de convite ou reconciliação operacional.

Coexistência estática efetivamente contida: não foi localizado consumidor operacional dos factories novo ou legado nos pontos de entrada examinados. `api/cms.ts` continua vinculado à composição de conta atual; a composição estudantil antiga só exporta factory dependente de configuração explícita. SQL legado permanece fonte local alheia e não deve ser incluído neste commit. Funções I-01 têm EXECUTE revogado dos papéis API. Owners e operadores privilegiados continuam capazes de manutenção; essa autoridade não é apresentada como caminho coordenado de cadastro. Recomendação futura: retirar o mecanismo legado da superfície operacional pretendida ou fazê-lo compartilhar a reserva autoritativa antes de qualquer coexistência. Não implementar agora.

### Fronteira Auth e requisitos da próxima integração

Auth-only produz reconciliação, CMS existente produz duplicidade e inconclusão/falha não produzem ausência. Não se criam ou alteram identidades e nenhum UUID encontrado é associado. Os locks CMS não bloqueiam criação independente de usuário Auth; nem constraint da intenção nem FK de accounts garantem atomicidade distribuída.

Antes de envio operacional, exigir: observação completa e qualificada de identidade/normalização; reserva autoritativa compartilhada ou legado retirado; tentativa exclusiva persistida e vinculada ao cadastro/versão/email/função; revalidação do executor e da elegibilidade pertinente na fronteira adequada; comprovação de identidade e operação de convite novas quando necessário; recusa/reconciliação de usuário existente ou criado concorrentemente. Resposta SDK com usuário, email correspondente, timestamp, login ou email confirmado isolados não provam criação/aceite deste convite. Resultado externo indeterminado deve ser reconciliado antes de reenvio. A futura conclusão deve recusar tentativa antiga/duplicada/incompatível e respeitar desativação, independentemente de reset de senha. A evidência verificável de conclusão ainda precisa ser definida e implementada.

### Apresentação e projeção futura

Persistidos: email de entrega normalizado por trim, chave de conflito ASCII, display_name composto, função pretendida, executor, identificador, pending_invitation, versão, created_at e photo_requested. Nome obrigatório e sobrenome opcional seguem adaptUserRegistration. Nenhum sobrenome separado pode ser inferido com split do display_name. O futuro leitor pode fornecer somente displayName e deixar campos separados ausentes (UserListItem permite isso), ou exigir decisão contratual própria para preservar partes; não inventar sobrenome vazio como fato nem nova exigência de cadastro.

Foto continua prévia opcional: PNG/JPEG até 2 MiB, validação de metadados/assinatura, sem armazenamento de bytes, URL ou upload. photo_requested não representa foto salva e não autoriza exibí-la como persistida. Não foi acrescentada garantia de decodificação/segurança de upload pelo teste de assinatura. Formulário mantém Aluno como padrão e não está conectado ao comando.

Para a listagem futura, um leitor administrativo autorizado poderá projetar a intenção como item distinto (`registration:<id>`, por exemplo), com email, displayName, função pretendida e status pending_invitation. userStatus/userStatusFilter já o representam como Inativo, sem transformá-lo em disabled. O identificador deve ser discriminado como intenção: não enviá-lo como targetUserId de uma conta nem liberar edição/ativação de conta inexistente. Não foi implementado esse leitor.

A transição futura precisa de vínculo explícito e confiável registrationId → Auth userId/conta CMS, preservando a intenção como histórico e elegendo uma única linha canônica na projeção. Ler o vínculo/conta em snapshot coerente e suprimir a representação substituída antes de contadores/filtros/paginação; não deduplicar automaticamente apenas por email nem associar identidades por semelhança. O schema atual não contém esse vínculo: ele pertence à implementação posterior, com contrato e autorização próprios.

### Contenção e RLS

ACLs novas são restritas ao owner após REVOKE e pós-condição sobre grantees inesperados. Privilégios padrão indevidos fazem a transação falhar; não são aceitos como habilitação operacional. Não há CREATE ROLE, GRANT, política positiva, endpoint ou binding novo. O papel runtime é somente proposta e continuará sem acesso até eventual autorização específica. Função privilegiada tem search_path vazio, objetos fixos qualificados e parâmetros de dados; SQL dinâmico de ACL usa format %I e a consulta legada usa tabela fixa/parâmetro.

A migration recusa accounts/cms_admins com FORCE RLS e exige owner/RLS e visibilidade Auth compatíveis, sem removê-las. Isso não constitui suporte a qualquer instalação com FORCE RLS: configurações diferentes são gate de recusa. A função reavalia visibilidade RLS Auth/legada. Não se comprovou dinamicamente proprietário efetivo, grants herdados, configuração real ou comportamento do servidor. Nenhuma contenção foi removida.

### RN e proposta seletiva

A matriz RN-01 a RN-08 anterior permanece sem ampliação: RN-01 e recusa RN-02 implementadas em fonte, reconciliação operacional pendente; RN-03/RN-04 preparadas; RN-05 implementada no cadastro quanto à indeterminação/ausência de retry e pendente no envio; RN-06 a RN-08 dependem do fluxo de convite/ativação/reset, sem reativação introduzida neste comando.

Nove caminhos propostos, oito novos mais somente os hunks deste incremento no roadmap:

1. `server/cms/adminUserRegistration.ts`
2. `server/cms/postgresAdminUserRegistration.ts`
3. `supabase/migrations/20261208010000_admin_user_registration.sql`
4. `tests/admin-user-registration.test.ts`
5. `supabase/tests/admin-user-registration/qualification.sql`
6. `supabase/tests/admin-user-registration/same-email.spec`
7. `supabase/tests/admin-user-registration/actor-revoked.spec`
8. `docs/admin-user-registration-contained.md`
9. `docs/mvp-readiness-and-prioritized-roadmap.md` — apenas seções “Cadastro administrativo de usuários — incremento contido em 08/12/2026” e “Revisão dirigida do cadastro administrativo — 08/12/2026”.

Mensagem proposta: `feat(accounts): implement contained administrative user registration`.

As dependências de import diretas dos novos módulos/teste estão em HEAD ou nestes nove caminhos. A migration requer foundation e I-01 já versionadas. A referência opcional ao SQL legado não o torna dependência obrigatória nem autoriza incluí-lo. Referências documentais históricas locais não representam módulos incorporados. Inspeção dirigida não encontrou credenciais ou dados de usuários reais no lote; fixtures usam example.invalid e UUIDs sintéticos. Isso não é auditoria geral de segredos do repositório.

Não adicionar integralmente o roadmap: ele também contém alterações anteriores de R2 deliberadamente excluídas. `docs/cms-local-database-validation.md` continua fora do lote. No futuro staging autorizado, revisar o patch staged dos nove caminhos e preservar exatamente o restante do working tree. Nenhum git add/commit executado nesta revisão.

Estado confirmado na revisão: branch staging/current-account, HEAD bdeff55fe8f37d471e7901bbf67b3e7b87887c13, índice vazio e 252 não rastreados. Apenas este documento e o roadmap recebem acréscimos documentais de revisão. Preservados todos os arquivos funcionais, os 244 não rastreados preexistentes e demais alterações alheias. Sem consulta remota; ahead/behind permanece informação histórica. Classificações anteriores e bloqueios mantidos.

**Próxima intervenção única recomendada:** commit seletivo dos nove caminhos/hunks propostos, somente após autorização expressa. Não iniciar remediação, ambiente ou exposição operacional.
