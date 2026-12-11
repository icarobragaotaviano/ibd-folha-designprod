const assert = require('node:assert/strict');
const F = require('../engine.js');

const makeState = (changes = {}) => ({ ...F.clone(F.defaults), ...changes });

// 1. Auditoria de área útil e margens reservadas
{
  // Flat simplex assimétrico: sw=320, sh=450, left=10, right=15, grip=12, tail=8, bar=6
  const aSimplex = F.area(makeState({ style: 'single', sw: 320, sh: 450, left: 10, right: 15, grip: 12, tail: 8, bar: 6 }));
  assert.deepEqual(aSimplex, { x: 10, y: 14, w: 295, h: 424 });

  // Flat sheetwise simetriza laterais: max(10, 15) = 15 => w = 320 - 30 = 290
  const aSheetwise = F.area(makeState({ style: 'sheetwise', sw: 320, sh: 450, left: 10, right: 15, grip: 12, tail: 8, bar: 6 }));
  assert.deepEqual(aSheetwise, { x: 15, y: 14, w: 290, h: 424 });

  // Flat tumble simetriza topo/base: max(12, 8+6) = 14 => h = 450 - 28 = 422
  const aTumble = F.area(makeState({ style: 'tumble', sw: 320, sh: 450, left: 10, right: 15, grip: 12, tail: 8, bar: 6 }));
  assert.deepEqual(aTumble, { x: 10, y: 14, w: 295, h: 422 });

  // Flat perfector simetriza laterais e topo/base
  const aPerfector = F.area(makeState({ style: 'perfector', sw: 320, sh: 450, left: 10, right: 15, grip: 12, tail: 8, bar: 6 }));
  assert.deepEqual(aPerfector, { x: 15, y: 14, w: 290, h: 422 });

  // Modo rápido (free) auto SEM marcas não cria margens fantasmas (regMarks/colorBar/slug)
  const aFreeNoMarks = F.area(makeState({ mode: 'free', freeMarginMode: 'auto', sw: 320, sh: 450, marks: false, bleedMarks: false, colorBar: true, regMarks: true, sheetInfoStrip: true }));
  assert.deepEqual(aFreeNoMarks, { x: 0, y: 0, w: 320, h: 450 });

  // Modo rápido (free) auto COM marcas reserva apenas o necessário além da sangria (bleed=3, markOffset=2, markLength=5 -> cropOffset=3.4 -> extent=8.4 -> overhang=5.4 -> pad=6.0)
  const aFreeWithMarks = F.area(makeState({ mode: 'free', freeMarginMode: 'auto', sw: 320, sh: 450, bleed: 3, marks: true, bleedMarks: false, markOffset: 2, markLength: 5 }));
  assert.deepEqual(aFreeWithMarks, { x: 6, y: 6, w: 308, h: 438 });

  // Margens excessivas em turn/tumble não produzem dimensões negativas em compute()
  const rHugeMargin = F.compute(makeState({ style: 'turn', sw: 200, sh: 300, left: 120, right: 120 }));
  assert(rHugeMargin.errors.length > 0);
}

