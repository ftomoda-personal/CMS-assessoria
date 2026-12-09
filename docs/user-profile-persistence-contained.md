# Persistência dos dados cadastrais — implementação contida

09/12/2026. `USER_PROFILE_PERSISTENCE = IMPLEMENTED_CONTAINED`.

Implementados em fonte os nomes separados, perfil canônico, contratos privados de foto, composição contida com cadastro e continuidade por vínculo. Testes usam armazenamento exclusivamente sintético em memória. Não há upload real, bucket, Storage SDK/cliente operacional, grants, binding, qualificação dinâmica PostgreSQL/Storage ou release. A RN-09 foi posteriormente aprovada expressamente pelo proprietário e está formalizada na seção de revisão abaixo: foto não impede convite elegível após cadastro confirmado. O incremento continua sem disparo operacional.

## Modelo canônico e compatibilidade

A migration incremental `20261209010000_user_profile_persistence.sql` cria `cms_private.user_profiles`. profile_id identifica o perfil lógico, independentemente de email, Auth UUID ou estado de admissão. registration_id é único e opcional para históricos sem intenção; account_user_id é único e opcional, com FK para accounts ON DELETE SET NULL. Um perfil começa vinculado à intenção e passa a referenciar a conta canônica sem cópia durante link. Usuários anteriores sem intenção recebem perfil próprio incompleto na migration.

O perfil atual contém first_name/last_name distintos, names_complete, referência original legacy_display_name, versão e estado/ponteiro da foto. Uma atualização futura de perfil deve usar CAS da versão. Não há duas cópias mutáveis novas do mesmo perfil: os campos adicionados à intenção são **dados originais imutáveis da autorização**; os campos de user_profiles são os dados atuais. Metadados de operações de foto são histórico imutável e o perfil aponta para a foto corrente, sem duplicar seu conteúdo.

accounts.display_name permanece campo de compatibilidade existente, não fonte canônica adicional para partes do nome. O cadastro novo o inicia com o nome composto validado; ativação não o recria. O futuro comando de edição deverá atualizar perfil e eventual projeção display_name atomicamente. Writers legados/owner de update_account não foram coordenados nesta intervenção e podem divergir dessa projeção; devem ser coordenados/retirados antes de binding da edição. Não se promete consistência global contra manutenção privilegiada.

Não há perfil duplicado durante a vinculação: trigger AFTER INSERT/UPDATE do vínculo atualiza account_user_id no perfil da mesma registration_id. Ativação, replay, reenvio e revogação não escrevem nomes ou foto. Exclusão Auth/conta pelo contrato existente nulifica a referência viva, preservando perfil, intenção e operações históricas. Tombstone não ganha permissão de alteração de foto nem é tratado como conta elegível. Não se criou fluxo de exclusão física/lógica de usuários.

### Nome e sobrenome

Nome obrigatório e sobrenome opcional seguem adaptUserRegistration existente: trim das partes, composição com espaço, até 200 unidades JavaScript no nome completo e regras existentes de controles. Não se acrescentam restrições de caracteres/dimensões ou tamanho arbitrário. Nomes compostos e Unicode são preservados separadamente, sem transliteração ou split.

No cadastro novo, sobrenome opcional ausente é a string vazia: ausência conhecida. Em registros históricos, first_name e last_name permanecem NULL/NULL com names_complete=false: informação desconhecida. legacy_display_name preserva o valor original, sem inventar qual parte seria sobrenome. A migration não altera status/função/membership de contas existentes; incompletude histórica não passa a bloquear admissão ou ativação.

A nova sobrecarga privada reserve_user_registration(..., boolean, text, text) preserva nomes originais e cria intenção/perfil na mesma transação. O adapter de cadastro passa oito parâmetros. Recibo valida as partes exatas e devolve profile_id somente no cadastro aceito; duplicidade não revela o perfil alheio. A assinatura histórica de seis parâmetros não foi alterada e permanece contida: se utilizada pelo owner, o trigger gera perfil explicitamente incompleto, sem adivinhar partes. Não expor os dois caminhos como se ambos capturassem dados completos.

## Foto privada e validação confiável

`server/cms/userProfilePersistence.ts` define o comando privado de foto inicial e os contratos Storage-compatible, sem cliente/bucket operacional. A composição exige administrador ativo com currentAccount existente e nova revalidação SQL. Não usa service_role como identidade administrativa. `server/cms/postgresUserProfilePersistence.ts` reutiliza conexão/identidade dedicadas, sessão idle, timeout, search_path e transações próprias. cms_profile_runtime é somente nome proposto, sem LOGIN/grant.

A identidade canônica da foto não é URL pública. PrivatePhotoReference contém container lógico cms-profile-private, profileId, operationId, versão esperada, objectKey gerado pelo servidor, MIME, tamanho e SHA-256. O container é rótulo de contrato, não bucket criado. Chave: profiles/<profile UUID>/<operation UUID>.png ou .jpg; o cliente não fornece chave, URL, digest ou actor.

