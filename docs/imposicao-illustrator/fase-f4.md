# Fase F4 · Escala Industrial, Rotativas Multibobina, Migração Legada e Fluxo JMF

**Projeto:** DesignProd Imposição para Illustrator · **Esquema:** `2.4.0-f4` · **Referência funcional:** Kodak Preps 11.5 (F4: R15 Mídias/mosaico/PostScript, R16 Rotativas multibobina e reunião de fitas · T12, R17 Crescimento de banda / web growth, R18 Migração de recursos legados Preps `TPL/JOB/SMK/PJTF`, R19 Integração de fluxo JMF 1.5 / Prinergy-compatível e R20 completo Mapeamento avançado de canais/separações).

---

## 1. Módulos entregues na Fase F4

| Módulo | Responsabilidade |
| --- | --- |
| [`core/producao/folha/industrial.js`](../../core/producao/folha/industrial.js) | Motor industrial F4: **rotativa multibobina e reunião de fitas** (`planejarRotativaMultibobina`), **crescimento de banda / fan-out** por unidade (`calcularCrescimentoBanda`), **mosaico / tiling de mídia** (`planejarMosaicoMidia`), exportador **PostScript Level 3** (`exportarPostScriptResumo`) e **mapeamento avançado de canais/separações** (`mapearCanaisProducao`). |
| [`core/producao/folha/legado.js`](../../core/producao/folha/legado.js) | Importadores e migradores legados Kodak Preps / Adobe: **`.tpl` / `.job`** (`importarTemplatePrepsTpl`), **SmartMarks `.smk`** (`importarSmartMarksSmk`, compatível com `FolhaBiblioteca.salvarRecurso`), **`.pjtf`** (`importarPjtf` com conversão exata `pt → mm`) e dispatcher unificado (`detectarEImportarLegado`). |
| [`core/producao/folha/fluxo.mjs`](../../core/producao/folha/fluxo.mjs) | Conector de fluxo de pré-impressão **JMF 1.5 / Prinergy-compatível** em Node.js puro: `criarMensagemJmfSubmitQueueEntry`, `criarMensagemJmfQueryQueueStatus`, `parseMensagemJmf` (bloqueio XXE/DTD reutilizado de `conectores.js`), `criarConectorFluxo`, `submeterTrabalhoFluxo` e `consultarEAtualizarStatusFluxo`. |
| [`core/producao/folha/emissao.mjs`](../../core/producao/folha/emissao.mjs) | `emitirPacoteF4`: estende a emissão atômica F3 com saída PostScript Level 3 (`.ps`), JSONs de mapeamento de canais e mosaico de mídia, relatório HTML com todos os blocos F4, submissão opcional `SubmitQueueEntry` JMF e marcador `EMISSAO_CONCLUIDA.json` (`fase: 'F4'`). |
| [`core/producao/folha/relatorio.js`](../../core/producao/folha/relatorio.js) | Blocos HTML/dados de relatório para **Rotativa multibobina e crescimento de banda**, **Mosaico / Tiling de mídia**, **Mapeamento de canais e separações** e **Auditoria de migração legada**. |
| [`tools/conectar-f4.mjs`](../../tools/conectar-f4.mjs) | CLI industrial para migração de legados (`--importar-legado`) e emissão completa F4 (`--emitir-f4`). |
| [`plugins/adobe-cep/index.html`](../../plugins/adobe-cep/index.html) / [`js/folha.js`](../../plugins/adobe-cep/js/folha.js) | 5º modo **Rotativa / Bobinas** na aba Imposição (seletor de forma por bobina `WEB-1..WEB-N`), botão **Exportar PostScript (.ps)** e importação direta de `.tpl`, `.job`, `.smk` e `.pjtf`. |

---

## 2. Regras técnicas e status honesto de homologação

