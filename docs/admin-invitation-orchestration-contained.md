# Orquestração administrativa de convites — implementação contida

08/12/2026. `ADMIN_INVITATION_ORCHESTRATION = IMPLEMENTED_CONTAINED`.

Implementado o subconjunto contido autorizado, com dependências sintéticas obrigatórias e migration incremental somente em fonte. Não há cliente Auth operacional, envio real, reconciliação operacional, ativação, endpoint ou binding. Não se declara integração PostgreSQL/Auth, entrega de email ou release aprovada. Nome/sobrenome separados e persistência de foto seguem requisitos anteriores ao binding, sem fabricação de dados ausentes.

## Arquitetura

- `server/cms/adminInvitationOrchestration.ts`: comando administrativo privado, contratos de identidade/evidência e handoff de conta pendente apenas preparado.
- `server/cms/postgresAdminInvitationPersistence.ts`: adapter inerte usando as interfaces PostgresConnector/Session e a checagem de identidade já existentes. Nenhum driver/DSN, ambiente ou credencial padrão. `cms_invitation_runtime` é nome proposto, não papel criado.
- `supabase/migrations/20261208020000_admin_invitation_orchestration.sql`: tabela privada de tentativas, integridade de transições e função de coordenação. Depende de foundation/I-01 e da migration de intenções, sem alterar migrations históricas.

A intenção anterior permanece imutável, pending_invitation, com UUID cadastral distinto de Auth. Cada tentativa tem UUID próprio, FK para a intenção, versão crescente por intenção, executor de reserva, último executor administrativo, estado e identidade Auth correlacionada quando comprovada. UNIQUE(registration_id,version), índice parcial de uma tentativa não encerrada por falha/expiração e lock da intenção impedem dois proprietários de disparo no novo protocolo. Não há fila, worker, scheduler ou retry automático.

Estados sem tentativa representam intenção aguardando convite. A reserva cria `processing` antes de qualquer operação externa; esse estado já significa que o efeito pode ocorrer. A reserva e o resultado são transações curtas separadas. Nenhum lock/transação PostgreSQL atravessa a chamada externa.

## Estados e transições

| Situação | Comportamento contido |
| --- | --- |
| Sem tentativa | `invite`, por administrador atual, pode reservar a versão 1 após observação confiável de ausência e rechecagem SQL. |
| processing | Apenas um disparo recebe a capacidade local após reserva comprovadamente commitada. Repetição não dispara; crash exige reconciliação. |
| confirmed | Evidência qualificada correlaciona identidade da operação e aceitação de processamento do convite; persistência local confirmada. Não é email entregue nem convite concluído pelo usuário. |
| failed | Evidência terminal comprova ausência de efeito externo desta tentativa. Primeiro envio não acrescenta identidade; falha de reenvio retém a identidade comprovada anterior. Permite somente nova ação administrativa explícita. |
| partial | Efeito externo conhecido sem confirmação completa, com ou sem identidade conhecida. Bloqueia reenvio. Não pode ser convertido em falha sem efeito para liberar repetição. |
| uncertain | Efeito indeterminado. Bloqueia reenvio. Exige evidência terminal suficiente para resolver; simples passagem de tempo não libera. |
| expired | Deriva somente de confirmed e de evidência externa qualificada da expiração. Relógio local não é prova. Permite reenvio administrativo com nova tentativa/versão e identidade anterior preservada. |
| blocked | Necessidade de tratamento conservador, sem identidade associada. Não libera reenvio. |

Reconciliação contida aceita evidência qualificada para resolver processing/uncertain/partial em resultado compatível. Processing/uncertain podem tornar-se failed somente se a política comprovar ausência de efeito e ausência de dispatch pendente. Partial só pode confirmar ou bloquear; com identidade já correlacionada, ela nunca pode ser apagada/trocada. Resolve/expire exigem administrador atual; não consultam Auth operacionalmente neste incremento.

Ações usam sempre a tentativa mais recente. Mudança concorrente da versão, tentativa, estado ou predecessor produz conflito. A reserva recebe o predecessor exato observado e faz CAS sob locks. Reenvio nunca reutiliza prova do convite anterior: só retém o fato já comprovado sobre a identidade; aceitação do processamento do novo convite exige evidência vinculada à nova tentativa.

## Autorização e recibos

O bearer original passa pelo serviço de conta atual já existente. O comando recusa cliente com executor arbitrário, prova, estado, identidade Auth ou campos desconhecidos. Aceita apenas command e registrationId. Administrador ativo com conta/membership coerentes é obrigatório. A rotina SQL revalida a elegibilidade após locks de cms_admins → accounts → linhas do executor → intenção → tentativa; a consulta legada opcional ocorre depois. NOWAIT retorna conflito, sem retry. Locks de tabelas amplos preservam a limitação de contenção já registrada.

