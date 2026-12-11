# Base técnica de pré-impressão

Incorporado em 05/11/2026 a partir do relatório fornecido pelo usuário e da documentação oficial do KODAK Preps. O relatório é uma referência de requisitos, com correções aplicadas abaixo antes da implementação.

## Requisitos incorporados ao aplicativo
- **Folha de máquina**: formato bruto, área imprimível, pinça, contrapinça, esquadro lateral (esquerdo/direito com inversão automática conforme o modo de virada) e reserva para barras de controle e marcas configuráveis por equipamento.
- **Modos de impressão (Work styles)**:
  - *Somente frente (Simplex)*: 1 forma, 1 passagem.
  - *Sheetwise (Retiro com formas distintas)*: 2 formas por caderno/folha, 2 passagens, mesma pinça, esquadro espelhado no verso.
  - *Perfector (Reversão automática)*: 2 formas distintas impressas em 1 única passagem de máquina, com troca da borda de pinça na reversão.
  - *Work-and-turn (Tira-retira na mesma pinça)*: 1 forma com frente e verso lado a lado, 2 passagens mantendo a pinça e invertendo o esquadro lateral.
  - *Work-and-tumble (Tira-retira cambalhota)*: 1 forma com frente e verso cabeça/pé, 2 passagens trocando a pinça pela contrapinça.
- **Substrato**: gramagem em `g/m²`, espessura medida (`caliper`) em `mm` e sentido de fibra como propriedades independentes.
- **Geometria e Ganging**: formato final, sangria externa, calhas horizontais/verticais, orientação `0°`, `90°`, automática e **mista (Dutch cut)**, além de identificação de variantes/SKUs (`A, B, C, D`) para montagem conjunta (ganging).
- **Produção**: tiragem, acerto por forma, percentual de perdas, folhas líquidas e brutas, massa total em `kg`, peso por resma (`500 folhas`), formas de impressão e **número de chapas** segundo as separações de cor (`frente + verso`).
- **Editorial e Padrões de Dobra**:
  - `F4-1`: 4 páginas por folha (`2×1`, 1 dobra vertical).
  - `F8-1`: 8 páginas por folha (`2×2`, 2 dobras em cruz: 1ª horizontal cabeça-com-cabeça, 2ª vertical na lombada).
  - `F16-1`: 16 páginas por folha (`4×2`, 3 dobras em cruz: 1ª vertical central, 2ª horizontal cabeça-com-cabeça, 3ª vertical na lombada).
  - Acabamento em **Canoa (Saddle-stitch)** com cadernos encaixados ou **Lombada Quadrada (Perfect bound)** com cadernos alceados, cálculo de espessura de lombada e refilo de fresagem.
- **Compensação de Creep (Shingling)**: recuo progressivo das folhas internas em direção à lombada sem deslocar a linha de corte externa, suportando valor medido manual ou estimativa por espessura (`caliper`).
- **Marcas Técnicas Parametrizadas**: marcas de corte, linhas de dobra, alvos de registro, barra de controle densitométrica (`CMYK + cinzas`) e marcas de alceamento progressivas na lombada.

## Correções e ressalvas aplicadas
1. **Massa**: com largura e altura em `mm`, massa de `N` folhas em `kg = largura × altura × gramagem × N / 1.000.000.000`. Para `500` folhas (1 resma), o divisor é `2.000.000` (em `mm`) ou `20.000` (em `cm`). Exemplo `660 × 960 mm`, `250 g/m²`, `500` folhas = `79,2 kg`.
2. **Gramagem vs. Espessura**: gramagem mede massa por área (`g/m²`); espessura (`mm`) e rigidez dependem do bulk/calandragem do papel e são informadas separadamente.
3. **Adjacência e Dobra**: a soma `N+1` vale para pares simples em canoa, mas em dobras cruzadas (`8p`, `16p`) a validação deve verificar o par físico frente/verso (backing) e a sequência real de cada dobra.
4. **Creep**: calculado por folha física dobrada (`leafIndex`), distinguindo canoa (acumulado em todos os cadernos encaixados) de lombada quadrada (acumulado apenas dentro das dobras de cada caderno).

## Fórmulas, premissas e auditoria de cálculo (Fase 1)

Todas as medidas geométricas internas utilizam **milímetros (`mm`)**, com tolerância numérica de `1e-7 mm` nas comparações de encaixe/colisão e arredondamento limpo (`roundMm`, `0,01 mm` por padrão) para exibição e tamanho final da imposição.

1. **Área útil (`area(s)`)**:
   - **Modos padrão / editorial / visual (`flat`, `book`, `visual`)**:
     - `l = left`, `r = right`, `t = tail + bar`, `b = grip`.
     - Quando há virada lateral (`book`, `sheetwise`, `turn`, `perfector`): `l = r = max(left, right)`.
     - Quando há troca de pinça (`tumble` em `flat`, ou `perfector`): `t = b = max(tail + bar, grip)`.
     - Área útil: `x = l`, `y = t`, `w = sw - l - r`, `h = sh - t - b`.
   - **Modo rápido (`free`)**:
     - `freeMarginMode === 'zero'`: `x = 0, y = 0, w = sw, h = sh`.
     - `freeMarginMode === 'auto'`: sem marcas (`!marks && !bleedMarks`), `x = 0, y = 0, w = sw, h = sh` (sem reservas fantasmas). Com marcas ativas, reserva simétrica `pad = min(overhangBeyondBleed + 0,6; 0,18 × min(sw, sh))` em todos os lados.
     - `freeMarginMode === 'custom'`: usa `left`, `right`, `grip`, `tail` e `bar` exatamente como no modo padrão.
   - **Região útil para `turn` e `tumble` (`region(s, a)`)**:
     - `turn`: `r.w = max(0, sw / 2 - a.x - gapX / 2)`.
     - `tumble`: `r.h = max(0, sh / 2 - a.y - gapY / 2)`.

