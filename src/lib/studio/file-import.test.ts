// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  parseEpsBoundingBox,
  parseSvgLengthToMm,
  parseSvgLengthToPx,
  parseSvgToElements,
} from './file-import'

describe('studio/file-import', () => {
  it('converts physical SVG lengths to px and mm cleanly', () => {
    expect(parseSvgLengthToMm('90mm')).toBe(90)
    expect(parseSvgLengthToMm('5cm')).toBe(50)
    expect(Math.round(parseSvgLengthToPx('90mm', 300)!)).toBe(1063)
    expect(parseSvgLengthToPx('200px', 300)).toBe(200)
  })

  it('parses SVG rectangles, circles, lines, paths and text into editable canvas elements', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="90mm" height="50mm" viewBox="0 0 90 50">
        <g transform="translate(5, 5)">
          <rect id="fundo" x="0" y="0" width="80" height="40" rx="2" fill="#181a1f" stroke="#f0c419" stroke-width="1" />
          <circle cx="20" cy="20" r="8" fill="#68a8e8" />
          <path d="M 40 10 L 60 10 L 50 30 Z" fill="#f0c419" />
          <text x="10" y="32" font-size="6" font-weight="bold" fill="#ffffff">IBD FOLHA</text>
        </g>
      </svg>
    `
    const res = parseSvgToElements(svg, { targetDpi: 300 })
    expect(res.widthMm).toBe(90)
    expect(res.heightMm).toBe(50)
    expect(res.hasComplexFeatures).toBe(false)
    expect(res.elements.map((e) => e.type)).toEqual(['rect', 'ellipse', 'path', 'text'])
    expect(res.elements[3]).toMatchObject({ type: 'text', text: 'IBD FOLHA', bold: true })
  })

  it('flags SVGs with complex filters/gradients so caller can offer 300 DPI rasterization', () => {
    const complexSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
        <defs><linearGradient id="g"><stop offset="0" stop-color="#000"/></linearGradient></defs>
        <rect x="0" y="0" width="100" height="100" fill="url(#g)" />
      </svg>
    `
    const res = parseSvgToElements(complexSvg)
    expect(res.hasComplexFeatures).toBe(true)
  })

  it('reads HiResBoundingBox and BoundingBox from EPS headers', () => {
    const eps = `%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 255 142\n%%HiResBoundingBox: 0 0 255.1181 141.7323\n%%EOF`
    const box = parseEpsBoundingBox(eps)
    expect(box).not.toBeNull()
    expect(box!.widthMm).toBeCloseTo(90, 0)
    expect(box!.heightMm).toBeCloseTo(50, 0)
  })
})