A intenção preserva o executor de origem e a tentativa registra o executor atual. Outro administrador elegível pode tratar uma intenção existente sem se passar pelo autor original. O futuro convite automático após cadastro deverá encadear o comando na mesma requisição autorizada, preservando o bearer e repetindo as verificações. Armazenar actor UUID ou aceitar um ID de administrador no cliente não autoriza disparo posterior/background. Nenhuma autoridade permanente foi inventada.

A pendência temporal de bearer/admissão não foi resolvida. A transação revalida elegibilidade CMS; não revoga JWT instantaneamente nem impede revogação entre COMMIT da reserva e efeito externo. As pendências de locks/cascatas Auth e caminhos privilegiados anteriores permanecem.

O adapter exige sessão exclusiva inicialmente idle, identidade dedicada sem super/bypass/memberships, READ COMMITTED READ WRITE, search_path e timeout locais. SELECT não confirma persistência: só COMMIT reconhecido com ReadyForQuery idle. O recibo é validado por ação, executor, intenção, email, nome, papel, tentativa, versão, estado e identidade. O comando também compara o snapshot completo e a correlação imutável da tentativa. Dados recebidos são copiados/congelados antes dos awaits seguintes.

Perda de ACK da reserva impede o disparo; ela pode ter sido persistida e requer reconciliação. Depois de efeito externo, erro/timeout/recusa/perda de ACK local produz resultado indeterminado com attemptId, nunca sucesso presumido. Recusa antes do efeito exige rollback reconhecido. Não há compensação destrutiva, exclusão Auth, retry/reconnect automático ou descarte de conexão apresentado como prova de rollback.

## Fronteira Auth e evidência

Há três dependências explícitas, sem implementações operacionais: inspeção completa de identidade, gateway externo e política de evidência. Os testes fornecem somente versões sintéticas.

A inspeção distingue ausência comprovada, identidade preexistente, identidade já comprovada de tentativa anterior e consulta inconclusiva/falha. Exige correlação exata com intenção/email. Identidade preexistente sem proveniência da intenção retorna reconciliação, sem associação. Falha/inconclusão nunca equivale a ausência. Para reenvio, `owned` deve comprovar a identidade já persistida, não apenas encontrar o mesmo email.

O gateway recebe capacidade opaca de uso único, ligada ao signal exato e emitida somente após reserva confirmada. O consumo segue o padrão do mecanismo estudantil anterior; cópia/cast de objeto não produz capacidade válida. A capacidade expira no encerramento e um gateway que não a consome não pode produzir confirmação. É contenção em processo dependente de persistência confiável, não prova distribuída ou evidência Auth.

O retorno externo bruto existe apenas transitoriamente para a política independente; nunca é persistido/logado. A política deve devolver somente binding exato e observação mínima: confirmed, failed, partial, uncertain, blocked ou expired, mais UUID comprovado quando aplicável. O binding contém intenção, tentativa, versão, executor, email e função pretendida. Não há construtor de prova Auth ou default que promova sucesso de SDK. Evidência ausente, antiga ou incompatível mantém indeterminação.

Para confirmed no primeiro envio, a política deve comprovar identidade criada pela tentativa atual e processamento do convite aceito. No reenvio, deve comprovar a identidade retida e o processamento aceito da tentativa nova. Confirmar criação de identidade não confirma processamento; aceitar processamento não confirma entrega; nenhum deles confirma conclusão válida pelo usuário ou ativação.

A rotina SQL verifica id/email no catálogo oficial visível, conflitos com accounts de qualquer estado e identidade já correlacionada a outra intenção. Ela **não prova** que a identidade foi criada pela operação: essa proveniência depende da política qualificada, fornecida apenas sinteticamente. Não aceitar UUID/email coincidentes ou timestamp como substitutos. O campo auth_user_id da tentativa é registro histórico de observação, sem cascade destrutivo no Auth; eventual account continua exigindo a FK original para auth.users.

Uma identidade pode ser criada/alterada concorrentemente entre inspeção, reserva e disparo. A operação externa/política deverá reconhecer criação concorrente e bloquear associação indevida ou manter indeterminação. Os locks CMS e a UNIQUE de intenção não tornam Auth/PostgreSQL atômicos. A dobra ASCII conservadora continua chave de conflito; equivalência Unicode/provedor e diferenças de normalização/case de entrega não estão qualificadas. A consulta nativa usa email exato para correlacionar um ID comprovado; divergência é recusa, não ajuste silencioso.

### Contratos oficiais a qualificar antes de operação

