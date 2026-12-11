const assert = require('node:assert/strict');
const F = require('../engine.js');
const s = (changes = {}) => ({ ...F.clone(F.defaults), ...changes });

// Base v3 regression suite
let r = F.compute(s());
assert.equal(r.count, 21);
assert.equal(r.net, 48);
assert.equal(r.errors.length, 0);
assert.equal(F.compute(s({ sw: 660, sh: 960, gsm: 250 })).ream, 79.2);

r = F.compute(s({ qty: 1000, setup: 10, waste: 5 }));
assert.equal(r.total, 61);
assert.equal(r.variableLoss, 3);

for (const style of ['single', 'sheetwise', 'turn', 'tumble']) {
  r = F.compute(s({ style }));
  assert.equal(r.errors.length, 0, style);
  assert(r.count > 0);
  if (style === 'turn' || style === 'tumble') {
    assert.equal(r.count, r.base.length * 2);
    for (let i = 0; i < r.items.length; i += 2) {
      const [a, b] = r.items.slice(i, i + 2);
      if (style === 'turn') assert(Math.abs(a.x + b.x + a.w - 320) < 1e-8);
      else {
        assert(Math.abs(a.y + b.y + a.h - 450) < 1e-8);
        assert.equal(b.angle, (a.angle + 180) % 360);
      }
    }
  }
}

assert(F.compute(s({ pw: 900, ph: 900 })).errors.length);
assert(F.compute(s({ pw: null })).errors.length);
assert(F.compute(s({ grip: 450 })).errors.length);

r = F.compute(s({ grain: 'y', pieceGrain: 'height', orientation: 'rotate' }));
assert(r.errors.length);

r = F.compute(s({ left: 20, right: 5, style: 'sheetwise' }));
assert.equal(r.area.x, 20);
assert.equal(r.area.w, 280);

r = F.compute(s({ style: 'tumble', grip: 20, tail: 5, bar: 10 }));
assert.equal(r.area.y, 20);
assert.equal(r.area.h, 410);

const book = s({ mode: 'book', pw: 148, ph: 210, sw: 450, sh: 320, pages: 16, qty: 100, creep: 1.5 });
r = F.compute(book);
assert.equal(r.errors.length, 0);
assert.equal(r.net, 400);
assert.equal(r.forms, 8);
assert.deepEqual(r.plan[0].front, [16, 1]);
assert.deepEqual(r.plan[0].back, [2, 15]);
assert.deepEqual(r.plan[3].front, [10, 7]);
assert.deepEqual(r.plan[3].back, [8, 9]);
assert.equal(r.plan[0].shift, 0);
assert.equal(r.plan[3].shift, 1.5);

const all = r.plan.flatMap(p => [...p.front, ...p.back]).sort((a, b) => a - b);
assert.deepEqual(all, Array.from({ length: 16 }, (_, i) => i + 1));

r = F.compute({ ...book, pages: 13 });
assert(r.warnings.some(w => w.includes('3 página')));
assert.equal(r.plan.length, 4);

r = F.compute({ ...book, binding: 'perfect' });
assert.deepEqual(r.plan[1].front, [8, 5]);
assert.deepEqual(r.plan[1].back, [6, 7]);
assert.equal(r.plan[1].shift, 0);

r = F.compute(s({ edits: { p0: { x: -20 } } }));
assert(r.errors.some(e => e.includes('fora')));

const baseline = F.compute(s());
r = F.compute(s({ extras: [{ ...baseline.base[0], id: 'extra' }] }));
assert(r.errors.some(e => e.includes('sobreposição')));

r = F.compute(s({ edits: { p0: { deleted: true } } }));
assert.equal(r.count, 20);

// v4 additions: Perfector, plates, Dutch cut (mixed), F8-1 & F16-1 cross-folds
r = F.compute(s({ style: 'perfector', colorsFront: 4, colorsBack: 4, qty: 210 }));
assert.equal(r.forms, 2);
assert.equal(r.plates, 8);
assert.equal(r.passes, r.total * 1);
assert.equal(F.pressGuides(s({ style: 'perfector' }), true).gripper, 'top');

r = F.compute(s({ pw: 120, ph: 80, bleed: 0, gapX: 0, gapY: 0, sw: 300, sh: 300, left: 0, right: 0, grip: 0, tail: 0, bar: 0, orientation: 'mixed' }));
assert.equal(r.count, 7);