Validação confiável reaproveita a checagem de formato/extensão/tamanho da prévia e acrescenta leitura limitada a 2 MiB, tamanho real, digest e enquadramento estrutural mínimo:

- Ausência de foto é válida; não cria referência ou upload.
- PNG/JPEG somente, MIME e extensão coerentes, arquivo não vazio e até **2 × 1024 × 1024 bytes**, inclusive o limite exato.
- PNG: assinatura, IHDR e dimensões não zero, framing/limites básicos dos chunks, IDAT não vazio e IEND. Não se impõe teto de dimensões novo.
- JPEG: SOI/EOI, limites de segmentos e presença básica de frame/scan com cabeçalhos coerentes e dados. Apenas assinatura ou cabeçalho vazio não basta.
- Referência, entidade, MIME, tamanho, hash e operação precisam coincidir exatamente na reserva/ACK/recibo.

**Limitação explícita:** não é decodificação integral, verificação de CRC, descompressão, validação completa de pixels/entropy, sanitização ou análise de malware. Fragments sintéticos estruturalmente aceitos nos testes não são afirmados como imagens decodificadas. Antes de operação, qualificar decodificação/segurança e recursos de imagens em mecanismo confiável, sem transformar esta validação parcial em garantia completa. Nenhuma dependência foi instalada e não foi implementado parser/decoder completo.

## Consistência Storage/PostgreSQL

profiles não armazena Base64, bytes, URL pública ou link secreto. `profile_photo_attempts` guarda somente correlação/metadados e estado processing/confirmed/failed/uncertain. A FK composta impede que o perfil aponte para operação de outra entidade. A chave é única e a operação preserva seus metadados. Uma operação processing/uncertain impede segunda tentativa concorrente.

Fluxo inicial:

1. Validar arquivo e administrador; ler o perfil em transação curta.
2. Reservar operação, versão e chave exclusivamente geradas pelo servidor. COMMIT reconhecido antes de chamar Storage. Estado de foto fica reconciliation-required, sem ponteiro disponível.
3. Chamar put create-only, fora de locks/transação, com bytes/digest e binding exato. Não fazer upsert/retry. stored deve confirmar objeto realmente armazenado, propriedade e correspondência de conteúdo/metadados; aceitação de pedido, referência gerada ou existência genérica não bastam.
4. Gravar resultado em outra transação, revalidando administrador, operação, perfil e versão. Só stored qualificado + COMMIT local tornam a referência confirmed. Nenhuma consulta PostgreSQL prova por si só o conteúdo do Storage.

| Resultado | Estado/retorno contido |
| --- | --- |
| Sem foto não solicitada | none/absent; sem operação ou objeto. |
| Foto solicitada sem bytes recebidos | reconciliation-required; não descartar silenciosamente solicitação anterior. |
| Armazenamento terminal comprovadamente sem efeito | failed; perfil sem foto disponível, input deve ser preservado. Nova ação administrativa explícita pode tentar outra chave; não há repetição automática. |
| Efeito parcial, resposta perdida ou ACK/meta incompatíveis | uncertain; sem referência disponível, bloquear nova tentativa até reconciliação. |
| Reserva com ACK perdido | Não chamar Storage; possível reserva persistida exige reconciliação. |
| Objeto confirmado, referência local recusada/indeterminada | stored-unassociated; manter objeto, input e correlação, sem exclusão automática. |
| Link/versão mudou durante Storage | Recusar resultado antigo; objeto pode estar armazenado sem associação confirmada. Perfil/nome não são perdidos. |
| Armazenamento e referência confirmados | confirmed; referência privada disponível apenas para futura resolução autorizada. |

Indeterminação de ACK local não significa necessariamente que nada foi commitado; o registro persistente poderá precisar de consulta autorizada para reconciliar. Nenhum resultado incerto vira sucesso presumido. Não há delete/compensação no adapter de armazenamento, worker, scheduler ou limpeza operacional. O objeto pode estar órfão; ownership/uso incertos nunca autorizam remoção automática.

As interfaces preparadas FuturePhotoReconciliation, FutureProfilePhotoMutation e PrivatePhotoAccess descrevem observação privada de propriedade/conteúdo, CAS atual para substituir/remover e resolução autorizada sem URL pública permanente. Não são implementação de reconciliador/edição/resolver. Substituição deve preservar referência anterior até commit da nova; remoção não prova que apagar o objeto seja seguro. O comando atual recusa foto já confirmada e operações inconclusivas, sem implementar edição administrativa completa.

O futuro resolver deve verificar autoridade e recarregar estado canônico; IDs/version por si só não autorizam acesso. Nenhum endpoint, signed URL real ou política Storage é fornecido. Precisam ser qualificados bucket privado, regras de acesso, create-only/ausência de overwrite, identidade/propriedade do objeto, semântica de ACK e falha terminal, checksum/bytes e observação completa. Nenhuma garantia específica do Supabase Storage foi presumida ou pesquisada remotamente.

