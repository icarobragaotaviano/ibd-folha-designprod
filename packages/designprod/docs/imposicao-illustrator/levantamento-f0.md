# DesignProd Imposição para Illustrator — Levantamento e Base Técnica (Fase F0)

- **Projeto de referência:** DesignProd Imposição para Illustrator · Versão 1.0 · 1 de dezembro de 2026
- **Revisão congelada da base:** `ad539827ebce6b03290aaedf6c405524de38c46f` (`main`)
- **Revisão congelada do motor Folha v1:** `5fd54fe928c9897275ee62c74a4bd42ce469f2db+designprod.1`
- **Referência funcional:** Kodak Preps 11.5 (versão instalada localmente e perfis a confirmar na ata de abertura)
- **Host de prova anterior documentado:** Adobe Illustrator 2027 (31.0) + Acrobat Pro (prova local SRA3 em 25/11/2026; homologação em RIP pendente)

---

## 1. Estado da linha de base e achados da verificação inicial

| Suíte / Comando | Revisão base | Resultado | Observação |
| --- | --- | --- | --- |
| `npm run validate` | `ad53982` | Passa (59 ferramentas, 73 arquivos ExtendScript) | Catálogo, `#include`, palavras reservadas ES3 e manifests íntegros |
| `npm run test:folha` | `ad53982` | Passa (16 cenários v1 + produção SRA3/grade) | Contrato v1 e ponte `runner.jsx` v1 preservados sem regressão |
| `npm run test:producao` | `ad53982` | Passa (inclui `test:imposicao-f0`) | Motor Folha, Nobel, Print & Cut, pré-impressão, livretos, frente/verso e F0 validados |
| `npm run test:plugins` | `ad53982` | Passa (5/5) | Empacotamento CEP, UXP, AE, CorelDRAW e bundle `folha/contrato-v2.js` |
| `npm run test:standalone` | `ad53982` | 86/98 (12 falhas pré-existentes no mock Node) | `tools/test-standalone.cjs` não declara o global `CoordinateSystem` usado por `core/extendscript/ibd-preimpressao.jsx`; não afeta execução real no Illustrator, mas deve entrar na higiene do CI |

---

## 2. Levantamento por comando real do painel e motor

Classificação de destino: **reutilizável** (usar como está com testes), **adaptável** (evoluir sobre a base existente) ou **novo** (construir sobre o Contrato v2).

### 2.1 Motor de cálculo e contratos (`core/producao/`)

| Componente / Operação | Revisão | Versão Illustrator | Entrada usada na conferência | Resultado reproduzido | Destino |
| --- | --- | --- | --- | --- | --- |
| `core/producao/folha/engine.js` · `montar-pecas` | `ad53982` | N/A (núcleo puro) | SRA3 320×450, 90×50, sangria 3, margem 5, pinça 12 (`T03`); T8 5 estilos (`T04`) | 21 poses (3×7, 65,625%), intervalos 6 mm; 5 estilos (`single`, `sheetwise`, `turn`, `tumble`, `perfector`) | **adaptável** |
| `core/producao/folha/engine.js` · `planejar-cadernos` | `ad53982` | N/A (núcleo puro) | 8 pág. F4-1 canoa (`T07`); 13 pág. F4/F8/F16/LOOSE-2; 6 pág. + 2 brancos | `8/1`, `2/7`, `6/3`, `4/5` e creep progressivo validados | **adaptável** |
| `core/producao/folha/engine.js` · `avaliar-orientacoes` | `ad53982` | N/A (núcleo puro) | 300×300, 120×80; SRA3 320×450, 90×50 | Comparação 0° / 90° / misto conservada integralmente | **reutilizável** |
| `core/producao/folha/engine.js` · `sugerir-folhas` | `ad53982` | N/A (núcleo puro) | Peça 90×50 + folha personalizada | Ranking e métricas conservados integralmente | **reutilizável** |
| `core/producao/folha/engine.js` · `comparar-folhas` e `planejar-lona` | `ad53982` | N/A (núcleo puro) | A4/A5; lona 1700×1200 em bobina 800 | Paridade v1 preservada em `test-folha.mjs` | **reutilizável** |
| `core/producao/folha/operacoes.js` (Contrato v1) | `ad53982` | N/A | CLI `tools/folha.mjs` + 16 cenários v1 | Contrato v1 mantido intacto para compatibilidade | **reutilizável** |
| `core/producao/folha/contrato-v2.js` (Contrato v2 + migração v1) | F0 (novo) | N/A | `T01`, `T02`, `T03`, `T04`, `T07`, OS `1234-000125`, migração v1 fiel e divergente | Grade fracionária `107⅓×157⅓`, 4 cantos, hash SHA-256, rastreamento por página, revisão otimista, idempotência e migração v1→v2 validados | **novo** |
| `core/producao/pdf/inspecionar.mjs` e `sintetico.mjs` | F0 (novo) | N/A (Node puro) | PDFs reais sintéticos `T04`, `T05`, `T06`, Form XObject FlateDecode + DeviceN + UserUnit, PDF protegido, RGB, guias | Parser sem dependências externas + validador PDF/X plugável (`nao_verificado` sem validador externo) | **novo** |

