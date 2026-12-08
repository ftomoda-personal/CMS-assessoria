# Mudança de função e desativação — proteção administrativa contida

08/12/2026 — **ADMIN_ACCOUNT_PROTECTION = IMPLEMENTED_CONTAINED**.

Fonte concluída para dois comandos privados e verificações locais aprovadas. PostgreSQL dinâmico e concorrência real **NOT_EXECUTED**; sem garantia global já demonstrada, operação, integração ou release aprovadas. `STUDENT_CATALOG_READER = IMPLEMENTED_CONTAINED`, `PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS`, `PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED`, `ACCESS_LOCAL_QUALIFICATION = BLOCKED` preservados. Preparação ambiental e L-02F suspensas; 21 cenários integrados NOT_EXECUTED.

## Arquitetura e comandos

`server/cms/adminAccountProtection.ts`: serviço server-side sem binding, ambiente, SDK/driver automático ou ator fornecido no input. `createAdminAccountProtection()` sem dependências retorna unavailable. A composição futura deve fornecer a fronteira atual de conta/Auth qualificada; somente administrador ativo com identidade própria validada chega à persistência. UUID de ator deriva dessa fronteira, não de role/id do frontend. A fronteira é request-local e não é admissão ALS nem liveness contínua.

Entradas de intenção exatas:

- `{command:'change-role', targetUserId, role:'student'|'administrator'}`.
- `{command:'disable', targetUserId}`.

Ator, status, e-mail, outros campos e comandos de ativação/reativação/exclusão são recusados. Target é intenção de gestão, não autoridade. UUIDs de operação são gerados pela dependência confiável do servidor, nunca usados como autorização. A própria conta é recusada no serviço e novamente no SQL.

`server/cms/postgresAdminAccountProtection.ts`: adapter desconectado usa o contrato PostgresConnector existente, transação própria READ COMMITTED READ WRITE, search_path local pg_catalog e statement_timeout explícito. Valida identidade/atributos reais do principal proposto `cms_account_management_runtime`, sem superuser/bypass/inherit/memberships, e protocolo transacional. O nome é contrato candidato; nenhum papel ou grant foi criado. Nenhum dos readers atuais ganhou execução da função ou acesso a tabelas.

`supabase/migrations/20261208000000_admin_account_protection.sql`: migration incremental **somente em fonte**, após foundation/I-01. Função privada `cms_private.manage_account_contained(operation,actor,target,command,role)` e recibos privados imutáveis. Não foi aplicada, parseada ou qualificada em PostgreSQL nesta intervenção.

## Autorização e transições

Após adquirir coordenação e locks, o SQL relê executor e alvo. Executor precisa de accounts role administrator/status active e membership cms_admins correspondente. Ausência, aluno, pending, disabled ou inconsistência não concedem autoridade. Não se usa metadata JWT como papel, auth.users como prova de elegibilidade ou service_role como executor substituto. A função SQL confia no backend para verificar o bearer e fornecer o ator correto; ela não autentica o UUID sozinha. Como não há EXECUTE runtime/API ou binding, ninguém ganhou esse canal.

Alvo precisa de conta **active** e coerência role/membership: administrator deve ter membership; student não deve tê-la. Mudança de função preserva status ativo e atualiza membership coerentemente; desativação preserva a função e muda apenas status para disabled, removendo membership se houver. Display name/e-mail/identidade Auth não são alterados. Mudança para a função já vigente gera recibo com changed=false, sem alteração de conta/membership; é registro de comando sem efeito, não evento fictício de mudança/reativação.

Pending/disabled, estado/função desconhecidos, comando ou intenção inválidos são recusados. Não há ativação, reativação, exclusão, senha, cadastro ou convite. A UI atual pode permitir edição de campos/função em mais estados: o novo backend permanece conservador e **não** implementa essas transições; habilitá-las exigiria decisão explícita. A política de exclusão permanece aberta e não foi escolhida aqui.

## Própria conta e último administrador

A comparação executor/alvo usa o UUID obtido pela autoridade confiável, não dois IDs declarados pelo cliente. No SQL p_actor=p_target é sempre recusado para os dois comandos, independentemente do frontend.

Administrador elegível na contagem significa **accounts administrator + active + cms_admins**. Pending, disabled, estudante ou admin sem membership não são contados. A contagem é feita depois dos locks; antes de remover elegibilidade do alvo admin exige mais de um elegível e, depois da mutação, verifica que continua existindo ao menos um. A própria autorização de um ator distinto também fornece outro administrador elegível; a contagem explícita é defesa adicional. Não se inventou um caminho artificial para executar “remover o último” com um ator que não fosse administrador.

Garantia pretendida em fonte: os novos comandos, executados conforme o contrato transacional, preservam a invariância enquanto detêm os locks. Ainda não é prova dinâmica de concorrência. Não se afirma invariância global de todas as escritas do sistema.

## Coordenação, ponto de decisão e conflitos

1. Exigir READ COMMITTED/READ WRITE em transação própria, sem operações anteriores que invertam a ordem de locks.
2. `LOCK TABLE cms_admins, accounts IN SHARE ROW EXCLUSIVE MODE NOWAIT`, nessa ordem. A primeira relação coincide com a coordenação I-01. É uma coordenação conservadora de baixo volume MVP, não solução de alta vazão.
3. Memberships do executor/alvo ordenadas por UUID com FOR UPDATE NOWAIT; depois contas, na mesma ordenação.
4. Reler autorização e alvo, proteger a própria conta, validar transição e contar elegíveis; esse é o ponto de decisão transacional.
5. Atualizar conta, inserir/remover membership normalmente e gravar recibo, na mesma transação; manter locks até conclusão.
6. Confirmar COMMIT + ReadyForQuery idle antes de expor confirmação ao serviço.

