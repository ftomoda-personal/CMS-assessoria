# Ativação e admissão de usuários — implementação contida

09/12/2026. `ACCOUNT_ACTIVATION_AND_ADMISSION = IMPLEMENTED_CONTAINED`.

Completo em fonte o subconjunto autorizado: vínculo canônico com conta CMS pendente, ativação mediante política de conclusão confiável somente sintética, consumo/recibo transacionais e compatibilidade com a admissão existente. Não é ciclo operacional completo, conclusão real de convite, qualificação PostgreSQL/Auth ou release. Sem endpoint, callback público, binding, cliente Auth novo, serviço, acesso remoto, commit ou push.

## Arquitetura e autorização

`server/cms/accountActivation.ts` oferece dois comandos contidos, sem dependências padrão:

- `link(headers, {registrationId})`: autoridade do administrador atual por bearer original e currentAccount já existentes; política privada qualifica proveniência da identidade; persistência revalida administrador e estado transacionalmente. Nenhum actor/role/proof/status do cliente é aceito.
- `complete({registrationId})`: política privada qualifica conclusão inicial, identidade e etapa de senha. Ativação automática, sem nova aprovação manual do administrador. Não usa pending como se fosse administrador ativo nem exige identidade administrativa inventada. Não é autenticação paralela: é consumo privado de evidência de negócio; login/admissão seguem currentAccount e guards existentes.

O verificador recebe snapshot imutável. A evidência chega por dependência confiável da composição, nunca pelo input do comando. O registrationId é somente correlação, não autoridade. Shape checks não provam autenticidade. A futura política deve obter e verificar contexto confiável de identidade/conclusão e nunca retornar uma prova apenas porque o ID foi solicitado.

`server/cms/postgresAccountActivation.ts` reutiliza PostgresConnector/Session e as checagens de identidade administrativa. `cms_activation_runtime` é nome proposto, sem papel/grant/conexão. Exige sessão exclusiva inicialmente idle, READ COMMITTED READ WRITE, timeout/search_path locais e identidade sem super/bypass/memberships. Sessão preexistente é descartada sem ROLLBACK de transação alheia. Isso não modifica nem encerra o finding do adapter anterior de convites.

A migration incremental `20261209000000_account_activation_and_admission.sql` cria somente os objetos privados necessários e estende, em fonte, quatro predicates da função existente de convites para aceitar a conta canônica ainda pending. Não modifica arquivos de migrations históricas. Não cria outro modelo de conta, autenticação ou admissão.

## Vínculo intenção → conta pendente

`cms_private.account_registration_links` tem PK registration_id/FK para a intenção e associação única ao usuário. Registra Auth UUID comprovado, referência viva à conta, tentativa/versão de origem, papel pretendido, administrador vinculador, referência privada de proveniência e data. O vínculo é explícito; não é inferido por email, nome ou timestamp.

Exige intenção persistida, tentativa mais recente confirmed, identidade correlacionada, evidência de proveniência exata, catálogo Auth id/email compatível, inexistência de associação conflitante, inexistência de conta/membership arbitrária e ausência de email CMS duplicado. Não incorpora uma conta já existente por coincidência de atributos. Repetição só é idempotente para o mesmo vínculo canônico e referência de proveniência; divergências exigem reconciliação.

A rotina insere a conta existente do modelo I-01, com display_name e função da intenção, status pending_invitation e **sem membership**. A FK original accounts.user_id → auth.users(id) é preservada e exige identidade real no banco autorizado futuro. Nenhum Auth UUID é gerado como identidade pelo comando. Fixtures de testes apenas representam IDs sintéticos.

Administrador pending não é contado como administrador ativo; aluno pending não acessa catálogo. O recibo explicita profileComplete=false e photoPersisted=false, sem apresentar dados incompletos como perfil concluído.

### Exclusão Auth e histórico

O Auth UUID histórico é retido no vínculo, mas a referência viva account_user_id usa FK para accounts ON DELETE SET NULL. A FK accounts → Auth ON DELETE CASCADE permanece como estava. Se Auth/conta for excluída pelo mecanismo existente, o vínculo vira tombstone sem apagar intenção, proveniência ou recibo. O guard só permite nulificar a referência quando a conta deixou de existir; os demais campos são imutáveis e não há relink de tombstone. Recibos mantêm correlação histórica, não uma FK nova que impeça a exclusão Auth.

O comportamento de cascata/trigger está somente preparado em SQL, NOT_EXECUTED. Não se declarou segurança dinâmica global de cascatas Auth; conflitos/deadlocks com caminhos privilegiados e hooks continuam pendentes. Nenhuma exclusão real foi realizada.

## Evidência de conclusão

O contrato interno `ActivationEvidence` distingue identity-provenance de initial-invitation-completed. Inclui evidência estável de consumo (UUID privado, não segredo), intenção, tentativa, versão, identidade, email, função e marcador interno de etapa de senha. Esses nomes são **campos do nosso contrato privado**, não propriedades prometidas pelo Supabase.

