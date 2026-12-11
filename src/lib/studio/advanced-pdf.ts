import type { PageData } from '@/lib/types'
import { pageSize } from '@/lib/editor-utils'
import { collectImages } from '@/lib/video-export'
import { PdfWriter, pdfNum, pdfTextString } from '@/lib/pdf/pdf-writer'
import { PdfImageEmbedder } from '@/lib/pdf/image-embed'
import type { FontLadderIo } from '@/lib/pdf/fonts'
import { collectTextFaces, createBrowserTextIo, PdfFontRegistry } from '@/lib/pdf/text-ops'
import { VectorPageRenderer } from '@/lib/pdf/vector-page'
import { computePrintImposition } from '@/lib/imposition'
import type { ImpositionResult } from '@/lib/imposition/engine'
import { artboardSizeMm, mmToPt, pxToMm, type PrintSpec } from '@/lib/imposition/units'
import { convertPdfStreamRgbToCmyk } from './cmyk'

export type PdfColorProfile = 'standard-rgb' | 'pdf-x1a' | 'pdf-x4'

export interface PrintMarkOptions {
  cropMarks: boolean
  bleedMarks: boolean
  registrationMarks: boolean
  colorBars: boolean
  pageInfo: boolean
}

export const DEFAULT_PRINT_MARKS: PrintMarkOptions = {
  cropMarks: true,
  bleedMarks: false,
  registrationMarks: true,
  colorBars: true,
  pageInfo: true,
}

export interface AdvancedPdfOptions {
  designWidth: number
  designHeight: number
  pages: PageData[]
  spec: PrintSpec
  imposition?: ImpositionResult
  pixelScale?: number
  title?: string
  colorProfile?: PdfColorProfile
  marks?: Partial<PrintMarkOptions>
  fontLadderIo?: FontLadderIo
  onProgress?: (ratio: number, label: string) => void
}

export interface AdvancedPdfResult {
  blob: Blob
  pages: number
  itemsPerSheet: number
  bytes: number
  colorProfile: PdfColorProfile
}