### 2.2 Aba Imposição do painel CEP e ponte Illustrator (`plugins/adobe-cep/`)

| Comando real do painel | Revisão | Versão Illustrator | Entrada usada | Resultado reproduzido | Destino |
| --- | --- | --- | --- | --- | --- |
| Aba Imposição · **Modelo CMYK com marcas** (`folha.js` + `ibdGerarFolha`) | `ad53982` | 2027 (31.0) + mock Node | SRA3 320×450, 90×50, corte duplo/simples, marcas + barra CMYK + OS | Prancheta CMYK única, guias não imprimíveis, marcas em Registro (`/Separation /All`), 14 patches CMYK | **adaptável** |
| Aba Imposição · **Vincular arquivo de arte** (`folha.js` + `ibdGerarFolha`) | `ad53982` | 2027 (31.0) + mock Node | PDF/AI/EPS (pág. 1 fixa), PSD/TIFF/JPEG/PNG | 21 poses (duplo) / 24 poses (simples), spot `IBD_Teste_Verde` e overprint preservados; **lacuna:** `pageToOpen = 1` e face única | **adaptável** |
| Aba Imposição · **Ajustar à montagem** (`folha-producao.js`) | `ad53982` | Mock Node (lab pendente) | Grade 2×3 de 90×50 com sangria 3 e marcas | Prancheta calculada automaticamente com pinça = 0; v2 marca estado `montagem_sem_maquina` | **adaptável** |
| Aba Imposição · **Prova no documento aberto / Repetir seleção** (`ibdAplicarFolha`) | `ad53982` | Mock Node (lab pendente) | Plano 1 ou 2 faces (`sheetwise`), seleção única | Cria pranchetas de prova e duplica seleção; restaura `coordinateSystem` e camada | **reutilizável** |
| Ponte ES3 v2 · `ibdColocarPaginaPdf` / `ibdGerarFolhaV2` (`runner.jsx`) | F0 (novo) | Mock Node + prova lab `f0-prova-illustrator.jsx` | T8 `sheetwise` 2 faces, página 3 (`BleedBox`) e página 2 (`TrimBox`) | Coloca páginas distintas sem diálogo, gera 2 pranchetas com grupos `[posId]`, salva AI/PDF e restaura preferências/rollback em erro | **novo** |
| Identidade e ícones IBD (`CSXS/manifest.xml`, `icons/ibd-*.png`, `DESIGN.md`) | `ad53982` | 2027 (31.0) | Temas claro/escuro + `@2X` | Monograma IBD presente nas 4 variantes do manifest CEP; validar visualmente na barra recolhida Windows em claro e escuro | **reutilizável** |

### 2.3 Comandos do catálogo Illustrator (`apps/illustrator/scripts/`)