NOWAIT gera conflito 55P03 em vez de esperar por upgrade de lock de caminhos legados. Entre novos comandos não se adquirem locks em ordens opostas, nem se fazem retries. Escritas concorrentes via DML em accounts/memberships conflitam com esses locks de tabela; locks de linha de revogação existentes também podem causar recusa antes da mutação. Uma operação que chegue depois de um COMMIT precisa reler o estado e pode recusar executor revogado/alvo alterado.

O core de revogação explícita segue membership → geração → admissões. O DML de membership preserva seus triggers/FKs, mas não permite presumir que a ordem dos efeitos de AFTER DELETE/cascatas seja idêntica à sequência da função explícita; essa interação depende de qualificação própria. Eles não criam geração/admissão, não desabilitam triggers e não simulam prova de password-grant. Transações externas que façam DML/locks em ordem diferente, cascatas a partir de Auth ou manutenção privilegiada podem ainda produzir deadlock/erro. Não há prova de ausência global de deadlocks; códigos 40P01 e conflitos não recebem retry automático. Qualquer futura composição precisa transação fresca, budgets e descarte de sessão qualificados.

## Revogação e caminhos fora da garantia

Demissão de função administrativa e desativação removem membership na mesma transação; se os mecanismos ALS/core estiverem instalados, preservam sua geração, FK/cascade de admissões e tombstones por meio dos triggers existentes. Erro em hook aborta a transação e o recibo junto. Não há chamada externa de logout, e-mail, Auth admin ou revogação de refresh token.

Disabled de aluno nega elegibilidade CMS pela conta; não apaga sessão Auth. Revogação geracional/sessão ALS sem mudança de accounts/membership **não** é equivalente a disabled: a fronteira de admissão/liveness existente permanece requisito de eventual canal que dependa de ALS. Os novos comandos não a qualificam, não a substituem e não tornam o caminho operacional. Expiração/invalidação de bearer durante o comando não recebe garantia contínua adicional; qualificação da fronteira temporal continua pendente antes de operação real. SQL revalida elegibilidade CMS sob locks, não inventa prova Auth.

Caminhos que continuam sem a mesma proteção de invariância:

- `public.update_account` histórico: começa pelo lock cms_admins, portanto serializa certas escritas, mas **não** protege própria conta/último admin/transições; continua sem EXECUTE de API e não foi alterado.
- `public.create_account` e futuras rotas de ativação/cadastro: pending não conta como admin ativo; futuro fluxo ainda precisa contrato próprio, sem promoção automática por convite/reset.
- DML/DELETE/TRUNCATE por owner/manutenção, concessões futuras indevidas, delete de auth.users e cascatas, alteração de policies/triggers/DDL. Locks podem coordenar a execução em voo, mas esses caminhos podem violar o estado depois do commit por não verificar a invariância.
- Revogação ALS/F10: possui seus locks/contratos e não foi requalificada; revogação de geração, sessão e conta têm escopos diferentes.

Não expor o comando novo enquanto outros caminhos operacionais permitirem contornar as mesmas proteções. As contenções atuais são parte dessa condição, não autorização para remover legado ou mudar contratos nesta intervenção.

## Recibos e resultados indeterminados

Tabela privada registra operação/ator/alvo/comando, função/status antes/depois, changed e timestamp do banco. Sem FK de cascata em identidade: histórico não some se houver manutenção futura de Auth. Trigger bloqueia UPDATE/DELETE/TRUNCATE; constraints limitam estados, coerência da mudança e própria conta. Recibos são observações internas da transação, não sessão ou capability.

Reutilizar operation_id já registrado provoca conflito e exige reconciliação, sem redispatch automático. O adapter só retorna committed após protocolo confirmado. Rejeição SQL conhecida só vira rejected quando há ROLLBACK + idle confirmado. Perda de COMMIT ACK, rollback não confirmado, cancelamento após dispatch, shape/identidade de recibo incompatíveis ou deadline tardio são **uncertain**, nunca sucesso, rollback presumido ou permissão de tentar novamente. Destruir socket não prova rollback. O serviço gera uncertain com operationId para revisão/reconciliação privada futura; não foi criado novo endpoint de reconciliação nem alterada a política de identidades Auth.

Conector fornecido precisa preservar a evidência de protocolo: um transporte que destrua conexão após erro SQL poderá produzir uncertain mesmo para recusa conhecida. Isso é conservador; não prometer rejected sem ACK de rollback. Nenhum conector operacional foi instalado ou criado para fazer esses testes passarem.

## Privilégios e apresentação

SECURITY DEFINER é necessário na função privada para ler I-01 e escrever conta/membership/recibo sem conceder tabelas ao futuro runtime. É executada pelo owner comum já qualificado, com preflight de ownership/RLS/ausência de policies positivas em accounts e reachability de API/runtime. search_path vazio, relações qualificadas, parâmetros tipados e sem SQL dinâmico na mutação. Bloco de contenção usa format(%I) somente para revogar ACLs nos **novos** objetos e verifica grantees inesperados.