Não foram consultados endpoints, SDK operacional ou documentação remota nesta intervenção. Precisam ser demonstrados, sem presumir funcionalidades do Supabase: distinção de usuário existente/novo na operação de convite; evidência verificável de proveniência e processamento por tentativa; comportamento sob concorrência/crash/timeout; existência e limites de idempotência externa; expiração comprovável e condições de reenvio; forma segura de consulta/reconciliação completa; normalização real de email; evidência verificável de conclusão do convite. Se não houver evidência suficiente no contrato oficial, os ramos correspondentes permanecem bloqueados. Não inventar metadados, IDs de request ou garantias fornecidas pelo provedor.

## Reserva legada: estratégia de retirada da futura composição

A inspeção dirigida anterior e as fontes mantêm a conclusão: o ramo reserve legado escreve sua tabela sem consultar intenções novas. Novo cadastro/orquestração consultam reservas antigas, mas isso é defesa unilateral. Não foi demonstrada unicidade global contra esse ramo, I-01 create_account, manutenção owner ou escritas privilegiadas.

Escolha para a futura composição: **um único protocolo de intenção/tentativas**, sem reutilizar o factory estudantil antigo como segundo disparador. O novo código não o importa nem o chama. O legado permanece exportado em fonte local, sem binding, e nenhum registro histórico foi alterado/excluído. Ambos continuam contidos. Não se instala trigger genérico nem se modifica migration histórica para aparentar coordenação global.

Condições antes de retirada/exposição: confirmar consumidores e ACLs reais em ambiente autorizado; impedir novas reservas/claims no caminho antigo; inventariar operações antigas reservadas, em processamento, parciais ou indeterminadas; reconciliá-las de forma autorizada sem enviar novamente; preservar seus registros e correlação, sem fabricar intenções/nomes; tratar colisões conservadoramente; somente então aprovar composição exclusiva nova. Se outro fluxo precisar manter o legado operacional, será necessária coordenação compartilhada revisada antes de coexistência. Nenhuma retirada operacional foi executada agora. Falta de qualificação desses gates impede binding, sem ampliar a campanha ambiental suspensa.

## Conta CMS pendente, listagem e dados cadastrais

A transição para accounts foi **preparada**, como expressamente permitido pelo escopo. A tentativa guarda correlação persistente intenção → tentativa/versão → identidade comprovada; o handoff tipado identifica pending_invitation, função pretendida e membershipAllowed=false. Não há rotina de INSERT/UPDATE em accounts, cms_admins ou auth.users. Intenção/tentativa não concedem admissão nem contam como administrador ativo.

Antes da vinculação real, exigir prova qualificada do convite, última versão, id Auth existente e FK original, ausência de conta incompatível/desativada e de duplicata CMS, além de vínculo canônico explícito registrationId → conta userId. Preservar a intenção e as tentativas como histórico. Esse vínculo permitirá ao futuro leitor suprimir a intenção substituída **antes** de contadores/filtros/paginação e apresentar uma única linha como Inativo enquanto pendente. Não deduplicar somente por email ou enviar registrationId a ações que esperam userId.

A implementação atual recusa operações correlacionadas a qualquer conta CMS existente, inclusive pending/disabled. A futura transição precisa revisar de forma explícita o caso de conta pending já vinculada para permitir os reenvios autorizados sem tratar conta arbitrária como própria. Não se declarou completo esse fluxo posterior. Nenhum estado disabled é alterado pela orquestração, reconciliação ou reenvio.

Nome e sobrenome separados continuam obrigatórios na solução definitiva. A intenção atual só guarda display_name composto e é imutável. Alterar apenas a tentativa não recuperaria esses dados; exigir ambos no convite inventaria uma nova exigência ao administrador. Foi escolhida intervenção funcional específica de captação/persistência separada no cadastro e handoff, antes do binding; registros anteriores devem representar informação ausente explicitamente, sem split/backfill inventado.

Foto opcional também continua requisito: a intenção guarda somente photo_requested e não os bytes. Nenhum dado de foto é apresentado como salvo. Não se alterou a UI nem se acrescentou upload/storage. A intervenção funcional anterior ao binding deverá definir persistência autorizada da foto, retenção dos dados durante falhas e mensagens que evitem perda silenciosa. Esses requisitos não são pós-MVP nem foram encerrados por este incremento.

## Matriz RN-01 a RN-08