| ID no catálogo | Título | Categoria | Entrada / Cobertura automatizada | Destino |
| --- | --- | --- | --- | --- |
| `illustrator/imposicao-frente-verso` | Frente e verso | Imposição | Pares de pranchetas em grade, virada lateral ou topo (`test-imposicao-editores.mjs`) | **adaptável** (unificar sob Contrato v2 / aba Imposição) |
| `illustrator/imposicao-livretos` | Livretos | Imposição | Pranchetas em ordem de leitura, canoa 8p e 6p+2 brancos (`test-imposicao-editores.mjs`) | **adaptável** (referência de paginação para F2) |
| `illustrator/preflight-digital` | Preflight digital | Preflight e exportação | Auditoria por prancheta, modo híbrido, fechamento PDF/X (`ibd-preflight-digital.jsx`) | **adaptável** (integrar com verificação local pós-PDF) |
| `illustrator/preflight-express` | Preflight rápido | Preflight e exportação | Preto composto → K100, overprint, curvas em cópia AI (`test-imposicao-editores.mjs`) | **reutilizável** |
| `illustrator/exportar-pranchetas` | Exportar pranchetas | Preflight e exportação | Exportação individual PNG/JPG/PDF | **adaptável** (divisão por forma/face/mídia) |
| `illustrator/marcas-corte-vinco` | Corte e vinco | Corte e acabamento | Marcas periféricas fora da sangria e testemunhas de vinco (`test-imposicao-editores.mjs`) | **reutilizável** |
| `illustrator/impressao-e-corte` | Impressão e corte | Corte e acabamento | Grade, faca `FACA`/`CutContour`, marcas ópticas, PDF e PLT (`test-imposicao-editores.mjs`) | **reutilizável** |
| `illustrator/enobrecimento` | Verniz e hot stamping | Corte e acabamento | Máscara spot `Verniz_UV` / `Hot_Stamp` em overprint + PDF 3 págs. | **reutilizável** |
| `illustrator/deslocamento-expandir-contorno` | Deslocar contorno | Corte e acabamento | Offset path editável/expandido (`test-vetor.cjs`) | **reutilizável** |
| `illustrator/gabaritos-pre-impressao` | Gabaritos | Guias, cotas e gabaritos | Lote de pranchetas, capa dura com lombada, guias Wire-o (`test-gabarito-editores.mjs`) | **reutilizável** |
| `illustrator/margem-seguranca-guias` | Margem de segurança | Guias, cotas e gabaritos | Guias internas por prancheta/documento (`test-guias.cjs`) | **reutilizável** |
| `illustrator/guias-selecao-margem` | Guias da seleção | Guias, cotas e gabaritos | Guias nos limites da seleção com comprimento limitado (`test-guias.cjs`) | **reutilizável** |
| `illustrator/texto-dimensoes-objeto` | Cotar seleção | Guias, cotas e gabaritos | Medição e cota textual (`test-medida.cjs`) | **reutilizável** |
| `illustrator/criar-papel-padrao` | Papel padrão | Documento e pranchetas | Formatos T4, T8, T9, SRA3, A4 (`test-plugins.mjs`) | **reutilizável** |
| `illustrator/criar-peca-padrao` | Peças padrão | Documento e pranchetas | Formatos comerciais padrão | **reutilizável** |
| `illustrator/retangulo-prancheta` | Retângulo da prancheta | Documento e pranchetas | Retângulo exato na TrimBox (`Forma · TrimBox`) | **reutilizável** |
| `illustrator/mascara-prancheta` | Máscara da prancheta | Documento e pranchetas | Clipping mask nos limites da prancheta (`test-guias.cjs`) | **reutilizável** |
| `illustrator/mascara-objeto` | Máscara do objeto | Documento e pranchetas | Clipping mask nos limites visíveis da seleção (`test-vetor.cjs`) | **reutilizável** |
| `illustrator/organizacao-documento` | Organizar documento | Documento e pranchetas | Separação por tipo e renomeação em lote | **reutilizável** |
| `illustrator/caderno-parametrico` | Cadernos | Editorial e calendários | Miolo pautado/grade/pontilhado e reserva de encadernação (`test-imposicao-editores.mjs`) | **reutilizável** |
| `illustrator/calendario-anual` | Calendários | Editorial e calendários | Mesa 14 faces, parede e bolso com feriados (`test-imposicao-editores.mjs`) | **reutilizável** |
| `illustrator/estruturas-calendario` | Estruturas de calendário | Editorial e calendários | Facas, vincos, cavaletes, tendas, Wire-o tombado (`test-imposicao-editores.mjs`) | **reutilizável** |

