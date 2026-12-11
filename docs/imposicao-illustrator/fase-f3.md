# Fase F3 · Gang Automático, Pastas Monitoradas e Conectores JDF / CIP3 PPF

**Projeto:** DesignProd Imposição para Illustrator · **Esquema:** `2.3.0-f3` · **Referência funcional:** Kodak Preps 11.5 (F3: R11 Gang automático, R12 Pastas monitoradas, R13 Automação por JDF, R14 Conectores de RIP/guilhotina/dobradeira e casos T10–T11).

---

## 1. Módulos entregues na Fase F3

| Módulo | Responsabilidade |
| --- | --- |
| [`core/producao/folha/gang.js`](../../core/producao/folha/gang.js) | Otimizador de **Gang Automático guilhotinável** (`planejarGangAutomatico`), empacotador recursivo sem pinwheel (`empacotarMelhorGuilhotina`) e verificador matemático de guilhotinabilidade e sobreposição (`verificarGuilhotinabilidade`). |
| [`core/producao/folha/conectores.js`](../../core/producao/folha/conectores.js) | Parser XML seguro sem XXE/DTD (`parseXmlSeguro`), exportador/importador **JDF CIP4 1.5** (`exportarJdf`, `importarJdf`), exportador/inspetor **CIP3 PPF 3.0** (`exportarPpf`, `inspecionarPpf`) e **ticket de dobradeira** (`exportarTicketDobradeira`). |
| [`core/producao/folha/hotfolder.mjs`](../../core/producao/folha/hotfolder.mjs) | Motor de **Pastas Monitoradas (Hot Folders)** em Node.js puro: perfis, espera de estabilidade de escrita, roteamento por regras (PDF, JDF, JSON), idempotência por SHA-256 (`hotfolder-ledger.json`), quarentena isolada com relatório JSON e auditoria `.jsonl`. |
| [`core/producao/folha/emissao.mjs`](../../core/producao/folha/emissao.mjs) | `emitirPacoteF3`: emissão atômica estendida com JDF, CIP3 PPF por forma, ticket de dobradeira, boneco numerado, relatório HTML atualizado e entrega opcional em fila de RIP (`pastaFilaRip`). |
| [`tools/hotfolder.mjs`](../../tools/hotfolder.mjs) / [`tools/conectar-f3.mjs`](../../tools/conectar-f3.mjs) | CLIs para execução em lote / daemon de Hot Folders e conversão/emissão de pacotes industriais JDF/PPF. |
| [`plugins/adobe-cep/index.html`](../../plugins/adobe-cep/index.html) / [`js/folha.js`](../../plugins/adobe-cep/js/folha.js) | Modo **Gang automático** na aba Imposição (paleta multi-SKU), importação direta de `.jdf`/`.xml` e botões **Exportar JDF (RIP)** e **Exportar PPF (Guilhot.)**. |

---

## 2. Regras técnicas e garantias de produção

### 2.1 Gang Automático Guilhotinável (R11 · T10)
- **Separação obrigatória por compatibilidade:** SKUs com `papelId` ou `estiloTrabalho` distintos são separados automaticamente em grupos independentes com diagnóstico `SEPARACAO_POR_COMPATIBILIDADE`.
- **Otimização de proporção e custo:** avalia forma única combinada, formas separadas e partição por faixa de tiragem, combinando divisores proporcionais às tiragens com refinamento guloso de gargalos e respeito a `posesTravadas` e `sobraMaxPct`.
- **Guilhotinabilidade garantida:** o empacotador usa exclusivamente cortes retos de ponta a ponta (árvore binária de sub-blocos) e toda forma gerada passa por `verificarGuilhotinabilidade` (zero sobreposição e ausência de arranjos pinwheel).

### 2.2 Conectores JDF CIP4, CIP3 PPF 3.0 e Dobradeira (R13 · R14 · T11)
- **JDF CIP4:** converte coordenadas exatas entre `mm` (origem superior esquerda do Contrato v2) e `pt` PostScript (origem inferior esquerda CIP4), codificando `Media`, `RunList`, `StrippingParams`, `FoldingParams`, `Layout`/`Sheet`/`Surface`/`ContentObject` (`TrimCTM`, `CTM`, `TrimSize`, `ClipBox`), `CuttingParams` e `Component`.
- **Segurança XML:** `parseXmlSeguro` rejeita `<!DOCTYPE`, `<!ENTITY` e documentos > 10 MB antes do parse.
- **CIP3 PPF 3.0:** gera `CIP3BeginSheet` … `CIP3EndSheet` com `CIP3AdmPaperExtent`, blocos `CIP3BeginCutBlock` em frente e verso e passos ordenados `%IBD-CutStep`.
- **Status honesto de homologação:** todo artefato JDF, PPF e dobradeira registra explicitamente `pendente_amostra_grafica` / `pendente_amostra_controlador` / `pendente_amostra_dobradeira` até validação com os equipamentos reais da gráfica.

### 2.3 Pastas Monitoradas / Hot Folders (R12)
- **Estabilidade de escrita:** um arquivo só é processado após permanecer com tamanho e `mtime` inalterados por `estabilidadeMs`.
- **Idempotência:** a chave `perfilId:versao:sha256(entrada)` impede emissões duplicadas em reenvios.
- **Quarentena sem travar a fila:** PDFs criptografados (`/Encrypt`), XMLs bloqueados por segurança ou planos inviáveis são isolados em `_quarentena` com um arquivo `<nome>.erro.json` detalhado.

---

## 3. Verificação automatizada e CLIs

```bash
npm run test:imposicao-f3
node tools/hotfolder.mjs --entrada ./inbox --saida ./outbox --uma-vez
node tools/conectar-f3.mjs --plano ./plano-v2.json --saida ./pacote-f3
```