## Integração com cadastro e ciclo de conta

`server/cms/registrationWithProfile.ts` é composição privada inerte: cadastro persiste nomes/intenção/perfil primeiro, recebe profileId e depois encaminha a foto opcional para o comando contido. Retorna separadamente resultado do cadastro e da foto. Falha ou exceção da etapa de foto preserva o cadastro já confirmado e explicita indeterminação/preserveInput; não repete cadastro, não descarta input nem anuncia foto salva.

A apresentação validada continua desconectada e inalterada. A futura integração não deve limpar o formulário só porque registration.kind é accepted se o resultado composto da foto ainda exigir tratamento. O arquivo permanece responsabilidade do chamador até resolução; não há promessa de retenção durável de bytes que falharam antes do armazenamento.

**Registro histórico da decisão então pendente, superado pela RN-09 abaixo:** comportamento do convite automático quando os nomes estão persistidos e a foto falha. Alternativas a revisar: (A) permitir convite com pendência de foto explícita e tratamento posterior; (B) manter convite pendente até foto confirmada ou desistência administrativa explícita; (C) permitir escolha administrativa controlada nesses casos. Não foi escolhida nenhuma. A composição retorna invitation=not-orchestrated em todos os ramos e não chama orquestração de convites. Isso é contenção do caminho afetado, não nova regra de negócio que bloqueie ou libere convite por omissão.

A vinculação existente cria accounts e account_registration_links; o trigger novo associa **o mesmo perfil** à conta pending, sem outro perfil. Ativação/reenvio/replay/revogação não recriam nem sobrescrevem dados do perfil. Ausência de foto não passa a ser requisito de elegibilidade ou ativação; os guards existentes não foram modificados. Prova Auth, tentativa vigente, consumo de conclusão e RN-01 a RN-08 permanecem obrigatórios.

Recibos antigos de ativação conservam seus flags históricos/conservadores profileComplete=false e photoPersisted=false; não se reescrevem evidências imutáveis. Eles não são leitura atual do perfil/foto. A fonte atual para apresentação será user_profiles e sua operação confirmada, não um recibo histórico. Contas historicamente incompletas continuam elegíveis conforme estado/função, sem invenção de sobrenome ou imagem.

## Preparação para listagem e edição

FutureAdministrativeProfile identifica perfil lógico e diferencia entidade intent, account ou histórico incompleto. Nomes separados, estado de incompletude e referência privada são disponíveis para futura projeção. Uma conta viva vinculada deve ser a linha canônica; suprimir a intenção substituída antes de contadores/paginação. Não deduplicar por email nem tratar registrationId/profileId como userId para autorização de ações.

FutureProfileNameMutation exige partes explícitas e versão; futuro comando deverá validar regras existentes e sincronizar display_name de compatibilidade na mesma transação. Foto replace/remove exige referência anterior exata e versão atual. Nenhum leitor administrativo definitivo, busca, paginação, edição operacional, upload operacional ou redesign foi implementado. Exclusão física/lógica de usuário não foi decidida.

## Migration, histórico e contenções

Migration somente em fonte; nenhum SQL aplicado. O backfill cria perfis para intenções e contas anteriores sem alterar estados, memberships ou admissão. Partes desconhecidas ficam NULL/NULL; pedidos históricos de foto viram reconciliation-required, nunca confirmed sem objeto. Há uma linha por vínculo inequívoco; intenção e conta legadas sem vínculo não são unidas por email e podem exigir reconciliação. Não há backfill especulativo.

PostgreSQL futuro precisa de pg_catalog.gen_random_uuid (core PostgreSQL 13+, compatível com a direção Supabase local já usada), schemas/roles privados e migrations explícitas até ativação. Novos objetos RLS sem policies positivas. REVOKE para PUBLIC/anon/authenticated/service_role e papéis cms existentes; ACL padrão inesperado aborta. Sem LOGIN ou GRANT operacional.

Coordenador SECURITY DEFINER apenas para fronteira privada, search_path vazio, objetos qualificados e valores parametrizados. Triggers de inicialização/link/histórico são INVOKER; owner comum deve ser qualificado. Nenhuma RLS/FORCE RLS é removida; configuração incompatível é gate de recusa. SQL dinâmico limita-se às ACLs com %I e compatibilidade legada fixa do cadastro anterior. Não se usa service_role como autorização administrativa.

Ordem líder cms_admins → accounts; operações de perfil seguem perfil → tentativa de foto. Vínculo existente segue intenção/tentativa/vínculo e só então atualiza perfil. Como os comandos coordenados compartilham locks de tabela NOWAIT antes dessas linhas, disputas são recusadas, sem retry e sem locks durante Storage. Casos com hooks/core/cascatas e writers privilegiados continuam dependentes de qualificação PostgreSQL; não se garante ausência global de deadlocks.

