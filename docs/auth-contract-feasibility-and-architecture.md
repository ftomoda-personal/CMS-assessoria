# Contratos Auth e identidade — viabilidade e arquitetura

Data: 10/12/2026. Análise documental dirigida, sem execução dos contratos.

## Decisão recomendada e alcance

`AUTH_CONTRACT_FEASIBILITY = ARCHITECTURE_RECOMMENDED`.

Recomenda-se manter Supabase Auth como único autenticador e compor no CMS uma admissão persistente, vinculada a um ciclo cadastral independente do UUID Auth, à tentativa vigente e à sessão autenticada por um password grant observado pelo backend. Há fundamentos suficientes para avaliar essa direção; não há qualificação operacional suficiente para conectá-la. As decisões de implementação abaixo dependem de aprovação expressa.

`ADMIN_USER_LIFECYCLE = PARTIAL`, `RN-13 = BLOCKED`, `RN-14 = ADMISSION_BLOCKED` permanecem. RN-01 a RN-15 continuam obrigatórias. Esta análise não é implementação, evidência dinâmica, autorização de binding, deployment ou release.

## Baseline e integridade

Repositório local CMS-assessoria, branch `staging/current-account`, HEAD `2c2d6aa537322f8e783f2e8182a65c134a3489a0`, parent `eed29ba76ddf6d94cc5b8ecb4258783c566696a6`. Um commit após o último HEAD remoto conhecido; nenhuma consulta ao remoto nesta análise.

Índice inicialmente vazio; 244 arquivos não rastreados preexistentes. Alterações anteriores em `docs/cms-local-database-validation.md` e no roadmap não integram esta análise. Inventário com hashes de conteúdo e cópia integral do roadmap anterior registrados antes da edição em snapshot temporário `/tmp/cms-auth-feasibility-before.json`; evidência local desta intervenção, sem garantia de retenção permanente. Hunks R2, exclusões, migrations históricas e fontes devem permanecer byte a byte. Proteção versionada `git.deploymentEnabled["staging/current-account"] = false` preservada; nenhuma afirmação sobre configuração externa atual da Vercel.

## Versões e natureza das fontes

| Componente | Evidência local | Limite |
|---|---|---|
| supabase-js / auth-js | package.json/package-lock.json: 2.117.2 / 2.117.2 | SDK fixado não determina versão nem configuração do servidor |
| pg | 8.23.0 | Não executado |
| Supabase CLI | dependência 2.120.0 | CLI não iniciada |
| Node | engines 24.x | Requisito do projeto, sem execução de SDK |
| Auth local histórico | documento de validação registra gotrue v2.197.0 e digest | Bootstrap anterior; não prova HTTP Auth qualificado nem runtime atual |
| PostgreSQL histórico | documento registra 17.11 | Não revalidado nesta intervenção |
| Auth dos projetos do proprietário | versão, políticas e configuração desconhecidas | Nenhum projeto consultado |

Documentação pública oficial consultada em 10/12/2026; páginas evolutivas, não especificação congelada de v2.197.0. Distinguem-se: D = documentação oficial; S = código SDK local correspondente ao lockfile; I = proposta/inferência arquitetural. Nenhum comportamento de servidor foi observado em execução.

### Referências públicas

