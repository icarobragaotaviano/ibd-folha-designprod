import type { ImageElement, PageData } from '@/lib/types'

export const MM_PER_INCH = 25.4
export const PT_PER_INCH = 72
export const MM_TO_PT = PT_PER_INCH / MM_PER_INCH

export type PrintDpi = 150 | 300
export type PrintOrientation = 'auto' | 'portrait' | 'landscape' | 'mixed'

export interface PrintSpec {
  /** false = standard digital px canvas; true = physical mm canvas with bleed & imposition */
  enabled: boolean
  dpi: PrintDpi
  /** final trimmed width of one piece (mm) */
  trimWidthMm: number
  /** final trimmed height of one piece (mm) */
  trimHeightMm: number
  /** bleed outside trim on all 4 sides (mm) */
  bleedMm: number
  /** inner safe margin inside trim (mm) */
  safeMarginMm: number
  /** show non-exported bleed / trim / safe overlays on Konva canvas */
  showPrintGuides: boolean
  /** selected sheet preset id or 'custom' */
  sheetId: string
  /** press sheet width (mm) */
  sw: number
  /** press sheet height (mm) */
  sh: number
  orientation: PrintOrientation
  gapX: number
  gapY: number
  grip: number
  tail: number
  left: number
  right: number
  qty: number
  gsm: number
  cropMarks: boolean
  regMarks: boolean
  process: 'offset' | 'digital' | 'large'
}

export const DEFAULT_PRINT_SPEC: PrintSpec = {
  enabled: false,
  dpi: 300,
  trimWidthMm: 90,
  trimHeightMm: 50,
  bleedMm: 3,
  safeMarginMm: 4,
  showPrintGuides: true,
  sheetId: 'sra3',
  sw: 320,
  sh: 450,
  orientation: 'auto',
  gapX: 0,
  gapY: 0,
  grip: 12,
  tail: 10,
  left: 10,
  right: 10,
  qty: 1000,
  gsm: 150,
  cropMarks: true,
  regMarks: true,
  process: 'offset',
}

export function mmToPx(mm: number, dpi: PrintDpi = 300): number {
  return Math.round((mm * dpi) / MM_PER_INCH)
}

export function pxToMm(px: number, dpi: PrintDpi = 300): number {
  return (px * MM_PER_INCH) / dpi
}

export function mmToPt(mm: number): number {
  return mm * MM_TO_PT
}

export function ptToMm(pt: number): number {
  return pt / MM_TO_PT
}

/** Total artboard size in mm (trim + 2 * bleed on both axes). */
export function artboardSizeMm(spec: Pick<PrintSpec, 'trimWidthMm' | 'trimHeightMm' | 'bleedMm'>): {
  widthMm: number
  heightMm: number
} {
  return {
    widthMm: Math.max(1, spec.trimWidthMm + spec.bleedMm * 2),
    heightMm: Math.max(1, spec.trimHeightMm + spec.bleedMm * 2),
  }
}

/** Total artboard size in canvas pixels at the configured DPI. */
export function artboardSizePx(spec: Pick<PrintSpec, 'trimWidthMm' | 'trimHeightMm' | 'bleedMm' | 'dpi'>): {
  width: number
  height: number
} {
  const { widthMm, heightMm } = artboardSizeMm(spec)
  return {
    width: Math.max(64, mmToPx(widthMm, spec.dpi)),
    height: Math.max(64, mmToPx(heightMm, spec.dpi)),
  }
}

export interface ImageDpiFinding {
  pageIndex: number
  elementId: string
  elementName: string
  effectiveDpi: number
  severity: 'error' | 'warn'
  message: string
}

/** Check placed raster images against physical dimensions on the canvas. */
export function checkCanvasImagesDpi(
  pages: PageData[],
  spec: Pick<PrintSpec, 'enabled' | 'dpi'>,
): ImageDpiFinding[] {
  if (!spec.enabled) return []
  const findings: ImageDpiFinding[] = []
  pages.forEach((page, pageIndex) => {
    for (const el of page.elements) {
      if (el.type !== 'image') continue
      const img = el as ImageElement
      if (!img.naturalWidth || !img.naturalHeight || !img.width || !img.height) continue
      const printedWInch = pxToMm(img.width, spec.dpi) / MM_PER_INCH
      const printedHInch = pxToMm(img.height, spec.dpi) / MM_PER_INCH
      if (printedWInch <= 0 || printedHInch <= 0) continue
      const effDpi = Math.round(Math.min(img.naturalWidth / printedWInch, img.naturalHeight / printedHInch))
      if (effDpi < 150) {
        findings.push({
          pageIndex,
          elementId: img.id,
          elementName: img.name || 'Imagem',
          effectiveDpi: effDpi,
          severity: 'error',
          message: `Pág. ${pageIndex + 1} · "${img.name || 'Imagem'}" com ${effDpi} DPI efetivo (< 150 DPI para impressão).`,
        })
      } else if (effDpi < 250) {
        findings.push({
          pageIndex,
          elementId: img.id,
          elementName: img.name || 'Imagem',
          effectiveDpi: effDpi,
          severity: 'warn',
          message: `Pág. ${pageIndex + 1} · "${img.name || 'Imagem'}" com ${effDpi} DPI efetivo (recomendado ≥ 300 DPI).`,
        })
      }
    }
  })
  return findings
}
