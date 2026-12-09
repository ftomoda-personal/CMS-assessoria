# Edição administrativa — RN-10 e RN-11 implementadas em fonte

09/12/2026. **ADMIN_USER_EDIT = IMPLEMENTED_CONTAINED**.

RN-10 e RN-11 expressamente aprovadas pelo proprietário e efetivamente implementadas nesta intervenção. Fonte privada, sem endpoint/binding, conexão operacional, Storage real, aplicação de migration, commit ou push. Não equivale a acesso integrado, deployment ou release. Não há nova decisão de produto pendente para essas duas regras.

## Histórico e evidência nova

A implementação anterior foi entregue como PARTIAL: bloqueava intenções/contas pendentes e salvamento combinado. Tinha 68 testes próprios e 269 na rodada relacionada. A inspeção posterior confirmou ausência da complementação; o relatório reapresentado não demonstrava execução de RN-10/RN-11. Esses fatos são históricos, não a classificação vigente.

Esta retomada modificou efetivamente os oito arquivos da edição e acrescentou a seção RN-10/RN-11 ao roadmap. Snapshot antes da intervenção: `/tmp/cms-rn10-rn11-before.json`, incluindo conteúdos dos arquivos não rastreados, hashes e roadmap anterior. Não usar somente git diff rastreado para avaliar esse incremento.

Nova suíte da edição: **104 PASS**, com 36 casos adicionais líquidos sobre os 68 anteriores e duas expectativas obsoletas substituídas, sem simplesmente excluir os testes. Rodada final com regressões diretamente afetadas: **356 PASS (104 edição +252 relacionados), zero falhas/skips**, executada nesta intervenção. Os 269 anteriores não foram reapresentados como nova execução nem somados a estes resultados.

## Arquitetura e contratos alterados

- `adminUserEdit.ts`: input privado estrito; RN-10 remove o bloqueio genérico de pendentes/intenção; RN-11 acrescenta save com photo opcional, preflight completo e composição ordenada. Novos EditPatch, RequestedEditPhoto, EditContinuation, EditSaveStages, EditCombinedResult e validEditWriteContext. execute/parseAdminUserEditProof evoluídos, sem duplicar autenticação.
- `postgresAdminUserEdit.ts`: validEditWriteContext recusa composição/continuação malformada antes de conectar; preserva transação nova, identidade dedicada, parse estrito e COMMIT+idle reconhecido. Sem DSN/env/fallback/retry.
- Migration ainda não aplicada/versionada `20261209030000_admin_user_edit.sql`: coordinate_admin_user_edit resolve intenção por perfil, preserva conta/segurança; valida descriptor fotográfico e recibo de continuação; project_edited_name_after_link mantém nome corrente ao vincular conta. Não altera migrations históricas.

Reutiliza currentAccount/parseCurrentAccount, IDs e parser allowlist do leitor, adaptUserRegistration, validatePersistentPhoto, photoObjectKey/PhotoBinding e PrivateProfileStorage. Função efetiva usa manage_account_contained na mesma transação; desativação permanece no comando administrativo independente, com sua confirmação específica. Não implementa exclusão, reativação manual, mudança de email ou envio de convite.

## Matriz vigente de operações

| Alvo | Leitura | Nome/sobrenome | Foto | Mudança efetiva de função |
| --- | --- | --- | --- | --- |
| Intenção não vinculada | Sim | Sim, no perfil canônico | Substituir/remover por CAS | Bloqueada; papel apenas pretendido |
| Conta vinculada pending_invitation | Sim | Sim, com projeção accounts.display_name | Substituir/remover por CAS | Bloqueada enquanto pendente |
| Conta ativa | Sim | Sim, inclusive própria conta | Sim, inclusive própria conta | Proteção existente, outra conta e confirmação |
| Conta desativada | Sim | Sim, sem reativação | Sim, sem reativação | Mudança bloqueada pelo contrato existente |
| Histórico incompleto elegível | Sim, preservando nome original | Primeira atualização de nomes exige ambas as partes explícitas | Não exige inventar partes | Conforme estado |
| Inconsistente/tombstone | Recusa explícita | Bloqueado | Bloqueado | Bloqueado |