- D1 [Sessions](https://supabase.com/docs/guides/auth/sessions): sessão, refresh, session_id e relação com auth.sessions. O identificador correlaciona sessão; não autoriza ciclo CMS.
- D2 [JWT claims](https://supabase.com/docs/guides/auth/jwt-fields): sub, iat, exp, session_id e AMR. Claims temporais não identificam uma tentativa administrativa.
- D3 [generateLink](https://supabase.com/docs/reference/javascript/auth-admin-generatelink): geração de link/OTP para distribuição própria; não equivale a envio.
- D4 [inviteUserByEmail](https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail): convite administrativo pelo provedor.
- D5 [verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp): verificação de OTP/token hash para autenticação; não certifica senha inicial nem admissão CMS.
- D6 [signInWithPassword](https://supabase.com/docs/reference/javascript/auth-signinwithpassword): autenticação de usuário existente por senha. Erro pode não distinguir usuário ausente, senha incorreta e login social.
- D7 [updateUser](https://supabase.com/docs/reference/javascript/auth-updateuser): alteração de senha do usuário autenticado, distinta de confirmação de email.
- D8 [signout](https://supabase.com/docs/guides/auth/signout): escopos e revogação de refresh; access tokens permanecem válidos até exp.
- D9 [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security): grants e policies são fronteiras diferentes; user_metadata é alterável pelo usuário, app_metadata requer autoridade administrativa; service_role pode contornar RLS.
- D10 [Password verification hook](https://supabase.com/docs/guides/auth/auth-hooks/password-verification-hook): entrada user_id/valid não contém a tupla completa de admissão; aprovação de verificação não é recibo de COMMIT da sessão CMS.
- D11 [createUser](https://supabase.com/docs/reference/javascript/auth-admin-createuser): API administrativa; sua criação não equivale a envio de convite.
- S1 `node_modules/@supabase/auth-js/src/GoTrueAdminApi.ts`, 2.117.2, métodos inviteUserByEmail, generateLink, createUser e updateUserById. Referência pública de localização: [fonte oficial](https://github.com/supabase/supabase-js/blob/master/packages/core/auth-js/src/GoTrueAdminApi.ts); master é móvel, não foi usado como prova da versão instalada.
- S2 `node_modules/@supabase/auth-js/src/GoTrueClient.ts`, 2.117.2, signInWithPassword envia POST `/token?grant_type=password`; resposta sem user/session é recusada. [Localização oficial](https://github.com/supabase/supabase-js/blob/master/packages/core/auth-js/src/GoTrueClient.ts), mesma ressalva de branch móvel.

S1 mostra que options.data de convite é user_metadata; não é marca protegida de proveniência. generateLink transforma resposta em user/properties e comenta criação de usuário para signup/invite/magiclink. Não há parâmetro contratual de idempotência CMS nesses métodos. Isso não demonstra o comportamento de todos os intermediários ou do servidor. Não se assume idempotência, unicidade idêntica à normalização CMS, invalidação de links antigos ou sucesso de criação para email já existente.

### Referências locais dirigidas

- `server/cms/currentAccount.ts`, `supabaseAccountAuthority.ts`: mesmo bearer, claims e getUser, estado/role/membership em snapshot; não prova password grant próprio ou frescor após reativação.
- `server/als/liveness.ts`, `admissionContracts.ts`, `revocation.ts`, `revocationContracts.ts`: contexto por requisição, liveness, geração, tombstones e consumo/admissão exatos. OwnPasswordGrantProof é opaco e não tem emissor neste contrato. Reutilizar esses invariantes, sem declarar ALS integrado ou retomar sua campanha suspensa.
- `adminUserRegistration.ts`, `postgresAdminUserRegistration.ts` e migration `20261208010000_admin_user_registration.sql`: intenção imutável, email_key globalmente UNIQUE e reserva legada.
- `adminInvitationOrchestration.ts`, `postgresAdminInvitationPersistence.ts` e migration `20261208020000_admin_invitation_orchestration.sql`: reserva antes de efeito, versão de tentativa e evidência sintética.
- `accountActivation.ts`, `postgresAccountActivation.ts` e migration `20261209000000_account_activation_and_admission.sql`: vínculo por UUID/evidência, conta pending e ativação condicionada; não há gateway Auth qualificado.
- Migrations `20261209010000_user_profile_persistence.sql` e `20261209040000_admin_user_lifecycle.sql`, respectivos adapters e documentos contained: perfil canônico, conta por user_id Auth, terminais, guardas e recibos.
- `docs/admin-user-lifecycle-contained.md`, documentos de cadastro/convite/ativação/edição e roadmap: findings, limites de transporte, qualificações preparadas e evidências históricas. Nenhum endpoint ou binding é criado aqui.

## Matriz consolidada

Compatibilidade V: operação disponível no SDK 2.117.2 inspecionado; comportamento completo do servidor/configuração ainda precisa ser qualificado. P: proposta CMS não é capacidade nativa nem contrato já implementado. Cada linha registra a garantia específica; classificações diferentes podem coexistir no mesmo eixo.

| Eixo / garantia e RN | Contrato CMS atual | Oficial / fonte / versão | Limite e implementação adicional | Evidência futura mínima | Viabilidade |
|---|---|---|---|---|---|
| A: criar identidade e obter UUID (RN-01/02) | Gateway sintético | createUser/generateLink/invite; D3/4/11,S1; V | Resposta identifica sujeito, não prova sozinha que foi criado nesta operação | criação, preexistência e resposta perdida na versão selecionada | NATIVE_SUPPORTED |
| A: vincular intenção/tentativa e distinguir proveniência | Evidência opaca e vínculo explícito | user.id; app_metadata administrativo, D9,S1; V/P | Ledger CMS imutável + resposta exata; user_metadata/email não bastam; resultado ambíguo bloqueia | concorrência de criação, metadata adulterada, reconciliação sem retry cego | CMS_COMPOSITION_REQUIRED |
| A: idempotência externa e reconciliação automática inequívoca | uncertain/partial preservados | S1 não estabelece chave de operação | Não afirmar exactly-once nem atribuir identidade encontrada por email | falha antes/depois de resposta e critério de resolução manual | NOT_ESTABLISHED |
| B: gerar/verificar convite (RN-03/04/05) | Tentativas versionadas, reserva durável | D3/4/5,S1; V | gerar, enviar e verificar são operações diferentes; tipos de OTP e expiração dependem de versão/configuração | convite/OTP correto, expirado, replay e erro conhecido | NATIVE_SUPPORTED |
| B: tentativa vigente, reenvio e admissão | Controle local separado do Auth | Token hash + desafio CMS, D3/5; P | Desafio opaco de uso único por tentativa; substituir tentativa invalida admissão local | convite antigo consumido depois de reenvio/cancelamento | CMS_COMPOSITION_REQUIRED |
| B: entrega de email, idempotência e invalidação automática de todos os links | Não demonstradas | D3/4 não certificam essas garantias | Aceite de API não é entrega; tratar timeout como indeterminado | evidência específica de transporte/Auth, se necessária | NOT_ESTABLISHED |
| C: convite consumido + senha inicial + elegibilidade (RN-06) | passwordStep e evidência sintéticos | D5/7/6,S2; V/P | Orquestrar verificação, alteração de senha e grant próprio; nenhum evento isolado prova tudo | recovery versus invite, senha não definida, grant falho, callback adulterado | CMS_COMPOSITION_REQUIRED |
| C: autorização assíncrona | UUID de ator não é autoridade atual | Auth não autoriza ações CMS; P | Comando durável com escopo/versão/prazo e revalidação do administrador na finalização; se revogado, bloquear até nova autorização | ator revogado entre reserva, efeito e COMMIT | CMS_COMPOSITION_REQUIRED |
| D: revogar refresh (RN-07/08/15) | Tombstones/terminais locais | signOut, D8; V | Escopo importa; efeitos externos não têm atomicidade com CMS | sessão e refresh em cada escopo e falha de revogação | NATIVE_SUPPORTED |
| D: invalidação instantânea de todo JWT já emitido por signOut | Não prometida | D8 diz válido até exp | Não é garantia desse mecanismo; não adotá-la como fronteira de acesso | prova negativa de acesso no CMS apesar do JWT válido | NOT_SUPPORTED |
| D: eventos antigos não restauram acesso | Guardas terminais/CAS presentes em fonte | RLS + gate persistente, D9; P | Estado atual, ciclo, tentativa e época em toda admissão; Auth não pode reativar CMS sozinho | cancel/activate, disable/refresh, recovery de conta desativada | CMS_COMPOSITION_REQUIRED |
| E: ciclos históricos com email reutilizável (RN-13) | UNIQUE global na intenção; conta PK Auth; links/perfil/membership acoplados | Auth não é modelo de ciclo CMS; P | Novo identificador de ciclo e posse vigente de email, FKs e memberships por ciclo | duas novas reservas, terminal versus fonte vigente sobreposta, migração sem herança | ARCHITECTURAL_CHANGE_REQUIRED |
| E: criar outro Auth com mesmo email ou reutilizar automaticamente o existente | Sem prova segura | D3/11,S1 não estabelecem duplicação segura | Nova identidade não pode ser pressuposta; mesmo UUID exige reconciliação explícita e nova prova | fluxo de identidade preexistente, conflito e concorrência | NOT_ESTABLISHED |
| F: distinguir sessão/refresh/grant (RN-14) | CurrentAccount sem prova própria; ALS exige prova ainda não emitida | session_id/AMR/iat, D1/2/6,S2; V/P | SID correlaciona, AMR descreve método, iat data token; registrar grant observado após captura da época | grant versus refresh, recovery/OTP, troca de sujeito/sessão | CMS_COMPOSITION_REQUIRED |
| F: reativar sem restaurar sessões antigas | Somente recibo admission-blocked | Gate de época/consumo/admissão; P | Aprovação de reativação pendente, função preservada e COMMIT após grant novo; todos os canais devem exigir gate | disable/reactivate/grant concorrentes, resposta perdida e replay | ARCHITECTURAL_CHANGE_REQUIRED |
| F: hook/evento isolado comprova sessão admitida | Não implementado | D10 user_id/valid; D2 AMR | Hook não fornece sozinho correlação completa nem COMMIT CMS; eventos do cliente não são autoridade | eventual hook só após contrato de correlação qualificado | NOT_ESTABLISHED |

## Impedimentos concretos e limites

RN-13 não se resolve liberando apenas um índice. A intenção retém email_key global UNIQUE; accounts usa UUID Auth como identidade de conta; perfil, vínculo, membership e guardas correlacionam esses identificadores. Retirar unicidade sem novo ciclo permitiria ambiguidade e herança de autoridade. A reserva legada também precisa participar da mesma exclusão. L01 pode ocultar fonte vigente quando uma intenção terminal é encontrada antes: o resolvedor deve reunir todas as fontes e bloquear conflitos, sem precedência que apague evidência. Não alterar email histórico nem excluir identidade Auth para liberar cadastro.

RN-14 não se resolve ativando status e chamando signOut. CurrentAccount exige estado/membership, mas não atesta grant novo. Novo access token pode vir de refresh. Um SID ou linha auth.sessions não prova sozinho a origem requerida; AMR pode descrever autenticação anterior. O contrato ALS já exige prova de grant próprio, cuja emissão não está implementada. O recibo atual admission-blocked permanece correto até implantação e qualificação da barreira em todos os canais.

Não foram estabelecidos: semântica exata de reenvio/expiração da versão usada; invalidação de links anteriores; equivalência de normalização CMS/Auth; provenance recuperável após resposta de criação perdida; eventos Auth transacionais com CMS; validade operacional de liveness; comportamento dinâmico de RLS/ACL e locks. Nenhum desses limites autoriza fallback permissivo.

## Arquitetura principal proposta

### Responsabilidades e persistência

Supabase Auth conserva credenciais, verificação de senha, identidades, tokens e sessões. CMS não armazena senha nem cria autenticador paralelo. O backend coordena APIs oficiais e registra proveniência, resultados conhecidos e indeterminação. PostgreSQL decide atomicamente autoridade vigente, posse de email, ciclo, tentativa, versão, terminalidade e admissão.

Introduzir identidade imutável de ciclo CMS independente de auth_subject_id. Uma identidade Auth pode ter vínculos históricos com ciclos distintos, mas no máximo um ciclo vigente admitível por contexto de conta. Novo ciclo não recebe grants, memberships, sessões, fotos ou recibos antigos por associação ao mesmo UUID. Desenhar FKs por ciclo e manter referências históricas a operações/atores estáveis. accounts/user_id deixa de ser a única chave de toda autoridade de negócio; preservar um mapeamento explícito de sujeito para ciclo vigente.

Criar registro de posse vigente de email normalizado, com unicidade transacional e estado de reserva/reconciliação. Históricos mantêm email original. Intenções, conta corrente e reserva legada devem usar o mesmo protocolo ou o legado deve ser retirado de escrita antes de binding. A normalização existente permanece contrato inicial; diferenças do Auth geram conflito bloqueado, não equivalência inventada. Terminação libera posse para novo ciclo somente após reconciliação definida, sem remover terminal anterior.

Adicionar época monotônica de admissão e consumos imutáveis vinculados a ciclo, sujeito, SID, época e operação. Aproveitar geração/tombstones/ordem de locks existentes em ALS; não criar uma segunda autoridade concorrente. Definir formalmente relação entre geração de membership e época do ciclo e uma ordem única de locks compatível com os módulos atuais. Mudança de função/desativação/terminalidade invalida admissões anteriores conforme regra, sem reciclar consumo.

### Cadastro, convite e identidade

1. Administrador atual autoriza intenção e dados separados de nome/sobrenome; reservar email e operação sob locks/constraints. Persistir escopo de autorização e versão antes do efeito externo.
2. Para sujeito novo, usar geração oficial de convite com resposta contendo UUID e propriedades; guardar proveniência da resposta, operação, ciclo e tentativa. Para identidade preexistente, exigir reconciliação administrativa explícita, vínculo de servidor verificável e prova nova do destinatário. Encontrar email igual não vincula. Se o provedor não permitir o fluxo preexistente selecionado, bloquear esse caso até resolução aprovada, sem exclusão automática.
3. Usar generateLink com entrega controlada pelo CMS para transportar um desafio CMS aleatório, de uso único e com hash persistido, vinculado ao token hash/tipo, sujeito, ciclo e tentativa. Tokens e links são secretos: armazenamento estritamente necessário protegido, logs redigidos, prazo e descarte definidos. Não confiar em redirect/query como autoridade. O provedor de email será dependência futura; nenhuma instalação ou seleção operacional aqui.
4. Antes de distribuir, confirmar tentativa vigente e autorização; manter reserva exclusiva de despacho. Resposta perdida após efeito vira uncertain e exige reconciliação. Um marcador em app_metadata pode corroborar o ledger, mas não substitui transação, prova de criação ou CAS; não gravar marcadores de autoridade em user_metadata. Não assumir que generateLink é somente leitura nem que repetir chamada é seguro.
5. Reenvio cria tentativa nova; a antiga perde elegibilidade CMS. Email aceito, enviado, entregue, link consumido e conta admitida são estados distintos. A entrega requer evidência própria do transporte; não será inferida da API Auth.

### Ativação e autoridade assíncrona

Callback deve passar pelo backend com desafio CMS correspondente. Validar tentativa atual/expiração/terminalidade e verificar o token pelo método oficial com tipo esperado, confrontando sujeito retornado com vínculo persistido. Um token válido de recovery ou magiclink não equivale ao primeiro convite. Criar capacidade curta e de uso único para a etapa de senha desse ciclo/tentativa; nenhum browser pode apresentar passwordStep=true como prova.

Backend executa a alteração oficial de senha no contexto exato verificado e observa sucesso. Depois inicia signInWithPassword em cliente isolado por requisição, sem reutilizar sessão ou refresh automático. Só essa operação observada pode emitir a prova opaca de grant próprio. Senha transita apenas pela memória da requisição TLS; nunca persistir, logar ou enfileirar. Políticas de senha, MFA, captcha, limitação de tentativas e eventual reautenticação/nonce devem ser qualificadas no Auth selecionado; um desafio adicional requerido impede conclusão até satisfação, sem downgrade.

Capturar época antes do grant; verificar resposta, JWT assinado/issuer/audience/exp, getUser do mesmo bearer, sujeito e SID, além de liveness qualificada. Em transação final revalidar época, tentativa, autorização vigente, dados, role e ausência de terminal; gravar consumo/admissão e ativar pending/membership uma única vez. Falha externa após senha alterada não é rollback distribuído: registrar partial/uncertain e reconciliar; não redefinir senha nem reenviar automaticamente.

O administrador histórico não autentica o callback. Recomenda-se comando durável com escopo, versão, prazo e revogação, executado pelo coordenador privado, com revalidação da autorização do emissor ao finalizar. Revogação exige nova autorização administrativa. Aprovação automática de RN-06 significa conclusão sem nova decisão discricionária quando os predicados já autorizados se mantêm; não dispensa essa validação. O desenho exato da capacidade precisa de aprovação, sem transformar ator UUID em bearer administrativo.

### Cancelamento, exclusão, reutilização e reativação

Cancelamento/exclusão confirmam terminal, invalidam época/tentativas/capacidades e removem elegibilidade em transação, preservando dados e recibos. Revogação Auth é efeito adicional reconciliável: sua falha nunca remove o bloqueio CMS. Evento atrasado não cria membership, reabre intenção ou elimina terminal. Recovery pode alterar credencial no Auth e ainda assim não restaurar acesso CMS.

RN-13 cria novo ciclo após terminação e resolução da posse vigente. Reutilizar sujeito Auth é permitido apenas por decisão explícita de reconciliação e nova prova controlada, sem herança de sessão, privilégio ou evidência. O caso de sujeito preexistente pode precisar de fluxo oficial de recuperação/reauth para provar controle, distinto da prova de primeiro convite; ambos devem terminar no mesmo gate de admissão. Não declarar esse caminho qualificado até validar a semântica do provedor. Se a vinculação não for demonstrável, o email continua bloqueado e é reportado; isso é limitação a resolver, não dispensa de RN-13.

RN-14 registra autorização de reativação e época nova em estado pendente de reautenticação; mantém função cadastrada e acesso negado. Um grant próprio iniciado após essa autorização deve produzir sessão/prova para a época capturada. COMMIT final revalida aprovação e estado, ativa conta/membership e admite somente a nova tupla. Grant iniciado antes da aprovação, refresh, recovery ou convite antigo não satisfazem esse caminho. Desativação concorrente muda época e faz o COMMIT recusar. Não ativar antecipadamente uma conta que canais status-only poderiam admitir.

### Admissão e revalidação por requisição

Evoluir CurrentAccount para exigir também ciclo vigente, sessão exata, época atual, consumo/admissão e liveness; preservar seu snapshot coerente de estado/função/membership. Contexto validado não é capacidade transferível entre requisições. Admissão não pode ser reconstruída a partir de email, metadata ou consumo isolado.

Toda rota, RPC e acesso direto permitido a REST/Storage precisa da mesma barreira, via backend privado ou policy qualificada. auth.uid() isolado não basta quando o mesmo sujeito atravessa ciclos. Antes de qualquer binding, fechar canais que só verificam JWT/active, incluindo writers legados e funções privilegiadas. service_role não é um bypass genérico para operações do usuário. Revogação e mudança de ciclo devem ser observadas na requisição seguinte conforme contrato; não prometer desfazer efeitos já confirmados de uma operação concorrente. Revalidar antes de efeitos sensíveis e no COMMIT com locks/época.

## Alternativas materiais

1. Convite enviado diretamente por inviteUserByEmail e template oficial customizado com desafio CMS: reduz transporte próprio, mas exige provar a correlação exata do desafio/tentativa/token e reconciliação do envio. Não confiar em options.data. Pode substituir apenas a distribuição se essas garantias forem demonstradas; mantém ciclo/época/gate. Não é a recomendação inicial porque a geração separada facilita capturar e vincular o token antes do envio.
2. Login direto no cliente com hooks/AMR e concessão posterior: evita trânsito de senha pelo CMS, mas exige uma atestação não falsificável de grant novo vinculada à operação, época e sessão. O hook examinado não fornece essa tupla; sessão/AMR isolados não bastam. `NOT_ESTABLISHED` para o conjunto exigido, sem fallback. Reconsiderar somente se o proprietário rejeitar o grant observado no backend e autorizar qualificação desse contrato.

Criar uma segunda identidade Auth com email idêntico ou excluir automaticamente a anterior não constitui alternativa viável demonstrada. Não recomendado.

## Decisões a aprovar antes da implementação

- Separação estrutural de ciclo CMS e sujeito Auth, posse vigente de email, migração das FKs e estratégia de compatibilidade dos consumidores; nenhuma migration histórica será reescrita.
- Reutilização explícita de sujeito preexistente após reconciliação/prova, sem associação por email; critérios para bloquear/resolver conflitos e resultados indeterminados.
- generateLink com envelope/desafio CMS e distribuição própria, tratamento de segredos, retenção de evidências e reconciliação humana; transporte real continua sem autorização.
- Backend como observador do password grant, trânsito efêmero da senha, cliente por requisição e exigências de MFA/segurança do provedor; sem armazenamento de credenciais.
- Comando assíncrono durável com revalidação do administrador e reativação pendente até grant próprio, bem como integração de época com geração ALS e fronteira comum de todos os canais.

São decisões arquiteturais novas para executar as regras já aprovadas; não reabrem RN-01 a RN-15. Não se exige decidir entre várias arquiteturas para recomendar a principal; exige-se autorização para implementá-la.

## Plano mínimo ordenado, sem execução

| Incremento | Dependência / módulos prováveis | Persistência e regressões dirigidas | Conclusão e qualificação obrigatória |
|---|---|---|---|
| 1. Ciclo e posse vigente de email | Aprovação arquitetural; registration, profile, lifecycle, activation, memberships/readers e writers legados | Migration aditiva, mapeamento histórico por ciclo, unicidade vigente e FKs; L01 reunir fontes sobrepostas; coordenar/retirar reserva legada; preservar nomes separados e foto opcional | Históricos intactos, nenhum privilégio herdado; SQL e concorrência duas reservas/terminal versus cadastro; revisão de migração e rollback sem perda |
| 2. Proveniência e máquina de tentativas | 1; invitation persistence/gateway, activation e recibos | Ledger de sujeito/operação/desafio, capacidades, outbox/despacho exclusivo sem retry cego; adapter reconhece recusa terminal no estágio correto | Criação concorrente, resposta perdida, reenvio/expiração/replay; L02 tratar 22024 antes de binding sem apagar efeito Auth/Storage prévio ou transformar uncertain em failed |
| 3. Grant observado, ativação e admissão comum | 1–2; currentAccount, account authority, ALS contracts/liveness, activation, lifecycle, transporte privado | Emissor confiável de prova própria, época/generation e consumo imutável; aprovação de reativação pendente; nenhuma ativação por callback genérico | Provar nova autenticação versus refresh/OTP/recovery; captura antes do grant e CAS depois; revogação/role/disable concorrentes; COMMIT perdido reconciliável; RN-06/14 ainda bloqueadas sem execução |
| 4. Fechamento de canais e qualificação modular | 1–3; policies, grants, RPCs, serviços privados e Storage | Gate de ciclo/época/sessão em cada canal; locks e privilégios mínimos; foto sem herança | Owner/RLS/ACL, JWT antigo em REST/backend/Storage, triggers reais; L03 preparar e executar reserve/finish foto versus terminal e vínculo/ativação versus cancelamento; nenhuma alegação de cobertura só pela spec cancel/edit |

Cada incremento precisa de autorização própria, implementação e revisão antes da qualificação local correspondente. Não preparar ambiente nesta análise. Consolidar os cenários pendentes em módulos de risco, evitando campanha ambiental aberta; a matriz integrada de 21 cenários permanece NOT_EXECUTED e só poderá ser retomada com autorização posterior.

Qualificações essenciais adicionais: fixar versão Auth e configurações relevantes no ambiente sintético autorizado; verificar regras de email e identidade preexistente; expiração/consumo de links; senha inicial e restrições de MFA/nonce; sessão nova/SID e refresh; liveness/revogação; falhas entre Auth e PostgreSQL; disputa por tentativa/ciclo/época e COMMIT indeterminado; proibir callbacks antigos e sessões de ciclo anterior; provar que nenhum writer ou transporte contorna o gate. Dados exclusivamente sintéticos. Não há atomicidade distribuída demonstrada nem garantia de invalidação retroativa de link.

## Fechamento e estado preservado

Somente este documento e uma seção anexada ao roadmap são autorizados. Nenhum teste, SQL, typecheck, lint, SDK, serviço, instalação, remoto Git, projeto Supabase ou Vercel foi executado/acessado. Consultas externas limitaram-se às fontes públicas oficiais indicadas.

`ADMIN_USER_LIFECYCLE_COMMIT = SUCCESS`; findings históricos preservados, inclusive L01/L02/L03 e os das frentes precedentes. `ACCESS_LOCAL_QUALIFICATION = BLOCKED`; 21 integrados e qualificações SQL/concorrentes permanecem NOT_EXECUTED. Preparação ambiental integrada e L-02F suspensas; F07 não iniciado. Proteções de deployment e ausência de binding operacional preservadas.

Próxima intervenção única recomendada: aprovação expressa desta arquitetura e autorização delimitada do incremento 1 (ciclo CMS e posse vigente de email), incluindo critérios de reconciliação de identidade. Não iniciar implementação antes da decisão.

Verificação final de integridade desta intervenção: hashes dos 244 arquivos não rastreados anteriores e de todos os demais arquivos inventariados preservados, exceto o acréscimo autorizado ao roadmap; seu conteúdo anterior permanece prefixo exato. Nenhum arquivo anterior ausente. Total final: 245 não rastreados, sendo somente este documento novo. HEAD/branch inalterados, índice vazio e vercel.json byte a byte igual ao HEAD com deployment da branch desabilitado. O documento local de validação e os hunks R2 anteriores permaneceram intactos.


## Aprovação do proprietário e Incremento 01 — 10/12/2026

DA-01 (separação Auth/ciclo), DA-02 (reconciliação controlada), DA-03 (desafio CMS) e DA-04 (autenticação observada/época) foram expressamente aprovadas pelo proprietário. Este registro supera somente a pendência de aprovação arquitetural acima; preserva integralmente a análise anterior e suas restrições. Aprovação das quatro decisões não autoriza execução simultânea dos quatro incrementos.

[Incremento 01 implementado de forma contida](registration-cycle-and-email-ownership-contained.md): ciclo canônico reutiliza profile_id, independente do sujeito Auth, sem nova entidade duplicada; posse vigente transversal e liberação terminal preparadas em migration incremental; L01 remediado em fonte. Mantidos Auth FK/PK e uniques de vínculos: reutilização do mesmo sujeito em outro ciclo continua recusada até reconciliação e evolução do mapeamento explícito, sem enfraquecimento neste incremento. DA-02/03/04 conservam compatibilidade estrutural apenas, sem reconciliação operacional, desafio, password grant ou admissão por época.

REGISTRATION_CYCLE_AND_EMAIL_OWNERSHIP=IMPLEMENTED_CONTAINED; 607 PASS na rodada afetada (46 novos), checks estáticos aprovados; SQL/backfill/quatro specs NOT_EXECUTED. RN-13=BLOCKED, RN-14=ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE=PARTIAL e demais contenções mantidos. Próxima intervenção única: revisão técnica dirigida do Incremento 01; não iniciar o seguinte.


## Esclarecimento de compatibilidade após revisão do Incremento 01 — 10/12/2026

DA-01 a DA-04 continuam expressamente aprovadas. A revisão estática mantém IMPLEMENTED_CONTAINED para identidade cadastral/posse vigente e classifica `INCREMENT_02_STRUCTURAL_READINESS = CONDITIONAL`. profile_id fornece a PK independente e estável; não elimina a PK accounts.user_id, os UNIQUE de account_user_id/auth_user_id, o CHECK de igualdade no link nem as guardas terminais. Assim, email histórico repetido entre ciclos é representável, mas o mesmo sujeito Auth não pode ser vinculado a outro ciclo apenas com nova evidência do provedor.

Antes dessa reutilização, os incrementos seguintes precisarão evoluir explicitamente a associação sujeito/conta/ciclo vigente e histórica e seus consumidores, preservando IDs, referências, memberships e barreira terminal. Não se prescreve aqui uma nova arquitetura nem se exige executar antecipadamente DA-02/03/04; a decisão aprovada permanece viável como evolução incremental, ainda incompleta nessa associação. É possível trabalhar em proveniência/tentativas contidas, sem afirmar que reconciliação Auth isolada já basta para RN-13. Futuro consumo de cycle_id/sessão/época continua sem emissor ou admissão operacional.

[Revisão A–J, dependências e inventário seletivo](registration-cycle-and-email-ownership-contained.md#revisão-técnica-dirigida--10122026). Nenhuma fonte/constraint alterada na revisão, nenhuma execução ou consulta remota. RN-13=BLOCKED, RN-14=ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE=PARTIAL e demais contenções preservados.


## Incremento 02 — evolução contida executada em fonte — 10/12/2026

[Mapeamento, proveniência, desafio e evidências do Incremento 02](auth-identity-provenance-and-invitation-attempts-contained.md). DA-01..04 permanecem aprovadas; executado somente I-02. A condição estrutural remanescente foi tratada em fonte por cycle_accounts/cycle_auth_links: perfil mantém cycle_id, linhas e FK/PK históricas permanecem; uma identidade Auth pode ter vínculos históricos com vários ciclos e somente um vigente. Nova conta é pending e não herda membership, perfil, foto, sessão ou evidência. Não se reabre a conta terminal nem se troca seu email.

AUTH_IDENTITY_PROVENANCE_AND_INVITATION_ATTEMPTS=IMPLEMENTED_CONTAINED. Reconciliação/desafio/evidências exclusivamente sintéticos; sem gateway Auth real, senha/grant observado, ativação final ou admissão por época. L02=REMEDIATED_IN_SOURCE, DB pendente. Os canais antigos incompatíveis permanecem bloqueados, com readers de autoridade por vínculo vigente e composição final ainda condicionada ao Incremento 03. Fábrica/prova synthetic-only não poderá ser promovida implicitamente para autoridade operacional.

697 resultados PASS na rodada afetada (90 novos), checks direcionados aprovados; dois SQL/seis specs NOT_EXECUTED. I01-Q01 continua pendente na frente de qualificação do Incremento 04; L03 e demais gates preservados. RN-13=BLOCKED, RN-14=ADMISSION_BLOCKED, ADMIN_USER_LIFECYCLE=PARTIAL; ACCESS_LOCAL_QUALIFICATION BLOCKED, 21 integrados NOT_EXECUTED, ambiente/L-02F suspensos. Nenhum projeto/serviço/remoto acessado. Próxima intervenção única: revisão técnica dirigida do Incremento 02, sem iniciar 03/04.


## Incremento 03 contido — 11/12/2026

DA-01..04 permanecem aprovadas. Implementado em fonte o contrato privado de grant observado, ativação/consumo/recibo e admissão por ciclo/SID/generation/época, incluindo desativação e reativação pendente. [Contratos, consumidores, testes e limitações](account-activation-admission-and-reactivation-contained.md). Evidência exclusivamente sintética; Auth/PostgreSQL NOT_EXECUTED, sem binding/grant operacional. Nenhum novo autenticador, login adicional obrigatório, associação por email ou atomicidade distribuída. Captura anterior ao callback; CAS e autorização persistente revalidados no finalizador.

RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, lifecycle PARTIAL e I-04 CONDITIONAL/não iniciado. Gate global de canais, provider e owners/RLS ainda dependem de qualificação autorizada. Próxima intervenção única: revisão dirigida I-03; não executar I-04 ou ambiente.


## Incremento 04 — fechamento contido dos canais — 11/12/2026

[Consolidação, matriz e qualificações](account-authorization-channel-closure-and-qualification-contained.md). DA-01..04/RN-01..15 preservadas, sem nova arquitetura Auth ou regra de negócio. ACCOUNT_AUTHORIZATION_CHANNEL_CLOSURE_AND_QUALIFICATION IMPLEMENTED_CONTAINED; ACCOUNT_ARCHITECTURE_SOURCE_CLOSURE COMPLETE no catálogo conhecido de fonte, sujeito à revisão. Forwarding legado não promove CurrentAccount em autorização para write posterior; REST/RPC/privados sem grants de runtime, policies restrictive e triggers de contenção Storage preparados. Canais incompatíveis bloqueados não são funcionalidades disponíveis. I-03/catálogo compatíveis sem reescrita e sem runtime novo.

L03 e I01-Q01 REMEDIATED_IN_PREPARED_QUALIFICATION, não qualificados dinamicamente. 422 PASS (38 novos/384 relacionados), zero FAIL/SKIP, checks finais exit 0, dois avisos históricos. Qualificações I-01/I-02/I-03 preservadas em seus escopos, I-03 dois SQL/seis specs NOT_EXECUTED; complementos I-04 também NOT_EXECUTED. PRESENTATION_COMPLEMENT_READINESS CONDITIONAL; OPERATIONAL_INTEGRATION_READINESS BLOCKED; owners/ACL/RLS, Auth/Storage e 21 integrados pendentes. RN-13 BLOCKED, RN-14 ADMISSION_BLOCKED, lifecycle PARTIAL, ACCESS_LOCAL_QUALIFICATION BLOCKED, TTL pendente. Baseline persistente I-04 com hashes/metadados; limitação histórica NOT_VERIFIABLE preservada. Sem integração, serviços, SQL, remoto, credencial, grant, commit/push, apresentação ou release. Próxima intervenção única: revisão técnica dirigida I-04 mediante autorização.
