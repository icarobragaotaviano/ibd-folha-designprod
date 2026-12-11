export interface PaperPreset {
  id: string
  label: string
  sw: number
  sh: number
  family?: string
  nobelOrigin?: string
}

export interface PiecePreset {
  id: string
  label: string
  pw: number
  ph: number
  group?: string
}

export interface ImpositionItem {
  id: string
  x: number
  y: number
  w: number
  h: number
  angle: 0 | 90
  sku: string
  label: string
  source?: string
}

export interface ImpositionArea {
  x: number
  y: number
  w: number
  h: number
}

export interface ImpositionSize {
  finalW: number
  finalH: number
  trimW: number
  trimH: number
  bleedW: number
  bleedH: number
  withMarksW: number
  withMarksH: number
  markOverhang: number
  extentFromTrim: number
  includesMarks: boolean
  includesBleed: boolean
  includesGaps: boolean
  isDryCut: boolean
  compositionLabel: string
  fitsSheet: boolean
  bounds: ImpositionArea
}

export interface ImpositionInput {
  version?: number
  mode: 'flat' | 'book' | 'visual'
  process: 'offset' | 'digital' | 'large' | 'flexo' | string
  pw: number
  ph: number
  sw: number
  sh: number
  bleed: number
  gapX: number
  gapY: number
  left: number
  right: number
  grip: number
  tail: number
  bar?: number
  sideGuide?: 'left' | 'right'
  qty: number
  setup?: number
  waste?: number
  gsm: number
  caliper?: number
  grain?: 'none' | 'long' | 'short'
  pieceGrain?: 'free' | 'long' | 'short'
  style?: 'single' | 'sheetwise' | 'perfector' | 'workturn' | 'worktumble'
  colorsFront?: number
  colorsBack?: number
  spotColors?: number
  screenLpi?: number
  plateView?: boolean
  plateW?: number
  plateH?: number
  plateGrip?: number
  platePunch?: string
  orientation: 'auto' | 'portrait' | 'landscape' | 'mixed'
  marks?: boolean
  pages?: number
  foldPattern?: string
  binding?: string
  [key: string]: unknown
}

export interface ImpositionResult {
  errors: string[]
  warnings: string[]
  preflightMarkers: unknown[]
  impositionSize: ImpositionSize | null
  area: ImpositionArea
  items: ImpositionItem[]
  count: number
  forms: number
  plates: number
  usesPlates: boolean
  processName: string
  net: number
  variableLoss: number
  makeready: number
  total: number
  passes: number
  mass: number
  ream: number
  usage: number
  layoutNote: string
  spineWidth?: number
  effectiveCreep?: number
  [key: string]: unknown
}

export interface SheetSuggestion {
  id: string
  name: string
  family: string
  familyLabel: string
  isNobel: boolean
  isCustom: boolean
  sw: number
  sh: number
  sheetOrientation: string
  count: number
  strategyKey: string
  strategyOrientation: 'portrait' | 'landscape' | 'mixed' | 'auto'
  strategyTitle: string
  mixedGain: number
  layoutNote: string
  sheetUsagePct: number
  effectiveUsagePct: number
  totalSheets: number
  netSheets: number
  impositionSize?: ImpositionSize | null
}

export interface SuggestResult {
  pw: number
  ph: number
  bleed: number
  gapX: number
  gapY: number
  qty: number
  totalEvaluatedSheets: number
  oversizedForStandardSheets: boolean
  suggestions: SheetSuggestion[]
  topRecommendation: SheetSuggestion | null
}

export interface FolhaEngineApi {
  PAPER_PRESETS: PaperPreset[]
  PIECE_PRESETS: PiecePreset[]
  PIECE_PRESET_GROUPS: Record<string, unknown>
  PROCESS_PROFILES: Record<string, unknown>
  defaults: ImpositionInput
  clone<T>(v: T): T
  roundMm(v: number): number
  compute(input: Partial<ImpositionInput>): ImpositionResult
  suggestImpositions(opts: {
    pw: number
    ph: number
    bleed?: number
    gapX?: number
    gapY?: number
    qty?: number
    marginPreset?: string
    sortBy?: string
    familyFilter?: string
  }): SuggestResult
  area(input: Partial<ImpositionInput>): ImpositionArea
}

declare const engine: FolhaEngineApi
export = engine