Para complete, a política deve comprovar cumulativamente: identidade correspondente, convite inicial da tentativa vigente, conclusão válida, cumprimento da definição de senha nesse fluxo e ausência de expiração/substituição incompatível. Deve distinguir reset, login comum e evento genérico. A política operacional não está implementada. O UUID da evidência precisa ser estável e ligado à mesma prova para reconciliação/replay; gerar um UUID arbitrário por entrega não estabelece prova.

Sessão isolada, email confirmado, identidade encontrada por email, senha alterada, callback genérico do SDK, redirect de sucesso ou dado do cliente não são prova. Evidência ausente, antiga, extra/incompleta ou divergente é recusada. Não se implementa autenticação paralela nem se promove dado do frontend à função/status autorizados.

**Bloqueador operacional explícito:** se os contratos oficiais do Auth não permitirem distinguir de forma confiável a tentativa e a conclusão inicial com etapa de senha, a ativação operacional permanecerá bloqueada. Não enfraquecer o contrato para aceitar apenas sessão/email/senha. Precisam ser qualificados proveniência, correlação de tentativa/versão, terminalidade, semântica de expiração/reenvio, evidência de conclusão/senha, normalização de email e tratamento de duplicatas/replay. Não houve pesquisa externa ou acesso real nesta intervenção.

Uma nova versão CMS não invalida links Auth antigos. Mesmo que um link seja aceito externamente, a rotina CMS exige a tentativa mais recente confirmed e recusa evidência de versão anterior. Não se afirma invalidação efetiva dos links anteriores.

## Ativação e consumo atômico

`coordinate_account_activation(jsonb)` opera em transação curta e revalida intenção, tentativa vigente, identidade Auth, vínculo, função original e estado da conta. A função de ativação não recebe um papel autorizador escolhido pelo cliente; a função vem da intenção imutável e deve concordar com conta/vínculo/prova.

Para conta pending elegível, coordena no mesmo PostgreSQL:

1. Estado accounts de pending_invitation para active.
2. Membership administrativa somente se a função originalmente autorizada for administrator; aluno continua sem membership.
3. Consumo único de evidência em `cms_private.account_activation_receipts`, com UNIQUE da intenção.
4. Recibo persistente JSON correlacionado à evidência, intenção, tentativa, versão, identidade, função, estado e membership.

Usa DML normal em cms_admins, preservando hooks existentes de geração/admissão/revogação quando presentes; não os desliga nem os substitui. Se um hook/owner/FORCE RLS falhar, a transação deve falhar integralmente, sem ativação parcial. A compatibilidade dinâmica desses hooks não foi demonstrada.

O recibo de link deriva dos campos canônicos persistidos e da conta pending na mesma transação. O recibo de ativação fica imutável em tabela privada. O adapter valida shape/correlação e só confirma após COMMIT reconhecido com ReadyForQuery idle. SELECT ou Promise resolvida não bastam. Erro/timeout/ACK perdido produz indeterminação, sem retry, compensação ou sucesso presumido. Recusa precisa de ROLLBACK reconhecido.

Uma repetição da mesma evidência pode devolver o recibo já persistido **somente após** revalidar tentativa vigente, identidade e conta atualmente active, mesma função e membership coerente. Não reescreve estado nem concede novo privilégio. Outra evidência para conta já ativa é conflito. Conta disabled, função alterada, membership incoerente, tombstone ou tentativa substituída impedem até replay de um recibo antigo. Não há fluxo de reativação.

Não há atomicidade distribuída Auth/PostgreSQL. A evidência externa é verificada fora dos locks e o estado CMS é revalidado na transação. Mudanças externas posteriores, expiração de contexto/prova e exclusões Auth exigem contrato qualificado e reconciliação conservadora. Não há reconciliador operacional neste incremento; ele deverá consultar o recibo/contexto de maneira autorizada antes de qualquer nova tentativa manual. A idempotência persistente não autoriza retries automáticos.

## Compatibilidade com convites e legado

A função de convites anterior bloqueava toda conta existente. A nova migration reproduz seu corpo em CREATE OR REPLACE, preservando assinatura, ownership/ACL, locks, versão, evidência e ramo legado. Só quatro checks de conflito passam a admitir a exceção: mesma intenção, Auth UUID já comprovado da tentativa, vínculo explícito para a mesma conta, mesma função, pending_invitation e ausência de membership. Contas arbitrárias, active, disabled, incoerentes ou ligadas a outra intenção continuam bloqueadas.

Isso permite expirar/reemitir um convite inicial para conta pending vinculada, sem enfraquecer RN-02 para identidades apenas Auth. A tentativa original de vinculação é preservada no histórico; o novo complete exige prova da tentativa mais recente, não da origem antiga. Vínculo existente não precisa ser recriado após reenvio; tentar criar um segundo vínculo/origem retorna conflito. A prova de processamento da tentativa nova não é prova de conclusão pelo usuário.

A reserva legada permanece contida e unilateral: novo caminho observa reservas antigas, mas o reserve antigo não consulta intenções novas. A vinculação/ativação também bloqueia reserva legada observada. Não se remove fonte, consumidor ou histórico. Não há garantia global contra owner, I-01 ou caminhos não coordenados. Protocolo único continua condicionado à retirada/coordenacão e reconciliação histórica antes de binding.