for (const [foldPattern, sw, sh, pages] of [['F8-1', 340, 480, 16], ['F16-1', 660, 480, 32]]) {
  for (const binding of ['saddle', 'perfect']) {
    const rb = F.compute(s({ mode: 'book', foldPattern, binding, pw: 148, ph: 210, sw, sh, pages, creepMode: 'auto', caliper: 0.12 }));
    assert.equal(rb.errors.length, 0, `${foldPattern} ${binding}`);
    assert(rb.plan.every(sig => sig.backingPairs.every(bp => bp.valid)));
  }
}

// Nobel T9, T8 & T4 paper presets (218x478 removed) and printing processes (Offset, Digital, P&B, Laser, Plotter) + CTP Plate setup
assert(F.PAPER_PRESETS.some(p => p.label.includes('Nobel T9') && p.sw === 220 && p.sh === 380));
assert(F.PAPER_PRESETS.some(p => p.label.includes('Nobel T9 Paisagem') && p.sw === 380 && p.sh === 220));
assert(F.PAPER_PRESETS.some(p => p.label.includes('Nobel T8') && p.sw === 238 && p.sh === 328));
assert(F.PAPER_PRESETS.some(p => p.label.includes('Nobel T4') && p.sw === 328 && p.sh === 478));
assert(!F.PAPER_PRESETS.some(p => p.sw === 218 && p.sh === 478));

// Digital & Laser: 0 plates, calculates clicks
r = F.compute(s({ process: 'digital', style: 'sheetwise', sw: 218, sh: 318, qty: 100 }));
assert.equal(r.usesPlates, false);
assert.equal(r.plates, 0);
assert.equal(r.clicks, r.total * 2);

// P&B 1x1 Editorial: 2 plates per signature (1F + 1V)
r = F.compute(s({ mode: 'book', process: 'pb', foldPattern: 'F8-1', sw: 318, sh: 478, pages: 16 }));
assert.equal(r.usesPlates, true);
assert.equal(r.plates, 4);

// CTP Plate bounds check when plateView is active
r = F.compute(s({ process: 'offset', sw: 318, sh: 478, plateView: true, plateW: 300, plateH: 400, plateGrip: 35 }));
assert(r.errors.some(e => e.includes('chapa CTP')));

// Editorial gutters (medianizes), bindingMargin, spiral/wireo & spine width
r = F.compute(s({ mode: 'book', binding: 'spiral', foldPattern: 'LOOSE-2', pw: 148, ph: 210, sw: 478, sh: 318, pages: 40, spineGutter: 6, faceGutter: 4, headTrim: 4, footTrim: 4, bindingMargin: 12, caliper: 0.1 }));
assert.equal(r.errors.length, 0);
assert.equal(r.base[0].bindingMargin, 12);
assert.equal(r.base[0].millingAllowance, 6);
assert(r.spineWidth > 2);

// Surface finishing (Verniz UV Localizado +1 chapa máscara, Faca Especial gap alert, Laminação gramatura alert)
r = F.compute(s({ process: 'offset', style: 'single', colorsFront: 4, varnish: 'spot_uv', lamination: 'soft', gsm: 115, dieCut: true, gapX: 2, gapY: 2 }));
assert.equal(r.plates, 5); // 4 CMYK + 1 máscara UV localizado
assert(r.warnings.some(w => w.includes('Faca Especial')));
assert(r.warnings.some(w => w.includes('Laminação')));

// Visual communication & large formats (banners, lonas, bainha, solda, ilhós, bolsa de bastão)
r = F.compute(s({ mode: 'visual', process: 'plotter', pw: 1200, ph: 800, sw: 3200, sh: 1000, qty: 2, hem: 40, weld: 0, grommetSpacing: 300, grommetInset: 15, safeMargin: 50 }));
assert.equal(r.errors.length, 0);
assert.equal(r.visualInfo.cutW, 1280);
assert.equal(r.visualInfo.cutH, 880);
assert(r.visualInfo.grommetsPerPiece >= 4);
assert.equal(r.visualInfo.numPanels, 1);

// Multi-panel split with weld overlap when piece exceeds roll width
r = F.compute(s({ mode: 'visual', process: 'plotter', pw: 5000, ph: 2000, sw: 3200, sh: 2500, qty: 1, hem: 40, weld: 50, grommetSpacing: 250 }));
assert.equal(r.visualInfo.numPanels, 2);
assert(r.warnings.some(w => w.includes('Peça dividida em 2 panos')));

// Piece preset groups: starts with ISO A (A4, A5, A6, A3, A0-A10), then market common sizes, then specific sizes
assert.equal(F.PIECE_PRESET_GROUPS.length, 5);
assert.equal(F.PIECE_PRESET_GROUPS[0].items[0].id, 'a4');
assert.equal(F.PIECE_PRESET_GROUPS[0].items[1].id, 'a5');
assert(F.PIECE_PRESETS.length >= 60);

