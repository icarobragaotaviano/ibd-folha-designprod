import { describe, expect, it } from 'vitest'
import type { FontLadderIo } from '@/lib/pdf/fonts'
import type { PageData } from '@/lib/types'
import {
  artboardSizePx,
  checkCanvasImagesDpi,
  computePrintImposition,
  DEFAULT_PRINT_SPEC,
  mmToPt,
  mmToPx,
  pxToMm,
  suggestSheetsForSpec,
  type PrintSpec,
} from './index'
import { exportImposedPdf } from './imposed-pdf'

const noopFontIo: FontLadderIo = {
  lookupUrl: async () => null,
  fetchBytes: async () => null,
}

describe('imposition physical units & engine bridge', () => {
  it('converts mm ↔ px at 300 DPI and mm → pt accurately', () => {
    expect(mmToPx(25.4, 300)).toBe(300)
    expect(pxToMm(300, 300)).toBeCloseTo(25.4, 4)
    expect(mmToPt(25.4)).toBeCloseTo(72, 4)
    const art = artboardSizePx({ trimWidthMm: 90, trimHeightMm: 50, bleedMm: 3, dpi: 300 })
    // 96 mm × 56 mm at 300 DPI
    expect(art.width).toBe(mmToPx(96, 300))
    expect(art.height).toBe(mmToPx(56, 300))
  })

  it('computes 21-up for 90×50mm on SRA3 and higher count with mixed 0°+90°', () => {
    const base: PrintSpec = {
      ...DEFAULT_PRINT_SPEC,
      enabled: true,
      sw: 320,
      sh: 450,
      trimWidthMm: 90,
      trimHeightMm: 50,
      bleedMm: 3,
      orientation: 'portrait',
    }
    const portrait = computePrintImposition(base)
    expect(portrait.count).toBe(21)
    expect(portrait.items).toHaveLength(21)

    const mixed = computePrintImposition({ ...base, orientation: 'mixed' })
    expect(mixed.count).toBeGreaterThanOrEqual(22)
    expect(mixed.items.some((i) => i.angle === 90)).toBe(true)
  })

  it('ranks sheet suggestions for a business card', () => {
    const res = suggestSheetsForSpec({
      trimWidthMm: 90,
      trimHeightMm: 50,
      bleedMm: 3,
      gapX: 0,
      gapY: 0,
      qty: 1000,
    })
    expect(res.suggestions.length).toBeGreaterThan(3)
    expect(res.topRecommendation).not.toBeNull()
    expect(res.topRecommendation!.count).toBeGreaterThan(0)
  })

  it('flags low-DPI raster images during print preflight', () => {
    const art = artboardSizePx(DEFAULT_PRINT_SPEC)
    const page: PageData = {
      id: 'p1',
      background: { type: 'solid', color: '#FFFFFF' },
      elements: [
        {
          id: 'img-low',
          type: 'image',
          name: 'Logo Baixa',
          x: 0,
          y: 0,
          width: art.width, // ~96 mm printed
          height: art.height,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          shadow: { enabled: false, color: '#000000', blur: 0, offsetX: 0, offsetY: 0 },
          radius: 0,
          src: 'data:image/png;base64,iVBORw0KGgo=',
          naturalWidth: 300, // ~79 DPI over 96mm
          naturalHeight: 175,
        },
        {
          id: 'img-med',
          type: 'image',
          name: 'Foto Média',
          x: 0,
          y: 0,
          width: art.width,
          height: art.height,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          shadow: { enabled: false, color: '#000000', blur: 0, offsetX: 0, offsetY: 0 },
          radius: 0,
          src: 'data:image/png;base64,iVBORw0KGgo=',
          naturalWidth: 760, // ~201 DPI over 96mm
          naturalHeight: 443,
        },
      ],
    }

    const findings = checkCanvasImagesDpi([page], { enabled: true, dpi: 300 })
    expect(findings).toHaveLength(2)
    expect(findings[0].severity).toBe('error')
    expect(findings[1].severity).toBe('warn')
  })
})

describe('exportImposedPdf', () => {
  it('emits a valid vector PDF with Form XObject imposition, crop marks, and Folha DesignProd producer', async () => {
    const spec: PrintSpec = {
      ...DEFAULT_PRINT_SPEC,
      enabled: true,
      sw: 320,
      sh: 450,
      trimWidthMm: 90,
      trimHeightMm: 50,
      bleedMm: 3,
      orientation: 'mixed',
      cropMarks: true,
      regMarks: true,
    }
    const art = artboardSizePx(spec)
    const page: PageData = {
      id: 'p1',
      background: { type: 'solid', color: '#FFFFFF' },
      elements: [
        {
          id: 'rect1',
          type: 'rect',
          name: 'Fundo',
          x: 0,
          y: 0,
          width: art.width,
          height: art.height,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          shadow: { enabled: false, color: '#000000', blur: 0, offsetX: 0, offsetY: 0 },
          fill: '#20232a',
          stroke: '',
          strokeWidth: 0,
          cornerRadius: 0,
        },
        {
          id: 'txt1',
          type: 'text',
          name: 'Título',
          x: 80,
          y: 80,
          width: 400,
          height: 80,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          shadow: { enabled: false, color: '#000000', blur: 0, offsetX: 0, offsetY: 0 },
          text: 'IBD Cartão',
          fontSize: 48,
          fontFamily: 'Inter',
          fill: '#f0c419',
          align: 'left',
          bold: true,
          italic: false,
          underline: false,
          strike: false,
          uppercase: false,
          letterSpacing: 0,
          lineHeight: 1.2,
        },
      ],
    }

    const out = await exportImposedPdf({
      designWidth: art.width,
      designHeight: art.height,
      pages: [page],
      spec,
      title: 'Cartão IBD',
      fontLadderIo: noopFontIo,
    })

    expect(out.sheets).toBe(1)
    expect(out.itemsPerSheet).toBeGreaterThanOrEqual(22)

    const text = await out.blob.text()
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text).toContain('/Producer (Folha DesignProd)')
    expect(text).toContain('/Subtype /Form')
    expect(text).toContain('/Fm0 Do')
    expect(text).toContain('/SlugF')
    // SRA3 in pt: 320mm = 907.0866 pt, 450mm = 1275.5906 pt
    expect(text).toContain('/MediaBox [0 0 907.0866 1275.5906]')
  })
})
