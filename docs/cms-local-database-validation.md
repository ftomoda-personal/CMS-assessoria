# CMS — ambiente local reutilizável de validação PostgreSQL

Campanha inicial de 07/12/2026 e atualização de concorrência na mesma data, America/Sao_Paulo. Alternativa A: Supabase CLI local em runtime exclusivo do CMS. A campanha inicial não corrigiu testes; a campanha subsequente corrigiu somente a sintaxe dos 16 specs, sob nova autorização. Produto e migrations permaneceram intactos.

**PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED**

**SQL_BACKFILL = PASS** · **SQL_QUALIFICATION = PASS**

**CONCURRENCY_VALIDATION = PASS — 16/16 na campanha de correção**

**PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS** preservado em seu escopo histórico. Não há aprovação operacional ou de release.

## Campanha de correção sintática e concorrência — 07/12/2026

**Resultado atual: 16 PASS, 0 FAIL, 0 INCONCLUSIVE, 0 NOT_EXECUTED.** Cada spec foi executado uma única vez nesta campanha, em banco novo. A falha de parse e os 15 NOT_EXECUTED da campanha inicial permanecem históricos, sem reclassificação retroativa.

### Causa comprovada e correção mínima

Consultados os fontes oficiais do PostgreSQL **REL_17_11**: [scanner](https://raw.githubusercontent.com/postgres/postgres/REL_17_11/src/test/isolation/specscanner.l), [gramática](https://raw.githubusercontent.com/postgres/postgres/REL_17_11/src/test/isolation/specparse.y), [README](https://raw.githubusercontent.com/postgres/postgres/REL_17_11/src/test/isolation/README) e [exemplo simple-write-skew](https://raw.githubusercontent.com/postgres/postgres/REL_17_11/src/test/isolation/specs/simple-write-skew.spec). O scanner encerra o bloco SQL no primeiro `}`, sem interpretar aspas SQL; o README documenta essa restrição. Assim, o `}` dentro do literal JSON encerrava o bloco e a aspa seguinte era rejeitada. Não era erro SQL do servidor nem problema de instalação do runner.

Os 16 arquivos abaixo continham o mesmo literal em d_begin/w_begin. Somente sua representação foi alterada, duas vezes por arquivo:

```sql
-- Antes: literal contendo a chave que encerra prematuramente o bloco do spec.
set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111"}',true)
-- Depois: exatamente o mesmo texto, produzido sem chave de fechamento no fonte do spec.
set_config('request.jwt.claims',chr(123) || '"sub":"11111111-1111-4111-8111-111111111111"' || chr(125),true)
```

Nenhuma fixture, sessão, operação, transação, ordem, permutation, ponto de bloqueio, expectativa, assertion, invariante ou teardown foi removido/alterado semanticamente. Revisão antes da execução: 32 substituições em 16 arquivos; substituição inversa recupera cada original byte a byte; sessões e permutações idênticas; whitespace PASS inclusive para os specs não rastreados. Uma consulta PostgreSQL independente confirmou igualdade textual exata do payload antes/depois (`true`). Originais, corrigidos, patch e hashes foram preservados fora do repositório.

### Preparação e expectativas congeladas

Reutilizados perfil, configurações, quatro imagens/digests, volume e runner existentes. Nenhuma imagem nova, instalação ou atualização; configurações Colima/Supabase mantidas. Ambiente limpo da CLI, sem keyring e telemetria, socket dedicado, nenhum mount pessoal/iCloud/agente, somente túnel em 127.0.0.1:57322. Servidor, psql e runner reconfirmados em 17.11; hash do runner igual ao da campanha inicial.

Template `cms_partner_availability_test_syntax_platform` criado por dump/restore do schema Auth oficial vazio, com owners/ACL da mesma plataforma, conforme procedimento já qualificado. Cada `cms_partner_availability_test_c2_01` a `_c2_16` foi clone novo desse template e recebeu somente foundation → I-01 → disponibilidade; hashes dos três arquivos iguais aos registrados na campanha inicial. Backfill e qualificação SQL **não foram repetidos**; seus PASS permanecem aplicáveis porque implementação, migrations e esses testes permaneceram idênticos.

As expectativas foram registradas antes da execução em `pre-execution-expectations.json`, a partir das operações/fixtures originais. D-primeiro conserva a permutation `d_begin d_change w_begin w_change d_commit w_commit verify`; W-primeiro conserva `w_begin w_change d_begin d_change w_commit d_commit verify`. As duas sessões do spec e a sessão de controle do runner executaram efetivamente. Limites: `PG_TEST_TIMEOUT_DEFAULT=15` (cancelamento por etapa em 30 s; limite duro do runner em 60 s, conforme README) e limite externo de 75 s por invocação. Nenhum timeout ou retry.

### Resultados individuais revisados

Tabela: “espera → liberação” indica a etapa bloqueada e o commit que a liberou; D/C/U são ofertas desativadas/agendamentos cancelados/ofertas não afetadas no recibo da desativação. Duração medida somente da invocação do runner, sem preparação do banco. Erros listados são **recusas/conflitos previamente esperados**, não falhas da campanha.

| Spec corrigido | Espera → liberação | Recusa/conflito esperado observado | D/C/U | Segundos | Exit | Resultado |
|---|---|---|---|---:|---:|---|
| `activate-disable-first.spec` | `w_change` → `d_commit` | Offer changed while acquiring Partner locks | 0/1/2 | 0.069 | 0 | **PASS** |
| `activate-write-first.spec` | `d_change` → `w_commit` | Nenhum | 1/0/2 | 0.072 | 0 | **PASS** |
| `create-disable-first.spec` | `w_change` → `d_commit` | Available Partner required | 0/1/2 | 0.072 | 0 | **PASS** |
| `create-write-first.spec` | `d_change` → `w_commit` | Nenhum | 0/1/3 | 0.067 | 0 | **PASS** |
| `delete-associate-disable-first.spec` | `w_change` → `d_commit` | Unknown Partner | — | 0.070 | 0 | **PASS** |
| `delete-associate-write-first.spec` | `d_change` → `w_commit` | Partner has Offer association history | — | 0.070 | 0 | **PASS** |
| `enable-disable-first.spec` | `w_change` → `d_commit` | Available Partner required | 0/1/2 | 0.074 | 0 | **PASS** |
| `enable-write-first.spec` | `d_change` → `w_commit` | Nenhum | 1/1/1 | 0.070 | 0 | **PASS** |
| `publish-disable-first.spec` | `w_change` → `d_commit` | Available Partner required | 0/1/2 | 0.073 | 0 | **PASS** |
| `publish-write-first.spec` | `d_change` → `w_commit` | Nenhum | 1/1/1 | 0.072 | 0 | **PASS** |
| `reactivate-disable-first.spec` | `w_change` → `d_commit` | Nenhum | 0/1/2 | 0.126 | 0 | **PASS** |
| `reactivate-write-first.spec` | `d_change` → `w_commit` | Nenhum | 0/1/2 | 0.067 | 0 | **PASS** |
| `schedule-disable-first.spec` | `w_change` → `d_commit` | Available Partner required | 0/1/2 | 0.072 | 0 | **PASS** |
| `schedule-processing-disable-first.spec` | `w_change` → `d_commit` | Available Partner required | 0/1/2 | 0.075 | 0 | **PASS** |
| `schedule-processing-write-first.spec` | `d_change` → `w_commit` | Nenhum | 1/0/2 | 0.068 | 0 | **PASS** |
| `schedule-write-first.spec` | `d_change` → `w_commit` | Nenhum | 0/2/1 | 0.072 | 0 | **PASS** |

Em todos: parse com duas sessões; ordem de lançamento igual à permutation; um bloqueio e sua conclusão após o commit previsto; conjunto de erros exatamente esperado; recibos coerentes; `verify` executado sem exceção de invariante e teardown alcançado. A revisão inspecionou as saídas completas, não apenas exit 0.

Quando desativação/exclusão vence, a operação incompatível do escritor é recusada e sua transação não persiste a mudança. Quando a escrita vence, a desativação subsequente trata o estado confirmado; no caso associação→exclusão, a exclusão é recusada e a associação/histórico permanecem. Reativação depois da desativação não restaura ofertas/agendamentos; reativação de parceiro já ativo é no-op antes da desativação. Os estados finais e a contenção de EXECUTE foram registrados por banco. Não houve erro inesperado ou violação das invariantes dos specs.

### Evidências e encerramento da campanha de correção

Subdiretório novo, sem sobrescrever os resultados anteriores:
`/Users/fabianotomoda/.local/share/cms-local-database-validation/evidence/concurrency-2026-12-07`.

- `original-specs/`, `corrected-specs/`, `syntax-only.patch`, `syntax-review.json`, `official-references.txt`.
- `pre-execution-expectations.json`, `executions.json`, `output-review.json`; 16 logs de preparação e 16 logs completos individuais.
- `identity-and-payload-equality.txt`, 16 snapshots finais dos bancos, imagens antes/depois, mounts e listener de loopback.
- Inventário de bancos antes do descarte, descarte e encerramento; manifesto SHA-256 das evidências no fechamento.

Foram descartados somente os **17 bancos desta campanha** (16 cenários + template), após conferir nomes e owner postgres; consulta retornou zero bancos com o prefixo. Projeto Supabase encerrado com zero contêineres em execução; túnel fechado e Colima dedicado parado. Imagens/digests, configurações e volume oficial preservados; contexto global permaneceu default. Sem acesso a L-02F ou projetos remotos, grants novos, alterações de produto/migrations, commit ou push.

**PARTNERS_OFFERS_PERSISTENCE = IMPLEMENTED_AND_LOCAL_DB_VALIDATED**, limitado à implementação atual e aos casos SQL/concorrentes efetivamente cobertos. `PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS` preservado. Não é aprovação operacional, de Auth, de acesso via API ou de release; nova RPC permanece sem EXECUTE de anon/authenticated/service_role em todos os bancos verificados. As permutações exercitadas não são prova exaustiva de todas as interleavings/isolamentos possíveis.

Próxima ação mínima: revisão do proprietário sobre o lote e evidências antes de autorizar versionamento ou outra intervenção. Não há necessidade de reinstalar/provisionar o ambiente ou repetir campanhas de frontend.

## Localização, isolamento e recursos

| Item | Configuração efetivamente usada |
|---|---|
| Raiz do ambiente/evidências | `/Users/fabianotomoda/.local/share/cms-local-database-validation` |
| Diretório de trabalho Supabase | `<raiz>/project` |
| Configuração Supabase | `<raiz>/project/supabase/config.toml` |
| Estado exclusivo da CLI | `<raiz>/supabase-home`, por `SUPABASE_HOME` |
| Configuração exclusiva Docker | `<raiz>/docker-config`, por `DOCKER_CONFIG` |
| Home exclusivo Colima | `/Users/fabianotomoda/.local/share/cms-pgv`, por `COLIMA_HOME` |
| Perfil Colima / projeto Supabase | `cms-pg-validation` / `cms-pg-validation` |
| Socket exclusivo | `unix:///Users/fabianotomoda/.local/share/cms-pgv/cms-pg-validation/docker.sock` |
| Recursos | 3 vCPUs, 4 GiB de RAM, disco configurado de 20 GiB, runtime Docker, VM VZ; discos virtuais gerenciados pelo Colima |
| Serviço mantido durante a campanha | Apenas `supabase_db_cms-pg-validation` |
| Acesso TCP do host | Túnel OpenSSH explícito em **127.0.0.1:57322**, fechado ao final |
| Encaminhamento geral Colima | `portForwarder: none` |
| Compartilhamentos pessoais/iCloud | **Nenhum**; `--mount none`; inventário de mounts da VM sem virtiofs/9p; contêiner usou somente volume Docker |
| SSH pessoal | Sem agente encaminhado, sem carregar chaves públicas pessoais e sem atualizar `~/.ssh/config`; túnel usa somente a chave de gestão gerada para a VM nova |
| Contexto Docker global | `default` antes e depois; operações direcionadas explicitamente ao socket e configuração novos |

Os nomes e caminhos novos foram verificados como ausentes antes da criação. A primeira localização do Colima, mais longa, excedia UNIX_PATH_MAX de 104 caracteres antes de criar a VM; o home curto acima foi usado em seguida. A configuração/evidência da tentativa inicial foi preservada, sem reutilização de perfis ou discos anteriores.

A CLI foi executada com ambiente limpo (`env -i`), `SUPABASE_TELEMETRY_DISABLED=1`, `DO_NOT_TRACK=1` e `SUPABASE_NO_KEYRING=1`, sem valores de projeto/credenciais herdados. Nenhum `.env` do CMS foi copiado. Não houve link remoto.

## Versões, origem e identidade

- Colima **0.10.3**, Docker CLI **29.9.0**, já instalados; nenhuma atualização global.
- Supabase CLI **2.120.0**, binário local `node_modules/@supabase/cli-darwin-arm64/bin/supabase`; pacote existente, sem instalação. Avisos de atualização não foram seguidos.
- PostgreSQL/psql internos **17.11**, arm64. O cliente Homebrew **18.6** permaneceu disponível, mas a execução dos testes usou o cliente do próprio contêiner.
- `pg_isolation_regress --version`: PostgreSQL **17.11**. Runner incluído na imagem oficial, sem compilação/toolchain nova:
  `/nix/store/59c62rl0d0kak0mfbssw4lqrr9nwwrs8-postgresql-17.11/lib/pgxs/src/test/isolation/isolationtester`.
- SHA-256 do runner: `f3c607d2372927858528c34b108432f494afffae1809d523fe624e51d2f238fb`.
- VM criada pelo Colima instalado usando sua imagem-base padrão selecionada no cache convencional do Colima. O log registra o cache `b0992ab88f5a3c0c436bbb3065c01466f20dc1dd0eb0a60299d410176f21a1c3`; esse identificador não é apresentado como checksum independente do conteúdo. Nenhuma imagem privada, configuração ou disco da L-02F foi selecionado. A origem/digest upstream da base não foi independentemente qualificada nesta campanha.

Imagens oficiais obtidas pela CLI, todas arm64, preservadas para reutilização:

| Origem/tag | Digest SHA-256 |
|---|---|
| `public.ecr.aws/supabase/postgres:17.11.0.004` | `b15d862126dd2dac02da524696ccfde2dcce2ceaee0a58973b2727befe492706` |
| `public.ecr.aws/supabase/gotrue:v2.197.0` | `1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b` |
| `public.ecr.aws/supabase/realtime:v2.140.10` | `f704b3222e3c772610865e016153d606a3f94f0a55a7548a903b3f6d7f3f8270` |
| `public.ecr.aws/supabase/storage-api:v1.79.36` | `6a32896ae2d1ae2ea2d05ecaf6ed6c8a6b091739b469a8cf860ee89b2604d28f` |

`supabase db start` usou as imagens auxiliares no bootstrap oficial dos schemas, mas não manteve seus serviços em execução. Não se iniciou uma stack HTTP completa ou Docker Desktop. Nenhum pacote foi instalado globalmente.

## Configuração Supabase e inicialização convencional

Configuração gerada por `supabase init` no diretório separado e ajustada antes da primeira inicialização: projeto exclusivo, `db.major_version=17`, porta de banco 57322, `db.migrations.enabled=false`, `db.seed.enabled=false`. A família de portas padrão 5432x foi deslocada para 5732x; foram verificadas livres. Os serviços adicionais permanecem configuráveis para futuras frentes, mas esta campanha usou somente `supabase db start`.

O encaminhamento geral foi desabilitado antes de completar o bootstrap. A tentativa sem túnel falhou com `ECONNREFUSED 127.0.0.1:57322`, pois a CLI precisa conectar ao banco local; o contêiner dessa tentativa foi removido pela CLI. A configuração final usa somente o túnel de loopback abaixo, verificado por `lsof`. Falhas iniciais foram preservadas, sem debug extensivo, nova infraestrutura ou alteração dos testes.

Os comandos abaixo descrevem a configuração efetivamente usada. **Reutilização exige autorização compatível**, confirmação de identidade/caminhos/portas e revisão dos hashes; não são autorização permanente de execução.

```sh
export CMS_DB_ROOT=/Users/fabianotomoda/.local/share/cms-local-database-validation
export COLIMA_HOME=/Users/fabianotomoda/.local/share/cms-pgv
export DOCKER_CONFIG="$CMS_DB_ROOT/docker-config"
export DOCKER_HOST="unix://$COLIMA_HOME/cms-pg-validation/docker.sock"
export CMS_SUPABASE_CLI='<raiz-absoluta-do-CMS>/node_modules/@supabase/cli-darwin-arm64/bin/supabase'

colima --profile cms-pg-validation start --runtime docker \
  --activate=false --template=false --ssh-config=false --ssh-agent=false \
  --mount none --cpu 3 --memory 4 --disk 20 --vm-type vz --port-forwarder none
```

Manter o túnel em processo/terminal próprio, encerrável sem ControlPersist:

```sh
ssh -F "$COLIMA_HOME/_lima/colima-cms-pg-validation/ssh.config" \
  -o ControlMaster=no -o ControlPath=none -o ControlPersist=no \
  -o ForwardAgent=no -o ExitOnForwardFailure=yes -N \
  -L 127.0.0.1:57322:127.0.0.1:57322 lima-colima-cms-pg-validation
```

Em outro processo, iniciar somente o banco com estado/ambiente isolados:

```sh
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin \
  DOCKER_HOST="$DOCKER_HOST" DOCKER_CONFIG="$DOCKER_CONFIG" \
  SUPABASE_HOME="$CMS_DB_ROOT/supabase-home" SUPABASE_NO_KEYRING=1 \
  SUPABASE_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 \
  "$CMS_SUPABASE_CLI" db start --workdir "$CMS_DB_ROOT/project"
```

Não executar a CLI na raiz do CMS: o diretório de migrations do produto contém frentes não selecionadas e gates que não devem ser aplicados por descoberta. Não substituir essa sequência por `db push`, `db reset` genérico, comandos linked ou início de um perfil Colima default.

## Base oficial e bancos descartáveis

Confirmados no contêiner: PostgreSQL 17.11; `auth.users`, `auth.uid()`; papéis anon/authenticated/service_role; zero usuários Auth na base padrão. `supabase_admin` é o administrador local confiável; `postgres` tem CREATEDB e foi o owner/executor das migrations e testes. Não se concedeu EXECUTE da RPC a papéis de API.

Foi criado `cms_partner_availability_test_platform`, proprietário postgres, a partir de `template0`. Seu schema `auth` foi restaurado de **`pg_dump --schema-only --schema=auth` da base oficial recém-inicializada**, preservando os owners/ACL originais; papéis são os da mesma instância oficial. Nenhuma definição simplificada de auth.users/auth.uid ou papel foi fabricada. Não se copiou dado de usuário. Este é um template para o subconjunto SQL atual, não uma réplica de todos os schemas/serviços Supabase.

Procedimento convencional executado dentro do contêiner dedicado:

```sh
pg_dump -U supabase_admin -d postgres --schema-only --schema=auth \
  --file=/tmp/cms-validation/platform-auth.sql
createdb -U supabase_admin -O postgres -T template0 cms_partner_availability_test_platform
psql -X -U supabase_admin -d cms_partner_availability_test_platform \
  -v ON_ERROR_STOP=1 -f /tmp/cms-validation/platform-auth.sql
createdb -U supabase_admin -O postgres \
  -T cms_partner_availability_test_platform cms_partner_availability_test_backfill
```

Para executar comandos internos, usar `docker --host "$DOCKER_HOST" --config "$DOCKER_CONFIG" exec ... supabase_db_cms-pg-validation`, nunca um daemon implícito. Os arquivos selecionados foram copiados por tar/stdin para `/tmp/cms-validation`, sem bind mount do repositório ou iCloud. Os hashes originais foram registrados antes da execução.

## Seleção exata de migrations

| Ordem | Arquivo em `supabase/migrations` | SHA-256 |
|---|---|---|
| 1 | `20261006000000_initial_cms_foundation.sql` | `2ba9804e439e67c22b04d243cb3ebefa8ca8fac94d896203055a3abad2837f9d` |
| 2 | `20261030000000_account_foundation.sql` | `80c1660e92e22144d98c6f7d24b9c3e1836da872f6954cbf780514d174c18283` |
| 3 | `20261207000000_partner_availability.sql` | `1f767bb264ae8f8be35c0bb9a8ad7dfc468f572a9e2bd86d124b019facc205a2` |

Dependências satisfeitas pelo schema Auth/papéis oficiais e pela sequência acima. Não houve necessidade de outra migration. Nenhum SQL do CMS foi aplicado à base padrão postgres; o bootstrap oficial da plataforma é distinto das migrations do CMS. Migrations de Storage, limiter, ALS/admissão/revogação e scripts de ativação L-02B não foram incluídos.

## Execução e resultados SQL

| Grupo | Banco próprio | Resultado observado |
|---|---|---|
| Backfill | `cms_partner_availability_test_backfill` | **PASS**, psql exit 0; DO final e mensagem de igualdade de snapshots concluídos |
| Qualificação | `cms_partner_availability_test_qualification` | **PASS**, psql exit 0; todas as assertions alcançadas e `ROLLBACK` final |

Backfill: aplicar somente 1→2 e executar `backfill.sql`; o próprio teste inclui o arquivo 3 por `\ir`. Não aplicar 3 antes desse teste. Qualificação: outro clone vazio, aplicar 1→2→3 e executar `qualification.sql`. Em todos os comandos: `psql -X -v ON_ERROR_STOP=1`, sem configurações pessoais.

```sh
psql -X -U postgres -d '<banco-sintetico>' -v ON_ERROR_STOP=1 \
  -f /tmp/cms-validation/supabase/migrations/20261006000000_initial_cms_foundation.sql
# Aplicar I-01 em seguida; aplicar disponibilidade aqui somente para qualificação/specs.
psql -X -U postgres -d '<banco-backfill>' -v ON_ERROR_STOP=1 \
  -f /tmp/cms-validation/supabase/tests/partner-availability/backfill.sql
psql -X -U postgres -d '<outro-banco-com-as-tres-migrations>' -v ON_ERROR_STOP=1 \
  -f /tmp/cms-validation/supabase/tests/partner-availability/qualification.sql
```

A cobertura executada é a já preparada: default/backfill sem alterações nas ofertas/histórico, cascata de estados, cancelamento, reativação sem restauração, snapshots e contagens, rollback integral inclusive falha injetada/supressão de escrita, integridade/associações, exclusão elegível/histórica e negações/contenções. Não se ampliaram assertions ou cobertura.

Verificação final da RPC no banco de qualificação: EXECUTE **false** para anon, authenticated e service_role. A base padrão permaneceu sem tabelas CMS e sem usuários Auth.

## Concorrência — resultado individual da campanha inicial (histórico)

O runner oficial foi encontrado e pôde ser invocado. Não houve problema de instalação do runner: a limitação observada é o **parse do spec preparado**.

Primeira execução: banco novo `cms_partner_availability_test_c01`, três migrations aplicadas; runner chamado uma única vez com conexão local user=postgres. Retorno **1** e mensagem **`syntax error at line 25: unexpected character "'"`**. Contagens após a falha: auth.users=0, partners=0, accounts=0; nem o setup do spec foi executado. Logo não houve demonstração de duas sessões concorrentes ou da conexão de controle em ação.

A linha 25 contém `set_config('request.jwt.claims', '<literal JSON>', true)` e é comum aos 16 specs. A interação desse literal com os delimitadores do formato do isolationtester é hipótese de causa a revisar; o erro observado é suficiente para classificar bloqueio de compatibilidade sintática do teste, **não defeito de concorrência do produto**. Os outros 15 foram interrompidos pela precondição comum, em vez de repetir o mesmo erro ou alterar o SQL.

| Spec | Resultado |
|---|---|
| `activate-disable-first.spec` | **FAILED_PARSE** — primeira execução preservada |
| `activate-write-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `create-disable-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `create-write-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `delete-associate-disable-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `delete-associate-write-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `enable-disable-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `enable-write-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `publish-disable-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `publish-write-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `reactivate-disable-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `reactivate-write-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `schedule-disable-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `schedule-processing-disable-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `schedule-processing-write-first.spec` | NOT_EXECUTED — precondição sintática comum |
| `schedule-write-first.spec` | NOT_EXECUTED — precondição sintática comum |

Após correção especificamente autorizada, cada spec exige clone novo/vazio, aplicação das três migrations e execução do runner sem alterar as duas sessões/permutation/invariantes. Revisar bloqueios/desbloqueios, erros esperados e resultado de verify na saída completa; exit 0 sozinho não significa aprovação. Não executar novamente backfill/qualificação já aprovados salvo mudança ou evidência que justifique.

## Evidências, descarte e encerramento

Evidências privadas em `<raiz>/evidence`:

- `selected-files.sha256.json`: os 21 inputs originais, três migrations e 18 arquivos de testes.
- `backfill-first.log`, `qualification-first.log`: primeiras execuções completas, sem correções.
- `concurrency-01-preparation.log`, `concurrency-01-activate-disable-first.log`, `first-spec-no-setup-effects.txt`.
- `campaign-results.json`: estado individual dos 16 cenários.
- `database-and-runner-identity.txt`, `official-images.txt`, `platform-preparation.log`, `platform-auth-schema.sql`.
- `vm-mounts.txt`, `container-mounts.json`, `new-rpc-containment.txt`, `databases-before-disposal.txt`, `database-disposal.log`.
- Logs das tentativas de preparação e de encerramento, para distinguir falhas ambientais das execuções SQL.

Senhas, tokens e chaves não são reproduzidos neste guia. Não houve uso de dados/credenciais reais. Arquivos de gestão da VM/CLI são locais, dedicados e mantidos fora do repositório; diretório raiz criado com modo 0700.

Foram conferidos nome e owner dos quatro bancos criados e descartados somente: backfill, qualification, c01 e platform. Consulta posterior retornou **zero** bancos com o prefixo de testes. Nenhum banco padrão ou de outro ambiente foi removido.

Ordem de encerramento usada:

1. Descartar bancos sintéticos identificados, usando `dropdb -U supabase_admin` dentro do contêiner.
2. Executar `supabase stop --workdir <raiz>/project` com o mesmo ambiente isolado da inicialização, preservando backup/volume local e imagens.
3. Confirmar zero contêineres em execução no daemon dedicado.
4. Encerrar o processo SSH do túnel.
5. Executar `COLIMA_HOME=<home-curto> DOCKER_CONFIG=<config-dedicada> colima --profile cms-pg-validation stop`.
6. Confirmar perfil parado, ausência de listener 57322 e contexto global ainda default.

Sem prune, limpeza global, exclusão de imagens ou alteração de outros volumes/perfis. L-02F não foi acessada, retomada ou reutilizada; a confirmação é de escopo das ações, não uma nova auditoria dos seus artefatos.

## Reutilização e próxima autorização mínima da campanha inicial (histórico)

Ambiente, imagens, configuração, volume da base oficial e evidências foram preservados; não deixar a VM ou túnel ligados entre campanhas. Revalidar identidade, portas, hashes e configuração antes de iniciar. A necessidade de serviços de Auth HTTP, e-mail ou outros schemas em uma frente futura exige seu próprio escopo; não se presume atendida pelo template Auth dos testes SQL atuais.

**Próxima ação mínima:** autorizar revisão/correção somente da compatibilidade sintática comum dos specs e reexecução dos 16 cenários no ambiente já preparado. Não há evidência nesta campanha que autorize corrigir produto, migration, grants ou assertions de negócio. Até a aprovação real da concorrência relevante, manter IMPLEMENTED_PENDING_DB_VALIDATION, sem release.

## Estado final do repositório — campanha inicial (histórico)

Branch `staging/current-account`, HEAD `a4a3a6acd33c25a8e7b9ece79a526a138c7d6515`, índice vazio. Conferência SHA-256 dos 557 arquivos iniciais: somente os dois documentos autorizados foram atualizados; produto, migrations, testes e demais arquivos permaneceram idênticos. Único arquivo novo no repositório: este guia. Inventário final: 558 arquivos, 262 não rastreados; os 18 rastreados já modificados antes da campanha permanecem com o mesmo conteúdo inicial. Sem remoções, commit ou push. Verificação de whitespace e referências locais dos três documentos: PASS.


## Estado final — campanha de correção sintática e concorrência

Comparação SHA-256 contra os 558 arquivos desta etapa: modificados somente 16 specs autorizados e os três documentos previstos; **539 outros arquivos idênticos**, sem arquivos novos ou removidos no repositório. Os 16 originais são recuperáveis byte a byte pela inversão das duas substituições e também estão preservados nas evidências. Whitespace dos specs não rastreados e documentos, referências locais e `git diff --check`: PASS.

Branch/HEAD preservados, índice vazio, mesmos 262 arquivos não rastreados e 18 rastreados já modificados anteriormente, cujo conteúdo não foi alterado nesta campanha. Sem commit/push. Configurações Colima/Supabase com os mesmos hashes iniciais; quatro imagens com os mesmos digests, sem downloads novos. Dezesseis cenários executados uma vez cada, total de 1,189 s de invocações do runner (preparação excluída); oito recusas/conflitos esperados, nenhum erro inesperado. Evidências seladas em 103 arquivos no manifesto da campanha. Não houve testes de frontend ou repetição de backfill/qualificação.


## Encerramento para versionamento seletivo

Guia revisado como parte do lote local de persistência. As configurações/runtime, dumps, logs e evidências brutas continuam fora do Git; os caminhos locais neste guia identificam recursos reutilizáveis e não contêm senhas/tokens. Um clone precisa preparar seu próprio diretório autorizado e executar `supabase init --workdir <diretorio-novo>` antes de ajustar projeto exclusivo, PostgreSQL 17, migrations/seed desabilitados e portas livres, conforme os valores descritos acima. Não copiar env, credenciais ou vínculos remotos. Os comandos de inicialização/encerramento são procedimentos de reutilização sob autorização compatível, não executados neste encerramento documental.

Os três SQL autorizados e os 18 arquivos SQL/specs são incluídos com seus caminhos relativos originais; backfill mantém a inclusão `\ir` da migration. A reprodução não depende do dump privado preservado: o schema Auth pode ser extraído de uma base oficial nova pelo procedimento já descrito. A campanha inicial com falha e a posterior 16/16 PASS permanecem separadas. Contenções da API, dois skips históricos e demais limites anteriores não foram removidos. A validação local não qualifica Auth operacional nem release; L-02F segue suspensa.