2. **Grade, sangria e espaçamentos**:
   - Para uma peça `(pw, ph)` rotacionada em `0°` (`w = pw, h = ph`) ou `90°` (`w = ph, h = pw`), o bloco com sangria externa mede `bw = w + 2 × bleed` e `bh = h + 2 × bleed`.
   - Quantidade por eixo:
     - `cols = floor((r.w + gapX + 1e-7) / (bw + gapX))`
     - `rows = floor((r.h + gapY + 1e-7) / (bh + gapY))`
   - Convenção de sangria e corte:
     - `bleed = 0, gap = 0`: **corte seco (fio único)**, cada peça ocupa exatamente `pw × ph`.
     - `bleed > 0, gap = 0`: distância entre linhas de corte adjacentes = `2 × bleed` (sangrias se encontram no fio).
     - `bleed > 0, gap > 0`: distância entre linhas de corte adjacentes = `2 × bleed + gap` (duplo corte com calha de refilo).
   - Em `turn` e `tumble`, cada peça-base é espelhada na outra metade da folha (`count = base.length × 2`); a tabela comparativa `freeComparison` e `paperAnalysis.alternatives` aplicam esse mesmo multiplicador (`styleMult = 2`).

3. **Marcas de corte sem ignorar e sem dupla contagem (`markFootprint(s)`)**:
   - `showMarks = (mode === 'free') ? true : (showCutMarks !== false)`.
   - `marksActive = showMarks && Boolean(marks)`; `bleedMarksActive = showMarks && Boolean(bleedMarks) && bleed > 0`.
   - Recuo da marca de corte a partir da linha de corte final: `cropOffsetFromTrim = marksActive ? max(markOffset, bleed + 0,4) : 0`.
   - Extensão da marca de corte a partir da linha de corte final: `cropExtentFromTrim = marksActive ? cropOffsetFromTrim + markLength : 0`.
   - Avanço líquido **além** da sangria (para evitar somar sangria duas vezes): `cropOverhangBeyondBleed = max(0, cropExtentFromTrim - bleed)`.
   - Marcas de sangria (quando `bleedMarksActive`): `bleedMarkOverhang = max(0,8, markOffset × 0,6) + markLength × 0,75`, com `bleedMarkExtentFromTrim = bleed + bleedMarkOverhang`.
   - Extensão final a partir da borda de corte das peças extremas: `extentFromTrim = roundMm(max(bleed, cropExtentFromTrim, bleedMarkExtentFromTrim))`.
   - Se `includesMarks && !fitsSheet` (marcas ultrapassam `[0, sw] × [0, sh]`), o preflight emite aviso `MARKS_OVERFLOW`.

4. **Tamanho final da imposição (`computeImpositionSize`) vs. peça e folha**:
   - **Peça final**: `pw × ph` (dimensão unitária acabada de 1 peça).
   - **Folha de máquina**: `sw × sh` (dimensão bruta do papel/substrato).
   - **Tamanho final da imposição** (bloco montado na folha):
     - `trimW = max(x + w) - min(x)`, `trimH = max(y + h) - min(y)` (envoltura de corte a corte, já incluindo `gapX`/`gapY` internos e `2 × bleed` entre peças internas).
     - `bleedW = trimW + 2 × bleed`, `bleedH = trimH + 2 × bleed`.
     - `finalW = trimW + 2 × extentFromTrim`, `finalH = trimH + 2 × extentFromTrim` (inclui marcas de corte quando ativas, sem duplicar a sangria).
     - No modo `visual` (grandes formatos): `trimW/H` é a arte visível e `finalW/H` é o corte bruto (`cutW × cutH`) com bainha e bolsas de bastão.

5. **Aproveitamento, desperdício e ranqueamento de sugestões (`suggestImpositions`)**:
   - Aproveitamento na folha (`usage`): `(∑(p.w × p.h) / (sw × sh)) × 100` (no modo `book`, usa `cols × rows × pw × ph`, alinhado a `paperAnalysis.sheet.useful.pct`).
   - Aproveitamento real na tiragem (`effectiveUsagePct`): `(área útil entregue ao cliente / (total de folhas brutas × sw × sh)) × 100`, considerando sobra na última folha, acerto (`setup × forms`) e perdas variáveis (`waste%`), com `totalLossPct = round(100 - effectiveUsagePct, 1)`.
   - Na aba `06 · Sugerir folha`, as avaliações rodam isoladas (`style: 'single', grain: 'none', pieceGrain: 'free'`) para não herdar restrições ocultas de outras abas, e a ordenação compara valores em precisão completa (`sheetUsagePctRaw`, `effectiveUsagePctRaw`, `grossAreaM2Raw`) com desempates determinísticos por `totalSheets`, `cutsEstimate` e `id`.