Nenhum papel LOGIN, grant, policy positiva, HTTP/RPC público ou default privilege criado. RLS ligado no recibo, sem policy positiva; owner confiável opera apenas dentro do contrato privado. EXECUTE e tabela são revogados de PUBLIC/API e papéis cms existentes; default grant inesperado aborta a migration em vez de ampliar exposição. Não se alteraram históricos, funções/policies legadas, I-01, availability ou deployment.

`managementEditOutcome` apenas traduz confirmed/rejected/uncertain/unavailable para os resultados já existentes do editor. Não liga callbacks nem confirma salvamento de nome/displayName, que está fora do comando. A confirmação de mudança de função via diálogo e desativação separada do salvamento continuam no componente aprovado. Nenhum layout/Spectra alterado e nenhum fallback sintético operacional. Nunca adaptar SyntheticEditCallbacks.save inteiro para esse comando fingindo ter persistido campos cadastrais.

## Testes executados

- `tests/admin-account-protection.test.ts`: **47 PASS, 0 FAIL, 0 SKIP**, incluindo validação de intenção, estados do executor, própria conta, identidade Auth incompatível usando a fronteira existente com providers sintéticos, resultados/recibos vinculados, cancelamento/deadline, confirmação de commit/rollback, principal indevido, lost ACK e inspeção estática de locks/contagem/contenção.
- `tests/user-edit.test.ts`: **19 PASS, 0 FAIL, 0 SKIP**, regressão local da apresentação/contratos existentes sem alterações. Total distinto: **66 testes PASS**. Não somar reexecuções parciais do desenvolvimento como casos adicionais.
- Nova rotina de validação UUID inicialmente rejeitou entradas válidas por formato incompleto; corrigida no novo módulo. Rodadas seguintes aprovaram 44 e, após ampliar casos, 47 testes novos. Não foi defeito PostgreSQL nem alteração do contrato de UUID.
- Typecheck produto/server e typecheck explícito do novo teste: PASS. Lint PASS com os mesmos dois avisos no-control-regex preexistentes em studentProvisioning/postgresStudentProvisioning. Whitespace direcionado PASS.

São testes unitários/sintéticos (incluindo protocolo simulado) e estáticos. Inspeção da contagem/locks não é teste dinâmico do último admin; fake SQLSTATE/ACK não prova COMMIT ou rollback em rede. Nenhum banco, Auth real, TLS, serviço ou ambiente iniciado.

## PostgreSQL preparado — NOT_EXECUTED

`supabase/tests/admin-account-protection/qualification.sql`: fixtures sintéticas em transação/ROLLBACK sobre plataforma oficial, após foundation/I-01/nova migration selecionadas. Exercita autorização SQL efetiva, própria conta, transições, contagem de inelegíveis, promoção/desativação, rollback de conta/membership/recibo por erro após a mutação, último admin, grantees/imutabilidade; verifica geração opcional se o core estiver instalado. Owner é setup, não identidade autenticada operacional. Não burla constraints, triggers ou RLS para fabricar aprovação.

Cinco specs isolationtester independentes, cada um exige banco descartável novo com as mesmas migrations e nenhuma fixture anterior; não há teardown destrutivo de histórico (descartar somente o banco no encerramento autorizado futuro):

| Spec | Ordem e expectativa congelada |
|---|---|
| role-role.spec | A rebaixa B; B recusa por lock 55P03; depois do COMMIT de A, B recusa por não ser admin 42501; exatamente um recibo e um admin elegível |
| disable-disable.spec | A desativa B; tentativa B contra A conflita; após COMMIT B é inelegível; exatamente um recibo e um admin |
| role-disable.spec | A rebaixa B enquanto B tenta desativar A; mesmas recusas/revalidação e invariante |
| executor-revoked.spec | Legado I-01 desativa A primeiro; novo comando de A conflita enquanto em voo e depois nega executor 42501; nenhum recibo novo |
| target-disabled.spec | Legado desativa alvo S primeiro; novo comando conflita e depois nega target não ativo 23514; nenhuma reativação/recibo |

Conflitos NOWAIT são recusas esperadas, não espera/liberação automática. Revisar mensagens/SQLSTATE e invariantes na saída completa, não só exit do runner. Nenhum desses arquivos foi executado ou aceito pelo parser PostgreSQL/isolationtester nesta intervenção.

Perfil opcional de hooks exige seleção revisada de foundation → admission foundation → revocation core/journal → I-01 → nova migration; os preflights históricos de bases vazias devem ser respeitados. Perfil mínimo não instala/ativa ALS. Não aplicar diretório inteiro por descoberta. Casos Auth/signature, principal real, priv/ACL efetivas no destino, COMMIT/ReadyForQuery reais e integração continuam pendentes. Não retomar ambiente suspenso para executá-los automaticamente.

## Pendências, classificação e próxima intervenção

A implementação em fonte cobre os dois comandos com suas proteções no percurso contido; não fecha R4 operacional nem toda a invariante global. Pendências: executar SQL/concorrência sob futura autorização; qualificar principal privado/ACL/owner/RLS e transporte; fechar eventual superfície legada de escrita autorizada antes de exposição; definir política temporal de Auth/admissão da composição; vincular editor sem confundir salvamento de nome; reconciliar resultados uncertain de forma autorizada. Mudanças de função em pending/disabled e política de exclusão continuam decisões não implementadas.

