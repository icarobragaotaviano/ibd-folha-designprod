import engine from './engine.js'
import type { ImpositionInput, ImpositionResult, PaperPreset, PiecePreset, SuggestResult } from './engine'
import type { PrintSpec } from './units'

export { engine as folhaEngine }
export type {
  FolhaEngineApi,
  ImpositionArea,
  ImpositionInput,
  ImpositionItem,
  ImpositionResult,
  ImpositionSize,
  PaperPreset,
  PiecePreset,
  SheetSuggestion,
  SuggestResult,
} from './engine'
export * from './units'

export function getPaperPresets(): PaperPreset[] {
  return engine.PAPER_PRESETS
}

export function getPiecePresets(): PiecePreset[] {
  return engine.PIECE_PRESETS
}

export function computePrintImposition(spec: PrintSpec): ImpositionResult {
  const base = engine.clone(engine.defaults)
  const input: ImpositionInput = {
    ...base,
    mode: 'flat',
    process: spec.process,
    pw: Math.max(1, spec.trimWidthMm),
    ph: Math.max(1, spec.trimHeightMm),
    sw: Math.max(10, spec.sw),
    sh: Math.max(10, spec.sh),
    bleed: Math.max(0, spec.bleedMm),
    gapX: Math.max(0, spec.gapX),
    gapY: Math.max(0, spec.gapY),
    left: Math.max(0, spec.left),
    right: Math.max(0, spec.right),
    grip: Math.max(0, spec.grip),
    tail: Math.max(0, spec.tail),
    qty: Math.max(1, Math.round(spec.qty || 1)),
    gsm: Math.max(40, spec.gsm || 150),
    orientation: spec.orientation,
    marks: spec.cropMarks || spec.regMarks,
  }
  return engine.compute(input)
}

export function suggestSheetsForSpec(
  spec: Pick<PrintSpec, 'trimWidthMm' | 'trimHeightMm' | 'bleedMm' | 'gapX' | 'gapY' | 'qty'>,
): SuggestResult {
  return engine.suggestImpositions({
    pw: Math.max(1, spec.trimWidthMm),
    ph: Math.max(1, spec.trimHeightMm),
    bleed: Math.max(0, spec.bleedMm),
    gapX: Math.max(0, spec.gapX),
    gapY: Math.max(0, spec.gapY),
    qty: Math.max(1, Math.round(spec.qty || 1)),
  })
}