function drawCropMarks(
  trimLeft: number,
  trimBottom: number,
  trimW: number,
  trimH: number,
  bleedPt: number,
  sheetWpt: number,
  sheetHpt: number,
  cmyk: boolean,
): string {
  const len = mmToPt(3)
  const gap = Math.max(mmToPt(1.5), bleedPt + mmToPt(0.5))
  const right = trimLeft + trimW
  const top = trimBottom + trimH

  const segs: [number, number, number, number][] = [
    [trimLeft - gap - len, trimBottom, trimLeft - gap, trimBottom],
    [trimLeft, trimBottom - gap - len, trimLeft, trimBottom - gap],
    [right + gap, trimBottom, right + gap + len, trimBottom],
    [right, trimBottom - gap - len, right, trimBottom - gap],
    [trimLeft - gap - len, top, trimLeft - gap, top],
    [trimLeft, top + gap, trimLeft, top + gap + len],
    [right + gap, top, right + gap + len, top],
    [right, top + gap, right, top + gap + len],
  ]

  const strokeColor = cmyk ? '0 0 0 1 K' : '0 0 0 RG'
  const lines: string[] = [`${strokeColor} 0.3 w`]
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

function drawBleedMarks(
  bleedLeft: number,
  bleedBottom: number,
  bleedW: number,
  bleedH: number,
  cmyk: boolean,
): string {
  const len = mmToPt(2.2)
  const right = bleedLeft + bleedW
  const top = bleedBottom + bleedH
  const strokeColor = cmyk ? '0.6 0 0 0.2 K' : '0.35 0.55 0.85 RG'
  return [
    `${strokeColor} 0.25 w [2 2] 0 d`,
    `${pdfNum(bleedLeft - len)} ${pdfNum(bleedBottom)} m ${pdfNum(bleedLeft)} ${pdfNum(bleedBottom)} l S`,
    `${pdfNum(right)} ${pdfNum(bleedBottom)} m ${pdfNum(right + len)} ${pdfNum(bleedBottom)} l S`,
    `${pdfNum(bleedLeft - len)} ${pdfNum(top)} m ${pdfNum(bleedLeft)} ${pdfNum(top)} l S`,
    `${pdfNum(right)} ${pdfNum(top)} m ${pdfNum(right + len)} ${pdfNum(top)} l S`,
    '[] 0 d',
  ].join('\n')
}

function drawRegistrationMark(cx: number, cy: number, cmyk: boolean): string {
  const r = mmToPt(1.8)
  const arm = mmToPt(3.2)
  const k = 0.5523 * r
  const stroke = cmyk ? '0 0 0 1 K' : '0 0 0 RG'
  return [
    `${stroke} 0.35 w`,
    `${pdfNum(cx - arm)} ${pdfNum(cy)} m ${pdfNum(cx + arm)} ${pdfNum(cy)} l S`,
    `${pdfNum(cx)} ${pdfNum(cy - arm)} m ${pdfNum(cx)} ${pdfNum(cy + arm)} l S`,
    `${pdfNum(cx - r)} ${pdfNum(cy)} m`,
    `${pdfNum(cx - r)} ${pdfNum(cy + k)} ${pdfNum(cx - k)} ${pdfNum(cy + r)} ${pdfNum(cx)} ${pdfNum(cy + r)} c`,
    `${pdfNum(cx + k)} ${pdfNum(cy + r)} ${pdfNum(cx + r)} ${pdfNum(cy + k)} ${pdfNum(cx + r)} ${pdfNum(cy)} c`,
    `${pdfNum(cx + r)} ${pdfNum(cy - k)} ${pdfNum(cx + k)} ${pdfNum(cy - r)} ${pdfNum(cx)} ${pdfNum(cy - r)} c`,
    `${pdfNum(cx - k)} ${pdfNum(cy - r)} ${pdfNum(cx - r)} ${pdfNum(cy - k)} ${pdfNum(cx - r)} ${pdfNum(cy)} c S`,
  ].join('\n')
}

export function drawCmykColorBar(
  x: number,
  y: number,
  patchSizePt = mmToPt(3.5),
  cmyk = true,
): string {
  const patches: { cmykOp: string; rgbOp: string }[] = [
    { cmykOp: '1 0 0 0 k', rgbOp: '0 0.68 0.94 rg' },     // Cyan
    { cmykOp: '0 1 0 0 k', rgbOp: '0.93 0 0.55 rg' },     // Magenta
    { cmykOp: '0 0 1 0 k', rgbOp: '1 0.95 0 rg' },        // Yellow
    { cmykOp: '0 0 0 1 k', rgbOp: '0 0 0 rg' },           // Black 100%
    { cmykOp: '1 1 0 0 k', rgbOp: '0.18 0.19 0.57 rg' },  // C+M
    { cmykOp: '0 1 1 0 k', rgbOp: '0.93 0.11 0.14 rg' },  // M+Y
    { cmykOp: '1 0 1 0 k', rgbOp: '0 0.65 0.32 rg' },     // C+Y
    { cmykOp: '0 0 0 0.75 k', rgbOp: '0.25 0.25 0.25 rg' },
    { cmykOp: '0 0 0 0.5 k', rgbOp: '0.5 0.5 0.5 rg' },
    { cmykOp: '0 0 0 0.25 k', rgbOp: '0.75 0.75 0.75 rg' },
  ]
  const ops: string[] = ['q']
  const stroke = cmyk ? '0 0 0 0.5 K' : '0.4 0.4 0.4 RG'
  ops.push(`${stroke} 0.2 w`)
  patches.forEach((p, idx) => {
    const px = x + idx * patchSizePt
    ops.push(cmyk ? p.cmykOp : p.rgbOp)
    ops.push(`${pdfNum(px)} ${pdfNum(y)} ${pdfNum(patchSizePt)} ${pdfNum(patchSizePt)} re B`)
  })
  ops.push('Q')
  return ops.join('\n')
}

function asciiSlug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ')
}