Cadastro administrativo, convite automático, senha inicial, ativação válida, não reativação por convite antigo/reset, catálogo e qualificação integrada continuam requisitos obrigatórios do MVP. Não são pós-MVP nem foram substituídos por esses comandos.

Próxima intervenção única recomendada: revisão técnica delimitada deste incremento e dos caminhos de escrita/lock identificados antes de decidir versionamento ou execução dinâmica. Não iniciar ambiente, liberar grants, repetir campanhas históricas ou implementar outro fluxo automaticamente. Aguardar revisão antes de commit/push ou nova intervenção.

### Limite específico dos hooks com FORCE RLS

O core histórico usa FORCE ROW LEVEL SECURITY em geração/revogações/admissão. A presença de triggers, por si só, não prova que o owner desta função privada consegue executá-los no perfil efetivo: permissões/policies/ownership devem ser compatíveis com o contrato já qualificado. Sem essa condição, a chamada falha e reverte integralmente; não se remove FORCE RLS, não se concede BYPASSRLS ao runtime e não se criam policies compensatórias. O perfil opcional preparado exige essa revisão específica antes da execução. A relação com hooks foi preservada em fonte, não dinamicamente aprovada.

## Arquivos do incremento e estado do repositório

Criados:

- `server/cms/adminAccountProtection.ts`.
- `server/cms/postgresAdminAccountProtection.ts`.
- `supabase/migrations/20261208000000_admin_account_protection.sql`.
- `tests/admin-account-protection.test.ts`.
- `supabase/tests/admin-account-protection/qualification.sql`.
- `supabase/tests/admin-account-protection/role-role.spec`.
- `supabase/tests/admin-account-protection/disable-disable.spec`.
- `supabase/tests/admin-account-protection/role-disable.spec`.
- `supabase/tests/admin-account-protection/executor-revoked.spec`.
- `supabase/tests/admin-account-protection/target-disabled.spec`.
- `docs/admin-account-protection-contained.md`.

Atualizada somente a seção nova de R4 no roadmap; alterações documentais anteriores preservadas. Branch staging/current-account e HEAD a19c6681093126750c86b8edf77d2c917e91c4d6 mantidos, índice vazio. Os 244 não rastreados preexistentes permanecem; 11 novos arquivos, total esperado 255. Nenhum arquivo histórico, proteção de deployment, Spectra ou outro código preexistente foi modificado. Sem commit/push ou acesso remoto. Working tree deliberadamente não está limpa por conter incrementos/alterações excluídas anteriores.


## Revisão técnica final — 08/12/2026

**ADMIN_ACCOUNT_PROTECTION_REVIEW = READY_FOR_CONTAINED_COMMIT**.

Nenhum defeito demonstrado que comprometa a segurança/integridade do escopo **sem binding e sem grants** foi identificado na revisão estática delimitada. Isso não aprova SQL dinâmico, último administrador global, hooks no catálogo real, concorrência ou operação. `ADMIN_ACCOUNT_PROTECTION = IMPLEMENTED_CONTAINED` e todas as classificações/evidências anteriores preservadas. Os 47+19 PASS são históricos; nenhum teste repetido nesta revisão.

### Findings classificados por severidade e escopo

| Severidade / escopo | Evidência e limite | Encaminhamento |
|---|---|---|
| Média — risco de futura exposição | Auth/conta atual são verificadas antes de executar a transação. O serviço não transporta/revalida a expiração do bearer durante a escrita, e o SQL verifica elegibilidade CMS, não liveness Auth/admissão ALS. Revogar geração/sessão ALS sem mudar conta/membership não é a mesma condição que disabled | Antes de binding, definir e qualificar instante de autenticação/admissão e comportamento durante revogação, preservando os mecanismos confiáveis existentes. Não devolver “rejeitado sem efeito” depois de um COMMIT conhecido só porque a sessão mudou; efeito/entrega precisam tratamento explícito. Não implementar correção nesta revisão |
| Média — compatibilidade condicional FORCE RLS | A função nova é SECURITY DEFINER do owner; hooks core são SECURITY INVOKER e encontram esse current_user, não automaticamente cms_f10_runtime/session_user. Policies F10 são dirigidas ao runtime F10, e FORCE RLS também afeta owners comuns | Owner sem SUPERUSER/BYPASSRLS ou policy aplicável terá INSERT/UPDATE de geração/tombstone negado ou filtrado. É incompatibilidade **condicional demonstrável**, não conclusão sobre atributos instalados. A falha reverte conta/membership/recibo; não é revogação silenciosamente aprovada. Resolver/qualificar o perfil antes de exposição, sem remover FORCE RLS nem ampliar privilégios automaticamente |
| Média — limite global preexistente | update_account legado não protege próprio/último; manutenção e certas capacidades privilegiadas da plataforma podem alterar accounts/membership fora da função nova | Permanecer contidos ou sob responsabilidade de manutenção explicitamente delimitada; verificar ACL/canais efetivos antes de futura operação. O incremento não cria esses caminhos e não os aprova |
| Média — concorrência com manutenção Auth | Promoção insere membership e pode precisar de lock FK em auth.users depois de accounts. Delete de Auth pode deter a linha Auth e aguardar cascata em accounts: auth.users → accounts versus accounts → FK Auth | Há inversão **possível e identificável** fora do protocolo dos novos comandos; NOWAIT nos locks explícitos não cobre waits implícitos de FK/triggers. Pode haver abort por deadlock; não afirmar ausência global. Evitar concorrência de manutenção fora de protocolo e qualificar a interação antes da exposição; não adicionar locks/permissões Auth nesta revisão |
| Baixa — lacuna da qualificação concorrente preparada | Os cinco specs existentes conflitam primeiro no lock de tabela. Não isolam o caso de um revogador/locker que detenha somente lock de linha de membership compatível com SHARE ROW EXCLUSIVE | Antes de declarar concorrência qualificada, acrescentar somente um caso essencial de lock de linha/core com NOWAIT, sem confundir revogação geracional com disabled. Não foi criado/executado novo cenário agora |
| Baixa — reconciliação pendente | Recibo é privado; não existe novo mecanismo de reconciliação nem política de redispatch de uncertain. Uma operação sem mudança também pode produzir recibo changed=false | Manter UI bloqueada em uncertain e usar operationId somente para inspeção/reconciliação autorizada futura; não repetir automaticamente a mutação nem confirmar outra identidade |