O finding anterior de transição pending foi parcialmente atendido em fonte pelo vínculo e pela exceção estreita de reenvio. Seus gates de qualificação e dados cadastrais permanecem; não se encerra o finding operacional por existir fonte nova. Demais findings do cadastro e os seis da orquestração permanecem registrados nos documentos originais.

## Admissão e catálogo

Não foram alterados currentAccount, helpers de elegibilidade, guards, handlers, leitor estudantil ou apresentação. A integração em fonte decorre do uso das mesmas accounts/cms_admins e dos mesmos estados/funções. Testes sintéticos invocam createCurrentAccountService existente com Auth/DB sintéticos:

- pending_invitation e disabled: negados em ambas as funções.
- active student sem membership: conta atual/elegibilidade estudantil.
- active administrator com membership coerente: conta atual/elegibilidade administrativa.
- Auth sem conta, estado desconhecido, admin sem membership ou student com membership: negados.

Ativação produz elegibilidade de negócio, não emite token, cria admissão ALS ou substitui autenticação. A fronteira ALS, revalidação temporal do bearer e integração operacional continuam pendentes. Não se considera esta implementação equivalente a qualificação de acesso integrado.

Aluno ativo continua usando o leitor comum existente: mesmas ofertas ativas/publicadas, parceiros elegíveis e nenhuma segmentação por aluno/grupo. Nenhum filtro comercial, data/agendamento ou oferta foi modificado. A apresentação continua Inativo para pending/disabled e Ativo para active conforme projeção já aprovada.

## Concorrência e integridade

Ordem coordenada: SHARE ROW EXCLUSIVE NOWAIT cms_admins → accounts; linhas administrativas quando houver; intenção → tentativa mais recente → vínculo → linhas de membership/conta alvo. Reutiliza a ordem líder de cadastro, convites e proteção administrativa. Locks de tabela serializam esses comandos geridos; NOWAIT retorna conflito, sem retry. A ordem dos hooks opcionais/core/cascatas e writers privilegiados continua sujeita a qualificação, não a garantia global.

- Vinculações concorrentes: PK da intenção, UNIQUE de identidade/conta e locks impedem segundo vínculo; só associação canônica idêntica pode repetir.
- Ativações simultâneas: mesma evidência/conta é consumida uma vez; repetição compatível retorna recibo sem outra membership. Evidência diferente após consumo é recusada.
- Revogação primeiro: estado disabled impede a ativação. Ativação primeiro: revogação posterior prevalece; replay do recibo não a desfaz.
- Substituição primeiro: evidência antiga falha pela tentativa/versão vigente, mesmo que o Auth aceite o link antigo. Ativação primeiro: conta active impede o fluxo inicial de reenvio incompatível.
- Mudança de função após ativação: prova original não restaura função/membership anterior.
- Falha no registro de consumo/recibo ou hook: rollback deve desfazer conta/membership junto do recibo, sem sucesso antes de COMMIT.

Nenhum lock permanece aberto durante a política externa, nem há transação distribuída. Leituras de contexto já usam transação própria encerrada antes da verificação. Locks amplos, janela de bearer e caminhos legados privilegiados permanecem limitações.

## Dados cadastrais e projeção única

O vínculo explícito permite ao futuro leitor autorizado identificar a conta canônica e suprimir a intenção substituída antes de contadores/filtros/paginação. Tombstone não deve ser confundido com conta viva nem elegível. Nenhum leitor administrativo ou redesign foi implementado.

Display_name é preservado conforme a intenção existente. Nome e sobrenome separados continuam obrigatórios e ausentes no modelo atual; não se divide o nome composto nem se inventam partes vazias como fatos. Photo_requested e intenção/histórico também são preservados, mas não representam foto salva. Não há upload/storage. Todo recibo expõe profileComplete=false/photoPersisted=false para evitar confirmação silenciosa de perfil completo.

**Gate funcional antes de binding:** implementar persistência separada dos nomes e foto opcional, política para registros antigos incompletos, retenção dos dados solicitados em falhas e mensagens apropriadas. Esse trabalho não é pós-MVP. A ativação contida não o declara resolvido.

## RN-01 a RN-08

| Regra | Situação efetiva |
| --- | --- |
| RN-01 — duplicidade CMS | Bloqueio de conta/email/vínculo em fonte sob protocolo novo; legado/privilegiados não dão unicidade global. SQL não executado. |
| RN-02 — Auth-only | Prova qualificada de proveniência e vínculo explícito obrigatórios, sem associação por email/SDK. Dependência operacional Auth pendente. |
| RN-03 — falha de convite | Intenção/conta permanecem pendentes, sem ativação por failed/partial/uncertain. Regras anteriores preservadas. |
| RN-04 — expiração/reenvio | Regras contidas preservadas e compatibilidade nova apenas para pending canônica; prova de conclusão precisa da nova tentativa. Expiração/reenvio Auth operacionais pendentes. |
| RN-05 — indeterminação | Sem retries; indeterminação de COMMIT exige reconciliação autorizada do recibo. Nenhum reconciliador operacional novo. |
| RN-06 — conclusão válida ativa | Transição automática implementada em fonte mediante prova qualificada de convite inicial/senha, com conta/membership/consumo/recibo atômicos no PostgreSQL. Prova real/Auth/PostgreSQL dinâmicos pendentes. |
| RN-07 — convite antigo não reativa | Estado/versão/identidade e revogação revalidados; disabled e evidência antiga não ativam nem reativam. Não se afirma invalidação do link no Auth. |
| RN-08 — reset não reativa | Reset/senha isolada não correspondem ao contrato de conclusão inicial; disabled recusa ativação/replay. Integração de reset real não foi implementada. |