| Regra | Situação efetiva |
| --- | --- |
| RN-01 — duplicidade CMS | Cadastro anterior preservado; novo SQL reconsulta contas de qualquer estado e bloqueia convite para conta existente. Não é unicidade global do legado. PostgreSQL não executado. |
| RN-02 — Auth-only | Inspeção, política e rechecagem nativa conservadoras; nenhuma associação automática. Reconciliação operacional pendente. Identidade retida só é aceita com proveniência anterior comprovada. |
| RN-03 — falha no convite | Implementada em fonte a persistência failed/partial/uncertain, mantendo intenção pendente e sem elegibilidade. Tratamento administrativo contido por evidência, sem transporte real. |
| RN-04 — expiração/reenvio | Implementadas regras contidas de expiry qualificado e nova tentativa administrativa; sem relógio como prova nem gateway real. Caso de conta pending vinculada depende da futura transição. |
| RN-05 — indeterminação | Reserva bloqueia repetição; sem retries; reconciliação contida exige evidência terminal suficiente. Reconciliação operacional Auth não implementada. |
| RN-06 — conclusão válida ativa | Somente handoff/requisitos preparados. Confirmação externa/local do convite não ativa. Prova e ativação automática futuras. |
| RN-07 — convite antigo de revogado | Tentativa/versão antigas são recusadas; contas CMS existentes impedem novo vínculo. Não há reativação. Handler da futura conclusão continua pendente. |
| RN-08 — reset de revogado | Não há reset/ativação no comando nem escrita de status. Integração futura deve manter disabled; regra operacional não declarada implementada. |

Cadastro exclusivamente administrativo, ausência de autocadastro e convite automático após cadastro válido continuam requisitos. O encadeamento automático operacional não foi conectado. Também não se encerram R3/R4, acesso integrado ou release.

## Testes executados

- `node --test tests/admin-invitation-orchestration.test.ts`: **51 PASS, 0 FAIL, 0 SKIP**, rodada final após reforço da recusa de transformar efeito parcial em falha sem efeito.
- Rodada relacionada `node --test tests/admin-invitation-orchestration.test.ts tests/admin-user-registration.test.ts tests/student-registration.test.ts tests/admin-account-protection.test.ts`: **157 PASS, 0 FAIL, 0 SKIP** naquele momento (50 novos +107 relacionados). O cenário adicional e a alteração final afetam somente o novo módulo; os 107 relacionados permanecem PASS, sem alteração de suas fontes. Não somar execuções repetidas como cobertura nova.
- Os 51 casos novos incluem autorização nos dois papéis pretendidos, executor inelegível, intenção ausente/incompatível, concorrência sintética, Auth existente/concorrente sem prova, evidência correspondente, confirmação, falha sem efeito, parcial/indeterminação, interrupções/perda de ACK, recibo adulterado, uso único, reconciliação insuficiente/qualificada, expiry/reenvio, prova antiga, identidade retida e ausência estática de ativação/exposição.
- Protocolo PostgreSQL apenas simulado: COMMIT/ReadyForQuery, SQL recusado+ROLLBACK, perda de confirmação e ausência de retry. Os testes não abrem conexões nem demonstram locks/ACLs reais.
- `npm run typecheck`: PASS na rodada final.
- Typecheck explícito do novo teste com `tsc --ignoreConfig --noEmit ...`: PASS.
- `npm run lint`: PASS, somente os dois avisos preexistentes de studentProvisioning.ts/postgresStudentProvisioning.ts. Import de tipo não utilizado no teste novo foi removido antes da verificação final.
- Whitespace inclui fontes novas e diff rastreado, conferido no encerramento.

## SQL e concorrência preparados — NOT_EXECUTED

`supabase/tests/admin-invitation-orchestration/qualification.sql`: autorização, intenção inexistente, rollback, exclusividade, confirmação de observação sintética, ausência de conta/membership e de contagem prematura, histórico, expiração/reenvio, versão antiga, bloqueio de indeterminação, preservação de disabled e contenções API/runtime.

`exclusive-attempt.spec`: dois administradores disputam a mesma intenção, um recebe NOWAIT e uma tentativa posterior explícita é recusada porque já existe proprietário. `actor-revoked.spec`: revogação I-01 concorrente, conflito e recusa após commit. Esperados, a qualificar no harness: 55P03 nos passos busy, 23514 no segundo proprietário e 42501 após revogação. São ações explícitas dos cenários, não retries do produto.

Requerem base Supabase oficial descartável por spec, owner/visibilidade qualificados, migrations selecionadas, psql e isolationtester/harness convencional já conhecido. Qualification usa transação/rollback; specs preservam histórico e requerem descarte integral da base, sem remover triggers. Fixtures Auth são exclusivamente sintéticas, apenas em fonte. Não se executou SQL, parser PostgreSQL, migration ou cenário concorrente real. Não há expected-output dinâmico aprovado; deve ser conferido na futura campanha autorizada.

## Contenções e estado final

Objetos novos privados com RLS, sem policies positivas, papéis LOGIN, GRANT ou novos privilégios operacionais. REVOKE de PUBLIC/anon/authenticated/service_role e papéis cms existentes, com pós-condição que recusa grantees padrão inesperados. O owner comum precisa ser qualificado; contas/intenções com FORCE RLS inesperado são recusadas, não alteradas. Não se remove RLS/FORCE RLS ou trigger histórico.