Sem senha, token, credencial, URL pública de foto ou resposta Storage bruta em tabelas/recibos/logs novos. Metadados/referências permanecem privados. Dados pessoais reais e fotos reais não foram usados. Respostas mínimas de Storage são contratos do nosso adapter, não campos garantidos do SDK.

## Testes executados

- `node --test tests/user-profile-persistence.test.ts`: **54 PASS, 0 FAIL, 0 SKIP** finais.
- Rodada relacionada `node --test tests/user-profile-persistence.test.ts tests/admin-user-registration.test.ts tests/account-activation.test.ts tests/admin-invitation-orchestration.test.ts tests/student-registration.test.ts tests/user-list.test.ts tests/user-edit.test.ts`: **259 PASS, 0 FAIL, 0 SKIP** (53 novos naquele momento +206 relacionados). A rodada final adicionou o cenário de exceção na fronteira da foto e ajustou somente a composição nova para retornar a incerteza preservando cadastro. Não somar repetições como cobertura nova.
- Cobertura nova: nomes obrigatórios/opcionais/compostos/Unicode, histórico incompleto sem split, ausência, PNG/JPEG estruturais, limite exato e excesso de 2 MiB, vazio, incompatibilidade MIME/conteúdo, estrutura evidentemente inválida, metadados/chave alheios, falha/indeterminação/objeto sem associação, perda de ACK, concorrência sintética, link durante upload, ausência de retry/delete, composição e continuidade lógica.
- Testes do adapter simulam COMMIT+idle, ROLLBACK reconhecido, erros e ACK perdido; não abrem banco. O Storage sintético usa Map de bytes em memória com create-only e confirmação vinculada; isso não é Storage real nem contrato oficial qualificado.
- Testes de continuidade em memória explicitam seu caráter sintético. SQL preparado é que verificará os triggers reais; não se afirmou execução dinâmica por testes de Map/objetos.
- `npm run typecheck`: PASS final.
- Typecheck explícito dos testes novos/afetados com `tsc --ignoreConfig --noEmit ...`: PASS final.
- `npm run lint`: PASS final, somente os dois avisos históricos de studentProvisioning.ts/postgresStudentProvisioning.ts.
- Whitespace: diff rastreado e arquivos novos conferidos no encerramento.

## SQL e concorrência preparados — NOT_EXECUTED

`supabase/tests/user-profile-persistence/qualification.sql`: cadastro de nomes separados, referência opcional, chave incompatível, reserva sem foto falsamente disponível, ACK sintético, vínculo canônico, ativação/replay/revogação sem perda de nomes/foto e contenções de API/runtime. Assume todas as migrations selecionadas e usa transação/rollback em DB descartável.

`backfill.sql`: em DB descartável com migrations somente até ativação, cria fixtures antigas, aplica explicitamente a migration de perfil e verifica preservação de display_name, NULL/NULL sem adivinhação, pedido de foto inconclusivo e elegibilidade original inalterada. Aplica migration apenas no futuro cenário autorizado; não foi executado agora. Descartar o DB integralmente após o teste.

`exclusive-photo.spec`: dois comandos disputam perfil; um é recusado por NOWAIT e uma tentativa posterior explícita continua bloqueada por operação ainda processing. `photo-link.spec`: reserva commitada antes do intervalo externo, link de conta nesse intervalo e finish antigo recusado por versão, sem perder perfil/nome ou declarar foto confirmada. Esperados a qualificar: 55P03 na disputa, 23514 em CAS/estado incompatíveis. Não há expected-output dinâmico aprovado.

São duas qualificações SQL e duas specs/duas permutações, com psql/isolationtester convencionais, owner/RLS e base Supabase oficial descartável. Nenhum PostgreSQL, Storage, parser servidor, migration, serviço ou ambiente foi executado/preparado nesta intervenção. Observações de Storage nos SQLs são assertions sintéticas, não prova de objeto real.

## Findings, decisões e preservação

Pendências: decisão convite × falha de foto; qualificação do Storage privado/ACK/ownership/checksum; validação integral/segurança de imagem; implementação autorizada de reconciliação/substituição/remoção/resolução; compatibilidade de edição e writers legados; qualificação PostgreSQL de backfill/triggers/cascatas/ACLs/FORCE RLS; bearer temporal e efeitos externos não canceláveis retroativamente. Não há atomicidade distribuída demonstrada. Nenhum desses gates foi apresentado como upload ou MVP operacional concluído.

A persistência de nomes e os contratos de foto atendem partes do finding cadastral anterior em fonte; listagem/edição e integração operacional não estão encerradas. Todos os findings históricos seguem registrados, inclusive reserva legada unilateral, proveniência/conclusão Auth, validade de links e caminhos privilegiados. RN-01 a RN-08 e guards de admissão não mudam. As duas funções administrativas e o adapter de cadastro afetados preservam duplicidade, normalização, role autorizada, recibo e indeterminação; apresentações não foram modificadas.