## Testes executados

- `node --test tests/account-activation.test.ts`: **62 PASS, 0 FAIL, 0 SKIP** na rodada final. Inclui link dos dois papéis, autoridade, prova ausente/divergente, convite expirado/substituído, duplicidade, consumo concorrente sintético, conclusão/senha inicial, ausência de aprovação manual adicional, replay, revogação/reset, alteração de função, tombstone, resultado incerto, recibo incompatível e admissão pelo serviço existente.
- Rodada relacionada `node --test tests/account-activation.test.ts tests/admin-invitation-orchestration.test.ts tests/admin-user-registration.test.ts tests/admin-account-protection.test.ts tests/cms-current-account.test.ts tests/student-catalog-reader.test.ts`: **273 PASS, 0 FAIL, 0 SKIP** (61 novos naquele momento +212 relacionados). A rodada final adicionou somente o cenário de ausência de aprovação manual, sem alteração funcional posterior. Não somar repetições como cobertura nova.
- Adapter simulado: COMMIT+idle, rollback reconhecido, resposta perdida, UNIQUE conflitante, ausência de retry e rejeição de sessão herdada. Nenhuma conexão PostgreSQL aberta.
- `npm run typecheck`: PASS final.
- Typecheck explícito do teste novo, com `tsc --ignoreConfig --noEmit ...`: PASS final.
- `npm run lint`: PASS final, somente os dois avisos históricos de studentProvisioning.ts e postgresStudentProvisioning.ts.
- Whitespace: diff rastreado e todos os arquivos novos conferidos no encerramento.

## PostgreSQL preparado — NOT_EXECUTED

`supabase/tests/account-activation/qualification.sql` prepara: administrador autorizado, prova de versão antiga, vinculação pending idempotente, contagem sem administrador prematuro, recusa de reset, falha injetada no recibo com rollback de conta/membership, ativação atômica, consumo único, replay, revogação prevalente, cascata Auth com tombstone/histórico e contenções API/runtime. Usa fixtures exclusivamente sintéticas e transação com rollback. Trigger de falha existe somente no teste descartável, não altera/desliga hooks históricos.

Quatro specs, cinco permutações, cada qual requer base descartável própria:

- `concurrent-link.spec`: exclusividade/idempotência canônica, pending sem membership.
- `concurrent-activation.spec`: disputa e consumo de conclusão uma vez.
- `activation-revoked.spec`: revogação antes de ativação e ativação commitada antes de revogação, com replay tardio negado.
- `activation-substituted.spec`: expiração/reenvio de pending vinculada, bloqueio de prova antiga e ativação com versão nova preservando a origem.

Esperados a qualificar: 55P03 nos passos que disputam locks, 23514 para versão/estado incompatíveis e 42501 para autoridade inelegível. Um passo nomeado busy pode ser bem-sucedido em uma permutação que o execute sem disputa; conferir a sequência/resultado, não o nome. Não existe expected-output dinâmico aprovado. Harness/owner/ACLs/hooks/cascatas e sintaxe servidor são todos NOT_EXECUTED.

Dependências futuras: Supabase/PostgreSQL oficial descartável, foundation/I-01 e migrations explícitas do cadastro/convite/ativação, psql e isolationtester/harness convencional. Rollback na qualification; descarte integral por spec, preservando triggers/histórico. Não se executou SQL, parser PostgreSQL, serviço ou preparação ambiental.

## Contenções e limitações

Objetos privados, RLS habilitada, sem policies positivas ou grants operacionais; API e papéis cms existentes revogados. Pós-condição recusa privilégios padrão inesperados inclusive na função de convite substituída, cujo ACL é preservado por CREATE OR REPLACE. Nenhum LOGIN novo. Gates exigem owner comum e visibilidade Auth completa; FORCE RLS incompatível é recusado, não removido. Não há garantia dinâmica de configuração real.

SECURITY DEFINER é restrito ao coordenador, com search_path vazio, referências qualificadas e valores como parâmetros. Triggers são INVOKER; exclusão/tombstone preserva o histórico. SQL dinâmico só para tabela legada fixa e ACL com %I. Nenhuma senha, token, link secreto, resposta Auth bruta ou credencial é persistida; referências de evidência são identificadores privados, não material de prova sensível. A autoridade da função é a composição confiável: não conceder EXECUTE público como substituto de autenticação.