A função SECURITY DEFINER usa contexto vazio de search_path e referências qualificadas; parâmetros são dados, SQL dinâmico limita-se à tabela legada fixa e ACLs com %I. Necessita acesso privado/visibilidade Auth sem expor tabelas ao runtime. A observação recebida pela função não é prova pública; somente futura composição confiável poderá afirmá-la. Não conceder EXECUTE a browser/API nem usar service_role como identidade de administrador. Compatibilidade dinâmica de owner/FORCE RLS/ACLs não foi demonstrada.

Não se persistem senhas, tokens, links secretos, credenciais, respostas Auth brutas ou material de prova sensível. Nenhuma conexão remota, email, identidade real, serviço, instalação, migration aplicada, grant operacional, commit ou push. Proteções de deployment, apresentação, Spectra e Figma preservados.

Classificações preservadas: ADMIN_USER_REGISTRATION IMPLEMENTED_CONTAINED; ADMIN_USER_REGISTRATION_REVIEW READY_FOR_CONTAINED_COMMIT; ADMIN_ACCOUNT_PROTECTION IMPLEMENTED_CONTAINED; STUDENT_CATALOG_READER IMPLEMENTED_CONTAINED; PARTNERS_OFFERS_PRESENTATION CLOSED_PASS; PARTNERS_OFFERS_PERSISTENCE IMPLEMENTED_AND_LOCAL_DB_VALIDATED; ACCESS_LOCAL_QUALIFICATION BLOCKED. Mantidos os quatro findings do cadastro, as demais pendências administrativas, os 21 cenários integrados NOT_EXECUTED, ambiente integrado suspenso, L-02F suspensa e exposição operacional bloqueada.

Branch staging/current-account, HEAD local f7a49be4d154736d96ac82ac2efcbc165f48a9fa e índice vazio preservados. HEAD remoto bdeff55fe8f37d471e7901bbf67b3e7b87887c13 é somente o último confirmado, sem nova consulta. Oito arquivos novos deste incremento e acréscimo pontual ao roadmap; os 244 não rastreados anteriores e alterações documentais excluídas permanecem intactos.

**Próxima intervenção única recomendada:** revisão técnica dirigida desta orquestração contida antes de qualquer versionamento, incluindo proveniência/terminalidade da evidência, exclusividade, estratégia legada e limites do handoff. Aguardar revisão; não iniciar binding, ambiente, remediação ou nova implementação.


## Revisão técnica dirigida — 08/12/2026

`ADMIN_INVITATION_ORCHESTRATION_REVIEW = READY_FOR_CONTAINED_COMMIT`.

Revisão exclusivamente estática/documental do incremento e contratos diretos. Nenhum teste, import executável dos módulos, SQL, typecheck ou lint foi repetido. Permanecem históricos os 51 testes novos PASS, os 107 relacionados PASS, typecheck/lint/whitespace e dois avisos de lint. Qualification e duas specs permanecem NOT_EXECUTED. Não se identificou finding crítico/alto ou defeito impeditivo para versionamento **contido**, sob as dependências qualificadas explicitamente exigidas pelo contrato. Não se autoriza operação, aplicação de migration, composição Auth, ativação ou release. Nenhum código/migration/teste foi alterado.

### Findings e gates