Não há remediação funcional exigida para o **commit contido**. Findings acima são limites/qualificações/decisões antes de exposição, não justificativa para ampliar escopo ou corrigir código nesta revisão. Nenhuma garantia histórica foi promovida.

### Autorização, ponto da mutação e consistência

O contrato de entrada não aceita ator, status, e-mail ou outros comandos. O alvo é intenção; a identidade vem da fronteira atual, é validada como própria e só então capturada no write imutável. A função privada não autentica p_actor por si só: esse parâmetro só pode vir do backend confiável. Ela continua sem EXECUTE operacional.

Após coordenação, SQL relê ator e alvo; exige administrator/active/membership do ator, nega própria conta e exige alvo active com role/membership coerentes. Pending/disabled/ausente/estado incompatível não são reparados nem ativados. A comparação e contagem usam registros reais, não contagem prévia/UI. Promoção adiciona membership; demissão/desativação removem-na; desativação não muda função e mudança de função não muda status. Repetir a mesma função é no-op de estado com recibo de comando explícito, não reativação.

READ COMMITTED obrigatório + PL/pgSQL VOLATILE permite snapshots novos nos comandos internos depois da aquisição dos locks; não se confia no snapshot da chamada Auth anterior. SHARE ROW EXCLUSIVE impede DML concorrente das duas relações enquanto detido. Seleções de linha FOR UPDATE por terceiros são diferentes: podem coexistir com o lock de tabela e então provocar NOWAIT na linha. Por isso NOWAIT sozinho não é prova de invariância. O ponto de decisão CMS é depois dos locks e releituras, imediatamente antes de alterar estado; a validade contínua do bearer nesse intervalo ainda não é comprovada.

### Atomicidade, identidade dos recibos e conclusão

Conta, membership e recibo pertencem à mesma transação do adapter. Constraint, trigger/hook ou erro de inserção do recibo aborta a tentativa; não há efeito externo. O recibo SQL não atesta COMMIT. Adapter valida objeto de uma linha e binds de operation/ator/alvo/comando/requested_role/resultado, depois exige COMMIT+idle. Serviço valida novamente o recibo contra o write congelado. Não há caminho observado de confirmação de outra operação/identidade a partir de recibo válido deste contrato.

Recusa SQL conhecida só resulta rejected se ROLLBACK+idle for confirmado. Unique operation id, erro de protocolo, ACK perdido, sinal abortado ou resposta fora do prazo ficam uncertain. O adapter não tenta repetir comando/COMMIT, mudar role ou trocar de principal. Descarte da sessão é executado em finally, inclusive erro; isso não é evidência de rollback. Em implantação, a liberação efetiva e os ACKs precisam de transporte próprio qualificado — testes com session simulada não são essa evidência.

Recibos são imutáveis por DML via trigger e sem privilégios para API/runtime no contrato preparado; owner/superuser capazes de DDL continuam autoridade de manutenção, não se promete armazenamento inviolável contra esse administrador. Confirmação é observação do efeito, não autorização reutilizável. Reconciliação futura precisa bind integral do intent e estado committed; ausência de recibo não prova que outra tentativa pode ser disparada.

### Matriz dirigida dos caminhos de escrita

Classes: **A** coordenado/protegido nos novos comandos; **B** contido sem exposição operacional autorizada; **C** manutenção privilegiada; **D** capacidade potencial que não preserva invariantes; **E** efetividade não determinável estaticamente. A classificação refere-se ao caminho descrito; catálogo instalado não foi inspecionado. Um arquivo em fonte não prova instalação nem acesso por um usuário.