Findings preservados: equivalência/proveniência/terminalidade Auth e validade dos links; temporalidade do bearer/revogação após reserva; legado unilateral; dados/projeção; locks amplos; robustez do adapter antigo; caminhos privilegiados, hooks/FORCE RLS e cascatas. O novo vínculo e adapter atendem partes em fonte sem declarar os findings anteriores encerrados. Nenhuma decisão de produto adicional foi necessária; a evidência operacional suficiente de conclusão é bloqueador técnico explícito antes de binding.

## Preservação e próximo passo

Mantidos ADMIN_USER_REGISTRATION/ADMIN_INVITATION_ORCHESTRATION/ADMIN_ACCOUNT_PROTECTION/STUDENT_CATALOG_READER = IMPLEMENTED_CONTAINED; revisões anteriores e PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS; PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED; ACCESS_LOCAL_QUALIFICATION = BLOCKED. Os 21 cenários integrados NOT_EXECUTED, preparação ambiental integrada suspensa, L-02F suspensa e exposição operacional bloqueada permanecem.

Branch staging/current-account e HEAD e8b429be328478fdf298bfce5b6211d410b0bdf5 preservados. Último remoto igual é histórico, sem nova consulta. Confirmação humana anterior de ausência de deployment/último deployment 16/11/2026 não foi verificada novamente nem ampliada. Índice vazio; os 244 arquivos não rastreados e alterações documentais anteriores preservados integralmente. Fontes antigas, apresentação e proteções de deployment inalteradas.

Dez arquivos novos: comando, adapter, migration, teste local, qualification SQL, quatro specs e este documento. Roadmap recebe somente seção deste incremento. Sem commit/push.

**Próxima intervenção única recomendada:** revisão técnica dirigida da vinculação/ativação/admissão contida, especialmente prova de conclusão, replay após revogação, exceção pending no convite e tombstone/cascatas, antes de qualquer versionamento. Aguardar revisão; não iniciar remediação, integração ou nova implementação.


## Revisão técnica dirigida — 09/12/2026

`ACCOUNT_ACTIVATION_AND_ADMISSION_REVIEW = READY_FOR_CONTAINED_COMMIT`.

Revisão exclusivamente estática/documental. Não foram repetidos testes, imports executáveis, typecheck, lint, SQL ou consultas remotas. As evidências de 62 novos PASS e 212 relacionados PASS permanecem anteriores, assim como os dois avisos históricos de lint. Qualification e quatro specs/cinco permutações continuam NOT_EXECUTED. Nenhum código, migration ou teste foi modificado. Não se identificou defeito crítico/alto ou bloqueador de versionamento contido no protocolo examinado e sob suas dependências confiáveis explícitas. Não se amplia aprovação operacional, Auth, PostgreSQL, ALS/admissão integrada ou release.

### Findings por severidade e impacto

| ID | Severidade | Evidência e impacto | Disposição |
| --- | --- | --- | --- |
| ACT-M1 | Média | `accountActivation.ts:18` e `:75`: evidência é contrato interno afirmado pela política injetada, não prova extraída/validada de Auth real. UUID de consumo, initial-invitation-completed e passwordStep não são garantias Supabase. SQL valida correlação e estado, não proveniência criptográfica nem senha definida no fluxo correto. | Bloqueador operacional até qualificação de identidade/proveniência/tentativa/conclusão/senha/expiração. Se o provedor não der a propriedade, decidir mecanismo próprio revisado; não enfraquecer o contrato. Não impede fonte sintética contida. |
| ACT-M2 | Média | `accountActivation.ts:110` exige administrador atual em link; complete é automático e não consulta administrador. Uma vinculação adiada após convite não pode usar apenas o actor UUID persistido ou presumir que o bearer original ainda é válido. | Definir composição/proveniência do link automático antes do binding. Mesma requisição pode revalidar a autoridade; processamento posterior exige nova autorização atual ou decisão específica de autoridade delegada, não implementada. Pendência temporal do bearer preservada. |
| ACT-M3 | Média | `20261209000000_account_activation_and_admission.sql:56`, `:153` e `:156`: tombstone via FK/trigger e DML de membership dependem de semântica real de cascata, owner e hooks INVOKER opcionais. O core pode envolver tabelas FORCE RLS fora dos gates mínimos. | Qualificação PostgreSQL de hooks/FORCE RLS/cascatas e ordens de lock obrigatória antes de operar. Falha deve dar rollback, nunca bypass. Não é evidência de falha dinâmica confirmada. |
| ACT-M4 | Média | A defesa contra reserva legada é unilateral; I-01/owner e outros caminhos privilegiados não compartilham a unicidade completa. A consulta nova não torna o reserve antigo coordenado. | Futuro protocolo único condicionado a consumidores/ACLs e reconciliação histórica; sem unicidade global. Não impede o novo caminho contido. |
| ACT-M5 | Média | Recibos declaram profileComplete=false/photoPersisted=false; vínculo canônico existe, mas dados separados de nome/sobrenome, foto e leitor de projeção única continuam ausentes. Ativação de negócio em fonte não equivale a cadastro funcional completo. | Requisito funcional obrigatório antes do binding, incluindo compatibilidade com cadastro/listagem/edição, sem split ou invenção de dados antigos. |
| ACT-L1 | Baixa | `20261209000000_account_activation_and_admission.sql:88`: locks de tabelas NOWAIT também em inspect serializam solicitações de intenções diferentes. | Limitação de disponibilidade/escala, preservada sem retries; não bloqueia commit contido. |
| ACT-L2 | Baixa | `20261209000000_account_activation_and_admission.sql:174`: CREATE OR REPLACE repete o corpo da função de convite para alterar quatro checks. Evoluções futuras precisam considerar a definição efetiva mais recente, não editar apenas a migration histórica ou testar somente seu texto. | Risco de manutenção/evidência estática; o delta foi inspecionado e limitado à exceção pending. Não se recomenda refatoração neste lote. |