---

## 3. Lacunas prioritárias e decisões técnicas de F0

### 3.1 Colocação de página e caixa PDF (ExtendScript vs Fallback vs SDK C++)

1. **Rota primária implementada em F0:** `ibdColocarPaginaPdf` e `ibdGerarFolhaV2` em `plugins/adobe-cep/host/runner.jsx` configuram `app.preferences.PDFFileOptions.pageToOpen` e `pDFCropToBox` com `app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS`, garantindo restauração em `finally`.
2. **Prova obrigatória no host Windows real:** executar `tools/f0-prova-illustrator.jsx` com a amostra `T05-multipagina-caixas-deslocadas.pdf` (página 3 com caixas deslocadas e assimétricas), salvar o `.ai`, fechar, reabrir o `.ai` e confirmar:
   - Visualmente e no PDF exportado que o vínculo preservou a **Página 3** (3 barras verticais) e não regrediu para a Página 1 (1 barra).
   - No `relatorio-prova-f0.json` que `desvioMaximoReaberturaMm <= 0.05`.
3. **Contingência caso `pageToOpen` falhe na reabertura do AI na versão-alvo:**
   - **Contingência A (baixa complexidade):** gerar derivado PDF de página única em pasta de trabalho da OS (preservando recursos, caixas, tintas e passando pelo mesmo `verificarPdfProducao`) para vincular página 1 com segurança.
   - **Contingência B (nativa):** reservar módulo auxiliar em C++ Illustrator SDK apenas para colocação/desempenho se nem ExtendScript nem derivado atenderem à meta de latência/fidelidade.

### 3.2 Decisão de dependências do verificador local de PDF

- **Escolha F0:** módulo local puro em Node.js (`core/producao/pdf/inspecionar.mjs`), **zero dependências externas** no `package.json`, licença MIT do próprio repositório.
- **Capacidades comprovadas em testes automatizados (`npm run test:imposicao-f0`):**
  - PDF 1.3–2.0, objetos em `/ObjStm`, streams `/FlateDecode`, Form XObjects recursivos.
  - Leitura de `MediaBox`, `CropBox`, `TrimBox`, `BleedBox`, `ArtBox` com distinção `explicita` / `herdada` / `derivada` / `ausente`, detecção de origem deslocada, `Rotate` e `UserUnit`.
  - Separações `DeviceCMYK`, `DeviceRGB`, `DeviceGray`, `ICCBased`, `/Separation` (incluindo `/All` = Registro e tintas especiais como `IBD_Teste_Verde` e `Verniz_UV`) e `/DeviceN`.
  - Sobreimpressão (`/OP`, `/op`, `/OPM`), transparência (`/CA`, `/ca`, `/BM`, `/SMask`, `/Group /S /Transparency`), fontes incorporadas vs não incorporadas, `/OutputIntents` (`GTS_PDFX`), metadado `GTS_PDFXVersion`, camadas `/OCProperties` (bloqueando guias imprimíveis) e bloqueio imediato de PDFs protegidos (`/Encrypt`).
- **Conformidade normativa PDF/X:** interface plugável `opcoes.validadorExterno` preparada para acoplar `veraPDF` ou `qpdf` em F1/F3. Sem validador externo conectado, `verificarPdfProducao` registra explicitamente `conformidadePdfX.status = "nao_verificado"` e nunca aprova conformidade apenas pelo nome do preset.

### 3.3 Desempenho de referência (meta F0)

- Meta do projeto: prévia geométrica de 1.000 posições em até 3.000 ms no p95 de 20 execuções aquecidas.
- Medição inicial no motor v2 (`tools/test-imposicao-f0.mjs`, grade 25×40 = 1.000 posições com cálculo completo + hash SHA-256 do plano): **p95 < 100 ms** em Node.js 22 (remedir na estação Windows de produção e incluir renderização SVG no CEP em F1).

---

## 4. Registro inicial de cobertura (R01–R20) e casos de prova (T01–T12)

