# Proposta consolidada — DatePicker do Spectra

## Estado definitivo — sincronização e encerramento — 04/12/2026

**PARTNERS_OFFERS_PRESENTATION = CLOSED_PASS**, exclusivamente para apresentação/interação sintética. Aprovação humana consolidada informada pelo proprietário: **36/36**, incluindo os três critérios finais de acessibilidade Safari (3/3, sem observações). Não houve necessidade demonstrada de alterar adicionalmente os botões. A API implementada é a já aprovada: entrada manual padrão, `onChange(Date | null)` e ref/props de input; as alternativas da proposta original abaixo são históricas, não instruções para consumidores atuais.

A correção de foco complementar agora está versionada no commit Spectra **`74b9fbc99377905be09372b731a5fe6fa5e6e0f7`**, `fix(date-picker): preserve calendar focus at navigation limits`. Commit e fontes foram confirmados **somente no repositório local**, sem fetch ou serviço remoto. Push em origin/main e deployment Production do spectra-storybook concluídos são informações fornecidas pelo proprietário, sem nova verificação remota nesta rodada.

Pacote corrente: `vendor/ftomoda-spectra-design-system-0.1.1-datepicker-74b9fbc.tgz`, SHA-256 **`22c501ccab819b73cff1d13d54b621d7aff8d2b29f18911519ed3dad87a40584`**. Continua um artefato **seletivo**, não o HEAD completo da biblioteca: demais componentes/tokens vêm do baseline preservado. Foi reconstruído offline em `/private/tmp`, com os três fontes DatePicker obtidos diretamente do commit, sem aplicar patch não versionado e sem modificar o repositório Spectra.

Os **86 arquivos de distribuição** (runtime, sourcemap, CSS, declarações/mapas) e o package.json interno são idênticos byte a byte aos do artefato humano aprovado. Apenas `DATE_PICKER_PROVENANCE.json` mudou no payload; metadados de tar/gzip também diferem legitimamente. O pacote anterior e `spectra-datepicker-boundary-focus.patch` ficam preservados como histórico/auditoria, sem dependência funcional corrente desse patch. Testes confirmam instalação, manifest, lockfile e SHA-512 coerentes.

Regressão final pontual: entrada/máscara, datas impossíveis/incompletas/fora de limite, limites dinâmicos nos dois campos, foco min/max, chevrons reais, seleção/Escape e um salvamento passaram. Typechecks, lint e diff-check aprovados. Como os arquivos funcionais são idênticos, permanecem válidos os **36/36 humanos existentes**; não se inventou nova revisão humana.

Backend, contratos operacionais, desativação/cancelamento atômicos e auditáveis, scheduler real, dois skips históricos, leitor de tela e navegadores móveis reais permanecem pendentes; **L-02F formalmente suspensa**. Sem aprovação operacional, release ou conclusão do MVP. O relatório [partners-offers-integrated-validation.md](partners-offers-integrated-validation.md) contém hashes, verificações, histórico e preparação de versionamento.

## Histórico preservado das etapas anteriores

Os textos abaixo registram o estado de cada etapa, inclusive quando a entrada manual ou o versionamento do patch ainda estavam pendentes. Essas afirmações temporais não descrevem o pacote definitivo acima.

04/12/2026. Inspeção estática do pacote instalado Spectra 0.1.1 e observações na prévia integrada do CMS. **Registro histórico da proposta anterior**; seu status atual e o contrato efetivamente aprovado estão na atualização abaixo.

## Atualização de status — 04/12/2026

A proposta foi **implementada no Spectra**, com contrato final diferente da alternativa opt-in abaixo: edição padrão, `onChange(Date | null)`, props/ref de `HTMLInputElement`. Baseline confirmado localmente: `56000b3d0f0ae28059a934edc0d29b9c4715dcbd`, aprovado na origem em campanhas separadas e revisão humana real do Safari 14/14. A origem não foi consultada remotamente nesta integração; nenhum pacote foi publicado.

O CMS adotou a atualização seletivamente pelo mecanismo existente de `.tgz` local, preservando os demais componentes/tokens. Na prévia integrada foi reproduzido um caso adicional de D1 nos limites min/max: o chevron focado fica disabled e perde foco, fechando o popup. Mediante autorização adicional explícita, foi aplicado um patch pontual no Spectra, sem mudança de API, e incorporado ao artefato local. Esse patch **ainda não está versionado**; proveniência e diff acompanham o vendor. Não se afirma que todo o artefato corresponda sem diferenças ao commit baseline.

