export type PreflightCategoria =
  | 'pagina'
  | 'imagem'
  | 'cor'
  | 'fonte_texto'
  | 'transparencia'
  | 'arquivo'

export type PreflightSeveridade = 'erro' | 'aviso'

export type PreflightDestino =
  | 'segue'
  | 'corrige_e_segue'
  | 'volta_ao_balcao'
  | 'revisao_icaro'

export type SubstratoTipo = 'couche' | 'nao_revestido' | 'toner'

export type OrigemArquivo = 'cliente' | 'interno'

export interface PreflightAchado {
  categoria: PreflightCategoria
  severidade: PreflightSeveridade
  destino: PreflightDestino
  regra: string
  encontrado: string
  esperado: string
  mensagem_cliente?: string
}

export interface JobPreflightConfig {
  jobId?: string
  substrato?: SubstratoTipo | null
  perfil_saida_esperado?: string | null
  origem_arquivo: OrigemArquivo
  formato_esperado_mm?: { largura: number; altura: number } | null
  sangria_esperada_mm?: number
  exigir_transparencia_achatada?: boolean
  exigir_texto_em_curvas?: boolean
  exigir_marcas_corte?: boolean
  exigir_pdfx?: boolean
}

export interface PdfBoxMm {
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
}

export interface PdfPageFacts {
  pageNumber: number
  mediaBox: PdfBoxMm | null
  trimBox: PdfBoxMm | null
  bleedBox: PdfBoxMm | null
  cropBox: PdfBoxMm | null
  hasCropMarks: boolean
}

export interface PdfImageFacts {
  pageNumber: number
  resourceName: string
  widthPx: number
  heightPx: number
  placedWidthMm: number | null
  placedHeightMm: number | null
  effectivePpi: number | null
  colorSpace: 'DeviceRGB' | 'DeviceCMYK' | 'DeviceGray' | 'ICCBased' | 'Indexed' | 'Separation' | 'Other'
  iccProfileName: string | null
  hasEmbeddedIcc: boolean
  filter: string | null
  bitsPerPixel: number | null
  isJpeg: boolean
  isJpeg2000: boolean
  hasSMask: boolean
  isWhatsAppOrCellphoneHeuristic: boolean
  usageKind: 'foto' | 'chapado_logo' | 'desconhecido'
}

export interface PdfTacOccurrence {
  pageNumber: number
  tacPercent: number
  cmykLabel: string
  context: string
}

export interface PdfRichBlackOccurrence {
  pageNumber: number
  cmykLabel: string
  isRegistrationBlack: boolean
  context: string
}

export interface PdfSmallColorTextOccurrence {
  pageNumber: number
  fontSizePt: number
  colorLabel: string
  sampleText: string
}

export interface PdfOverprintOccurrence {
  pageNumber: number
  colorLabel: string
  reason: string
}

export interface PdfFontFacts {
  pageNumber: number
  name: string
  subtype: string
  embedded: boolean
}

export interface PdfTransparencyOccurrence {
  pageNumber: number
  kind: 'group' | 'extgstate_alpha' | 'blend_mode' | 'smask' | 'jpx_transparent'
  detail: string
}

export interface PdfInspectionFacts {
  fileName: string
  fileSizeBytes: number
  extension: string
  isPdfExtension: boolean
  isCompatiblePrintExtension: boolean
  syntaxValid: boolean
  syntaxErrors: string[]
  encrypted: boolean
  pdfVersion: string | null
  pdfxVersion: string | null
  pageCount: number
  pages: PdfPageFacts[]
  outputIntents: Array<{
    identifier: string | null
    condition: string | null
    info: string | null
    profileName: string | null
  }>
  iccProfilesFound: string[]
  cmykProfileNames: string[]
  images: PdfImageFacts[]
  hasRgbVectorObjects: boolean
  maxTac: PdfTacOccurrence | null
  tacOccurrences: PdfTacOccurrence[]
  richBlackOccurrences: PdfRichBlackOccurrence[]
  smallColorTextOccurrences: PdfSmallColorTextOccurrence[]
  fonts: PdfFontFacts[]
  hasLiveText: boolean
  overprintOccurrences: PdfOverprintOccurrence[]
  transparencyOccurrences: PdfTransparencyOccurrence[]
}

export interface PreflightResumo {
  total_achados: number
  total_erros: number
  total_avisos: number
  destino_predominante: PreflightDestino
  contagem_por_categoria: Record<PreflightCategoria, number>
  contagem_por_destino: Record<PreflightDestino, number>
}

export interface PreflightRelatorio {
  versao: '1.1'
  gerado_em: string
  arquivo: {
    nome: string
    tamanho_bytes: number
    extensao: string
    pdf_versao: string | null
    pdfx_versao: string | null
    paginas: number
  }
  job: {
    job_id?: string
    substrato: SubstratoTipo | null
    perfil_saida_esperado: string | null
    origem_arquivo: OrigemArquivo
  }
  resumo: PreflightResumo
  grupos: Record<PreflightCategoria, PreflightAchado[]>
  achados: PreflightAchado[]
}
