import { describe, expect, it } from 'vitest'
import { DEFAULT_PRINT_SPEC } from '@/lib/imposition/units'
import { createPage, createShapeElement, createTextElement } from '@/lib/types'
import { exportAdvancedImposedPdf, exportPrintReadyPdf } from './advanced-pdf'

describe('studio/advanced-pdf', () => {
  const samplePage = {
    ...createPage(),
    elements: [
      createShapeElement('rect', { x: 0, y: 0, width: 1134, height: 661, fill: '#f0c419' }),
      createTextElement({ x: 80, y: 80, width: 400, height: 60, text: 'IBD Cartão', fill: '#000000' }),
    ],
  }

  it('exports single-piece PDF/X-1a:2001 with %PDF-1.3 header, TrimBox, BleedBox, OutputIntent and CMYK operators', async () => {
    const res = await exportPrintReadyPdf({
      designWidth: 1134,
      designHeight: 661,
      pages: [samplePage],
      spec: { ...DEFAULT_PRINT_SPEC, enabled: true, dpi: 300, bleedMm: 3, trimWidthMm: 90, trimHeightMm: 50 },
      title: 'Cartao IBD',
      colorProfile: 'pdf-x1a',
      fontLadderIo: { lookupUrl: async () => null, fetchBytes: async () => null },
    })

    const text = new TextDecoder('latin1').decode(new Uint8Array(await res.blob.arrayBuffer()))
    expect(text.startsWith('%PDF-1.3')).toBe(true)
    expect(text).toContain('/GTS_PDFXVersion (PDF/X-1:2001)')
    expect(text).toContain('/GTS_PDFXConformance (PDF/X-1a:2001)')
    expect(text).toContain('/OutputIntent')
    expect(text).toContain('FOGRA39')
    expect(text).toContain('/TrimBox')
    expect(text).toContain('/BleedBox')
    expect(text).toContain('/Trapped /False')
    // K-only black + CMYK color bar operators present
    expect(text).toContain('0 0 0 1 k')
  })

  it('exports imposed SRA3 press sheet as PDF/X-4 with multiple ups and registration marks', async () => {
    const res = await exportAdvancedImposedPdf({
      designWidth: 1134,
      designHeight: 661,
      pages: [samplePage],
      spec: { ...DEFAULT_PRINT_SPEC, enabled: true, dpi: 300, bleedMm: 3, trimWidthMm: 90, trimHeightMm: 50 },
      title: 'Cartao Imposto',
      colorProfile: 'pdf-x4',
      fontLadderIo: { lookupUrl: async () => null, fetchBytes: async () => null },
    })

    const text = new TextDecoder('latin1').decode(new Uint8Array(await res.blob.arrayBuffer()))
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text).toContain('/GTS_PDFXVersion (PDF/X-4)')
    expect(res.itemsPerSheet).toBeGreaterThan(10)
    expect(text).toContain('up')
  })
})