// 2. Sangria, espaçamentos e marcas de corte (sem ignorar e sem dupla contagem)
{
  // Caso manual: folha 320x450, peça 90x50, bleed=3, gapX=4, gapY=4, left=10, right=10, grip=12, tail=10, bar=0
  // Área útil = 300 x 428. Bloco c/ sangria = 96 x 56.
  // Colunas: floor((300 + 4) / (96 + 4)) = floor(304 / 100) = 3 colunas.
  // Linhas:  floor((428 + 4) / (56 + 4)) = floor(432 / 60) = 7 linhas => 21 peças.
  // Corte a corte: trimW = 3*90 + 2*(2*3 + 4) = 270 + 20 = 290 mm.
  //                trimH = 7*50 + 6*(2*3 + 4) = 350 + 60 = 410 mm.
  // Com sangria sem marcas: bleedW = 290 + 6 = 296 mm, bleedH = 410 + 6 = 416 mm.
  const rNoMarks = F.compute(makeState({
    sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, gapX: 4, gapY: 4,
    left: 10, right: 10, grip: 12, tail: 10, bar: 0, orientation: 'normal', marks: false
  }));
  assert.equal(rNoMarks.count, 21);
  assert.equal(rNoMarks.impositionSize.trimW, 290);
  assert.equal(rNoMarks.impositionSize.trimH, 410);
  assert.equal(rNoMarks.impositionSize.bleedW, 296);
  assert.equal(rNoMarks.impositionSize.bleedH, 416);
  assert.equal(rNoMarks.impositionSize.finalW, 296);
  assert.equal(rNoMarks.impositionSize.finalH, 416);
  assert.equal(rNoMarks.impositionSize.includesMarks, false);
  assert.equal(rNoMarks.impositionSize.includesBleed, true);
  assert.equal(rNoMarks.impositionSize.includesGaps, true);
  assert.equal(rNoMarks.impositionSize.fitsSheet, true);

  // Mesmo caso COM marcas (markOffset=2, markLength=5):
  // cropOffsetFromTrim = max(2, 3 + 0.4) = 3.4 mm; extentFromTrim = 3.4 + 5 = 8.4 mm.
  // overhangBeyondBleed = 8.4 - 3 = 5.4 mm (não soma sangria 2x!).
  // finalW = 290 + 2*8.4 = 306.8 mm (= 296 + 2*5.4); finalH = 410 + 16.8 = 426.8 mm.
  const rWithMarks = F.compute(makeState({
    sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, gapX: 4, gapY: 4,
    left: 10, right: 10, grip: 12, tail: 10, bar: 0, orientation: 'normal',
    marks: true, showCutMarks: true, markOffset: 2, markLength: 5
  }));
  assert.equal(rWithMarks.impositionSize.trimW, 290);
  assert.equal(rWithMarks.impositionSize.bleedW, 296);
  assert.equal(rWithMarks.impositionSize.markOverhang, 5.4);
  assert.equal(rWithMarks.impositionSize.extentFromTrim, 8.4);
  assert.equal(rWithMarks.impositionSize.finalW, 306.8);
  assert.equal(rWithMarks.impositionSize.finalH, 426.8);
  assert.equal(rWithMarks.impositionSize.includesMarks, true);
  assert.equal(rWithMarks.impositionSize.fitsSheet, true);

  // showCutMarks=false desativa marcas mesmo com marks=true
  const rMarksHidden = F.compute(makeState({
    sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, gapX: 4, gapY: 4,
    left: 10, right: 10, grip: 12, tail: 10, bar: 0, orientation: 'normal',
    marks: true, showCutMarks: false
  }));
  assert.equal(rMarksHidden.impositionSize.includesMarks, false);
  assert.equal(rMarksHidden.impositionSize.finalW, 296);
  assert.equal(rMarksHidden.impositionSize.finalH, 416);

  // Corte seco (bleed=0, gap=0, marks=false): área útil 300x428 => 3x90=270, 8x50=400 (24 peças)
  const rDry = F.compute(makeState({
    sw: 320, sh: 450, pw: 90, ph: 50, bleed: 0, gapX: 0, gapY: 0,
    left: 10, right: 10, grip: 12, tail: 10, bar: 0, orientation: 'normal', marks: false
  }));
  assert.equal(rDry.count, 24);
  assert.equal(rDry.impositionSize.trimW, 270);
  assert.equal(rDry.impositionSize.finalW, 270);
  assert.equal(rDry.impositionSize.finalH, 400);
  assert.equal(rDry.impositionSize.isDryCut, true);

  // Corte seco com marcas (bleed=0, gap=0, marks=true, markOffset=2, markLength=5 -> extent=7)
  const rDryMarks = F.compute(makeState({
    sw: 320, sh: 450, pw: 90, ph: 50, bleed: 0, gapX: 0, gapY: 0,
    left: 10, right: 10, grip: 12, tail: 10, bar: 0, orientation: 'normal', marks: true
  }));
  assert.equal(rDryMarks.impositionSize.finalW, 284);
  assert.equal(rDryMarks.impositionSize.finalH, 414);

  // Estouro de marcas para fora da folha emite preflight warning MARKS_OVERFLOW
  // Folha 100x100, margens 5mm -> área útil 90x90. Peça 84x84 + bleed=3 => 90x90 cabe na área útil,
  // mas marcas com extent 8.4 mm geram finalW = 84 + 16.8 = 100.8 > 100 mm!
  const rMarksOverflow = F.compute(makeState({
    sw: 100, sh: 100, pw: 84, ph: 84, bleed: 3, gapX: 0, gapY: 0,
    left: 5, right: 5, grip: 5, tail: 5, bar: 0, marks: true, markOffset: 2, markLength: 5
  }));
  assert.equal(rMarksOverflow.errors.length, 0);
  assert.equal(rMarksOverflow.impositionSize.fitsSheet, false);
  assert(rMarksOverflow.preflightMarkers.some(m => m.code === 'MARKS_OVERFLOW'));
}