| ID | Severidade | Evidência e impacto | Disposição |
| --- | --- | --- | --- |
| INV-M1 | Média | `adminInvitationOrchestration.ts:130` consulta a autoridade; `:160` reserva; `:171` chama o gateway. Após o COMMIT da reserva não há nova consulta de elegibilidade/bearer antes da chamada. A capacidade verifica signal, não revogação CMS. Revogação pode ocorrer antes/durante o efeito externo. | Gate de integração/autoridade temporal, já preservado; não impede fonte contida e sem gateway operacional. A reserva não é autorização permanente e cancelamento não desfaz efeito. |
| INV-M2 | Média | A política injetada (`adminInvitationOrchestration.ts:52`) ainda é sintética. SQL verifica catálogo, não proveniência ou terminalidade externa. Sem evidência de ausência de dispatch pendente, resolver processing/uncertain como failed poderia liberar reenvio enquanto a primeira operação ainda produz efeito. Equivalência Auth, expiração e validade de links anteriores também não estão qualificadas. | Exige política/contratos oficiais demonstrados antes de operação; na ausência de prova, permanecer bloqueado. Nova versão local não invalida link Auth antigo. |
| INV-M3 | Média | Reserva legada não consulta intenções novas; a consulta defensiva nova (`20261208020000_admin_invitation_orchestration.sql:115`) é unilateral. I-01/owner também não integram unicidade por intenção. | Futuro protocolo único condicionado à retirada/coordenacão real e reconciliação histórica; não alegar unicidade global nem expor ambos. Não bloqueia fonte contida. |
| INV-M4 | Média | Handoff de conta (`adminInvitationOrchestration.ts:186`) é somente tipo. O SQL recusa qualquer conta CMS existente (`20261208020000_admin_invitation_orchestration.sql:106` e `:140`), inclusive pending já vinculada no futuro. Nome/sobrenome separados e foto também não estão persistidos pela solução atual. | Gate funcional antes do binding: implementar vínculo canônico/transição e compatibilidade de pending/reenvio, nomes separados e foto, sem inventar dados antigos. Preparação é permitida neste lote. |
| INV-L1 | Baixa | Locks SHARE ROW EXCLUSIVE NOWAIT globais (`20261208020000_admin_invitation_orchestration.sql:91`) ocorrem inclusive em inspect; solicitações de intenções distintas podem conflitar. | Limitação de disponibilidade/escala; integridade conservadora. Não impede commit contido. |
| INV-L2 | Baixa | `postgresAdminInvitationPersistence.ts:20` recusa sessão inicialmente não idle, mas o catch em `:39` pode enviar ROLLBACK por !mutationAttempted, mesmo sem BEGIN próprio. Se o connector violar o contrato de conexão exclusiva nova, isso alcança uma transação preexistente. | Robustez de falha de contrato; connector conforme torna o caminho inaplicável. Não impede versionamento inerte. Antes de usar transporte real, qualificar ownership e considerar descarte sem rollback nesse caso, sob autorização de remediação. |

INV-M1/M2/M3/M4 incorporam gates anteriores, sem duplicá-los como funcionalidade nova nem encerrar os quatro findings do cadastro. INV-L2 não foi corrigido, pois esta intervenção autoriza somente revisão/documentação. Nenhum finding foi ocultado pela classificação READY_FOR_CONTAINED_COMMIT; ela se limita à fonte não exposta e suas precondições explícitas.

### Integridade efetiva dos estados

A FK mantém a tentativa vinculada à intenção imutável. UUID da tentativa, versão, executor original e created_at não podem ser substituídos por UPDATE permitido. Identidade já correlacionada não é apagada/trocada. A função preserva executor de origem da intenção, executor da tentativa e updated_by do tratamento atual, sem criar um administrador fictício.

Reserva compara predecessor exato, permite somente ausência inicial ou predecessor failed/expired e cria processing. Sob os locks, a UNIQUE(registration_id,version), índice parcial e lock da intenção fornecem exclusividade no novo protocolo. Processing já reserva possibilidade de efeito; não há lease/TTL que o torne automaticamente reutilizável.

O caminho normal permite processing → confirmed/failed/partial/uncertain/blocked. Resolve atua sobre processing/uncertain/partial; partial → failed é recusado tanto no comando quanto no SQL/trigger. Confirmed só pode ir para expired; failed/expired permitem uma tentativa seguinte, não reinício da mesma. Blocked não libera reenvio. Tentativa/versão devem ser as mais recentes e o estado atual deve admitir a ação. Não há caminho de UPDATE para active, conta, membership ou identidade Auth.

Interrupções: antes de reserva, nada concede direito de disparo; reserva com ACK perdido impede disparo e pode deixar processing; reserva confirmada com crash antes da chamada também deixa processing; após possível chamada e antes de gravar resultado, permanece processing/uncertain ou resultado de persistência indeterminado. Em todos os casos, sem retry automático. O tratamento administrativo existe via reconcile com administrador atual e prova terminal qualificada; sem essa prova, manter bloqueado é o comportamento conservador, não inventar expiração ou presumir ausência de efeito.

O adapter encerra a transação de reserva antes de devolver a capacidade ao gateway. Toda gravação de resultado usa nova sessão/transação, correlaciona recibo e exige COMMIT/idle. Reserva/efeito externo/resultado local são etapas distintas; não há atomicidade distribuída ou compensação destrutiva. Resposta perdida após efeito confirmado permanece indeterminada localmente e deve ser reconciliada.

### Concorrência e revogação: avaliação estática