Role redundante pode ser incluída, com roleConfirmed=true, sem alterar papel/membership. Mudança real de papel pretendido permanece recusada. Próprio nome/foto não são proibidos pela proteção da própria função; role própria sem mudança também não bloqueia nome.

## RN-10: cadastro versus segurança e ciclo de vida

Intenção é identificada por intent:<registration UUID>, sem inventar conta/Auth/membership. O SQL trava o perfil existente pela registration_id e recusa com conflito se já houver account_user_id: nunca retargeta automaticamente um ID intent para account. Conta usa account:<UUID>. Alvo e expectedProfileId são preservados na composição.

Nome/sobrenome mudam somente no perfil canônico; accounts.display_name acompanha quando há conta. original_names e legacy_display_name são imutáveis. Sobrenome vazio é ausência conhecida; NULL histórico continua desconhecido até informação explícita. Não há divisão especulativa do nome. Validações de trim, composição, 200 caracteres e controles reutilizam cadastro/apresentação e validação final SQL.

Não se atualizam registro original de cadastro, email/Auth, função pretendida, convite, tentativa, recibos/evidências de ativação, estado de conta ou membership por nome/foto. Não se ativa, reativa ou reenvia convite. Dados cadastrais não viram evidência de senha/admissão. A origem de nome do convite existente permanece histórica, conforme a intenção original imutável.

O novo trigger zz_edit_name_after_link executa após registration_profile_linked: projeta o nome corrente do mesmo perfil para a nova conta pendente, em vez de restaurar o nome original da reserva. Perfil, foto e originais permanecem. Não altera precondições de proveniência, email, papel, versão de tentativa ou conclusão de senha na vinculação/ativação. O contrato de ativação existente continua intacto.

Locks líderes são cms_admins/accounts em SHARE ROW EXCLUSIVE NOWAIT, iguais aos coordenadores anteriores; depois linhas em ordem UUID e perfil FOR UPDATE NOWAIT. Vinculação incrementa a versão do perfil; ativação e mudanças de conta/membership a invalidam pelos triggers da edição. Conflitos são retornados, sem aceitar versão nova nem retry. Concorrência real ainda não executada.

## RN-11: uma única ação de salvamento

Input vigente:

- `save` com targetId, expectedVersion, patch opcional e photo opcional.
- photo omitida: preservar associação; File: substituir; null: remover associação.
- Patch parcial aceita firstName/lastName/role/roleConfirmed, recusando email, identidade, status e campos desconhecidos.
- `read` permanece individual; replace-photo/remove-photo privados anteriores são aliases compatíveis, não novos botões ou bindings de UI.

Protocolo de execute:

1. Copiar a solicitação/headers; validar shape, campos e bytes completos da foto, inclusive PNG/JPEG, limite exato 2 MiB, estrutura/metadados/hash, antes de qualquer escrita.
2. Autorizar por currentAccount e ler individualmente o perfil atual. Comparar a versão original, compor nome com partes não alteradas e validar o resultado completo; verificar estado/papel e pendências. Sobrenome ausente legítimo não bloqueia.
3. Se houver patch, coordenar nome/sobrenome/função numa transação PostgreSQL. manage_account_contained preserva própria função, último administrador, coerência de membership e hooks. Confirmar somente após COMMIT+ReadyForQuery idle. Sem patch ou com patch vazio em solicitação somente fotográfica, dispensar esta escrita; não inventar atualização cadastral.
4. Somente após primeira etapa confirmada/no-change ou legitimamente dispensada, revalidar currentAccount pelo mesmo bearer/subject, autorização persistente e detalhe do mesmo alvo. Exigir o mesmo perfil, versão resultante exata, status, papel esperado e email observado. Não adotar uma nova versão concorrente. Uma mudança legítima de função solicitada na primeira etapa é a única diferença de papel esperada.
5. Processar remoção ou reserva/upload/associação, com revalidação SQL de autoridade e CAS em cada transação.
6. Consolidar evidências de cada etapa. Sucesso integral somente se todas as alterações solicitadas estiverem confirmadas; no-change somente quando nenhuma alteração efetiva foi necessária.

