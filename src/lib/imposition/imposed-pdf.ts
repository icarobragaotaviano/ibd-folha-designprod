import type { PageData } from '@/lib/types'
import { pageSize } from '@/lib/editor-utils'
import { collectImages } from '@/lib/video-export'
import { PdfWriter, pdfNum, pdfTextString } from '@/lib/pdf/pdf-writer'
import { PdfImageEmbedder } from '@/lib/pdf/image-embed'
import type { FontLadderIo } from '@/lib/pdf/fonts'
import { collectTextFaces, createBrowserTextIo, PdfFontRegistry } from '@/lib/pdf/text-ops'
import { VectorPageRenderer } from '@/lib/pdf/vector-page'
import { computePrintImposition } from './index'
import type { ImpositionResult } from './engine'
import { artboardSizeMm, mmToPt, type PrintSpec } from './units'

export interface ImposedPdfExportOptions {
  designWidth: number
  designHeight: number
  pages: PageData[]
  spec: PrintSpec
  imposition?: ImpositionResult
  pixelScale?: number
  title?: string
  fontLadderIo?: FontLadderIo
  onProgress?: (ratio: number, label: string) => void
}

export interface ImposedPdfExportResult {
  blob: Blob
  sheets: number
  itemsPerSheet: number
  bytes: number
}

function drawCropMarks(
  trimLeft: number,
  trimBottom: number,
  trimW: number,
  trimH: number,
  bleedPt: number,
  sheetWpt: number,
  sheetHpt: number,
): string {
  const len = mmToPt(3)
  const gap = Math.max(mmToPt(1.5), bleedPt + mmToPt(0.5))
  const right = trimLeft + trimW
  const top = trimBottom + trimH

  const segs: [number, number, number, number][] = [
    // bottom-left
    [trimLeft - gap - len, trimBottom, trimLeft - gap, trimBottom],
    [trimLeft, trimBottom - gap - len, trimLeft, trimBottom - gap],
    // bottom-right
    [right + gap, trimBottom, right + gap + len, trimBottom],
    [right, trimBottom - gap - len, right, trimBottom - gap],
    // top-left
    [trimLeft - gap - len, top, trimLeft - gap, top],
    [trimLeft, top + gap, trimLeft, top + gap + len],
    // top-right
    [right + gap, top, right + gap + len, top],
    [right, top + gap, right, top + gap + len],
  ]

  const lines: string[] = ['0 0 0 RG 0.3 w']
  for (const [x1, y1, x2, y2] of segs) {
    if (
      Math.max(x1, x2) < 0 ||
      Math.min(x1, x2) > sheetWpt ||
      Math.max(y1, y2) < 0 ||
      Math.min(y1, y2) > sheetHpt
    ) {
      continue
    }
    lines.push(`${pdfNum(x1)} ${pdfNum(y1)} m ${pdfNum(x2)} ${pdfNum(y2)} l S`)
  }
  return lines.join('\n')
}

function drawRegistrationMark(cx: number, cy: number): string {
  const r = mmToPt(1.8)
  const arm = mmToPt(3.2)
  const k = 0.5523 * r
  return [
    '0 0 0 RG 0.35 w',
    `${pdfNum(cx - arm)} ${pdfNum(cy)} m ${pdfNum(cx + arm)} ${pdfNum(cy)} l S`,
    `${pdfNum(cx)} ${pdfNum(cy - arm)} m ${pdfNum(cx)} ${pdfNum(cy + arm)} l S`,
    `${pdfNum(cx - r)} ${pdfNum(cy)} m`,
    `${pdfNum(cx - r)} ${pdfNum(cy + k)} ${pdfNum(cx - k)} ${pdfNum(cy + r)} ${pdfNum(cx)} ${pdfNum(cy + r)} c`,
    `${pdfNum(cx + k)} ${pdfNum(cy + r)} ${pdfNum(cx + r)} ${pdfNum(cy + k)} ${pdfNum(cx + r)} ${pdfNum(cy)} c`,
    `${pdfNum(cx + r)} ${pdfNum(cy - k)} ${pdfNum(cx + k)} ${pdfNum(cy - r)} ${pdfNum(cx)} ${pdfNum(cy - r)} c`,
    `${pdfNum(cx - k)} ${pdfNum(cy - r)} ${pdfNum(cx - r)} ${pdfNum(cy - k)} ${pdfNum(cx - r)} ${pdfNum(cy)} c S`,
  ].join('\n')
}