Estados padronizados: `inventariado` · `implementado` · `testado em software` · `homologado em máquina` · `pendente de interface`.

Cobertura por família = `(variantes aprovadas / total acordado)`. Recursos pendentes permanecem no denominador.

| ID | Capacidade | Entrega-alvo | Estado F0 | Artefatos / Observações |
| --- | --- | --- | --- | --- |
| R01 | Páginas e fontes | F1 | `testado em software` (base) | Contrato v2 (`fontes`, `paginas`, `substituirPagina`, `rastrearImpactoPagina`), inspetor PDF T05 |
| R02 | Folha e dispositivo | F1 | `testado em software` (base) | `Folha`, `contrato-v2.js`, ida/volta `mm ↔ pt`, `montagem_sem_maquina`, `T01`/`T02`/`T03` |
| R03 | Formas e viradas | F1 | `testado em software` (base) | 5 estilos (`single`, `sheetwise`, `turn`, `tumble`, `perfector`) e 4 cantos em `contrato-v2.js` + `runner.jsx` v2 |
| R04 | Grade e gang manual | F1 | `testado em software` (parcial) | Grade uniforme, corte seco fracionário (`T01`), corte duplo (`T03`); gang manual UI em F1 |
| R05 | Marcas e recursos | F1/F2 | `testado em software` (básico) | `folha-producao.js`, `avaliarFaixaMarcas` (`T02`), Registro nativo e barra CMYK |
| R06 | Montagem de produtos | F2 | `implementado` (esquema v2) | Entidades `produtos`/`partes`/`secoes` no Contrato v2 |
| R07 | Dobras e encadernação | F2 | `testado em software` (base) | `planejar-cadernos` (F4-1, F8-1, F16-1, LOOSE-2) + livreto 8p e 6p+2 brancos |
| R08 | Compensações | F2 | `testado em software` (creep) | Creep automático/manual em `engine.js`/`contrato-v2.js`; bottling em F2 |
| R09 | Repetição e embalagem | F2 | `inventariado` | Escalonamento, preenchimento seletivo e rótulos em F2 |
| R10 | Provas e entrega PDF | F1/F2 | `testado em software` (base) | `verificarPdfProducao` (`T06`), exportação multiface `runner.jsx` v2; homologação RIP pendente |
| R11 | Gang automático | F3 | `inventariado` | Multi-SKU com tiragens e custo de acerto |
| R12 | Pastas monitoradas | F3 | `inventariado` | Idempotência por `chaveEmissao` preparada no Contrato v2 |
| R13 | Automação por JDF | F3 | `pendente de interface` | Aguarda amostra de JDF recebido pela gráfica |
| R14 | RIP e acabamento (JDF/PPF) | F3/F4 | `pendente de interface` | Aguarda amostra de PPF e versão do controlador da guilhotina |
| R15 | Mídias e impressão | F1/F4 | `inventariado` | PDF em F1; PS/driver/mosaico em F4 |
| R16 | Rotativa multibobina | F4 | `inventariado` | Bandas, fitas e reunião na dobradeira |
| R17 | Crescimento de banda | F4 | `pendente de interface` | Requer perfil medido de rotativa e capacidade do RIP por separação |
| R18 | Recursos legados (JOB/TPL/SMK/PJTF) | F4 | `pendente de interface` | Aguarda amostras legadas da instalação Preps |
| R19 | Integração de fluxo (Prinergy) | F4 | `pendente de interface` | Aguarda definição do fluxo contratado e acesso de teste |
| R20 | Variações e canais | F2/F4 | `inventariado` | Base comum e chapas específicas por versão |

### Casos de prova T01–T12

