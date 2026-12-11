import { describe, expect, it } from 'vitest'
import {
  cmykToHex,
  convertPdfStreamRgbToCmyk,
  formatCmyk,
  hexToCmyk,
  isInkCoverageHigh,
  totalInkCoverage,
} from './cmyk'

describe('studio/cmyk', () => {
  it('converts black with forceBlackKOnly to pure 100% K (C0 M0 Y0 K100)', () => {
    const black = hexToCmyk('#000000', { forceBlackKOnly: true })
    expect(black).toEqual({ c: 0, m: 0, y: 0, k: 1 })
    expect(formatCmyk(black)).toBe('C0 M0 Y0 K100')
    expect(totalInkCoverage(black)).toBe(100)
    expect(isInkCoverageHigh(black)).toBe(false)
  })

  it('converts primary & brand colors accurately and roundtrips cleanly', () => {
    const yellow = hexToCmyk('#f0c419')
    expect(yellow.c).toBe(0)
    expect(yellow.k).toBeLessThan(0.1)
    expect(cmykToHex(yellow)).toBe('#F0C419')

    const cyan = hexToCmyk('#00FFFF')
    expect(formatCmyk(cyan)).toBe('C100 M0 Y0 K0')
  })

  it('converts PDF RGB fill and stroke operators to DeviceCMYK k/K', () => {
    const rgbStream = 'q\n0 0 0 rg\n0.9412 0.7686 0.098 RG\n0 0 100 50 re f\nQ'
    const cmykStream = convertPdfStreamRgbToCmyk(rgbStream, { forceBlackKOnly: true })
    expect(cmykStream).toContain('0 0 0 1 k')
    expect(cmykStream).toContain(' K')
    expect(cmykStream).not.toMatch(/\srg\b/)
    expect(cmykStream).not.toMatch(/\sRG\b/)
  })
})