Falha, conflito ou indeterminação da primeira etapa impedem reserva/upload/remoção. Uma primeira etapa confirmada não é desfeita quando a foto falha. RN-09 não foi estendida à edição; RN-11 é a regra expressamente aprovada para esse resultado parcial.

### Continuidade e evidência durável

Um operationId do servidor identifica a solicitação. A primeira escrita guarda requestedPhoto (remove ou descriptor replace com tipo/tamanho/hash), expectedProfileId, input e resultado no recibo imutável (operation_id,command). Sem bytes/Base64 no PostgreSQL.

A segunda etapa carrega EditContinuation com saveOperationId, profileId e a versão retornada pelo primeiro COMMIT. O SQL verifica recibo do mesmo actor/target/operação, perfil/versão e descriptor original. Não permite omitir a continuação quando existe save da mesma operação, nem substituir bytes/metadados, ação ou alvo. O adapter também recusa contexto malformado antes da conexão. Recibo é correlação, não autoridade: conta/membership continuam revalidadas sob locks.

Somente foto: registration=skipped, sem recibo cadastral artificial; a reserva/removal fica vinculada ao alvo/perfil/token original e binding gerado pelo servidor. Não se lê versão atual para substituir o token esperado. Múltiplos incrementos do perfil por nomes, projeção da conta, função e membership são normais: usar o valor observado, nunca +1 presumido.

## Foto, resultados e recuperação

Substituição preserva o ponteiro anterior durante a reserva privada. Novo objectKey create-only, sem overwrite, delete, retry ou compensação. ACK exato stored comprova somente armazenamento sob o contrato do gateway; a associação requer outra transação reconhecida. Disponibilidade atual no Storage não é inferida de metadados. Validação de imagem continua estrutural parcial, sem garantia de decode integral/CRC/malware.

Remoção é desassociação por CAS e recibo. Não exclui objeto físico, tentativa ou histórico; retenção e limpeza continuam pendentes. A evolução já existente do predicado de integridade da listagem permite estado none com histórico terminal preservado, sem mudar ordem/busca/filtros/página.

Resultados consolidados expõem stages.registration e stages.photo, sem chaves/URLs, hash, binding privado, prova Auth ou recibo bruto:

| Resultado | Evidência |
| --- | --- |
| confirmed | Todas as alterações solicitadas confirmadas; foto-only não cria escrita cadastral. |
| no-change | Etapas aplicáveis confirmaram ausência de mudança. |
| failed/conflict/unauthorized e demais recusas | Nenhuma etapa cadastral alterada confirmada; foto não começa se a primeira falhar. |
| indeterminate | Efeito solicitado sem confirmação suficiente; pode estar na primeira etapa, com foto not-started. |
| partial | Alteração cadastral confirmada; foto falhou ou não começou por recusa/conflito conhecido. |
| partial-indeterminate | Alteração cadastral confirmada e foto indeterminada, uncertain ou stored-unassociated. |
| photo-failed/photo-uncertain/stored-unassociated | Categoria detalhada da foto, preservada em stages quando combinada; sem sucesso integral. |

previousReference=preserved só após finish reconhecido que conserva o ponteiro anterior; resultado da associação indeterminado nunca afirma preservação. Stored-unassociated é armazenamento observado sem associação confirmada, não certeza durável de existência do objeto após crash. Pendências de reconciliação são explícitas; interrupção antes de dispatch fotográfico não é apresentada como upload iniciado.

Recibos de save/reserve/finish e reserva processing/uncertain são duráveis quando seus COMMITs foram reconhecidos. Bytes, ACK recebido, progresso do orquestrador e agregado final podem existir somente em memória. Crash após save e antes da foto deixa a intenção fotográfica no recibo; crash após put pode deixar reserva processing sem prova durável do ACK. Não há retomada automática, retry, rollback distribuído ou reparo destrutivo. Recuperação/reconciliação futura deve inspecionar recibos, perfil, versão e objeto privado por novo fluxo autorizado; não repetir o save cegamente.

## Autorização, adapter e contenções

currentAccount reutiliza claims/getUser e conta ativa/membership coerente. Actor não vem do input; email não é identificador de autorização. Read individual usa a projeção canônica/allowlist e rechecagem final do mesmo subject. Mutações revalidam autoridade sob os locks. Rechecagens entre etapas são pontuais, sem revogação instantânea ou equivalência ALS; nada da lista/recibo autoriza ações futuras.