// Visual Preflight Markers (coordinates for errors and warnings)
r = F.compute(s({ edits: { p0: { x: -20 } } }));
assert(r.preflightMarkers.some(m => m.code === 'OUT_OF_BOUNDS' && m.level === 'error'));
r = F.compute(s({ extras: [{ ...baseline.base[0], id: 'extra' }] }));
assert(r.preflightMarkers.some(m => m.code === 'OVERLAP' && m.level === 'error'));

// Tab 04: Free Visualization Mode (mode === 'free') - auto-picks best strategy (including Dutch cut)
r = F.compute(s({ mode: 'free', freeMarginMode: 'zero', freeStrategy: 'best', pw: 120, ph: 80, bleed: 0, gapX: 0, gapY: 0, sw: 300, sh: 300 }));
assert.equal(r.errors.length, 0);
assert.equal(r.freeComparison.winnerKey, 'mixed');
assert.equal(r.freeComparison.winnerCount, 7);
assert.equal(r.count, 7);

// Toggle allowMixed = false disables mixed cut in both Standard and Free modes
r = F.compute(s({ pw: 120, ph: 80, bleed: 0, gapX: 0, gapY: 0, sw: 300, sh: 300, orientation: 'mixed', allowMixed: false }));
assert.equal(r.count, 6);
assert.equal(r.freeComparison.mixed.disabled, true);
assert.notEqual(r.freeComparison.winnerKey, 'mixed');

r = F.compute(s({ mode: 'free', freeMarginMode: 'zero', freeStrategy: 'best', allowMixed: false, pw: 120, ph: 80, bleed: 0, gapX: 0, gapY: 0, sw: 300, sh: 300 }));
assert.equal(r.count, 6);
assert.equal(r.freeComparison.winnerKey, 'normal');

assert.equal(F.defaults.allowMixed, true);
assert.equal(F.defaults.showCutMarks, true);
assert.equal(F.defaults.compareSheets.length, 2);

// Aba 05: Sheet Comparison Mode (mode === 'compare') - compares multiple sizes (e.g. A4 x A5 + Nobel T9)
r = F.compute(s({
  mode: 'compare',
  compareSheets: [
    { id: 'c1', name: 'A4', w: 210, h: 297 },
    { id: 'c2', name: 'A5', w: 148, h: 210 },
    { id: 'c3', name: 'Nobel T9', w: 220, h: 380 }
  ]
}));
assert.equal(r.errors.length, 0);
assert.equal(r.compareInfo.count, 3);
assert.equal(r.compareInfo.items[0].name, 'A4');
assert.equal(r.compareInfo.items[1].fitInLargest, 2);
assert(r.compareInfo.maxRatio > 2.5);
assert.equal(r.paperAnalysis, null);

// Paper utilization & losses analysis (flat, book, visual, orientation alternatives)
r = F.compute(s({ mode: 'flat', sw: 480, sh: 660, pw: 120, ph: 80, qty: 100, bleed: 2, gapX: 2, gapY: 2, setup: 20, waste: 5, orientation: 'normal' }));
assert(r.paperAnalysis && r.paperAnalysis.sheet && r.paperAnalysis.job);
const sheetPctSum =
  r.paperAnalysis.sheet.useful.pct +
  r.paperAnalysis.sheet.bleedGap.pct +
  r.paperAnalysis.sheet.outerScrap.pct +
  r.paperAnalysis.sheet.margin.pct;
assert(Math.abs(sheetPctSum - 100) < 0.08, 'Sheet percentages should sum to 100, got ' + sheetPctSum);
const jobBd = r.paperAnalysis.job.breakdown;
const jobPctSum =
  jobBd.delivered.pct +
  jobBd.impositionScrap.pct +
  jobBd.remainder.pct +
  jobBd.makeready.pct +
  jobBd.variableWaste.pct;
assert(Math.abs(jobPctSum - 100) < 0.08, 'Job percentages should sum to 100, got ' + jobPctSum);
assert(Math.abs(r.paperAnalysis.job.effectiveUsagePct + r.paperAnalysis.job.totalLossPct - 100) < 0.08);
assert(jobBd.makeready.sheetsEq === r.makeready);
assert(jobBd.variableWaste.sheetsEq === r.variableLoss);
assert.equal(r.paperAnalysis.alternatives.length, 3);
assert(r.paperAnalysis.alternatives.some(a => a.isCurrent));