A aprovação na origem não equivale à aprovação no CMS. Resultados técnicos e revisão humana pendente estão em [partners-offers-integrated-validation.md](partners-offers-integrated-validation.md), seção final de integração. O modo opt-in, callback alternativo e demais decisões propostas nas seções históricas abaixo não são a API implementada e não devem orientar consumidores atuais.

## Registro histórico da proposta original (superado pelo contrato acima)

## Evidência e escopo

A entrada manual não é suportada pela API instalada. A falha humana de fechamento pelos chevrons permanece **não reproduzida**, inclusive por clique real na prévia integrada no Chrome conectado do proprietário. Não se afirma uma causa compartilhada para D1 sem reprodução. D2 admite correção local usando os limites já expostos pelo componente.

Fontes locais inspecionadas: `node_modules/@ftomoda/spectra-design-system/dist/types/components/DatePicker/DatePicker.d.ts`, implementação emitida em `dist/spectra-design-system.js`, regras de estado/foco em `dist/tokens.css`, integração `OfferForm` e contratos locais de publicação/expiração. Nenhuma consulta ao Storybook hospedado ou arquivo Figma foi necessária para esta proposta estática.

## API atual e limitações

| API/comportamento | Situação |
|---|---|
| `value: Date \| null`, `onChange(value: Date)` | Data civil local controlada; callback não aceita limpeza por null. |
| Herança de atributos de botão | Trigger é `<button type=button>`, com input hidden para `name`; não existe texto editável. |
| `locale`, `formatDate`, `messages` | Formatam apresentação/labels, sem parsing ou estado de digitação. |
| `minDate`, `maxDate` | Limites inclusivos; dias inelegíveis têm `aria-disabled` e seleção recusada. Min maior que max lança erro. |
| Abertura | Estado interno, sem props `open`/`onOpenChange`; native popover manual, mantido na árvore DOM (não portal React). |
| Foco/cliques externos | Wrapper trata blur e Escape; listener de pointerdown consulta containment; grade tem foco itinerante e navegação por setas/PageUp/PageDown. |

A integração CMS usa `YYYY-MM-DD` e adapta para `Date` local somente na fronteira do calendário. Estado efetivo e regras operacionais não pertencem ao DatePicker. Hoje a limpeza é um botão explícito no CMS. Não há API para texto incompleto/inválido, validação durante digitação ou um callback de limpeza controlada.

## Evolução compatível proposta

Manter o componente existente como único DatePicker, com **modo editável opt-in**. O modo de calendário atual continua padrão e conserva `value`, `onChange(Date)`, markup e comportamento para consumidores existentes. Não ampliar silenciosamente o callback atual para `Date | null`, pois isso quebra consumidores TypeScript que aceitam apenas `Date`.

Proposta de contrato a validar em revisão do Spectra:

- Modo legado: props atuais, sem migração obrigatória.
- Modo editável: união discriminada, por exemplo `mode="editable"`, preservando `value: Date | null` e exigindo um novo callback de valor anulável, por exemplo `onValueChange(Date | null)`. Um evento tem um único callback autoritativo; não disparar os dois contratos duplicadamente.
- Notificação de estado de entrada, quando necessária ao formulário: texto alterado, incompleto/inválido e motivo. Permite ao consumidor bloquear envio e reconhecer alterações não salvas sem confundir texto parcial com uma data confirmada.
- Abrir/fechar externamente pode ser uma API opcional futura; não deve ser exigido para a correção dos eventos internos nem introduzir duas fontes de estado.

O modo editável renderiza input rotulado e acionador de calendário no mesmo componente, usando tokens/estados existentes. Não criar um calendário paralelo no CMS. O formato brasileiro inicial é **DD/MM/AAAA**, com descrição acessível e placeholder traduzido. Formatação visual customizada não deve definir implicitamente um parser; outros locales exigem contrato de parsing explícito antes de ampliar suporte.

## Parsing, validação e sincronização

Separar texto em edição de valor civil confirmado. Durante digitação, permitir vazio/incompleto sem coerção ou perda de caracteres. Na confirmação por Enter/blur, validar formato completo, ano válido, mês, quantidade de dias e ano bissexto, depois limites inclusivos min/max. Não usar parsing permissivo de `new Date(texto)`, rollover de datas inexistentes ou conversão UTC para um dia civil.