Adapter: sessão nova idle, RC READ ONLY para detalhe, RC READ WRITE para mutações, identidade cms_user_edit_runtime candidata (não criada), search_path/timeout locais e resultados estritos. COMMIT+idle é obrigatório; SQL conhecido só vira recusa após ROLLBACK+idle reconhecido. Transporte, COMMIT sem ACK e duplicação de operação permanecem indeterminados. Sessão herdada é descartada sem rollback alheio. Sem dependências, unavailable; sem logs pessoais ou fallback operacional sintético.

Owner/Auth id-email/RLS/FORCE RLS/ACL e ICU precisam de qualificação efetiva; configurações incompatíveis bloqueiam, sem remover FORCE RLS ou criar acesso amplo. Novas funções/tabelas privadas mantêm revogações PUBLIC/API/cms* e pós-condições. Novo trigger de projeção é invoker; respeita os hooks existentes. Nenhum principal/grant/policy criado. Futuro runtime requer conexão/TLS qualificados, USAGE de schema e EXECUTE somente do coordenador, sem SELECT Auth/tabelas ou EXECUTE dos auxiliares. Contratos SQL privados antigos sem expectedProfileId continuam aceitos para compatibilidade de fixtures/owner; o adapter e a composição nova exigem o contexto em toda mutação. Jamais conceder chamada arbitrária por clientes/API.

## Validação da retomada RN-10/RN-11 — histórico anterior à remediação

Comandos finais e resultados:

| Comando | Resultado |
| --- | --- |
| `node --test tests/admin-user-edit.test.ts tests/admin-account-protection.test.ts tests/user-profile-persistence.test.ts tests/admin-user-list-reader.test.ts tests/user-edit.test.ts tests/account-activation-and-admission.test.ts tests/admin-invitation-orchestration.test.ts` | 356 PASS, 0 FAIL, 0 SKIP; exit 0 |
| `npm run typecheck` | PASS; exit 0 |
| `npm run lint` | PASS; exit 0, somente dois avisos históricos no-control-regex |
| `node_modules/.bin/tsc --ignoreConfig --noEmit --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --strict --skipLibCheck --types node --lib es2023,dom tests/admin-user-edit.test.ts` | PASS; exit 0 |
| `git diff --check` e whitespace dos arquivos novos | PASS |

Logs finais `/tmp/cms-rn10-rn11-regressions-final.log`, `typecheck-final.log`, `lint-final.log`, `test-typecheck-final.log` com prefixo cms-rn10-rn11. Rodadas intermediárias não são somadas como cenários novos. Uma falha inicial de fixture da própria função foi corrigida para representar a versão e papel atuais após a primeira edição; não se flexibilizou a proteção.

Dois testes obsoletos foram substituídos: intenção antes recusada agora deve editar sem criar identidade; save+foto antes recusado agora deve executar save→reserve→finish com continuação exata. Demais expectativas foram adaptadas ao preflight read e à versão observada, preservando recusas de campos/autoridade/role pretendida. Novos casos cobrem intenção e conta pending (nomes/foto/remoção/combinação), validação completa, primeiro estágio negativo/indeterminado, photo-only, no-change, parcial/partial-indeterminate, stored-unassociated, remoção conjunta, revogação/troca de subject, versão/perfil/status/email/identidade concorrentes, próprio nome com papel redundante, deadline e contexto privado malformado. Não há retry/delete de compensação ou falso sucesso.

### PostgreSQL preparado — NOT_EXECUTED

- `qualification.sql`: mantém a qualificação anterior e acrescenta snapshot dos registros originais de cadastro/convite, edição+foto em intenção com continuação e descriptor divergente recusado, link mantendo perfil/foto/nome corrente, stale intent recusada, edição+remoção em pending, preservação de email/papel/estado/convite e ativação com prova de segurança original intacta. Assertions IS DISTINCT FROM para campos obrigatórios.
- `stale-edit.spec`: quatro interleavings RC (dois anteriores, dois novos de edição versus vínculo/ativação). NOWAIT e tokens obsoletos explícitos, sem instrumento de pausa em produção.
- `photo-role-conflict.spec`: dois interleavings (anterior foto versus função, novo foto em intenção versus vinculação). Não retargetar associação após mudança da identidade canônica.