- **Rotativa multibobina e fitas (R16 · T12):** cada bobina gera sua forma (`suporte: 'bobina'`, `estiloTrabalho: 'perfector'`) com posições frente/verso fisicamente consistentes por fita (`WEB-n-RIBm`), coordenadas de slitter (`slitterXMm`), ordem de reunião na dobradeira (`reuniaoDobradeira`), cálculo de revoluções (`straight` = 2 cópias/rev., `collect` = 1 cópia/rev.), metros lineares e peso em kg. Bloqueia emissão com erros explícitos `BOBINA_LARGURA_EXCEDIDA` e `CUTOFF_EXCEDIDO`.
- **Crescimento de banda / Web Growth (R17):** aplica pré-compensação transversal progressiva por unidade (`Cyan → Magenta → Yellow → Black`) gerando `escalaXSeparacao` e `deslocamentoBordaMm`. Emite o diagnóstico `WEB_GROWTH_DEPENDE_RIP` e mantém `homologacaoPerfil: 'pendente_medicao_rotativa'` até medição real em prensa rotativa e confirmação de escala anamórfica no RIP.
- **Mosaico / Tiling e PostScript Level 3 (R15):** divide artes maiores que a mídia com margens e faixas de sobreposição configuráveis (`sobreposicaoMm`, área em m²). O exportador gera `%!PS-Adobe-3.0` (`%%LanguageLevel: 3`, `setpagedevice`, caixas de corte e marcas de registro `1 1 1 1 setcmykcolor`) com `homologacaoDriver: 'pendente_rip_ps'`.
- **Migração legada Preps/PJTF (R18):** todo arquivo `.tpl`/`.job`/`.pjtf` importado entra com `estado: 'revisao_aberta'`, lista explicitamente `camposConvertidos` e `camposNaoSuportados` e registra `pendente_amostra_preps` / `pendente_amostra_pjtf`. Arquivos `.smk` são convertidos para o formato nativo de `conjuntosMarcas` da biblioteca sem destruir o plano ativo no painel.
- **Fluxo JMF 1.5 / Prinergy (R19):** persiste estado de fila atômico (`fluxo-estado.json`), acompanha transições `Submitted → Running → Completed / Aborted` via arquivos de retorno ou transporte HTTP injetável e mantém `homologacaoFluxo: 'pendente_servidor_grafica'` até integração no servidor real.
- **Mapeamento avançado de canais (R20):** trata separações CMYK, `manter_spot`, `converter_cmyk`, `troca_versao` (gerando `chapasPorVersao`), `nao_imprimir` (faca/vinco técnicos como `CutContour`/`FACA`) e alerta `SPOT_NAO_MAPEADA` para tintas especiais sem regra definida.

---

## 3. Verificação automatizada e CLIs

```bash
npm run test:imposicao-f4
node tools/conectar-f4.mjs --importar-legado ./amostra.tpl --saida-json ./migrado.json
node tools/conectar-f4.mjs --emitir-f4 ./plano-v2.json --saida ./pacote-f4
```

---

## 4. Matriz final de cobertura do projeto (F0 → F4)

### 4.1 Requisitos funcionais (R01–R20)

