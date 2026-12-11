import { describe, expect, it } from 'vitest'
import { DEFAULT_PRINT_SPEC } from '@/lib/imposition/units'
import { createShapeElement } from '@/lib/types'
import {
  alignToTrimEdgePatch,
  buildStepAndRepeatElements,
  centerInTrimPatch,
  fitToBleedPatch,
} from './vector-ops'

describe('studio/vector-ops', () => {
  const spec = { ...DEFAULT_PRINT_SPEC, enabled: true, dpi: 300 as const, bleedMm: 3, safeMarginMm: 4 }
  // 90x50mm + 3mm bleed => 96x56mm => 1134x661 px at 300 DPI; bleed = 35px, safe = 47px

  it('fits element to full bleed and centers within trim bounds', () => {
    expect(fitToBleedPatch(1134, 661)).toEqual({
      x: 0,
      y: 0,
      width: 1134,
      height: 661,
      rotation: 0,
    })

    const centered = centerInTrimPatch({ width: 200, height: 100 }, 1134, 661, spec)
    expect(centered.x).toBe(Math.round(35 + (1134 - 70 - 200) / 2))
    expect(centered.y).toBe(Math.round(35 + (661 - 70 - 100) / 2))
  })

  it('aligns to trim or safe margin edges accurately', () => {
    const el = { x: 200, y: 200, width: 100, height: 50 }
    expect(alignToTrimEdgePatch(el, 'left', 1134, 661, spec, false)).toEqual({ x: 35 })
    expect(alignToTrimEdgePatch(el, 'left', 1134, 661, spec, true)).toEqual({ x: 82 })
    expect(alignToTrimEdgePatch(el, 'bottom', 1134, 661, spec, false)).toEqual({ y: 661 - 35 - 50 })
  })

  it('generates step-and-repeat grid clones excluding origin cell (0,0)', () => {
    const src = createShapeElement('rect', { x: 10, y: 20, width: 50, height: 30 })
    const copies = buildStepAndRepeatElements([src], { cols: 3, rows: 2, gapX: 10, gapY: 5 })
    expect(copies).toHaveLength(5)
    expect(copies.every((c) => c.id !== src.id)).toBe(true)
    expect(copies[0]).toMatchObject({ x: 70, y: 20 })
    expect(copies[2]).toMatchObject({ x: 10, y: 55 })
  })
})