Total: uma qualificação SQL e duas specs, seis interleavings preparados. Nenhum SQL, parser PostgreSQL, migration ou spec foi executado. Fixtures exclusivamente sintéticas, base oficial descartável exclusiva e psql/isolationtester previstos, sem preparar ambiente nesta intervenção. Mocks e assertions estáticas não comprovam essas garantias PostgreSQL reais. Qualificações históricas do leitor permanecem inalteradas/NOT_EXECUTED.

## Findings e próximos gates

As duas pendências de produto RN-10/RN-11 anteriores foram superadas por aprovação e fonte implementada. A revisão técnica posterior identificou F01/F02/F03 e classificou ADMIN_USER_EDIT_REVIEW=REMEDIATION_REQUIRED; a remediação dirigida abaixo registra sua resolução. Permanecem como gates operacionais:

- Média: qualificação real de SQL, owner/Auth/RLS/ACL, novos triggers, locks amplos/cascatas, atomicidade PostgreSQL e concorrência. Não declarar ausência global de lost update/deadlock.
- Média: Storage exclusivamente sintético, validação parcial da imagem, disponibilidade, retenção/limpeza e reconciliação após crash não qualificadas.
- Média: continuidade durável é parcial; agregado final/ACK/bytes podem ser apenas do processo. Não há mecanismo operacional de recuperação automática.
- Média: writers legados/projeções derivadas, temporalidade bearer/ALS, Unicode/ICU e escala permanecem gates operacionais. Não prometer cobertura de manutenção que desabilite triggers/protocolo.

Preservar todos os findings históricos, inclusive seis médios/dois baixos do leitor, assertions históricas vulneráveis a NULL e decisões futuras de UX/ordenação e metadados. RN-01 a RN-11, ADMIN_USER_LIST_READER_COMMIT=SUCCESS, ACCESS_LOCAL_QUALIFICATION=BLOCKED, 21 cenários integrados NOT_EXECUTED, preparação ambiental e L-02F suspensas; F07 não iniciado. Não houve modificação de apresentação, Spectra/Figma ou ordenação da listagem.

Branch staging/current-account, HEAD 3f6b487095827db981702820431cd607c1fc8683; índice vazio, 252 não rastreados (244 anteriores +oito da edição), hunks R2 e documentos excluídos preservados. Sem acesso remoto/serviços/instalação/Storage real, identidades, emails, staging, commit ou push.

**Próxima intervenção única recomendada:** revisão técnica dirigida da complementação RN-10/RN-11, antes de remediação adicional ou versionamento. Aguardar revisão.


## Remediação delimitada F01/F02/F03 — 09/12/2026

`ADMIN_USER_EDIT_REMEDIATION = PASS`.
`ADMIN_USER_EDIT_REVIEW = READY_FOR_CONTAINED_COMMIT`.
`ADMIN_USER_EDIT = IMPLEMENTED_CONTAINED` preservada.

Histórico: a revisão dirigida anterior concluiu REMEDIATION_REQUIRED por F01 (MEDIUM, bloqueador contido), F02 (LOW) e F03 (LOW). RN-10/RN-11 continuam aprovadas. Esta intervenção executou exclusivamente a remediação autorizada, validações focadas e reavaliação estática dos caminhos alterados; não repetiu a revisão A–J, não alterou migration, adapter, contratos compartilhados ou regras de autorização/identidade/versão/convite/ativação/função.

### F01 — REMEDIATED

Evidência original: put incerto seguido de photo-finish unauthorized/conflict era convertido em recusa simples, ou partial conhecido; os aliases podiam omitir operação e reconciliação após reserva já confirmada.

Correção: EditPhotoEvidence guarda separadamente reservation, storage, finalization, refusal e reservationPending. O progresso é marcado conservadoramente antes dos awaits; snapshots imutáveis carregam somente enums de resultado, motivo sanitizado e operação permitida, sem perfil/nomes/email, referência/chave, hash, token ou recibo bruto. Em save fica em stages.photo.evidence; nos aliases negativos fica em evidence. O recibo de cadastro observado e sua versão continuam preservados no agregado, sem nova leitura protegida após autorização negativa.