Esses findings distinguem gates de integração e limitações de fonte; não substituem nem encerram os findings originais de cadastro, convites e proteção administrativa. O adapter novo rejeita sessão herdada sem ROLLBACK, mas isso não remedia retroativamente o adapter antigo de convites.

### Vinculação, integridade e origem da autorização

A rotina link exige administrador ativo revalidado após locks, tentativa vigente confirmed, Auth UUID correlacionado e prova de proveniência da mesma intenção/tentativa/versão/email/função. O frontend não escolhe actor, role, state, identidade ou prova. O originActorUserId usado pelo parser TypeScript é apenas metadata no envelope de validação de shape, não autoridade enviada ao SQL. A autoridade do link vem exclusivamente de currentAccount e da rechecagem da conta/membership administrativas.

A PK da intenção e UNIQUE de Auth/conta impedem segundo vínculo dentro do protocolo. A conta nasce pending_invitation com a função da intenção, sem membership e sem efeito de admissão. A FK viva link → accounts e a FK original accounts → auth.users exigem uma conta/identidade reais quando o banco for autorizado; o UUID histórico não é um usuário fictício ou prova de existência atual.

O vínculo preserva origem, identidade e correlação mesmo depois de exclusão: account_user_id vira NULL, sem alterar auth_user_id histórico ou recibos. O guard recusa reatribuição/relink e só permite a nulificação quando a conta não existe. Esse mecanismo foi avaliado em fonte; seu comportamento de FK/trigger/snapshot não foi demonstrado pelo servidor PostgreSQL (ACT-M3). Um tombstone não é elegível nem autorização para recriar a conta.

Para o fluxo futuro automático, o encadeamento convite → link só é autorizado se a composição mantiver contexto confiável e revalidar administrador atual no momento do link. Conclusão do convite pelo usuário pode ocorrer posteriormente sem nova aprovação, porque complete consome a atribuição persistida e prova qualificada do usuário, não um privilégio administrativo permanente. Se link ainda não ocorreu e a requisição administrativa terminou, complete retorna conflito; não inventa administrador. Uma execução adiada precisará de ação administrativa autorizada ou decisão arquitetural explícita sobre autoridade restrita/revogável, antes do binding.

### Ativação, atomicidade e replay

Estado e função são revalidados depois dos locks. Ativação nova exige pending sem membership, vínculo vivo para a identidade comprovada, função original coerente e tentativa mais recente confirmed. O SQL atualiza accounts, insere membership apenas para administrator, verifica a coerência e registra consumo/recibo na mesma transação. Falha de constraint, hook, inserção do consumo ou COMMIT não é publicada como sucesso. O adapter exige command tag COMMIT e ReadyForQuery idle; recibo correlacionado é validado novamente no comando.

Não há caminho coordenado que confirme admin active sem membership, nem membership administrativa nova mantendo pending. Estado intermediário dentro da transação não é commit separado. Aluno active continua sem membership. Essas são garantias estáticas do fluxo/atomicidade SQL, não prova dinâmica contra triggers arbitrários ou writers privilegiados. O INSERT normal em membership preserva os hooks existentes, sem invocação alternativa que contorne RLS/FORCE RLS.

Consumo tem PK de evidência e UNIQUE da intenção. Duas conclusões da mesma prova não concedem privilégios duas vezes; somente a mesma associação/evidência compatível pode devolver o recibo já salvo. **Recibo histórico de sucesso não representa autorização atual:** antes de devolvê-lo, SQL revalida tentativa/versão, identidade, conta active, mesma função e membership coerente. Disabled, papel alterado, membership incoerente, tombstone ou prova antiga recusam replay. Outra evidência após consumo também é recusada. Nenhuma repetição altera status ou restaura membership.

ACK perdido produz resultado indeterminado, mesmo que o COMMIT tenha ocorrido; indeterminação não significa necessariamente conta ainda pending. Consultar o recibo/contexto por caminho autorizado será necessário para reconciliar antes de qualquer repetição manual. Não se tenta apagar efeito ou compensar Auth, e não existe retry/reconciliador operacional novo. Não há atomicidade distribuída: a prova é qualificada fora dos locks e o estado CMS é revalidado no PostgreSQL.

### Concorrência e reenvio

Ordem líder compartilhada cms_admins → accounts em SHARE ROW EXCLUSIVE NOWAIT, seguida por intenção/tentativa/vínculo e linhas alvo. Esses locks serializam os comandos coordenados de cadastro, convite, vinculação, ativação e proteção administrativa; conflitos de sessão/linha são recusados. Hooks de admissão/revogação, writers row-only e cascatas Auth podem usar outras relações/ordens; não se comprovou ausência global de deadlocks nem segurança de todos os caminhos privilegiados.