Mantidos ACCOUNT_ACTIVATION_AND_ADMISSION IMPLEMENTED_CONTAINED e ACCOUNT_ACTIVATION_AND_ADMISSION_COMMIT SUCCESS; demais classificações anteriores, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários NOT_EXECUTED, preparação integrada e L-02F suspensas. Nenhum endpoint, binding, bucket, política/grant de Storage, serviço, instalação, acesso remoto, identidade Auth real, email, commit ou push.

Branch staging/current-account e HEAD 66a47a81bf7e1e58bd88898487a9e61515dd7867 preservados; um commit local após o último remoto confirmado e8b429be328478fdf298bfce5b6211d410b0bdf5, sem nova consulta. Índice vazio. Os 244 não rastreados anteriores e alterações documentais alheias permanecem íntegros. Proteções de deployment, apresentação, Spectra/Figma e migrations históricas inalterados.

Arquivos criados: userProfilePersistence.ts, postgresUserProfilePersistence.ts e registrationWithProfile.ts em server/cms; migration 20261209010000; tests/user-profile-persistence.test.ts; qualification.sql, backfill.sql, exclusive-photo.spec e photo-link.spec em supabase/tests/user-profile-persistence; este documento. Modificados somente adminUserRegistration.ts, postgresAdminUserRegistration.ts, seu teste dirigido e acréscimo pontual ao roadmap. Nenhum documento histórico de evidência foi reescrito.

**Próxima intervenção única recomendada:** revisão técnica dirigida da persistência cadastral contida, incluindo fonte canônica, conservação histórica, storage/ref/versões e decisão convite × foto, antes de qualquer versionamento. Aguardar revisão; não iniciar remediação, integração ou nova implementação.


## RN-09 e revisão técnica dirigida — 09/12/2026

`USER_PROFILE_PERSISTENCE_REVIEW = READY_FOR_CONTAINED_COMMIT`.

O proprietário aprovou expressamente a alternativa A. **RN-09 — Foto opcional não impeditiva:** foto é complementar e não constitui requisito de identidade, autenticação, ativação ou admissão. Após cadastro confirmado, ausência/falha/indeterminação da foto não impede prosseguimento do convite, respeitados autorização atual, identidade, duplicidade e controles da orquestração. RN-01 a RN-08 permanecem integralmente preservadas. Esta decisão substitui o registro histórico de alternativas pendentes acima, sem tornar o fluxo operacional.

### Matriz formalizada e implementação mínima

`registrationWithProfile.ts` já separava os resultados. O ajuste acrescenta `continuation` e a função pura `profileRegistrationContinuation`, sem nova abstração de infraestrutura. Preserva o campo invitation=not-orchestrated. A decisão contém eligibility/reason, requiresCurrentAuthorization=true, dispatch=not-orchestrated, pendências separadas de cadastro/foto, photoNotice e preservePhotoInput. É elegibilidade condicional para o próximo comando, **não autorização atual, disparo, processamento confirmado ou entrega de email**.

| Cadastro | Foto | Decisão e feedback |
| --- | --- | --- |
| Confirmado | Não solicitada/absent | may-proceed; sem pendência de armazenamento. |
| Confirmado | Armazenada e associada/confirmed | may-proceed; referência preservada, aviso photo-confirmed não atesta disponibilidade futura/segurança integral. |
| Confirmado | Falha conhecida/failed | may-proceed; photo-failed separado, preservar input para tratamento administrativo posterior. Não inventar objeto incerto quando a ausência de efeito foi comprovada. |
| Confirmado | uncertain | may-proceed; pendência de reconciliação preservada, foto não confirmada, armazenamento segue bloqueado para repetição incompatível. |
| Confirmado | stored-unassociated | may-proceed; manter a classificação original, objeto/correlação/input e necessidade de reconciliação. Sem delete/compensação. |
| Confirmado | reconciliation-required ou resultado ausente/inconclusivo | may-proceed; photo-review-required, sem afirmar que foto não foi solicitada ou está disponível. |
| Confirmado | Falha explícita de autorização na etapa da foto | blocked/authorization-required; cadastro continua registrado, mas convite não é autorizado enquanto faltar autoridade atual. |
| Indeterminado | Qualquer resultado de foto | blocked/registration-uncertain; reconciliar cadastro primeiro, sem promoção a sucesso/retry. A composição nem inicia foto nesse ramo. |
| Não realizado/recusado | Qualquer | blocked/registration-not-confirmed ou authorization-required; sem foto nem convite pela composição. |

A regra não remove a validação prévia do cadastro: se o comando de cadastro recusou dados/autoridade/duplicidade, não se transforma isso em cadastro aceito. Foto inválida detectada somente na etapa posterior ao cadastro já confirmado continua complementar (photo-invalid), sem ignorar a falha; não produz nova associação ou convite sem controles.