| Armazenamento observado | Fechamento | Resultado da foto | Com cadastro alterado confirmado |
| --- | --- | --- | --- |
| Indeterminado | Recusado, inclusive unauthorized/conflict | photo-uncertain; motivo separado, reserva pendente confirmada, reconciliação | partial-indeterminate |
| stored | Recusado ou indeterminado | stored-unassociated; finalization distingue os dois casos | partial-indeterminate |
| failed-no-effect | Recusado | photo-failed; ausência de efeito externo preservada, mas reserva pendente exige reconciliação | partial |
| Indeterminado ou failed-no-effect | Indeterminado | indeterminate; evidência de armazenamento não é apagada | partial-indeterminate |
| Indeterminado | Confirmado com outcome uncertain | photo-uncertain; reserva unresolved confirmada | partial-indeterminate |

Recusa conhecida do fechamento jamais prova ausência do objeto anterior ao fechamento. finalization=rejected/refusal e finalization=indeterminate permanecem diferentes. reservationPending=possible é conservador quando o fechamento pode ter persistido; não afirma que a reserva foi resolvida. previousReference continua not-asserted quando não há comprovação; preserved exige finish reconhecido. Sem sucesso integral fictício, retry, exclusão física, compensação ou rollback distribuído. A evidência mínima de resultado não concede autoridade nem permite entregar detalhes do usuário após revogação.

### F02 — REMEDIATED

Evidência original: sent=true de uma etapa cadastral já reconhecida como no-change causava indeterminate/reconciliationRequired mesmo quando o timeout ocorria antes de qualquer reserva/escrita fotográfica.

Correção: stop verifica registration.kind=no-change e ausência de photoSent antes do ramo genérico. Retorna unavailable, registration=no-change, photo=not-started e reconciliationRequired=false. O recibo no-op confirmado pode existir, mas não há indeterminação sobre efeitos solicitados nos dados/foto.

Não reduz casos reais: primeira transação não confirmada continua indeterminate; reserva possivelmente persistida ou armazenamento iniciado também permanecem indeterminados, com evidências de fase. Timeout depois de cadastro alterado confirmado continua parcial, e não apaga o efeito cadastral.

### F03 — REMEDIATED estaticamente; dinâmica NOT_EXECUTED

qualification.sql usa INTO STRICT para lookups que exigem exatamente uma linha, exige versão/perfil obrigatórios no detalhe e verifica existência com a condição de versão/ponteiro esperado. A remoção exige linha existente com photo_operation_id IS NULL e photo_state=none; pointer NULL não equivale a perfil inexistente. Preservação de referência anterior exige UUID anterior conhecido e linha correspondente, sem aceitar dois NULLs como prova.

photo-role-conflict.spec exige lookups STRICT e linha de perfil existente com ponteiro NULL/estado esperado. stale-edit.spec acrescenta assertions de existência/estado/versionamento fora dos blocos que capturam o conflito esperado, evitando que sejam confundidas com o próprio erro esperado. Fixtures, comandos e as seis linhas de permutation foram preservados literalmente (quatro +duas); não foram adicionados cenários ou alteradas qualificações históricas de outros incrementos. Não há nova aprovação de syntax/runner/concorrência PostgreSQL: nenhuma execução ocorreu.

### Evidências novas de regressão

Snapshot pré-alteração, incluindo não rastreados: `/tmp/cms-edit-remediation-before.json`.

Foram acrescentados **25 testes** aos 104 anteriores. Antes da correção, `node --test --test-name-pattern='F01|F02' tests/admin-user-edit.test.ts` retornou **exit 1: 24 FAIL e um PASS de contraste**. Depois da correção, a suíte completa da edição retornou **129 PASS, zero falhas/skips**. As expectativas válidas anteriores não foram flexibilizadas; somente o fixture passou a representar também recusa unauthorized do finish.

