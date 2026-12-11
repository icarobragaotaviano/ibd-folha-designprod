import { describe, expect, it } from 'vitest'
import { DEFAULT_PRINT_SPEC } from '@/lib/imposition/units'
import { computeResizeSnap, computeSmartSnap, formatDocMeasure } from './smart-guides'

describe('studio/smart-guides', () => {
  it('snaps to print trim lines when printSpec is enabled and labels them as corte', () => {
    const printSpec = { ...DEFAULT_PRINT_SPEC, enabled: true, dpi: 300 as const, bleedMm: 3, safeMarginMm: 4 }
    // bleedPx at 300 DPI = round(3 * 300 / 25.4) = 35px
    const res = computeSmartSnap(
      { x: 37, y: 100, width: 200, height: 100 },
      [],
      {
        pageWidth: 1134,
        pageHeight: 661,
        zoom: 1,
        printSpec,
        snapToPrintGuides: true,
      },
    )
    expect(res.dx).toBe(-2)
    expect(res.guides[0]).toMatchObject({ axis: 'x', position: 35, kind: 'trim', label: 'corte' })
  })

  it('scales snap tolerance inversely with zoom', () => {
    // At zoom=2, screen 7px tolerance = 3.5 page px -> 5px delta should NOT snap
    const atZoom2 = computeSmartSnap(
      { x: 305, y: 100, width: 100, height: 100 },
      [{ x: 300, y: 300, width: 100, height: 100 }],
      { pageWidth: 1000, pageHeight: 1000, zoom: 2 },
    )
    expect(atZoom2.dx).toBe(0)

    // At zoom=0.5, screen 7px tolerance = 14 page px -> 10px delta SHOULD snap
    const atZoomHalf = computeSmartSnap(
      { x: 310, y: 100, width: 100, height: 100 },
      [{ x: 300, y: 300, width: 100, height: 100 }],
      { pageWidth: 1000, pageHeight: 1000, zoom: 0.5 },
    )
    expect(atZoomHalf.dx).toBe(-10)
    expect(atZoomHalf.guides[0]).toMatchObject({ kind: 'object', start: 100, end: 400 })
  })

  it('detects equal spacing between two sibling objects and formats in mm when print mode is active', () => {
    const others = [
      { x: 100, y: 100, width: 100, height: 80 },
      { x: 400, y: 100, width: 100, height: 80 },
    ]
    // Free space between x=200 and x=400 is 200. For moving width=100, centered X is 250 (50px gaps).
    const res = computeSmartSnap(
      { x: 253, y: 100, width: 100, height: 80 },
      others,
      {
        pageWidth: 1000,
        pageHeight: 1000,
        zoom: 1,
        printSpec: { ...DEFAULT_PRINT_SPEC, enabled: true, dpi: 300 },
      },
    )
    expect(res.dx).toBe(-3)
    expect(res.spacings).toHaveLength(2)
    expect(res.spacings[0]!.gapPx).toBe(50)
    expect(res.spacings[0]!.label).toContain('mm')
  })

  it('snaps active resize edge in computeResizeSnap', () => {
    const resized = computeResizeSnap(
      { x: 100, y: 100, width: 200, height: 100 },
      { x: 100, y: 100, width: 298, height: 100 },
      [{ x: 400, y: 50, width: 80, height: 200 }],
      { pageWidth: 1000, pageHeight: 1000, zoom: 1 },
    )
    expect(resized.box.width).toBe(300)
    expect(resized.guides).toHaveLength(1)
  })

  it('formats document measurements in mm or px', () => {
    expect(formatDocMeasure(118, { enabled: true, dpi: 300 })).toBe('10.0 mm')
    expect(formatDocMeasure(118.4, { enabled: false, dpi: 300 })).toBe('118 px')
  })
})