Uma falha conhecida com operação persistida failed permite tratamento posterior e nova ação administrativa explícita, não é armazenamento indeterminado. O estado agregado photo_state=reconciliation-required é conservador e amplo; a operação failed é que distingue ausência de efeito de processing/uncertain. O resultado composto preserva esse detalhe, não o apaga para seguir convite.

Não há espera pela resolução futura da foto. A tentativa normal continua sujeita aos deadlines existentes do comando; ao obter falha/indeterminação, a composição devolve a decisão condicional imediatamente, sem aguardar reconciliação. Se a fronteira de foto lançar exceção, devolve uncertain com input preservado e mantém o cadastro confirmado. Nenhuma chamada à orquestração/gateway, worker ou scheduler foi adicionada. A futura composição deverá revalidar administrador e invocar os controles existentes de identidade/reserva/tentativa, inclusive quando o resultado fotográfico tiver ocultado uma perda de autorização durante persistência.

### Findings por severidade e impacto

| ID | Severidade | Evidência e impacto | Gate |
| --- | --- | --- | --- |
| PROFILE-M1 | Média | Validação em userProfilePersistence.ts:58 distingue formato e estrutura básica, mas não decodifica, verifica CRC/entropy, sanitiza ou limita recursos de um futuro decoder. Um arquivo aceito estruturalmente pode continuar malformado. | Qualificação de decodificação segura e controles proporcionais de recursos antes de operação/serving. Não é segurança integral de imagem. |
| PROFILE-M2 | Média | put e PrivatePhotoAccess são contratos sem cliente/políticas operacionais. ACK stored precisa de origem confiável, ownership, bytes/hash, create-only e metadados correspondentes. Referência confirmada no banco não atesta presença/permite acesso agora. | Qualificar Storage privado e autorização por operação; resolver deve recarregar estado/verificar autoridade e disponibilidade, nunca confiar em key/URL estrutural. |
| PROFILE-M3 | Média | Binding/chave/digest/estado processing sobrevivem após COMMIT da reserva; o ACK externo e a variável stored só sobrevivem ao processo após finish confirmado. Crash entre Storage e finish deixa processing, não uma prova durável de upload confirmado. Resolve/substituir/remover são contratos preparados, não comandos de recuperação implementados; guard atual não libera terminal uncertain. | Caminho conservador preserva bloqueio e objeto, mas reconciliação operacional exige observação privada completa e novo mecanismo autorizado. Não afirmar recuperação implementada nem histórico ACK completo. |
| PROFILE-M4 | Média | accounts.display_name e update_account legados não passam a ser canônicos para partes do nome; seis argumentos de reserve_user_registration ainda produzem registro incompleto pelo owner. Writers legados/privilegiados não estão globalmente coordenados com edição futura de user_profiles. | Usar somente sobrecarga de oito argumentos na nova composição; coordenar/retirar writers e sincronizar projeção de compatibilidade em edição futura. Sem unicidade/consistência global por email. |
| PROFILE-M5 | Média | Backfill, triggers INVOKER de criação/link, FKs SET NULL, owner, grants e hooks/FORCE RLS não foram executados. DDL/backfill pode disputar locks com writers ativos e exige planejamento de seleção/quiescência, não migração presumidamente online. | Qualificação PostgreSQL e janela adequada antes de aplicação. Nenhuma RLS/FORCE RLS removida para contornar falhas. |
| PROFILE-L1 | Baixa | Locks amplos NOWAIT conflitam entre perfis distintos; mudança de versão durante link faz finish recusar associação mesmo ao mesmo perfil lógico. | Limitação conservadora de disponibilidade; pode exigir reconciliação de objeto órfão, sem perda dos nomes ou falso sucesso. |
| PROFILE-L2 | Baixa | photo_state=reconciliation-required cobre pedido histórico sem objeto, falha conhecida e situações incertas; recibos antigos de ativação têm flags históricos false. Nenhum desses agregados é uma leitura atual completa da foto. | Futuro leitor/feedback deve usar operação e perfil canônico, não apenas o agregado ou recibo antigo. RN-09 acrescenta classificação composta sem reescrever história. |

Não se identificou finding crítico/alto ou defeito impeditivo ao **versionamento contido** no protocolo examinado e sob seus contratos confiáveis explícitos. Os findings acima são gates/limitações para integração/qualificação e não aprovações dinâmicas. Os históricos de bearer, Auth, legado unilateral, hooks/cascatas e locks continuam, sem remediação adicional nesta intervenção.

### Perfil canônico e nomes: avaliação estática

Constraints conferidas: profile_id PK; registration_id e account_user_id únicos; FKs para intenção/conta; FK composta foto/operação/perfil; nome completo novo consistente com first_name/last_name originais; names_complete exige partes explícitas; confirmed exige ponteiro; MIME/tamanho/hash/key vinculados; operações imutáveis fora de processing e exclusividade de processing/uncertain.