| Caso | Estado F0 | Evidência automatizada | Próximo passo em laboratório |
| --- | --- | --- | --- |
| T01 · T4, 9 peças, corte seco | `testado em software` | `tools/test-imposicao-f0.mjs` (`107⅓×157⅓`, corte em `3, 110⅓, 217⅔, 325` e `3, 160⅓, 317⅔, 475`) | Gerar AI/PDF e conferir medida física |
| T02 · Marcas na faixa de 3 mm | `testado em software` | `tools/test-imposicao-f0.mjs` (viável em 3 mm vs conflito em pinça 12 mm) | Validar regra com acabamento |
| T03 · SRA3, corte duplo (21 poses) | `testado em software` | `tools/test-imposicao-f0.mjs` e `tools/test-folha.mjs` (3×7, intervalos 6 mm) | Fechar homologação no RIP |
| T04 · Orientação real do verso (T8) | `testado em software` | `tools/test-imposicao-f0.mjs` (5 estilos) + `T04-cartao-frente-verso-assimetrico.pdf` | Rodar `tools/f0-prova-illustrator.jsx` e imprimir prova frente/verso |
| T05 · Arquivos de cliente (pág. 3) | `testado em software` | `tools/test-imposicao-f0.mjs` + `T05-multipagina-caixas-deslocadas.pdf` | Rodar `tools/f0-prova-illustrator.jsx`, reabrir AI e verificar PDF |
| T06 · PDF de produção (CMYK+spot) | `testado em software` | `tools/test-imposicao-f0.mjs` + `T06-producao-cmyk-spot-overprint.pdf` | Processar no RIP de prova e conferir 5 chapas + overprint |
| T07 · Livro 8p / 6p+2b / 16p | `testado em software` (8p e 6p) | `tools/test-imposicao-f0.mjs` (`8/1, 2/7, 6/3, 4/5`) | Imprimir boneco 8p/16p e medir creep real |
| T08–T12 | `inventariado` / `pendente de interface` | Planejados para F2–F4 | Coletar amostras OS, JDF, PPF e templates legados |

---

## 5. Como executar as provas técnicas F0 no laboratório (Windows + Illustrator)

1. **Rodar as verificações automatizadas locais:**
   ```bash
   npm run test:imposicao-f0
   npm run test:folha
   npm run test:producao
   npm run test:plugins
   ```
2. **Gerar os PDFs sintéticos de referência (T04, T05 e T06):**
   ```bash
   node tools/verificar-pdf.mjs --gerar-amostras ./amostras-f0
   ```
3. **Executar a prova real no Adobe Illustrator desktop:**
   - Abrir **Arquivo → Scripts → Outro script** e selecionar `tools/f0-prova-illustrator.jsx`.
   - Apontar para a pasta `./amostras-f0`.
   - Conferir `relatorio-prova-f0.json`, abrir `F0-T05-pagina3.ai` e `F0-T05-pagina3.pdf` (confirmar as **3 barras verticais** da Página 3 em ambas as poses, 0° e 90°) e `F0-T04-frente-verso-T8.pdf` (confirmar páginas A e B espelhadas).
4. **Verificar o PDF exportado pelo Illustrator com o módulo local:**
   ```bash
   node tools/verificar-pdf.mjs --verificar ./amostras-f0/F0-T04-frente-verso-T8.pdf --exigir-registro
   node tools/verificar-pdf.mjs --verificar ./amostras-f0/F0-T05-pagina3.pdf
   ```
5. **Enviar `T06-producao-cmyk-spot-overprint.pdf` (e o PDF imposto pelo Illustrator) ao RIP de prova** para confirmar as 5 chapas (CMYK + `IBD_Teste_Verde`), sobreimpressão e ausência de guias.

---

## 6. Pendências para a Ata de Abertura (preencher com a gráfica)

- [ ] Versão exata instalada do Adobe Illustrator desktop (Windows) e estações de referência.
- [ ] Versão exata instalada do Kodak Preps (ex.: 11.5.x) e lista de fluxos ativos / raros.
- [ ] Nome e versão do RIP, impressora/CTP, guilhotina (controlador CIP3/PPF) e dobradeira.
- [ ] Perfil de cor (Output Intent / preset PDF homologado) e tolerâncias mecânicas locais por equipamento e papel (T4 e T8).
- [ ] Responsáveis pelas amostras físicas (cartão frente/verso, livreto, gang, corte/empilhamento), JDF recebido, PPF aceito e template legado.
- [ ] Trabalho escolhido e data reservada para a primeira prova física frente e verso ("O primeiro resultado em máquina").