// 3. Turn/Tumble, Book usage e precisão decimal
{
  // Turn: freeComparison e alternatives devem refletir count dobrado (frente + verso na mesma folha)
  // Área por metade: 150x428 mm -> 0° (96x56) = 1x7 = 7 => 14 peças; 90° (56x96) = 2x4 = 8 => 16 peças
  const rTurn = F.compute(makeState({ style: 'turn', sw: 320, sh: 450, pw: 90, ph: 50, qty: 1000 }));
  assert.equal(rTurn.count, 16);
  assert.equal(rTurn.freeComparison.normal.count, 14);
  assert.equal(rTurn.freeComparison.rotate.count, 16);
  const turnRotateAlt = rTurn.paperAnalysis.alternatives.find(a => a.key === 'rotate');
  assert.equal(turnRotateAlt.count, 16);
  assert.equal(turnRotateAlt.netSheets, rTurn.net);

  // Book F8-1: result.usage deve coincidir exatamente com paperAnalysis.sheet.useful.pct
  const rBook = F.compute(makeState({
    mode: 'book', foldPattern: 'F8-1', pw: 148, ph: 210, sw: 340, sh: 480, pages: 16, headTrim: 4, spineGutter: 6
  }));
  assert.equal(rBook.errors.length, 0);
  const expectedBookUsage = ((4 * 148 * 210) / (340 * 480)) * 100;
  assert(Math.abs(rBook.usage - expectedBookUsage) < 1e-6);
  assert(Math.abs(rBook.usage - rBook.paperAnalysis.sheet.useful.pct) < 0.02);

  // Precisão decimal em fronteira: 3 peças de 100.1 mm em folha de 300.3 mm (sem sangria/margem)
  const rExactDec = F.compute(makeState({
    sw: 300.3, sh: 100.1, pw: 100.1, ph: 100.1, bleed: 0, gapX: 0, gapY: 0,
    left: 0, right: 0, grip: 0, tail: 0, bar: 0
  }));
  assert.equal(rExactDec.count, 3);
  assert.equal(rExactDec.impositionSize.finalW, 300.3);
  assert.equal(rExactDec.impositionSize.finalH, 100.1);
}