Texto inválido/incompleto não chama callback com uma data inventada nem sobrescreve o último valor confirmado. Deve ficar visível, marcado com `aria-invalid`, mensagem associada e informação de validade para o formulário. Texto válido confirmado atualiza o calendário e chama o callback uma vez. Seleção explícita na grade atualiza input e valor; navegar por mês não altera valor. Limpar produz null pelo novo contrato e retorna foco ao input. Atualização externa de `value` precisa de política documentada para texto em edição, sem descartar silenciosamente uma edição ativa.

Mudanças de limites não reescrevem datas históricas existentes: atualizam elegibilidade e mensagens. Intervalo vazio deve ser representável com mensagem clara e seleção indisponível, sem exceção ou escolha coercitiva. O CMS já evita passar min/max invertidos na integração atual. O componente não calcula dia de negócio, publicação ou expiração: recebe limites do consumidor.

## D1 — investigação compartilhada, se necessária

Na implementação inspecionada, chevrons são botões `type=button`; mover mês não chama `onChange`. Native popover está dentro do wrapper. Os testes com mouse real, inclusive sobre SVG/path, mantiveram o calendário aberto. O foco observado passou do dia ao botão de navegação, sem submissão na sequência registrada.

Se a sequência humana voltar a reproduzir o fechamento, coletar navegador/versão, campo, valor, posição do scroll, foco antes/depois e eventos pointerdown → blur/focus → click. Distinguir fechamento por clique externo, blur, desabilitação durante refresh, desmontagem e fechamento do popover pelo navegador. Somente depois definir a correção compartilhada necessária. Possíveis áreas de revisão são caminho composto/containment e adiamento da decisão de blur durante interação interna; **não são causas confirmadas nem correções aprovadas**.

Não usar supressão global de eventos, monkeypatch de handlers ou foco programático indiscriminado como correção local. Abertura/fechamento, seleção e retorno de foco precisam permanecer coerentes para mouse, touch, teclado e tecnologias assistivas.

## Impactos

| Superfície | Trabalho proposto |
|---|---|
| React/TypeScript | União de props compatível; texto e valor separados; foco/ref e labels preservados; limpeza controlada; cleanup de listeners; comportamento definido para disabled, limites dinâmicos e atualizações externas. |
| Storybook | Manter stories legadas; adicionar edição pt-BR, válido/incompleto/inexistente/fora de limite, limpeza, input/calendário sincronizados, limites dinâmicos/vazios e controlled/uncontrolled conforme API final. Interactions devem usar pointer e teclas reais. |
| Figma | Evoluir o mesmo componente com estados editável, foco, erro, vazio, preenchido, disabled e calendário aberto; documentar formato, mensagens, limites e ícone/limpeza; preservar tokens, dimensões, contraste e foco. Confirmar impacto em Code Connect se houver mapeamento aplicável. |
| CMS e outros consumidores | Legados continuam compilando sem mudança; adoção editável exige migração explícita de callback e validade/dirty state. CMS mantém strings civis, timezone e regras de publicação aprovadas. |

## Regressões necessárias antes de aprovar a evolução

1. Compile-time e stories dos consumidores antigos inalterados; ausência de callback duplicado na nova API.
2. Datas bissextas, inexistentes, incompletas e fora de intervalo; limpeza e texto inválido sem coerção. Nenhuma escrita indevida no formulário.
3. Digitar/editar → confirmar → abrir calendário → selecionar → limpar; mudanças externas de valor/limites durante edição; intervalo vazio e datas históricas sem mudança automática.
4. Cliques reais em chevrons/SVG, meses/anos e dias; popover aberto e valor intacto até seleção; clique externo e blur/foco, inclusive com refresh/desmontagem.
5. Tab/Shift+Tab desde entrada normal, setas, Home/End, PageUp/PageDown, Enter/Espaço/Escape, anúncio de erro/mês e retorno de foco. Leitor de tela e configuração de navegação registradas.
6. Chrome e Safari no macOS, Firefox e demais navegadores suportados pelo Spectra, incluindo input touch, zoom/viewport reduzida e ambos os temas. Registrar diferenças e não declarar compatibilidade não exercitada.

Na rodada histórica acima, a implementação compartilhada ainda dependia de autorização. Ela foi posteriormente autorizada e concluída no Spectra; a integração atual e o patch adicional de limites estão registrados na atualização de status.