Matriz nova: save combinado, save somente fotográfico e alias × armazenamento incerto/stored/failed-no-effect × fechamento unauthorized/conflict; encerramento indeterminado separado; operação e reconciliação preservadas; payload sem dados privados; uma única reserva, put e finish; no-change com timeout durante reautorização ou releitura e contrastes após reserva possível/armazenamento iniciado/primeira transação desconhecida. As falhas antes da correção demonstram que os testes detectam o comportamento anterior.

| Comando executado nesta remediação | Resultado |
| --- | --- |
| `node --test tests/admin-user-edit.test.ts` | 129 PASS; exit 0 |
| `node --test tests/admin-user-edit.test.ts tests/user-profile-persistence.test.ts` | **183 PASS =129 edição +54 perfil**, 0 FAIL, 0 SKIP; exit 0 |
| `npm run typecheck` | PASS; exit 0 |
| `node_modules/.bin/tsc --ignoreConfig --noEmit --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --strict --skipLibCheck --types node --lib es2023,dom tests/admin-user-edit.test.ts` | PASS; exit 0 |
| `npm run lint` | PASS; exit 0, somente dois avisos históricos no-control-regex |
| `git diff --check` e whitespace dos arquivos relevantes não rastreados | PASS |

Resultados por comando e exit codes: `/tmp/cms-edit-remediation-validation.json`; logs com prefixo `/tmp/cms-edit-remediation-`, rodada afetada em tests-final.log. Não somar reexecuções como cobertura nova. Os 104/356 PASS da retomada são históricos; a campanha de 356 não foi repetida. Regressão limitada ao editor e persistência fotográfica reutilizada; apresentação, ativação, convite, SQL de função e adapter não foram alterados.

### Reavaliação dirigida e proposta seletiva

Releitura dos ramos modificados confirmou: F01 preserva resultado externo e recusa da finalização separadamente; F02 diferencia no-op confirmado de possível efeito; F03 rejeita ausência de linha nas assertions relevantes. Não houve ampliação de privilégios ou remoção de precondições. Nenhum defeito impeditivo remanescente identificado nesse recorte; limites dinâmicos e findings independentes anteriores permanecem.

Sete arquivos modificados nesta remediação: serviço, teste, qualification.sql, duas specs, este documento e roadmap. Migration e adapter preservados por hash. Nenhum novo arquivo de produto adicionado. Uma qualificação SQL e duas specs, seis interleavings, permanecem PREPARED/NOT_EXECUTED. Recuperação após crash, Storage/imagem integral, owner/Auth/RLS/ACL/TLS, triggers/cascatas/writers, temporalidade/ALS, ICU e escala continuam gates operacionais, sem nova qualificação.

Proposta de commit (somente documental), **nove caminhos**:

1. server/cms/adminUserEdit.ts
2. server/cms/postgresAdminUserEdit.ts
3. supabase/migrations/20261209030000_admin_user_edit.sql
4. tests/admin-user-edit.test.ts
5. supabase/tests/admin-user-edit/qualification.sql
6. supabase/tests/admin-user-edit/stale-edit.spec
7. supabase/tests/admin-user-edit/photo-role-conflict.spec
8. docs/admin-user-edit-contained.md
9. docs/mvp-readiness-and-prioritized-roadmap.md — somente as seções “Edição administrativa de usuários — incremento parcial em 09/12/2026”, “RN-10 e RN-11 — complementação efetivamente executada em 09/12/2026” e “Remediação delimitada da edição administrativa — 09/12/2026”. Excluir integralmente os hunks anteriores de R2 e docs/cms-local-database-validation.md, além dos 244 não rastreados anteriores.

Mensagem: `feat(accounts): implement contained administrative user editing`.

Estado final: branch/HEAD 3f6b487095827db981702820431cd607c1fc8683 e índice vazio preservados, 252 não rastreados incluindo 244 anteriores íntegros; hunks excluídos e proteção de deployment intactos. RN-01 a RN-11, ACCESS_LOCAL_QUALIFICATION=BLOCKED, 21 cenários integrados NOT_EXECUTED, ambiente e L-02F suspensos; F07 não iniciado. Sem staging/commit/push, remoto, serviços, migrations aplicadas ou Storage real.

**Próxima intervenção única recomendada:** commit local seletivo sob revisão e autorização expressa; não executar automaticamente.