- Vínculos simultâneos: apenas um INSERT; replay canônico idêntico não cria segunda conta. Identidade ou origem divergentes são conflito.
- Ativações simultâneas: a primeira consome; a segunda retorna o mesmo recibo apenas se o estado atual continuar coerente, sem novo DML elegível.
- Revogação primeiro: disabled é recusado. Ativação commitada primeiro: revogação posterior prevalece, e replay não a desfaz. Resultado antigo não sobrescreve estado corrente.
- Substituição primeiro: a prova antiga falha pela tentativa/versão mais recente, inclusive se o link externo continuar válido. Ativação primeiro: conta active não atende a exceção pending de reenvio.
- Falha em hook/consumo: conta e membership devem voltar juntas no rollback; não há confirmação antecipada. As specs/qualification preparadas verificam esses efeitos, mas não foram executadas.

A comparação estática das definições de coordinate_admin_invitation confirmou apenas CREATE OR REPLACE e os quatro predicates de conflito modificados. A exceção exige vínculo da mesma intenção para a mesma identidade/conta, role coerente, pending e nenhuma membership. As demais regras de reserva, observação, versão, estado e legado permanecem. Não permite incorporar uma identidade Auth arbitrária ou reativar disabled.

Após reenvio, vínculo e conta canônica permanecem; origin_attempt_id/origin_version não são reescritos. A tentativa vigente nova pode ativar a mesma conta com prova nova. Não chamar link para fabricar outra origem/conta; a composição deverá reconhecer vínculo já existente. Nova versão CMS não invalida links Auth anteriores. A validade externa dos links continua ACT-M1 e finding anterior, mesmo com a recusa local de ativação antiga implementada.

### Propriedades da futura evidência operacional

| Propriedade | Exigência do contrato atual | Limite |
| --- | --- | --- |
| Identidade | Auth UUID exato, contexto confiável e catálogo nativo compatível | Email/sessão isolados não estabelecem conclusão ou proveniência. |
| Proveniência | Identidade pertencente à operação autorizada de convite | Timestamp, atributos ou resposta genérica SDK não bastam. |
| Tentativa vigente | Intenção, tentativa, versão, email e papel exatos | Reenvio conserva identidade, mas exige prova de conclusão da tentativa nova. |
| Conclusão inicial | initial-invitation-completed qualificado | É discriminante interno, não evento Supabase presumido. |
| Senha | Etapa de definição de senha cumprida no fluxo inicial correto | passwordStep é afirmação da política; password/reset event isolado não prova isso. |
| Terminalidade/expiração | Prova suficientemente atual, sem tentativa expirada/substituída | Relógio local, estado confirmed do processamento ou callback genérico não provam conclusão válida. |
| Consumo | evidenceId estável e vinculado à prova/identidade/tentativa | É chave privada para deduplicar, não assinatura/segredo ou garantia de idempotência Auth. |

Não houve pesquisa externa. Não se sabe ainda quais propriedades o Auth fornece diretamente ou por qualificação operacional. Se correlação forte de tentativa, conclusão/senha ou terminalidade não forem observáveis, será necessária decisão arquitetural e possivelmente mecanismo próprio de correlação/consumo controlado pelo servidor. Tal mecanismo deverá também provar a etapa Auth necessária; um nonce próprio sozinho não comprova senha/conclusão. Não foi implementado nem escolhido agora. **Sem evidência suficiente, o caminho operacional continua bloqueado; não reduzir o contrato para login/email confirmado/reset/redirect.**

### Admissão, dados e contenção

CurrentAccount e helpers existentes continuam usando identidade verificada, account active e membership coerente para administrador; student exige active sem membership no serviço. Conta ausente, pending, disabled, estado desconhecido/incoerente são recusados. A ativação em fonte não emite JWT, cria admissão ALS, implementa login paralelo ou substitui os guards. Não há import/factory de ativação nos entrypoints examinados nem fallback sintético operacional. Catálogo continua comum a todos os alunos ativos, com filtros existentes de oferta/publicação/parceiro e sem segmentação.

Vínculo explícito viabiliza a futura projeção canônica: conta viva substitui intenção antes de busca/contagem/paginação, com histórico preservado. Ainda não existe leitor que faça isso. Nome/sobrenome separados, foto persistida e compatibilidade com cadastro/listagem/edição permanecem requisitos funcionais obrigatórios antes de binding. Não se divide display_name nem se inventam nomes/sobrenomes ausentes. Flags de incompletude e photo_requested não representam dados/foto salvos.

SECURITY DEFINER limitado ao coordenador e extensão da função de convites; search_path vazio, referências qualificadas e valores parametrizados. RLS é preservada, FORCE RLS incompatível causa gate e não é removida. Triggers INVOKER preservam histórico e DML nativo mantém hooks. Gates exigem owner comum e visibilidade Auth completa; não qualificam automaticamente o owner nas tabelas opcionais FORCE RLS. ACLs novas são revogadas de PUBLIC/API/runtime; defaults inesperados abortam. CREATE OR REPLACE preserva ACL da função de convites e a pós-condição a verifica. Sem LOGIN, grant operacional, endpoint ou callback/binding.