function addPdfXMetadataObjects(
  pdf: PdfWriter,
  profile: PdfColorProfile,
  title: string,
): { catalogExtra: string; infoDict: string } {
  const producer = `Folha DesignProd`
  const safeTitle = pdfTextString(title || 'Folha DesignProd')
  if (profile === 'standard-rgb') {
    return {
      catalogExtra: '',
      infoDict: `<< /Producer (${producer}) /Title ${safeTitle} >>`,
    }
  }

  const version = profile === 'pdf-x1a' ? 'PDF/X-1:2001' : 'PDF/X-4'
  const conformance = profile === 'pdf-x1a' ? '/GTS_PDFXConformance (PDF/X-1a:2001) ' : ''
  const outputIntent = pdf.addObject(
    `<< /Type /OutputIntent /S /GTS_PDFX /OutputConditionIdentifier (FOGRA39) /OutputCondition (ISO Coated v2 (FOGRA39L)) /RegistryName (http://www.color.org) /Info (Coated FOGRA39 CMYK) >>`,
  )

  const xmp = [
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about="" xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/">',
    `<pdfxid:GTS_PDFXVersion>${version}</pdfxid:GTS_PDFXVersion>`,
    '<pdf:Trapped>False</pdf:Trapped>',
    '<xmpMM:VersionID>1</xmpMM:VersionID>',
    '</rdf:Description>',
    '</rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('')
  const xmpObj = pdf.addStreamObject('/Type /Metadata /Subtype /XML', xmp)

  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const pdfDate = `D:${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`

  return {
    catalogExtra: `/OutputIntents [${pdf.ref(outputIntent)}] /Metadata ${pdf.ref(xmpObj)}`,
    infoDict: `<< /Producer (${producer}) /Title ${safeTitle} /GTS_PDFXVersion (${version}) ${conformance}/Trapped /False /CreationDate (${pdfDate}) /ModDate (${pdfDate}) >>`,
  }
}

function finalizeWithPdfVersion(
  pdf: PdfWriter,
  catalog: number,
  info: number,
  profile: PdfColorProfile,
): Uint8Array {
  const bytes = pdf.finalize(catalog, info)
  if (profile === 'pdf-x1a') {
    // Patch "%PDF-1.4" -> "%PDF-1.3" for strict PDF/X-1a:2001 compliance
    bytes[5] = 0x31
    bytes[7] = 0x33
  }
  return bytes
}

export async function exportPrintReadyPdf(
  opts: AdvancedPdfOptions,
): Promise<AdvancedPdfResult> {
  if (!opts.pages.length) {
    throw new Error('Nenhuma página para exportar.')
  }
  const profile: PdfColorProfile = opts.colorProfile ?? 'pdf-x1a'
  const cmykMode = profile !== 'standard-rgb'
  const marks: PrintMarkOptions = { ...DEFAULT_PRINT_MARKS, ...opts.marks }

  const pdf = new PdfWriter()
  const fonts = new PdfFontRegistry(pdf)
  opts.onProgress?.(0.08, 'Incorporando fontes vetoriais…')
  await fonts.build(collectTextFaces(opts.pages), opts.fontLadderIo ?? {})

  opts.onProgress?.(0.22, 'Carregando imagens…')
  const images = await collectImages(opts.pages)
  const embedder = new PdfImageEmbedder(pdf)
  const slugFont = pdf.addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')

  const marginPt = mmToPt(marks.cropMarks || marks.registrationMarks || marks.colorBars ? 12 : 0)
  const pagesTree = pdf.reserveObject()
  const pageObjects: number[] = []

  for (let i = 0; i < opts.pages.length; i++) {
    opts.onProgress?.(0.28 + (0.62 * i) / opts.pages.length, `Renderizando página ${i + 1}/${opts.pages.length}…`)
    const page = opts.pages[i]!
    const { width: pagePxW, height: pagePxH } = pageSize(page, opts.designWidth, opts.designHeight)
    const renderer = new VectorPageRenderer(
      pdf,
      fonts,
      embedder,
      { text: createBrowserTextIo(), images, pixelScale: opts.pixelScale ?? 2 },
      pagePxW,
      pagePxH,
    )
    const rendered = await renderer.renderPage(page)
    const formOps = cmykMode
      ? convertPdfStreamRgbToCmyk(rendered.ops, { forceBlackKOnly: true })
      : rendered.ops
    const formObj = pdf.addStreamObject(
      `/Type /XObject /Subtype /Form /FormType 1 /BBox [0 0 ${pdfNum(pagePxW)} ${pdfNum(pagePxH)}] /Resources ${rendered.resources}`,
      formOps,
    )

    const artMm = opts.spec.enabled
      ? artboardSizeMm(opts.spec)
      : { widthMm: pxToMm(pagePxW, opts.spec.dpi), heightMm: pxToMm(pagePxH, opts.spec.dpi) }
    const artWpt = mmToPt(artMm.widthMm)
    const artHpt = mmToPt(artMm.heightMm)
    const bleedPt = opts.spec.enabled ? mmToPt(Math.max(0, opts.spec.bleedMm)) : 0
    const mediaWpt = artWpt + marginPt * 2
    const mediaHpt = artHpt + marginPt * 2

    const sx = artWpt / pagePxW
    const sy = artHpt / pagePxH
    const trimLeft = marginPt + bleedPt
    const trimBottom = marginPt + bleedPt
    const trimW = Math.max(4, artWpt - bleedPt * 2)
    const trimH = Math.max(4, artHpt - bleedPt * 2)

    const pageOps: string[] = [
      'q',
      `${pdfNum(marginPt)} ${pdfNum(marginPt)} ${pdfNum(artWpt)} ${pdfNum(artHpt)} re W n`,
      `${pdfNum(sx)} 0 0 ${pdfNum(sy)} ${pdfNum(marginPt)} ${pdfNum(marginPt)} cm`,
      '/Fm0 Do',
      'Q',
    ]

    if (marks.cropMarks) {
      pageOps.push(drawCropMarks(trimLeft, trimBottom, trimW, trimH, bleedPt, mediaWpt, mediaHpt, cmykMode))
    }
    if (marks.bleedMarks && bleedPt > 0) {
      pageOps.push(drawBleedMarks(marginPt, marginPt, artWpt, artHpt, cmykMode))
    }
    if (marks.registrationMarks && marginPt >= mmToPt(6)) {
      pageOps.push(drawRegistrationMark(mediaWpt / 2, mediaHpt - mmToPt(5), cmykMode))
      pageOps.push(drawRegistrationMark(mediaWpt / 2, mmToPt(5), cmykMode))
    }
    if (marks.colorBars && marginPt >= mmToPt(6)) {
      pageOps.push(drawCmykColorBar(marginPt + mmToPt(2), mediaHpt - mmToPt(6), mmToPt(3.2), cmykMode))
    }
    if (marks.pageInfo && marginPt >= mmToPt(6)) {
      const slug = asciiSlug(
        `Folha DesignProd | ${opts.title || 'Arte'} | ${artMm.widthMm.toFixed(1)}x${artMm.heightMm.toFixed(1)}mm | ${profile.toUpperCase()}`,
      )
      const colorOp = cmykMode ? '0 0 0 0.85 k' : '0.2 0.22 0.28 rg'
      pageOps.push(`BT /SlugF 6.5 Tf ${colorOp} ${pdfNum(marginPt)} ${pdfNum(mmToPt(3))} Td ${pdfTextString(slug)} Tj ET`)
    }

    const content = pdf.addStreamObject('', pageOps.join('\n'))
    const resources = `<< /XObject << /Fm0 ${pdf.ref(formObj)} >> /Font << /SlugF ${pdf.ref(slugFont)} >> >>`
    pageObjects.push(
      pdf.addObject(
        `<< /Type /Page /Parent ${pdf.ref(pagesTree)} /MediaBox [0 0 ${pdfNum(mediaWpt)} ${pdfNum(mediaHpt)}] /BleedBox [${pdfNum(marginPt)} ${pdfNum(marginPt)} ${pdfNum(marginPt + artWpt)} ${pdfNum(marginPt + artHpt)}] /TrimBox [${pdfNum(trimLeft)} ${pdfNum(trimBottom)} ${pdfNum(trimLeft + trimW)} ${pdfNum(trimBottom + trimH)}] /Resources ${resources} /Contents ${pdf.ref(content)} >>`,
      ),
    )
  }

  pdf.defineObject(
    pagesTree,
    `<< /Type /Pages /Kids [${pageObjects.map((p) => pdf.ref(p)).join(' ')}] /Count ${pageObjects.length} >>`,
  )
  const meta = addPdfXMetadataObjects(pdf, profile, `${opts.title ?? 'Folha DesignProd'}`)
  const catalog = pdf.addObject(`<< /Type /Catalog /Pages ${pdf.ref(pagesTree)} ${meta.catalogExtra} >>`)
  const info = pdf.addObject(meta.infoDict)

  opts.onProgress?.(0.95, 'Finalizando PDF…')
  const bytes = finalizeWithPdfVersion(pdf, catalog, info, profile)
  opts.onProgress?.(1, 'Concluído')

  return {
    blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    pages: pageObjects.length,
    itemsPerSheet: 1,
    bytes: bytes.length,
    colorProfile: profile,
  }
}

export async function exportAdvancedImposedPdf(
  opts: AdvancedPdfOptions,
): Promise<AdvancedPdfResult> {
  if (!opts.pages.length) {
    throw new Error('Nenhuma página para exportar.')
  }
  const imposition = opts.imposition ?? computePrintImposition(opts.spec)
  if (!imposition.items.length || imposition.count <= 0) {
    throw new Error(
      imposition.errors[0] ?? 'A peça não cabe na folha selecionada com as margens atuais.',
    )
  }

  const profile: PdfColorProfile = opts.colorProfile ?? 'pdf-x1a'
  const cmykMode = profile !== 'standard-rgb'
  const marks: PrintMarkOptions = {
    cropMarks: opts.marks?.cropMarks ?? opts.spec.cropMarks,
    bleedMarks: opts.marks?.bleedMarks ?? false,
    registrationMarks: opts.marks?.registrationMarks ?? opts.spec.regMarks,
    colorBars: opts.marks?.colorBars ?? true,
    pageInfo: opts.marks?.pageInfo ?? true,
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

    const page = opts.pages[pIdx]!
    const { width: pagePxW, height: pagePxH } = pageSize(page, opts.designWidth, opts.designHeight)
    const renderer = new VectorPageRenderer(
      pdf,
      fonts,
      embedder,
      { text: createBrowserTextIo(), images, pixelScale: opts.pixelScale ?? 2 },
      pagePxW,
      pagePxH,
    )
    const rendered = await renderer.renderPage(page)
    const formOps = cmykMode
      ? convertPdfStreamRgbToCmyk(rendered.ops, { forceBlackKOnly: true })
      : rendered.ops

    const formObj = pdf.addStreamObject(
      `/Type /XObject /Subtype /Form /FormType 1 /BBox [0 0 ${pdfNum(pagePxW)} ${pdfNum(pagePxH)}] /Resources ${rendered.resources}`,
      formOps,
    )

    const sx = artWPt / pagePxW
    const sy = artHPt / pagePxH
    const sheetOps: string[] = []

    for (const item of imposition.items) {
      const trimLeftPt = mmToPt(item.x)
      const trimBottomPt = sheetHpt - mmToPt(item.y + item.h)
      const trimWPt = mmToPt(item.w)
      const trimHPt = mmToPt(item.h)

      const clipX = trimLeftPt - bleedPt
      const clipY = trimBottomPt - bleedPt
      const clipW = trimWPt + bleedPt * 2
      const clipH = trimHPt + bleedPt * 2

      sheetOps.push('q')
      sheetOps.push(`${pdfNum(clipX)} ${pdfNum(clipY)} ${pdfNum(clipW)} ${pdfNum(clipH)} re W n`)

      if (item.angle === 90) {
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

      if (marks.cropMarks) {
        sheetOps.push(
          drawCropMarks(trimLeftPt, trimBottomPt, trimWPt, trimHPt, bleedPt, sheetWpt, sheetHpt, cmykMode),
        )
      }
      if (marks.bleedMarks && bleedPt > 0) {
        sheetOps.push(drawBleedMarks(clipX, clipY, clipW, clipH, cmykMode))
      }
    }

    if (marks.registrationMarks) {
      const midX = sheetWpt / 2
      const midY = sheetHpt / 2
      const edgeOffset = mmToPt(Math.max(4, Math.min(opts.spec.left, opts.spec.right, opts.spec.tail) / 2))
      if (opts.spec.tail >= 6) sheetOps.push(drawRegistrationMark(midX, sheetHpt - edgeOffset, cmykMode))
      if (opts.spec.grip >= 6) sheetOps.push(drawRegistrationMark(midX, edgeOffset, cmykMode))
      if (opts.spec.left >= 6) sheetOps.push(drawRegistrationMark(edgeOffset, midY, cmykMode))
      if (opts.spec.right >= 6) sheetOps.push(drawRegistrationMark(sheetWpt - edgeOffset, midY, cmykMode))
    }

    if (marks.colorBars && opts.spec.tail >= 6) {
      sheetOps.push(drawCmykColorBar(mmToPt(Math.max(6, opts.spec.left)), sheetHpt - mmToPt(Math.max(5.5, opts.spec.tail * 0.65)), mmToPt(3.2), cmykMode))
    }

    if (marks.pageInfo) {
      const slugText = asciiSlug(
        `Folha DesignProd (IBD) | ${opts.title || 'Arte'} | Pag ${pIdx + 1}/${opts.pages.length} | Folha ${opts.spec.sw}x${opts.spec.sh}mm | Peca ${opts.spec.trimWidthMm}x${opts.spec.trimHeightMm}mm | ${imposition.count} up (${imposition.usage.toFixed(1)}%) | ${profile.toUpperCase()}`,
      )
      const slugColor = cmykMode ? '0 0 0 0.85 k' : '0.25 0.28 0.34 rg'
      sheetOps.push(
        `BT /SlugF 6.5 Tf ${slugColor} ${pdfNum(mmToPt(6))} ${pdfNum(mmToPt(3))} Td ${pdfTextString(slugText)} Tj ET`,
      )
    }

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

  const meta = addPdfXMetadataObjects(pdf, profile, `${opts.title ?? 'Folha DesignProd'} - Imposto`)
  const catalog = pdf.addObject(`<< /Type /Catalog /Pages ${pdf.ref(pagesTree)} ${meta.catalogExtra} >>`)
  const info = pdf.addObject(meta.infoDict)

  opts.onProgress?.(0.95, 'Finalizando PDF imposto…')
  const bytes = finalizeWithPdfVersion(pdf, catalog, info, profile)
  opts.onProgress?.(1, 'Concluído')

  return {
    blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    pages: sheetPageObjects.length,
    itemsPerSheet: imposition.count,
    bytes: bytes.length,
    colorProfile: profile,
  }
}