| Caminho / arquivo | Efeito / principal / exposição prevista | Contenção verificada em fonte | Locks / própria conta / último admin | Classe e risco residual |
|---|---|---|---|---|
| Novos manage_account_contained + serviço/adapter | Função/status/membership/recibo; futuro runtime dedicado, hoje somente owner de setup pode executar após aplicação autorizada | REVOKE PUBLIC/API/cms roles nos novos objetos, checagem de default ACL/reachability; sem driver default, binding, HTTP/policy positiva | cms_admins→accounts + linhas ordenadas; ambas proteções explícitas após locks; commit confirmado | **A** no contrato da implementação; exposição ainda bloqueada. Dinâmica não comprovada |
| I-01 public.update_account | Role/status/displayName; cria/remove membership; SECURITY DEFINER owner | REVOKE EXECUTE PUBLIC/anon/authenticated/service_role; nenhum handler novo para gestão | cms_admins primeiro, depois accounts por DML; não protege própria/último nem ativa apenas por fluxo válido | **B** função legada contida; se futuramente concedida, seria caminho D e precisaria correção separada |
| I-01 public.create_account | Insere pending de qualquer papel; não adiciona membership | Mesmos REVOKEs de API; exige membership do ator segundo helper existente, que sozinho pode ser legado | cms_admins primeiro; criação pending não reduz admin ativo; não é proteção geral de gestão | **B**. Não é cadastro Auth/convite/ativação completos |
| student_provisioning_core/complete em server/cms/sql/provision-student-operations.sql | Cria student/pending após observação aceita, sem mudar conta conflitante; owner privado | Funções sem EXECUTE de API/runtime, gate/default ACLs; composição desligada; gateway exige prova newInvitation | Claim/complete/reconcile coordenam cms_admins→accounts; insertion-only não remove admin, não altera própria função | **B**; atividade externa depois do claim tem limite de race documentado, sem ativação ou garantia de identidade eterna |
| Bootstrap I-01 e setup/migrations | Backfill de contas a partir de memberships; owner/operator | Não é endpoint ou comando de usuário; seleção de migrations é autorização distinta | Lock cms_admins; não é protocolo futuro de última conta ou reativação | **C**. Não repetir migration para reparar estado operacional |
| DML/DELETE/TRUNCATE/DDL por owner ou papel privilegiado | Pode alterar/remove contas/memberships, policies/triggers ou recibos | Fora da autoridade runtime aprovada; owner conserva poderes inerentes | DML conflita com locks em voo; depois pode remover último ou próprio sem as checks novas. DDL pode mudar o contrato | **C**; não há invariância global contra manutenção |
| service_role → public.cms_admins via plataforma | DML de membership é tecnicamente possível se grants de tabela/BYPASSRLS reportados persistirem; requer credencial privilegiada, não bearer estudantil | Foundation revoga tabela de PUBLIC/anon/authenticated, **não de service_role**; I-01 revoga accounts e funções, não toda capacidade de tabela cms_admins. Relatório I-03E registra DML service_role estruturalmente, não prova atual | Locks nativos bloqueiam durante nova transação; não há própria/último no DML isolado | **D potencial**, restrito à credencial privilegiada; efetividade atual **E**. Não afirmar acesso aberto ao aluno ou deployment ativo. Enquadrar manutenção/ACL antes de expor; não revogar automaticamente |
| Auth Admin/delete auth.users e FK cascades | Remoção de identidade pode apagar accounts/membership e acionar revogação; operador/serviço Auth privilegiado | Não existe delete Auth nos novos comandos/handler; autoridade externa da plataforma não foi auditada | Auth→cascatas não segue integralmente cms_admins→accounts; risco FK/deadlock e remoção de último fora da invariante | **C**, efetividade do destino **E**; exige responsabilidade/protocolo de manutenção |
| revoke_cms_access/revoke_reserved_cms_access, core/journal F10 | Geração, admissões, tombstones e intents; não altera role/status de accounts ou remove membership no caminho normal | Migrations privadas e provisioning F10 separado; API sem execução, runtime F10 mínimo distinto, ALS inativo; fontes opcionais fora deste lote | Operação/intent→membership linha→geração→admissão. Não executa proteção própria/último porque revogação de sessão/geração não é gestão CMS | **B** no CMS atual; compatibilidade de RLS/locks do destino **E**. Não promover revogação geracional a disabled nem liberar operação ALS sem admissão |
| DELETE/INSERT cms_admins → triggers/FK core | Rota interna de geração/admissões disparada pelo DML autorizado ou manutenção | Sem grant novo; roles/ACL/policies/owner de instalação continuam requisitos | Membership já detida; geração/cascata podem acrescentar locks. Não acrescenta própria/último sozinha | **A** quando originada do comando novo e perfil compatível; **C/E** nos demais contextos |
| REST/RPC como anon/authenticated para accounts/gestão | Tentativa de escrita direta pelas identidades de usuário | I-01 revoga todos os privilégios de accounts e EXECUTE de gestão; cms_admins tem somente SELECT próprio para authenticated na foundation, sem DML/policy positiva de gestão | Nenhum caminho de escrita autorizado demonstrado; UI não altera isso | **B**. ACLs efetivas/deriva de catálogo precisam de prova futura; não presumir grants restaurados |

Os únicos DML explícitos de accounts/membership encontrados na busca dirigida são I-01, provisioning student privado e o novo incremento; cascatas/manutenção são mecanismos adicionais acima. A busca não é auditoria geral ou inventário de ambiente remoto. Nenhum caminho foi alterado para acomodar o novo comando.

### Hooks e FORCE RLS por evento