Intenção guarda evidência original imutável; user_profiles guarda os dados atuais. O trigger de link atualiza a mesma linha por registration_id, sem lookup por email nem segundo perfil. Ativação/reenvio/replay/revogação não escrevem perfil. FKs SET NULL preservam histórico na exclusão pelo contrato anterior; tombstone não é conta viva ou autorização de edição. A elegibilidade existente independe dos nomes novos e da foto, inclusive para históricos incompletos.

String vazia em lastName é ausência opcional conhecida em cadastro novo. NULL/NULL com names_complete=false são informação histórica desconhecida. TypeScript preserva essa distinção, SQL a verifica e backfill não usa split/transliteração/palpite. legacy_display_name preserva o valor original. Não se bloqueia admissão histórica por ausência de campos novos. Contas/intenção sem vínculo inequívoco não são unidas por email para aparentar unicidade.

A tabela atual suporta a futura projeção única: perfil/conta viva canônica, intenção ainda não vinculada e histórico incompleto discriminados. Suprimir a intenção substituída antes de contagem/paginação e autorizar ações pelo tipo correto de entidade, não tratar profileId/registrationId como userId. Leitor definitivo e edição continuam ausentes. Atualização futura de nomes deve CAS da versão e sincronizar display_name de compatibilidade na mesma transação. Isso não autoriza ampliar agora os writers antigos.

### Foto, autorização e privacidade

O limite é exatamente 2097152 bytes; vazio/oversize, MIME/extensão incompatíveis, assinatura isolada e estrutura básica sem dados/frame/scan são recusados. Não se impõe limite arbitrário novo de dimensões ou caracteres de nome. Estrutura básica, tamanho e SHA-256 não provam decodificabilidade, segurança, ownership ou acesso presente. Esses últimos dependem de decoder/adapter/políticas qualificados.

objectKey é gerada por profileId/operationId; SQL e recibo comparam entidade, versão, MIME, tamanho e hash. O caller não fornece referência arbitrária ou URL. Somente ACK privado qualificado stored seguido de associação commitada pode produzir confirmed. O contrato Storage não tem delete/compensação; replace/remove futuros exigem versão e referência anterior exatas, não posse presumida de uma string. Nenhum bucket/policy/grant, URL pública ou signed URL operacional existe.

O comando de escrita exige administrador atual e revalida em SQL antes de reserva/finish. O resolver futuro recebe headers e IDs/version, deve autenticar/autorizar por operação e recarregar a referência canônica antes de fornecer bytes. Chaves/UUIDs previsíveis por consulta não são credenciais. Policies futuras devem impedir leitura/escrita cross-profile, sobrescrita de key e acesso público, conforme a autoridade específica de cada operação; não usar service_role como substituto da autorização de negócio.

Resultado final de foto não contém bytes, nomes, credencial ou link secreto. O snapshot/recibo **interno privado** ProfileReceipt contém os campos cadastrais necessários à fronteira, inclusive nomes; não é payload público nem deve ser serializado integralmente em logs/telemetria. Não se afirma ausência de dados pessoais no perfil de negócio. Nenhum logger/endpoint/export público foi introduzido. Redação/minimização de logs e resolução autorizada são requisitos da futura composição.

### Interrupções, evidência e reconciliação

A reserva durável guarda referência inequívoca antes do efeito externo, com actor, versão, key, MIME, tamanho e digest. Crash antes de chamar Storage ou durante a chamada deixa processing; não há lease/timeout que libere repetição. Crash depois de armazenar e antes de finish também pode deixar processing. Correlação sobrevive, mas o ACK bruto não é persistido nem pode ser recuperado de memória perdida.

stored-unassociated é uma classificação do resultado corrente quando o processo conhece um stored ACK e não confirma associação. Ela não é, por si só, um novo estado durável que sobreviva a crash. Após reinício, observar processing/uncertain e inspecionar Storage pelo caminho privado; nunca inferir inexistência ou ownership apenas da falta de recibo/referência. Falha de COMMIT local também pode ter persistido o resultado; a consulta autorizada precisa distinguir os casos.

A reconciliação futura deve provar ownership/conteúdo no objeto esperado, ausência terminal de efeito ou inconclusão; revalidar administrador, entidade atual, versão e utilização antes de associar/substituir/remover. Interfaces FuturePhotoReconciliation/FutureProfilePhotoMutation não implementam essas transições. Atualmente estado uncertain não pode ser promovido por simples novo upload/finish; é gate conservador até intervenção revisada. Não há retry, limpeza ou exclusão automática que perca objeto com uso incerto.

RN-09 é independente dessa pendência: cadastro confirmado pode prosseguir sob controles de convite, mesmo se o armazenamento seguir bloqueado para reconciliação. Cadastro indeterminado continua bloqueando convite, ainda que exista algum objeto confirmado. Não se presumiu atomicidade distribuída nem locks abertos durante Storage.