// 4. Auditoria de sugestões (isolamento, soma 100%, impositionSize e ordenação determinística)
{
  const rSugIsolated = F.compute(makeState({
    mode: 'suggest', style: 'turn', grain: 'y', pieceGrain: 'height', pw: 90, ph: 50, qty: 1000
  }));
  assert.equal(rSugIsolated.errors.length, 0);
  assert(rSugIsolated.activeSuggestion && rSugIsolated.impositionSize);
  assert(rSugIsolated.suggestInfo.suggestions.every(item =>
    Math.abs(item.effectiveUsagePct + item.totalLossPct - 100) < 0.11 &&
    item.impositionSize && item.impositionSize.finalW > 0 && item.impositionSize.finalH > 0
  ));

  for (const sortKey of ['usage', 'effective', 'count', 'area']) {
    const sug = F.suggestImpositions({ pw: 100, ph: 150, bleed: 3, qty: 500, suggestSort: sortKey });
    assert(sug.suggestions.length > 0);
    for (let i = 1; i < sug.suggestions.length; i++) {
      const prev = sug.suggestions[i - 1];
      const cur = sug.suggestions[i];
      if (sortKey === 'usage') assert(prev.sheetUsagePctRaw >= cur.sheetUsagePctRaw - 1e-9);
      if (sortKey === 'effective') assert(prev.effectiveUsagePctRaw >= cur.effectiveUsagePctRaw - 1e-9);
      if (sortKey === 'count') assert(prev.count >= cur.count);
      if (sortKey === 'area') assert(prev.grossAreaM2Raw <= cur.grossAreaM2Raw + 1e-9);
    }
  }
}

// 5. Galeria de variantes de imposição (generateImpositionVariants)
{
  const input = makeState({
    mode: 'flat', sw: 320, sh: 450, pw: 120, ph: 80, bleed: 3, gapX: 4, gapY: 4,
    left: 10, right: 10, grip: 12, tail: 10, bar: 0, marks: true, allowMixed: true
  });
  const snapshotBefore = JSON.stringify(input);
  const out = F.generateImpositionVariants(input);
  assert.equal(JSON.stringify(input), snapshotBefore, 'generateImpositionVariants não pode mutar a entrada');

  const ids = out.variants.map(v => v.id);
  assert(ids.includes('complete'));
  assert(ids.includes('no-marks'));
  assert(ids.includes('dry-cut'));
  assert(out.variants.length >= 4);

  const vComplete = out.variants.find(v => v.id === 'complete');
  const vNoMarks = out.variants.find(v => v.id === 'no-marks');
  const vDry = out.variants.find(v => v.id === 'dry-cut');

  assert.equal(vComplete.includesMarks, true);
  assert.equal(vComplete.impositionSize.includesMarks, true);
  assert.equal(vComplete.impositionSize.includesBleed, true);
  assert.equal(vComplete.impositionSize.includesGaps, true);
  assert.equal(vComplete.isCurrent, true);

  assert.equal(vNoMarks.includesMarks, false);
  assert.equal(vNoMarks.impositionSize.includesMarks, false);
  assert.equal(vNoMarks.impositionSize.includesBleed, true);
  assert.equal(vNoMarks.impositionSize.includesGaps, true);
  assert(vNoMarks.impositionSize.finalW < vComplete.impositionSize.finalW);

  assert.equal(vDry.includesMarks, false);
  assert.equal(vDry.impositionSize.isDryCut, true);
  assert(vDry.count >= vComplete.count);

  // Aplicar patch da variante no estado reproduz exatamente o resultado previsto
  for (const v of out.variants) {
    const appliedState = { ...input, ...v.patch, edits: {}, extras: [] };
    const recheck = F.compute(appliedState);
    assert.equal(recheck.count, v.count, `count divergente ao aplicar ${v.id}`);
    if (v.impositionSize) {
      assert.equal(recheck.impositionSize.finalW, v.impositionSize.finalW);
      assert.equal(recheck.impositionSize.finalH, v.impositionSize.finalH);
    }
  }

  // Caso em que peça não cabe: aproveitamento não é calculável (null), sem mentir métrica
  const impossibleOut = F.generateImpositionVariants(makeState({ sw: 320, sh: 450, pw: 900, ph: 900 }));
  assert(impossibleOut.variants.every(v => !v.valid && !v.usageCalculable && v.usagePct === null && v.impositionSize === null));
}

console.log('OK: auditoria Fase 1 (área útil, sangria/marcas sem dupla contagem, tamanho final da imposição, ordenação de sugestões e galeria de variantes).');