| Req. | Descrição | Fase | Status software | Pendência física / gráfica |
| --- | --- | --- | --- | --- |
| **R01** | Grade, folha de máquina, prancheta ajustada e corte seco fracionário | F0–F1 | Implementado e testado | Validação física em T4/T8 |
| **R02** | Frente e verso (`sheetwise`, `turn`, `tumble`, `perfector`), pinça e conferência sobreposta | F1 | Implementado e testado | Prova em prensa + refilo |
| **R03** | Vínculos multipágina PDF/AI com seleção de página/caixa e preservação ao reabrir | F0–F1 | Implementado (JSX + protótipo) | Homologação na versão Windows/Illustrator da gráfica |
| **R04** | Identidade de páginas, brancos intencionais, reservados e edição com trava | F1 | Implementado e testado | — |
| **R05** | Marcas nativas (corte, registro `/All`, barra CMYK, slug, confinamento em sangria) | F1 | Implementado e testado | Homologação no RIP |
| **R06** | Preflight local do PDF exportado (caixas, spots, overprint, PDF/X, criptografia) | F1 | Implementado e testado | Conferência com preset PDF/X da gráfica |
| **R07** | Biblioteca versionada de papéis, mídias, dispositivos, dobras e marcas | F2 | Implementado e testado | Cadastro dos perfis reais da gráfica |
| **R08** | Cadernos editoriais (`saddle`, `perfect`, `sewn`, `wireo`, `spiral`, `come_and_go`), dobra e boneco | F2 | Implementado e testado | Prova física de dobra e lombada |
| **R09** | Repetição / rótulos / embalagens com escalonamento, rotação alternada e faca (`CutContour`) | F2 | Implementado e testado | Prova com faca real |
| **R10** | Compensações editoriais: shingling/creep, bottling, zona de furação e marcas de alceamento | F2 | Implementado e testado | Calibração de espessura por papel |
| **R11** | Gang automático multi-SKU guilhotinável (sem pinwheel, custo, sobra máxima, compatibilidade) | F3 | Implementado e testado | — |
| **R12** | Pastas monitoradas (Hot Folders) com estabilidade de escrita, idempotência SHA-256 e quarentena | F3 | Implementado e testado | Deploy em servidor/estação da pré-impressão |
| **R13** | Automação bidirecional por JDF CIP4 1.5 (parser seguro sem XXE) | F3 | Implementado e testado | Homologação com amostra real do RIP |
| **R14** | Conectores de saída CIP3 PPF 3.0 (guilhotina) e ticket de dobradeira | F3 | Implementado e testado | Homologação na guilhotina/dobradeira da gráfica |
| **R15** | Mosaico / tiling de mídias e exportação PostScript Level 3 | F4 | Implementado e testado | Homologação no driver/RIP PostScript |
| **R16** | Rotativas multibobina, fitas/slitters e reunião na dobradeira (`straight`/`collect`) | F4 | Implementado e testado | Validação com ficha técnica de rotativa real |
| **R17** | Compensação de crescimento de banda (web growth / fan-out) por separação | F4 | Implementado e testado | Medição de perfil em rotativa e suporte do RIP |
| **R18** | Importadores legados Kodak Preps (`.tpl`, `.job`, `.smk`) e Adobe `.pjtf` | F4 | Implementado e testado | Testes com acervo real de templates Preps |
| **R19** | Conector de fluxo JMF 1.5 / Prinergy-compatível (`SubmitQueueEntry` / `QueueStatus`) | F4 | Implementado e testado | Integração no endpoint/pasta JMF da gráfica |
| **R20** | Versionamento multi-idioma/chapas, corte-empilhamento e mapeamento avançado de canais | F2 + F4 | Implementado e testado | Homologação de separações especiais no RIP |

### 4.2 Trabalhos de referência (T01–T12)

| Caso | Descrição | Fase | Suíte automatizada |
| --- | --- | --- | --- |
| **T01** | Grade fracionária / corte seco em folha de máquina | F1 | `npm run test:imposicao-f1` |
| **T02** | Cartão frente e verso (T4), marcas confinadas na sangria e spot preservada | F1 | `npm run test:imposicao-f1` |
| **T03** | Tira-retira lateral (`turn`) e cabeça/pé (`tumble`) com espelhamento validado | F1 | `npm run test:imposicao-f1` |
| **T04** | Livreto canoa / grampo com shingling (creep) automático e boneco numerado | F2 | `npm run test:imposicao-f2` |
| **T05** | Livro lombada quadrada / costurado multi-caderno com escada de alceamento | F2 | `npm run test:imposicao-f2` |
| **T06** | Caderno com bottling (rotação por pivô de lombada) e marcas de dobra | F2 | `npm run test:imposicao-f2` |
| **T07** | Caderno Wire-o / Espiral com zona de segurança de furação e folhas soltas | F2 | `npm run test:imposicao-f2` |
| **T08** | Repetição de rótulos multi-SKU com escalonamento e verificação de faca `CutContour` | F2 | `npm run test:imposicao-f2` |
| **T09** | Versionamento (troca de chapa preta por idioma) e corte-empilhamento (cut & stack) | F2 | `npm run test:imposicao-f2` |
| **T10** | Gang automático multi-SKU com tiragens distintas e prova de guilhotinabilidade | F3 | `npm run test:imposicao-f3` |
| **T11** | Ciclo completo JDF CIP4 + CIP3 PPF 3.0 + Hot Folder idempotente + quarentena | F3 | `npm run test:imposicao-f3` |
| **T12** | Publicação rotativa multibobina (2 bobinas × 2 fitas, 32p), reunião de fitas e web growth | F4 | `npm run test:imposicao-f4` |