A função SQL aceita observação afirmada pela composição confiável; não expor EXECUTE ao frontend como se UUID/shape fosse prova. Não há persistência de senha, token, link secreto, credencial ou resposta Auth bruta. Inspeção dirigida do lote sem material de credencial aparente ou dados pessoais reais; fixtures usam example.invalid/UUIDs sintéticos. Não é auditoria geral de segredos. Compatibilidade de PostgreSQL/owner/ACLs/hooks/cascatas e FORCE RLS permanece NOT_EXECUTED.

### RN e proposta de commit seletivo

RN-01/RN-02: bloqueios em fonte no protocolo novo, sem unicidade global/prova operacional Auth. RN-03/RN-04/RN-05: regras contidas anteriores mantidas, pending canônica admitida no reenvio, sem transporte/reconciliação reais. RN-06: ativação automática implementada em fonte com política sintética qualificada. RN-07: CMS recusa versão antiga/disabled/replay incompatível, sem alegar invalidação de links externos. RN-08: reset não é conclusão inicial e disabled não é reativado, sem integração real de reset. Nenhuma classificação foi ampliada para ciclo operacional, admissão ALS integrada ou release.

Onze caminhos propostos, dez novos mais somente hunks próprios no roadmap:

1. `server/cms/accountActivation.ts`
2. `server/cms/postgresAccountActivation.ts`
3. `supabase/migrations/20261209000000_account_activation_and_admission.sql`
4. `tests/account-activation.test.ts`
5. `supabase/tests/account-activation/qualification.sql`
6. `supabase/tests/account-activation/concurrent-link.spec`
7. `supabase/tests/account-activation/concurrent-activation.spec`
8. `supabase/tests/account-activation/activation-revoked.spec`
9. `supabase/tests/account-activation/activation-substituted.spec`
10. `docs/account-activation-and-admission-contained.md`
11. `docs/mvp-readiness-and-prioritized-roadmap.md` — somente seções “Ativação e admissão — incremento contido em 09/12/2026” e “Revisão dirigida da ativação e admissão — 09/12/2026”.

Mensagem proposta: `feat(accounts): implement contained account activation and admission`.

Dependências diretas de import presentes no HEAD ou no lote; foundation/I-01/cadastro/convites já versionados são pré-requisitos. Fontes históricas opcionais não rastreadas e documentos alheios não são incorporados por referência. Preservar os hunks R2 anteriores do roadmap e todo docs/cms-local-database-validation.md fora do commit. Não adicionar o roadmap integralmente. Nenhum git add/commit executado.

Estado confirmado: branch staging/current-account, HEAD e8b429be328478fdf298bfce5b6211d410b0bdf5, índice vazio e 254 não rastreados, incluindo 244 anteriores. Somente este documento e o roadmap receberam acréscimos de revisão; fontes/migrations/testes e alterações documentais alheias preservados. Sem consulta remota; ahead/behind continua informação histórica. ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários integrados NOT_EXECUTED, preparação integrada suspensa, L-02F suspensa e demais classificações/findings permanecem.

**Próxima intervenção única recomendada:** commit seletivo dos onze caminhos/hunks revisados, somente após autorização expressa. Não iniciar remediação, integração ou nova implementação.


## Dependência após Incremento 02 — 10/12/2026

A cadeia nova [separa conta/ciclo e sujeito Auth](auth-identity-provenance-and-invitation-attempts-contained.md), mantendo as referências históricas deste documento. Após aplicar a migration I-02, a progressão link/activate do coordenador antigo fica explicitamente desabilitada; a vinculação nova somente cria vínculo por ciclo e preserva pending/sem membership. Nenhum fallback antigo pode contornar desafio/proveniência/consumo.

A verificação do desafio grava evidência, sem consumo ou ativação antecipados. O consumo positivo exige a futura transação de conta/membership/recibo e prova qualificada do Incremento 03, ainda não implementada. Não há segunda aprovação administrativa para a futura ativação automática válida RN-06; também não foi criada autoridade delegada implícita de callback. RN-14 ADMISSION_BLOCKED, RN-13 BLOCKED, Auth/SQL NOT_EXECUTED e contenções preservadas. Apêndice necessário para distinguir a implementação histórica acima da habilitação na cadeia evoluída.


## Compatibilidade com Incremento 03 — 11/12/2026

O histórico acima registra o escopo daquela intervenção. [I-03 contido](account-activation-admission-and-reactivation-contained.md) acrescenta composição de ativação/consumo/recibo, membership retido, generation/época e admissão por sessão, além de reativação pendente de autenticação nova. Funções históricas UID-only incompatíveis recusam uso após a nova migration; não são fallback operacional. Verificação I-02 previamente persistida não é promovida implicitamente a prova I-03. Nenhum SQL/serviço/Auth real executado; qualificação dinâmica e fechamento de canais pendentes. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE PARTIAL, L03/I01-Q01 e demais findings preservados. Sem alteração das migrations históricas ou remediação independente.