- **Duas reservas/reenvios:** a primeira reserva muda o predecessor/estado atual. A concorrente encontra NOWAIT ou predecessor incompatível, sem segundo disparo no novo protocolo.
- **Revogação durante reserva:** compartilha ordem cms_admins → accounts com administração/I-01. Conflito ou revalidação negativa impede a reserva. Não se comprovaram dinamicamente cascatas Auth, hooks opcionais ou todos os caminhos owner.
- **Revogação após reserva/antes do disparo:** o COMMIT libera os locks; o gateway pode ser chamado se a requisição ainda estiver dentro do deadline. Não há garantia de revogação imediata (INV-M1). O prazo não substitui a elegibilidade atual.
- **Revogação durante a operação externa:** não desfaz a chamada. A revalidação SQL na gravação pode recusar o executor, produzindo resultado local indeterminado. Outro administrador elegível poderá reconciliar mediante evidência suficiente; nenhuma conta é ativada nesse tratamento.
- **Reconciliações concorrentes:** ambas podem inspecionar um estado antigo. A primeira transição serializada muda o estado; a segunda só passa se ainda for compatível na tentativa/versão atual. Confirmed/failed/blocked não aceitam resolve subsequente. Se partial foi gravado, uma conclusão de falha sem efeito é recusada. Evidência insuficiente de terminalidade nunca deve liberar failed (INV-M2).
- **Confirmação tardia:** record exige a tentativa/versão mais recente, processing e o executor reservado. Resultado de uma tentativa anterior ou de estado já reconciliado é recusado, sem sobrescrever a tentativa nova. Um efeito externo tardio pode ainda existir; isso é integração Auth, não efeito anulável pela recusa SQL.
- **Expiração/reenvio concorrentes:** expire exige confirmed atual e prova qualificada; somente a tentativa corrente pode expirar. Novo resend exige failed/expired, administrador atual, identidade correlacionada quando existente e novo UUID/versão. Evidência do convite anterior não confirma o processamento do novo.

A ordem nova segue membership/account antes de intenção/tentativa e tabela legada. Não há locks abertos durante rede. As specs preparadas cobrem reserva concorrente e revogação I-01; não são campanha dinâmica de reconciliação/reenvio, hooks ou cascatas. As demais conclusões acima são inspeção de guards/locks e não resultados PostgreSQL executados.

### Auth, expiração e links anteriores

Gateway e política não são clientes implementados: são dependências obrigatórias e sem default operacional. O comando não aceita prova Auth no payload; o factory recebe política confiável por composição server-side. A capacidade local só comprova handoff em processo após persistência confirmada, não criação de identidade/convite.

Dados somente por email, horário, atributos ou resposta SDK genérica não são promovidos a prova. A observação deve corresponder à intenção, tentativa, versão, executor, email e função; estrutura incompleta/extra/incompatível é recusada. Auth-only permanece reconciliação; consulta inconclusiva/falha não permite disparo como ausência. A identidade surgida concorrentemente não se torna propriedade da tentativa por coincidência de email. Os filtros SQL corroboram catálogo/conta, mas dependem da política para comprovar proveniência da operação atual.

Falha conhecida exige ausência de efeito desta tentativa e terminalidade; efeito parcial não pode liberar novo disparo como falha sem efeito. Processamento confirmado não comprova entrega, uso do link ou ativação. Expiração só vem de evidência externa suficiente; relógio e versão local não são mecanismo de invalidação.

Os contratos oficiais futuros precisam demonstrar proveniência, distinção de usuário existente/novo, exclusividade/idempotência efetivamente oferecida, conclusão/terminalidade, expiração, semântica de reenvio, destino e validade de links antigos, consulta completa/reconciliação e normalização. Nenhuma pesquisa externa foi feita. Não se afirma que reenvio revoga/invalida link anterior, nem que RN-07 esteja resolvida no Auth. A futura conclusão deverá comparar versão e revogação atuais e recusar reativação, independentemente da validade física do link.

### Legado, dados e contenções

Os pontos de entrada examinados não instanciam o novo factory nem o factory legado de convites; api/cms continua na composição de conta atual. A composição estudantil antiga somente exporta factory. Nenhum consumidor foi removido, ACL remota inspecionada ou histórico alterado. Protocolo único permanece direção condicionada, não retirada operacional já executada.

Antes de retirada real: confirmar consumidores/privilégios, bloquear novas reservas/claims legadas, reconciliar operações antigas em aberto/indeterminadas, preservar histórico e tratar colisões sem repetir envios nem fabricar intenções/nomes. Se houver consumidor que precise continuar ativo, decidir coordenação compartilhada antes da coexistência. Fontes legadas locais não rastreadas não integram o commit proposto nem são dependência obrigatória da migration nova, que usa consulta opcional.

O contrato de vinculação futura é explícito, mas ainda não é tabela/rotina de ligação com accounts. Uma conta pending exigirá Auth real/FK preservada, correlação da tentativa atual, função sem admissão e nenhum membership ativo. A listagem deve eleger um vínculo canônico e suprimir intenção substituída antes de contadores/paginação. Sem split do display_name: nome e sobrenome separados são requisito de persistência futura; foto opcional também, sem apresentar photo_requested como bytes salvos. Nenhum desses requisitos foi implementado ou removido nesta revisão.