// Mixed cut savings check against portrait (0°) on 300x300 sheet with 120x80 piece
r = F.compute(s({ mode: 'flat', orientation: 'normal', allowMixed: true, pw: 120, ph: 80, bleed: 0, gapX: 0, gapY: 0, grip: 0, tail: 0, left: 0, right: 0, bar: 0, sw: 300, sh: 300, qty: 700, setup: 10, waste: 0 }));
const mixedAlt = r.paperAnalysis.alternatives.find(a => a.key === 'mixed');
assert(mixedAlt && mixedAlt.fits && mixedAlt.savedSheetsVsCurrent > 0);

// Book mode: blank trailing pages reflected in remainder loss
r = F.compute(s({ mode: 'book', pages: 20, foldPattern: 'F8-1', qty: 50, sw: 660, sh: 960, pw: 140, ph: 210 }));
assert.equal(r.paperAnalysis.job.extraUnits, 4);
assert(r.paperAnalysis.job.breakdown.remainder.pct > 0);
r = F.compute(s({ mode: 'book', pages: 16, foldPattern: 'F8-1', qty: 50, sw: 660, sh: 960, pw: 140, ph: 210 }));
assert.equal(r.paperAnalysis.job.extraUnits, 0);
assert.equal(r.paperAnalysis.job.breakdown.remainder.pct, 0);

// Visual mode paper analysis
r = F.compute(s({ mode: 'visual', sw: 1200, sh: 2000, pw: 900, ph: 1500, hem: 25, qty: 4, setup: 0, waste: 10 }));
assert(r.paperAnalysis && r.paperAnalysis.job.effectiveUsagePct > 0);
assert(Math.abs(r.paperAnalysis.job.effectiveUsagePct + r.paperAnalysis.job.totalLossPct - 100) < 0.08);

// Improved symmetric Dutch Cut (4-way 0°+90° and 90°+0°): 80x120 in 300x300 also achieves 7 pieces with 0 overlaps
r = F.compute(s({ pw: 80, ph: 120, bleed: 0, gapX: 0, gapY: 0, sw: 300, sh: 300, left: 0, right: 0, grip: 0, tail: 0, bar: 0, orientation: 'mixed' }));
assert.equal(r.errors.length, 0);
assert.equal(r.count, 7);

// Aba 06: Piece-only imposition suggestions across all press sheets (Nobel, Digital, Offset)
const sugOnlySize = F.suggestImpositions({ pw: 90, ph: 50 });
assert(sugOnlySize.suggestions.length >= 6);
assert(sugOnlySize.topRecommendation && sugOnlySize.topRecommendation.rank === 1);
assert(sugOnlySize.suggestions.some(x => x.isNobel));
assert(sugOnlySize.suggestions.every((x, i, arr) => i === 0 || arr[i - 1].sheetUsagePct >= x.sheetUsagePct));

// Suggest sorting modes & family filter & custom papers
const sugNobel = F.suggestImpositions({ pw: 148, ph: 210, suggestFamily: 'nobel', suggestMarginPreset: 'digital' });
assert(sugNobel.suggestions.length > 0);
assert(sugNobel.suggestions.every(x => x.family === 'nobel'));

const sugByCount = F.suggestImpositions({ pw: 90, ph: 50, suggestSort: 'count' });
assert(sugByCount.suggestions.every((x, i, arr) => i === 0 || arr[i - 1].count >= x.count));

const sugCustom = F.suggestImpositions({
  pw: 100,
  ph: 100,
  bleed: 0,
  suggestMarginPreset: 'zero',
  customPapers: [{ id: 'my-sheet', name: 'Folha Especial 30×40', sw: 300, sh: 400 }]
});
assert(sugCustom.suggestions.some(x => x.isCustom && x.count === 12 && x.sheetUsagePct === 100));

// Oversized piece for standard sheets
const sugHuge = F.suggestImpositions({ pw: 1200, ph: 1800 });
assert.equal(sugHuge.oversizedForStandardSheets, true);
assert.equal(sugHuge.suggestions.length, 0);

// compute() in mode === 'suggest'
r = F.compute(s({ mode: 'suggest', pw: 100, ph: 150, bleed: 3, qty: 1000 }));
assert.equal(r.errors.length, 0);
assert(r.suggestInfo && r.activeSuggestion);
assert.equal(r.count, r.activeSuggestion.count);
assert(r.items.length === r.count);
assert(r.paperAnalysis && r.paperAnalysis.job.effectiveUsagePct > 0);

console.log('OK: geometria, viradas, perfector, corte misto simétrico (4 vias), processos, formatos Nobel T9/T8/T4, catálogo ISO A/mercado/específicos, preflight visual, aba 04 livre, aba 05 comparação, aba 06 sugestões por tamanho da peça, aproveitamento total/perdas e comunicação visual.');