| Evento / objeto | Executor e objetos envolvidos | RLS, locks e efeito transacional | Conclusão estática |
|---|---|---|---|
| INSERT membership / track_cms_membership_generation | Trigger invoker herda current_user da função definer; insere/avança cms_membership_generations; guard força avanço, sem reset | Membership precede geração; tabela FORCE RLS. Policies F10 não se aplicam automaticamente ao owner | Evento preservado; sucesso depende do owner/policy. Negação de INSERT aborta toda a promoção |
| DELETE membership / generation + FK admission cascade | Invoker atualiza geração; ausência filtrada pode gerar Missing generation state; FK remove admissões e hooks preservam tombstones | Membership é retida; ordem relativa de AFTER triggers/cascade não deve ser presumida idêntica à função de revogação explícita. Objetos privados usam FORCE RLS | Identidades/histórico preservados pelo caminho original se autorizado; erros fazem rollback de todo o comando. Ordem/efeitos reais pendentes |
| UPDATE/DELETE admission / remember_cms_session_revocation | Invoker grava terminal tombstone em cms_session_revocations; guard não permite desfazer revoked_at ou alterar identidade/expiry | Mesma transação do DML/cascade, com locks e ACL/RLS próprios | Não foi modificado; não prova logout/invalidação de JWT no Auth |
| revoke_cms_access('user'/'session') | Invoker qualificado F10; advisory operação→membership FOR UPDATE→geração→admissões/recibo | FORCE RLS atendida apenas por perfil autorizado. Pode coexistir com locks de tabela, mas conflitar na linha | Necessita cenário crítico de linha e qualificação do perfil; não é caminho público novo |

Owner comum de accounts/cms_admins sem FORCE é precondição do novo definer. Isso **não** desliga nem ignora FORCE nos objetos core. Se o owner for ordinário sem policy aplicável/BYPASSRLS, o perfil core sem policies ou com policies só TO cms_f10_runtime não autoriza suas escritas. Essa incompatibilidade condicional é verificável pela fonte; atributos, memberships, policies efetivas e instalação atual são inconclusivos sem catálogo. Não se assume superuser para “fazer funcionar” nem se transfere a função ao runtime F10. Nenhuma remoção de FORCE, alteração de hook ou grant foi recomendada para execução automática.

### Adequação dos cinco specs e lacunas mínimas

Revisados role-role, disable-disable e role-disable: primeira operação detém lock de tabela até COMMIT; segunda deve recusar 55P03 e rollback. Em nova transação após commit, ator B demitido/desativado deve recusar 42501. Invariantes finais esperadas: um admin elegível, um recibo. São ordens de tentativa explícitas, não prova de duas mutações autorizadas simultâneas ou de espera/liberação.

executor-revoked e target-disabled usam update_account legado como owner de setup com auth.uid de B; primeiro mantém locks, a nova tentativa deve recusar e, depois do commit, reler ator disabled (42501) ou alvo disabled (23514), sem recibo/reativação. Esse uso em teste não torna o legado operacionalmente aprovado. Todas as sessões definem READ COMMITTED; BEGIN anterior ao lock não fixa snapshot repetível. Fixtures, SQLSTATE/mensagens e DO verify precisam da saída real do runner, não apenas exit 0. Os arquivos não foram parseados/executados por PostgreSQL nesta revisão.

Qualificação SQL preparada cobre rollback de conta/membership/recibo, atores/transições inválidos, proteção própria e contagem de elegíveis. Como um ator autorizado distinto do alvo também é admin elegível, o caso “último” válido é recusado pela própria conta ou por ator inelegível; não fabricar contador inconsistente para atingir um branch. O teste de hooks opcional é limitado a geração; não cobre automaticamente todos os tombstones/cascatas/efeitos Auth.

Um cenário de lock somente de linha/core é o acréscimo mínimo essencial antes da aprovação concorrente. Para o perfil de hooks, ainda faltará evidência de atomicidade completa com falha de RLS/hook e tombstone real; não converter esses limites em nova campanha extensa agora. Nenhum teste ou instrumento foi acrescentado nesta revisão.

### Proposta de commit seletivo — 12 caminhos

Versionamento contido é aceitável com findings documentados, mediante autorização explícita posterior. Mensagem candidata: `feat(accounts): add contained role change and disable protection`. Não executar staging/commit/push nesta revisão.

1. `server/cms/adminAccountProtection.ts`.
2. `server/cms/postgresAdminAccountProtection.ts`.
3. `supabase/migrations/20261208000000_admin_account_protection.sql`.
4. `tests/admin-account-protection.test.ts`.
5. `supabase/tests/admin-account-protection/qualification.sql`.
6. `supabase/tests/admin-account-protection/role-role.spec`.
7. `supabase/tests/admin-account-protection/disable-disable.spec`.
8. `supabase/tests/admin-account-protection/role-disable.spec`.
9. `supabase/tests/admin-account-protection/executor-revoked.spec`.
10. `supabase/tests/admin-account-protection/target-disabled.spec`.
11. `docs/admin-account-protection-contained.md` — incluindo esta revisão, limites e proposta.
12. `docs/mvp-readiness-and-prioritized-roadmap.md` — somente seções “Revisão final das proteções administrativas contidas” e “R4 — proteção administrativa contida”.

Construir o roadmap candidato a partir de HEAD + essas duas seções; não selecionar todo o hunk inicial que contém outras alterações ambientais/modulares. Excluir integralmente a estratégia/resultados de acesso, alterações do guia ambiental e demais não rastreados. Preservar todos no worktree. O documento incluído contém toda a decisão necessária; não depende de documentação ambiental excluída para definir seu escopo.