SECURITY DEFINER é limitado à função coordenadora, com search_path vazio, objetos qualificados e parâmetros de dados. Triggers são INVOKER, sem DML em accounts/identidades. RLS preservada, sem políticas positivas; FORCE RLS incompatível produz gate de recusa, sem remoção. REVOKE e pós-condição de ACLs cobrem API/runtime e privilégios padrão inesperados; não há novo papel LOGIN ou grant. O papel proposto ainda não pode usar o adapter. A função SQL recebe a identidade afirmada pelo servidor confiável: não conceder EXECUTE público como se o UUID fosse autenticação.

Não se encontrou persistência de senha, token, link secreto, credencial ou resposta externa bruta nos novos objetos. O retorno bruto é transitório, enviado só à política injetada. Inspeção dirigida dos nove caminhos sem credenciais/tokens aparentes ou dados pessoais reais; fixtures example.invalid e UUIDs sintéticos. Isso não é auditoria universal de segredos. Não se validaram ACLs/RLS/owner reais, conectividade ou semântica PostgreSQL dinâmica.

### RN e proposta seletiva

Matriz RN preservada, sem ampliação: RN-01/RN-02 bloqueiam em fonte nos limites do protocolo; RN-03/RN-04/RN-05 têm regras contidas com dependências sintéticas e prova qualificada, sem envio/reenvio/reconciliação operacionais. RN-06/ativação automática segue preparação; RN-07 exige futura conclusão vinculada e não significa links externos invalidados; RN-08 permanece requisito da futura integração de reset, sem mudança de estado pelo incremento.

Proposta exata, oito novos arquivos e apenas hunks próprios do roadmap:

1. `server/cms/adminInvitationOrchestration.ts`
2. `server/cms/postgresAdminInvitationPersistence.ts`
3. `supabase/migrations/20261208020000_admin_invitation_orchestration.sql`
4. `tests/admin-invitation-orchestration.test.ts`
5. `supabase/tests/admin-invitation-orchestration/qualification.sql`
6. `supabase/tests/admin-invitation-orchestration/exclusive-attempt.spec`
7. `supabase/tests/admin-invitation-orchestration/actor-revoked.spec`
8. `docs/admin-invitation-orchestration-contained.md`
9. `docs/mvp-readiness-and-prioritized-roadmap.md` — somente seções “Orquestração administrativa de convites — incremento contido em 08/12/2026” e “Revisão dirigida da orquestração de convites — 08/12/2026”.

Mensagem proposta: `feat(accounts): implement contained invitation orchestration`.

Dependências diretas de import confirmadas no HEAD ou neste lote. Foundation/I-01/cadastro já versionados são pré-requisitos; não incluir SQL histórico opcional, fontes estudantis antigas, ambientes ou documentos alheios por referência. Preservar fora do commit os hunks R2 anteriores do roadmap e todo docs/cms-local-database-validation.md. Não adicionar o roadmap integralmente. Não houve staging, commit ou push.

Classificações, quatro findings do cadastro, requisitos de nome/sobrenome e foto, pendências administrativas/bearer/Auth/PostgreSQL, 21 cenários integrados NOT_EXECUTED, ACCESS_LOCAL_QUALIFICATION BLOCKED, preparação integrada e L-02F suspensas permanecem. HEAD remoto continua apenas histórico, sem consulta. Baseline local confirmado: branch staging/current-account, HEAD f7a49be4d154736d96ac82ac2efcbc165f48a9fa, índice vazio, 252 não rastreados (244 anteriores e oito do incremento). Somente este documento e o roadmap receberam acréscimos de revisão; código/migrations/testes e alterações alheias preservados.

**Próxima intervenção única recomendada:** commit seletivo dos nove caminhos/hunks, após autorização expressa, preservando os findings e todos os gates de exposição. Nenhuma remediação ou nova implementação iniciada.


## Evolução contida no Incremento 02 — 10/12/2026

[Proveniência/desafio por ciclo e tratamento L02](auth-identity-provenance-and-invitation-attempts-contained.md). A migration incremental I-02 preserva tentativas anteriores, acrescenta supersessão CMS sem falsear expiração externa e desabilita a progressão do coordenador antigo; inspect histórico não é convite elegível. O novo fluxo tem evidência synthetic-only, desafio, actor/versão atuais e recibos correspondentes. Não há envio real ou fallback para convite antigo sem desafio.

L02=REMEDIATED_IN_SOURCE: 22024 durante o statement coordenador, em sessão própria e com rollback reconhecido, descreve somente recusa da transação corrente. Antes de dispatch não há novo envio; após efeito externo a resposta exige reconciliação e preserva efeito conhecido/indeterminado e ID permitido. 22024 em COMMIT ou rollback incerto não vira no-effect. Sem retry/resend automático; qualificação SQL/Auth pendente. Este apêndice atualiza a compatibilidade do contrato anterior sem reescrever seu histórico ou afirmar execução operacional.