/** Encode a single-line ASCII slug string safe for PDF standard Helvetica. */
function asciiSlug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ')
}

export async function exportImposedPdf(opts: ImposedPdfExportOptions): Promise<ImposedPdfExportResult> {
  if (!opts.pages.length) {
    throw new Error('Nenhuma página para exportar.')
  }

  const imposition = opts.imposition ?? computePrintImposition(opts.spec)
  if (!imposition.items.length || imposition.count <= 0) {
    throw new Error(
      imposition.errors[0] ?? 'A peça não cabe na folha selecionada com as margens atuais.',
    )
  }

  const pdf = new PdfWriter()
  const fonts = new PdfFontRegistry(pdf)
  opts.onProgress?.(0.08, 'Incorporando fontes vetoriais…')
  await fonts.build(collectTextFaces(opts.pages), opts.fontLadderIo ?? {})

  opts.onProgress?.(0.22, 'Carregando imagens da arte…')
  const images = await collectImages(opts.pages)
  const embedder = new PdfImageEmbedder(pdf)

  const slugFont = pdf.addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')

  const sheetWpt = mmToPt(opts.spec.sw)
  const sheetHpt = mmToPt(opts.spec.sh)
  const bleedPt = mmToPt(Math.max(0, opts.spec.bleedMm))
  const { widthMm: artWmm, heightMm: artHmm } = artboardSizeMm(opts.spec)
  const artWPt = mmToPt(artWmm)
  const artHPt = mmToPt(artHmm)

  const pagesTree = pdf.reserveObject()
  const sheetPageObjects: number[] = []

  for (let pIdx = 0; pIdx < opts.pages.length; pIdx++) {
    opts.onProgress?.(
      0.28 + (0.62 * pIdx) / opts.pages.length,
      `Impondo folha ${pIdx + 1} de ${opts.pages.length} (${imposition.count} up)…`,
    )

    const page = opts.pages[pIdx]
    const { width: pagePxW, height: pagePxH } = pageSize(page, opts.designWidth, opts.designHeight)
    const renderer = new VectorPageRenderer(
      pdf,
      fonts,
      embedder,
      { text: createBrowserTextIo(), images, pixelScale: opts.pixelScale ?? 2 },
      pagePxW,
      pagePxH,
    )
    const { ops, resources } = await renderer.renderPage(page)

    const formObj = pdf.addStreamObject(
      `/Type /XObject /Subtype /Form /FormType 1 /BBox [0 0 ${pdfNum(pagePxW)} ${pdfNum(pagePxH)}] /Resources ${resources}`,
      ops,
    )

    const sx = artWPt / pagePxW
    const sy = artHPt / pagePxH
    const sheetOps: string[] = []

    for (const item of imposition.items) {
      const trimLeftPt = mmToPt(item.x)
      const trimBottomPt = sheetHpt - mmToPt(item.y + item.h)
      const trimWPt = mmToPt(item.w)
      const trimHPt = mmToPt(item.h)

      // Clip to piece trim + bleed so adjacent placements never overlap.
      const clipX = trimLeftPt - bleedPt
      const clipY = trimBottomPt - bleedPt
      const clipW = trimWPt + bleedPt * 2
      const clipH = trimHPt + bleedPt * 2

      sheetOps.push('q')
      sheetOps.push(`${pdfNum(clipX)} ${pdfNum(clipY)} ${pdfNum(clipW)} ${pdfNum(clipH)} re W n`)

      if (item.angle === 90) {
        // -90 deg rotation: Form x (artWPt) maps to -y; Form y (artHPt) maps to +x.
        const tx = trimLeftPt - bleedPt
        const ty = trimBottomPt + trimHPt + bleedPt
        sheetOps.push(`0 ${pdfNum(-sx)} ${pdfNum(sy)} 0 ${pdfNum(tx)} ${pdfNum(ty)} cm`)
      } else {
        const tx = trimLeftPt - bleedPt
        const ty = trimBottomPt - bleedPt
        sheetOps.push(`${pdfNum(sx)} 0 0 ${pdfNum(sy)} ${pdfNum(tx)} ${pdfNum(ty)} cm`)
      }

      sheetOps.push('/Fm0 Do')
      sheetOps.push('Q')

      if (opts.spec.cropMarks) {
        sheetOps.push(
          drawCropMarks(trimLeftPt, trimBottomPt, trimWPt, trimHPt, bleedPt, sheetWpt, sheetHpt),
        )
      }
    }

    if (opts.spec.regMarks) {
      const midX = sheetWpt / 2
      const midY = sheetHpt / 2
      const edgeOffset = mmToPt(Math.max(4, Math.min(opts.spec.left, opts.spec.right, opts.spec.tail) / 2))
      if (opts.spec.tail >= 6) sheetOps.push(drawRegistrationMark(midX, sheetHpt - edgeOffset))
      if (opts.spec.grip >= 6) sheetOps.push(drawRegistrationMark(midX, edgeOffset))
      if (opts.spec.left >= 6) sheetOps.push(drawRegistrationMark(edgeOffset, midY))
      if (opts.spec.right >= 6) sheetOps.push(drawRegistrationMark(sheetWpt - edgeOffset, midY))
    }

    // Technical workshop slug along bottom grip margin
    const slugText = asciiSlug(
      `Folha DesignProd (IBD) | ${opts.title || 'Arte'} | Pag ${pIdx + 1}/${opts.pages.length} | Folha ${opts.spec.sw}x${opts.spec.sh}mm | Peca ${opts.spec.trimWidthMm}x${opts.spec.trimHeightMm}mm | ${imposition.count} up (${imposition.usage.toFixed(1)}%) | Sangria ${opts.spec.bleedMm}mm`,
    )
    sheetOps.push(
      `BT /SlugF 6.5 Tf 0.25 0.28 0.34 rg ${pdfNum(mmToPt(6))} ${pdfNum(mmToPt(3))} Td ${pdfTextString(slugText)} Tj ET`,
    )

    const content = pdf.addStreamObject('', sheetOps.join('\n'))
    const sheetResources = `<< /XObject << /Fm0 ${pdf.ref(formObj)} >> /Font << /SlugF ${pdf.ref(slugFont)} >> >>`
    sheetPageObjects.push(
      pdf.addObject(
        `<< /Type /Page /Parent ${pdf.ref(pagesTree)} /MediaBox [0 0 ${pdfNum(sheetWpt)} ${pdfNum(sheetHpt)}] /TrimBox [0 0 ${pdfNum(sheetWpt)} ${pdfNum(sheetHpt)}] /Resources ${sheetResources} /Contents ${pdf.ref(content)} >>`,
      ),
    )
  }

  pdf.defineObject(
    pagesTree,
    `<< /Type /Pages /Kids [${sheetPageObjects.map((p) => pdf.ref(p)).join(' ')}] /Count ${sheetPageObjects.length} >>`,
  )

  const catalog = pdf.addObject(`<< /Type /Catalog /Pages ${pdf.ref(pagesTree)} >>`)
  const info = pdf.addObject(
    `<< /Producer (Folha DesignProd) /Title ${pdfTextString(`${opts.title ?? 'Folha DesignProd'} - Imposto`)} >>`,
  )

  opts.onProgress?.(0.95, 'Finalizando PDF imposto…')
  const bytes = pdf.finalize(catalog, info)
  opts.onProgress?.(1, 'Concluído')

  return {
    blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    sheets: sheetPageObjects.length,
    itemsPerSheet: imposition.count,
    bytes: bytes.length,
  }
}

export function downloadImposedPdf(result: ImposedPdfExportResult, filename: string): void {
  const url = URL.createObjectURL(result.blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