**Autocontenção estática:** 17 arquivos na cadeia de imports relativos dos três novos módulos/teste inspecionados, sem dependência relativa ausente ou local excluída. Account/currentAccount/Auth/bearer, PostgresConnector/identidade, EditOutcome e dependências de tipos já estão no HEAD. Os testes leem a nova migration incluída e entradas API/UI já rastreadas. Qualificação/specs mínimos dependem somente de foundation e I-01 rastreadas mais a migration nova; setup de plataforma é pré-requisito, não arquivo implícito do workspace. Não há import de helper/generator /tmp nem de arquivo ambiental.

Fontes opcionais de admission/core/journal/provisioning F10 citadas nesta revisão estão fora deste lote e incluem material local não rastreado: **não fazem parte da promessa autocontida do perfil mínimo**. Não incluí-las automaticamente para habilitar um perfil opcional, nem alegar qualificação de hooks pelo checkout deste commit. Esses limites ficam registrados no documento incluído. Não houve clone limpo, build ou teste executado aqui.

Testes a registrar: 47 novos +19 editor PASS históricos; typecheck/lint/whitespace anteriores aprovados e dois avisos lint históricos. SQL e cinco specs preparados NOT_EXECUTED; 21 cenários integrados NOT_EXECUTED. Os 255 não rastreados e índice vazio conferidos nesta revisão; nenhum código/migration/teste editado.

### Continuidade e próxima intervenção única

Após revisão e eventual commit seletivo, é tecnicamente seguro evoluir **cadastro administrativo contido e preparação do ciclo convite/ativação**, mantendo source-only/default bloqueado. Isso não autoriza cadastro operacional nem encerrar R3. Reusar formulário aprovado e orquestração student; sua extensão a admin exige manter pending sem membership e autorização específica do executor, não trocar apenas uma string de papel.

**Próxima intervenção única recomendada:** implementar o incremento contido de cadastro administrativo para os papéis aluno/administrador, com persistência pending e orquestração de convite automático por dependências confiáveis explícitas, preparando o handoff de ativação sem implementar ativação operacional. Sem SMTP real, Auth real, grants, binding ou nova infraestrutura. Observação Auth sem prova qualificada de convite novo continua uncertain; não fabricar confirmação ou ativar conta para testar. Mecanismos de coordenação com contas/membership precisam manter o protocolo CMS estabelecido, sem enfraquecer os novos guards.

Antes de ampliar a implementação, proprietário deve definir a política para identidade Auth/e-mail já existentes e duplicação/novo convite (atualmente não há autorização para sobrescrever ou reconciliar identidades automaticamente), além da evidência de conclusão válida do fluxo inicial/versão do convite para a futura ativação. Sem decisão, manter esses ramos conservadoramente contidos; não improvisar critério por timestamp, senha alterada, reset ou resposta genérica do SDK. Excluir ativação/reativação e reconciliação Auth não aprovadas do incremento; registrar suas dependências obrigatórias.

Cadastro exclusivamente administrativo, sem signup público; convite automático após cadastro; pending exibido inativo; senha/ativação válidas; disabled não ressuscita por convite antigo/reset; gestão/própria conta/último admin; catálogo completo comum a alunos ativos sem segmentação e qualificação integrada continuam requisitos do MVP. Nenhum virou pós-MVP. A direção de canal do catálogo continua aprovada, mas binding/pendências permanecem.

### Estado final desta revisão

Somente este documento e as seções novas pertinentes do roadmap foram atualizados. Código, migration, qualificação SQL e cinco specs permaneceram byte a byte como recebidos. Branch staging/current-account, HEAD a19c6681093126750c86b8edf77d2c917e91c4d6, índice vazio e 255 não rastreados preservados. As alterações documentais ambientais excluídas anteriores continuam no worktree sem edição nesta revisão. Nenhum teste, serviço, SQL, grant, binding, commit, push ou consulta remota foi executado. Último HEAD remoto informado continua histórico, não verificado novamente. Aguardar revisão e autorização explícita para commit ou qualquer remediação.


## Aprovação de versionamento seletivo — 08/12/2026

O proprietário aprovou um único commit local seletivo dos 12 caminhos revisados, mensagem `feat(accounts): implement contained administrative account protections`, sem push ou remediação. ADMIN_ACCOUNT_PROTECTION IMPLEMENTED_CONTAINED e ADMIN_ACCOUNT_PROTECTION_REVIEW READY_FOR_CONTAINED_COMMIT preservados. Permanecem abertas as quatro pendências médias: validade temporal do bearer/admissão; compatibilidade do owner com FORCE RLS; caminhos privilegiados fora das proteções; inversões potenciais de locks com cascatas Auth. Permanece a pendência baixa do cenário específico de lock de linha/core, sem implementação nesta etapa.

Direção futura registrada: avaliar solução compartilhada de revalidação temporal da autenticação para leitor estudantil e comandos administrativos, mantendo as verificações específicas de autorização de cada operação. Essa direção não autoriza implementação, binding, principal, grant ou mudança de contrato. Não se presume aplicação de policies F10 ao owner; não se aprova invariância global do último administrador nem concorrência dinâmica. Todas as qualificações SQL/PostgreSQL/concorrentes e os 21 cenários integrados permanecem NOT_EXECUTED; preparação ambiental e L-02F suspensas, exposição operacional bloqueada. Aguardar revisão após o commit antes de qualquer nova implementação ou push.