### PostgreSQL, definições e contenções

A migration é incremental e não modifica arquivos históricos. Adiciona sobrecarga nova de oito argumentos; não redefine silenciosamente a de seis. O adapter usa explicitamente oito parâmetros. O cadastro mantém normalização, checagem Auth/CMS, reserva e ACLs anteriores; os campos novos são validados no recibo, e profile_id não é devolvido em duplicidade. Triggers acrescentam a criação do perfil e a continuidade do vínculo, sem modificar ativação/admissão.

RLS nas tabelas novas sem policies positivas; REVOKE cobre PUBLIC/anon/authenticated/service_role e cms existentes; grantees padrão inesperados abortam. Functions SECURITY DEFINER têm search_path vazio e referências qualificadas; triggers são INVOKER. Owner comum é gate, sem afirmar compatibilidade com tabelas opcionais FORCE RLS. O papel cms_profile_runtime continua somente proposto. Sessão do adapter deve ser própria/idle; COMMIT+idle é necessário para confirmar. Conexão descartada não é prova de rollback. ACL/owner/hook reais permanecem não verificados.

### Testes RN-09 e evidências preservadas

`node --test tests/registration-rn09.test.ts tests/user-profile-persistence.test.ts`: **78 PASS, 0 FAIL, 0 SKIP** na rodada final: 24 novos RN-09 +54 diretamente afetados. Cobrem a matriz confirmada, cadastro incerto contra qualquer resultado de foto, cadastro recusado/não realizado, autorização negativa, pendências, exceção na foto, preservação de resultados, nenhuma chamada/retry/compensação e distinção entre elegibilidade e envio. Um resultado ausente de foto não vira falsa ausência de solicitação.

Como houve ajuste funcional mínimo, foram executados `npm run typecheck`, `npm run lint` e typecheck explícito dos dois testes: PASS. Lint preserva somente os dois avisos históricos. Whitespace de fontes novas/alteradas e diff rastreado conferido no encerramento. Não se repetiram os 206 relacionados ou a campanha conjunta 259; são evidências anteriores preservadas. Nenhum PostgreSQL ou Storage real foi executado. As duas qualificações SQL e duas specs concorrentes continuam byte a byte como antes e NOT_EXECUTED.

### Proposta exata de commit seletivo

Agora **quinze caminhos**, não quatorze: foi acrescentado somente tests/registration-rn09.test.ts para isolar a nova matriz de negócio sem ampliar a campanha histórica. Os demais caminhos já pertenciam ao incremento.

1. `server/cms/userProfilePersistence.ts`
2. `server/cms/postgresUserProfilePersistence.ts`
3. `server/cms/registrationWithProfile.ts`
4. `supabase/migrations/20261209010000_user_profile_persistence.sql`
5. `tests/user-profile-persistence.test.ts`
6. `tests/registration-rn09.test.ts`
7. `supabase/tests/user-profile-persistence/qualification.sql`
8. `supabase/tests/user-profile-persistence/backfill.sql`
9. `supabase/tests/user-profile-persistence/exclusive-photo.spec`
10. `supabase/tests/user-profile-persistence/photo-link.spec`
11. `docs/user-profile-persistence-contained.md`
12. `server/cms/adminUserRegistration.ts`
13. `server/cms/postgresAdminUserRegistration.ts`
14. `tests/admin-user-registration.test.ts`
15. `docs/mvp-readiness-and-prioritized-roadmap.md` — somente seções “Persistência cadastral — incremento contido em 09/12/2026” e “RN-09 e revisão dirigida da persistência cadastral — 09/12/2026”.

Mensagem proposta: `feat(accounts): implement contained user profile persistence`.

Dependências diretas no HEAD ou no lote, sem incorporar fontes históricas opcionais por referência. Inspeção dirigida sem credenciais aparentes ou fotos/dados pessoais reais de usuários; exemplos sintéticos continuam explícitos. Preservar hunks R2 anteriores e docs/cms-local-database-validation.md fora do futuro commit. Não adicionar o roadmap integralmente. Nenhum git add/commit executado.

Somente composition, teste RN-09 novo e estes dois documentos foram alterados nesta intervenção. Demais fontes do perfil, migration, testes anteriores/SQL/specs e documentos alheios preservados. HEAD 66a47a81bf7e1e58bd88898487a9e61515dd7867, branch staging/current-account, índice vazio e 255 não rastreados: 244 anteriores e 11 do incremento. Último remoto continua histórico, sem consulta. RN-01 a RN-08, classificações anteriores, ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 cenários integrados NOT_EXECUTED, preparação integrada e L-02F suspensas permanecem.

**Próxima intervenção única recomendada:** commit seletivo dos quinze caminhos/hunks revisados, após autorização expressa. Não iniciar remediação adicional, leitor administrativo, integração operacional ou nova implementação.
