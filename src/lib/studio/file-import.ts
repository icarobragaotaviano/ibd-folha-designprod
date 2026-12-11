import {
  DEFAULT_PRINT_SPEC,
  MM_PER_INCH,
  MM_TO_PT,
  mmToPx,
  ptToMm,
  type PrintDpi,
  type PrintSpec,
} from '@/lib/imposition/units'
import {
  createImageElement,
  createLineElement,
  createPage,
  createShapeElement,
  createTextElement,
  type AnyElement,
  type PageData,
} from '@/lib/types'
import { inspectRasterDpi } from './raster-dpi'

export interface ImportedDesignResult {
  kind: 'document' | 'elements'
  name: string
  format: string
  widthPx: number
  heightPx: number
  pages: PageData[]
  detectedPrintSpec?: Partial<PrintSpec>
  summary: string
  warnings: string[]
}

export interface ParsedSvgResult {
  elements: AnyElement[]
  widthPx: number
  heightPx: number
  widthMm: number | null
  heightMm: number | null
  hasComplexFeatures: boolean
}

export function parseSvgLengthToPx(value: string | null | undefined, dpi = 96): number | null {
  if (!value) return null
  const m = /^\s*(-?(?:\d*\.\d+|\d+))\s*([a-z%]*)\s*$/i.exec(value)
  if (!m) return null
  const num = Number(m[1])
  if (!Number.isFinite(num) || num <= 0) return null
  const unit = (m[2] || 'px').toLowerCase()
  switch (unit) {
    case 'px':
    case '':
      return num
    case 'mm':
      return (num * dpi) / MM_PER_INCH
    case 'cm':
      return (num * 10 * dpi) / MM_PER_INCH
    case 'in':
      return num * dpi
    case 'pt':
      return (num * dpi) / 72
    case 'pc':
      return (num * 12 * dpi) / 72
    default:
      return null
  }
}

export function parseSvgLengthToMm(value: string | null | undefined): number | null {
  if (!value) return null
  const m = /^\s*(-?(?:\d*\.\d+|\d+))\s*([a-z%]+)\s*$/i.exec(value)
  if (!m) return null
  const num = Number(m[1])
  if (!Number.isFinite(num) || num <= 0) return null
  const unit = m[2]!.toLowerCase()
  switch (unit) {
    case 'mm':
      return num
    case 'cm':
      return num * 10
    case 'in':
      return num * MM_PER_INCH
    case 'pt':
      return ptToMm(num)
    case 'pc':
      return ptToMm(num * 12)
    default:
      return null
  }
}

function parseTransformAttr(raw: string | null): { tx: number; ty: number; sx: number; sy: number } {
  if (!raw) return { tx: 0, ty: 0, sx: 1, sy: 1 }
  let tx = 0
  let ty = 0
  let sx = 1
  let sy = 1

  const translateMatch = /translate\(\s*([^,\s)]+)(?:[\s,]+([^)]+))?\s*\)/i.exec(raw)
  if (translateMatch) {
    tx += Number(translateMatch[1]) || 0
    ty += Number(translateMatch[2] ?? 0) || 0
  }
  const scaleMatch = /scale\(\s*([^,\s)]+)(?:[\s,]+([^)]+))?\s*\)/i.exec(raw)
  if (scaleMatch) {
    const x = Number(scaleMatch[1])
    const y = scaleMatch[2] !== undefined ? Number(scaleMatch[2]) : x
    if (Number.isFinite(x) && x !== 0) sx *= x
    if (Number.isFinite(y) && y !== 0) sy *= y
  }
  return { tx, ty, sx, sy }
}

function resolveSvgColor(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback
  const trimmed = raw.trim()
  if (!trimmed || trimmed === 'none') return 'transparent'
  if (trimmed.startsWith('url(')) return fallback
  return trimmed
}

function parseStyleAttr(styleRaw: string | null): Record<string, string> {
  const out: Record<string, string> = {}
  if (!styleRaw) return out
  for (const part of styleRaw.split(';')) {
    const colon = part.indexOf(':')
    if (colon <= 0) continue
    out[part.slice(0, colon).trim().toLowerCase()] = part.slice(colon + 1).trim()
  }
  return out
}

function attrOrStyle(el: Element, name: string, style: Record<string, string>): string | null {
  return el.getAttribute(name) ?? style[name.toLowerCase()] ?? null
}

/** Normalize an arbitrary SVG path d string into a 0..100 box and return its bounds. */
function normalizeSvgPathToBox100(d: string): {
  x: number
  y: number
  width: number
  height: number
  pathData: string
} | null {
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g)
  if (!tokens?.length) return null

  const xs: number[] = []
  const ys: number[] = []
  let cmd = ''
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  let i = 0

  const nextNum = (): number | null => {
    const t = tokens[i]
    if (t === undefined || /^[A-Za-z]$/.test(t)) return null
    i++
    const n = Number(t)
    return Number.isFinite(n) ? n : 0
  }

  const record = (x: number, y: number) => {
    xs.push(x)
    ys.push(y)
  }

  while (i < tokens.length) {
    const tok = tokens[i]!
    if (/^[A-Za-z]$/.test(tok)) {
      cmd = tok
      i++
      if (cmd === 'Z' || cmd === 'z') {
        cx = sx
        cy = sy
        continue
      }
    }
    const rel = cmd >= 'a' && cmd <= 'z'
    const upper = cmd.toUpperCase()

    if (upper === 'M' || upper === 'L' || upper === 'T') {
      const x = nextNum()
      const y = nextNum()
      if (x === null || y === null) break
      cx = rel ? cx + x : x
      cy = rel ? cy + y : y
      if (upper === 'M') {
        sx = cx
        sy = cy
        cmd = rel ? 'l' : 'L'
      }
      record(cx, cy)
    } else if (upper === 'H') {
      const x = nextNum()
      if (x === null) break
      cx = rel ? cx + x : x
      record(cx, cy)
    } else if (upper === 'V') {
      const y = nextNum()
      if (y === null) break
      cy = rel ? cy + y : y
      record(cx, cy)
    } else if (upper === 'C') {
      const x1 = nextNum()
      const y1 = nextNum()
      const x2 = nextNum()
      const y2 = nextNum()
      const x = nextNum()
      const y = nextNum()
      if (x1 === null || y1 === null || x2 === null || y2 === null || x === null || y === null) break
      record(rel ? cx + x1 : x1, rel ? cy + y1 : y1)
      record(rel ? cx + x2 : x2, rel ? cy + y2 : y2)
      cx = rel ? cx + x : x
      cy = rel ? cy + y : y
      record(cx, cy)
    } else if (upper === 'S' || upper === 'Q') {
      const x1 = nextNum()
      const y1 = nextNum()
      const x = nextNum()
      const y = nextNum()
      if (x1 === null || y1 === null || x === null || y === null) break
      record(rel ? cx + x1 : x1, rel ? cy + y1 : y1)
      cx = rel ? cx + x : x
      cy = rel ? cy + y : y
      record(cx, cy)
    } else if (upper === 'A') {
      const rx = nextNum()
      const ry = nextNum()
      const rot = nextNum()
      const la = nextNum()
      const sw = nextNum()
      const x = nextNum()
      const y = nextNum()
      if (rx === null || ry === null || rot === null || la === null || sw === null || x === null || y === null) break
      cx = rel ? cx + x : x
      cy = rel ? cy + y : y
      record(cx, cy)
    } else {
      i++
    }
  }

  if (!xs.length || !ys.length) return null
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const maxX = Math.max(...xs)
  const maxY = Math.max(...ys)
  const w = Math.max(4, maxX - minX)
  const h = Math.max(4, maxY - minY)

  // Rebuild path coordinates normalized to 0..100 box
  const out: string[] = []
  let idx = 0
  let curCmd = ''
  let px = 0
  let py = 0
  let spx = 0
  let spy = 0
  const mapX = (x: number) => Number((((x - minX) / w) * 100).toFixed(2))
  const mapY = (y: number) => Number((((y - minY) / h) * 100).toFixed(2))
  const rd = (): number | null => {
    const t = tokens[idx]
    if (t === undefined || /^[A-Za-z]$/.test(t)) return null
    idx++
    const n = Number(t)
    return Number.isFinite(n) ? n : 0
  }

  while (idx < tokens.length) {
    const t = tokens[idx]!
    if (/^[A-Za-z]$/.test(t)) {
      curCmd = t
      idx++
      if (curCmd === 'Z' || curCmd === 'z') {
        px = spx
        py = spy
        out.push('Z')
        continue
      }
    }
    const rel = curCmd >= 'a' && curCmd <= 'z'
    const up = curCmd.toUpperCase()
    if (up === 'M' || up === 'L') {
      const x = rd()
      const y = rd()
      if (x === null || y === null) break
      px = rel ? px + x : x
      py = rel ? py + y : y
      if (up === 'M') {
        spx = px
        spy = py
        out.push(`M ${mapX(px)} ${mapY(py)}`)
        curCmd = rel ? 'l' : 'L'
      } else {
        out.push(`L ${mapX(px)} ${mapY(py)}`)
      }
    } else if (up === 'H') {
      const x = rd()
      if (x === null) break
      px = rel ? px + x : x
      out.push(`L ${mapX(px)} ${mapY(py)}`)
    } else if (up === 'V') {
      const y = rd()
      if (y === null) break
      py = rel ? py + y : y
      out.push(`L ${mapX(px)} ${mapY(py)}`)
    } else if (up === 'C') {
      const x1 = rd()
      const y1 = rd()
      const x2 = rd()
      const y2 = rd()
      const x = rd()
      const y = rd()
      if (x1 === null || y1 === null || x2 === null || y2 === null || x === null || y === null) break
      const ax1 = rel ? px + x1 : x1
      const ay1 = rel ? py + y1 : y1
      const ax2 = rel ? px + x2 : x2
      const ay2 = rel ? py + y2 : y2
      px = rel ? px + x : x
      py = rel ? py + y : y
      out.push(`C ${mapX(ax1)} ${mapY(ay1)} ${mapX(ax2)} ${mapY(ay2)} ${mapX(px)} ${mapY(py)}`)
    } else if (up === 'Q') {
      const x1 = rd()
      const y1 = rd()
      const x = rd()
      const y = rd()
      if (x1 === null || y1 === null || x === null || y === null) break
      const ax1 = rel ? px + x1 : x1
      const ay1 = rel ? py + y1 : y1
      px = rel ? px + x : x
      py = rel ? py + y : y
      out.push(`Q ${mapX(ax1)} ${mapY(ay1)} ${mapX(px)} ${mapY(py)}`)
    } else if (up === 'S' || up === 'T') {
      if (up === 'S') {
        const x2 = rd()
        const y2 = rd()
        const x = rd()
        const y = rd()
        if (x2 === null || y2 === null || x === null || y === null) break
        const ax2 = rel ? px + x2 : x2
        const ay2 = rel ? py + y2 : y2
        px = rel ? px + x : x
        py = rel ? py + y : y
        out.push(`S ${mapX(ax2)} ${mapY(ay2)} ${mapX(px)} ${mapY(py)}`)
      } else {
        const x = rd()
        const y = rd()
        if (x === null || y === null) break
        px = rel ? px + x : x
        py = rel ? py + y : y
        out.push(`T ${mapX(px)} ${mapY(py)}`)
      }
    } else if (up === 'A') {
      const rx = rd()
      const ry = rd()
      const rot = rd()
      const la = rd()
      const sw = rd()
      const x = rd()
      const y = rd()
      if (rx === null || ry === null || rot === null || la === null || sw === null || x === null || y === null) break
      px = rel ? px + x : x
      py = rel ? py + y : y
      out.push(`A ${Number(((rx / w) * 100).toFixed(2))} ${Number(((ry / h) * 100).toFixed(2))} ${rot} ${la} ${sw} ${mapX(px)} ${mapY(py)}`)
    } else {
      idx++
    }
  }

  return {
    x: minX,
    y: minY,
    width: w,
    height: h,
    pathData: out.join(' '),
  }
}

export function parseSvgToElements(
  svgText: string,
  opts?: { targetDpi?: number },
): ParsedSvgResult {
  const parser = new DOMParser()
  const doc = parser.parseFromString(svgText, 'image/svg+xml')
  const svg = doc.querySelector('svg')
  if (!svg) {
    throw new Error('Arquivo SVG inválido ou sem tag <svg>.')
  }

  const dpi = opts?.targetDpi ?? 300
  const widthMm = parseSvgLengthToMm(svg.getAttribute('width'))
  const heightMm = parseSvgLengthToMm(svg.getAttribute('height'))

  const vbAttr = svg.getAttribute('viewBox')
  let vbMinX = 0
  let vbMinY = 0
  let vbW = 0
  let vbH = 0
  if (vbAttr) {
    const nums = vbAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number)
    if (nums.length === 4 && nums.every((n) => Number.isFinite(n))) {
      vbMinX = nums[0]!
      vbMinY = nums[1]!
      vbW = nums[2]!
      vbH = nums[3]!
    }
  }

  const targetWidthPx =
    widthMm !== null
      ? mmToPx(widthMm, dpi === 150 ? 150 : 300)
      : (parseSvgLengthToPx(svg.getAttribute('width'), 96) ?? (vbW || 1000))
  const targetHeightPx =
    heightMm !== null
      ? mmToPx(heightMm, dpi === 150 ? 150 : 300)
      : (parseSvgLengthToPx(svg.getAttribute('height'), 96) ?? (vbH || 1000))

  const coordW = vbW > 0 ? vbW : targetWidthPx
  const coordH = vbH > 0 ? vbH : targetHeightPx
  const scaleX = targetWidthPx / Math.max(1, coordW)
  const scaleY = targetHeightPx / Math.max(1, coordH)

  const hasComplexFeatures = Boolean(
    svg.querySelector('filter, mask, pattern, clipPath, image, linearGradient, radialGradient'),
  )

  const elements: AnyElement[] = []

  const walk = (
    node: Element,
    tf: { tx: number; ty: number; sx: number; sy: number },
  ) => {
    const local = parseTransformAttr(node.getAttribute('transform'))
    const cur = {
      tx: tf.tx + local.tx * tf.sx,
      ty: tf.ty + local.ty * tf.sy,
      sx: tf.sx * local.sx,
      sy: tf.sy * local.sy,
    }

    const mapX = (x: number) => (cur.tx + x * cur.sx - vbMinX) * scaleX
    const mapY = (y: number) => (cur.ty + y * cur.sy - vbMinY) * scaleY
    const mapW = (w: number) => Math.max(2, Math.abs(w * cur.sx * scaleX))
    const mapH = (h: number) => Math.max(2, Math.abs(h * cur.sy * scaleY))

    const tag = node.tagName.toLowerCase()
    const style = parseStyleAttr(node.getAttribute('style'))
    const opacity = Math.min(
      1,
      Math.max(0.05, Number(attrOrStyle(node, 'opacity', style) ?? 1) || 1),
    )
    const fill = resolveSvgColor(attrOrStyle(node, 'fill', style), '#111827')
    const stroke = resolveSvgColor(attrOrStyle(node, 'stroke', style), 'transparent')
    const rawStrokeW = Number(attrOrStyle(node, 'stroke-width', style) ?? 0)
    const strokeWidth = stroke === 'transparent' ? 0 : Math.max(1, rawStrokeW * ((scaleX + scaleY) / 2) || 1)

    if (tag === 'rect') {
      const x = Number(node.getAttribute('x') ?? 0) || 0
      const y = Number(node.getAttribute('y') ?? 0) || 0
      const w = Number(node.getAttribute('width') ?? 0) || 0
      const h = Number(node.getAttribute('height') ?? 0) || 0
      const rx = Number(node.getAttribute('rx') ?? node.getAttribute('ry') ?? 0) || 0
      if (w > 0 && h > 0) {
        elements.push(
          createShapeElement('rect', {
            name: node.getAttribute('id') || 'Retângulo SVG',
            x: Math.round(mapX(x)),
            y: Math.round(mapY(y)),
            width: Math.round(mapW(w)),
            height: Math.round(mapH(h)),
            fill,
            stroke,
            strokeWidth: Math.round(strokeWidth),
            cornerRadius: Math.round(rx * ((scaleX + scaleY) / 2)),
            opacity,
          }),
        )
      }
      return
    }

    if (tag === 'circle' || tag === 'ellipse') {
      const cx = Number(node.getAttribute('cx') ?? 0) || 0
      const cy = Number(node.getAttribute('cy') ?? 0) || 0
      const rx =
        tag === 'circle'
          ? Number(node.getAttribute('r') ?? 0) || 0
          : Number(node.getAttribute('rx') ?? 0) || 0
      const ry =
        tag === 'circle'
          ? rx
          : Number(node.getAttribute('ry') ?? 0) || 0
      if (rx > 0 && ry > 0) {
        elements.push(
          createShapeElement('ellipse', {
            name: node.getAttribute('id') || 'Elipse SVG',
            x: Math.round(mapX(cx - rx)),
            y: Math.round(mapY(cy - ry)),
            width: Math.round(mapW(rx * 2)),
            height: Math.round(mapH(ry * 2)),
            fill,
            stroke,
            strokeWidth: Math.round(strokeWidth),
            opacity,
          }),
        )
      }
      return
    }

    if (tag === 'line') {
      const x1 = Number(node.getAttribute('x1') ?? 0) || 0
      const y1 = Number(node.getAttribute('y1') ?? 0) || 0
      const x2 = Number(node.getAttribute('x2') ?? 0) || 0
      const y2 = Number(node.getAttribute('y2') ?? 0) || 0
      const dx = mapX(x2) - mapX(x1)
      const dy = mapY(y2) - mapY(y1)
      const len = Math.max(4, Math.hypot(dx, dy))
      const rot = (Math.atan2(dy, dx) * 180) / Math.PI
      elements.push(
        createLineElement({
          name: node.getAttribute('id') || 'Linha SVG',
          x: Math.round(mapX(x1)),
          y: Math.round(mapY(y1)),
          width: Math.round(len),
          height: 0,
          rotation: Math.round(rot),
          stroke: stroke !== 'transparent' ? stroke : fill,
          strokeWidth: Math.max(1, Math.round(strokeWidth || 2)),
          opacity,
        }),
      )
      return
    }

    if (tag === 'polygon' || tag === 'polyline') {
      const rawPts = (node.getAttribute('points') ?? '').trim()
      const nums = rawPts.split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n))
      if (nums.length >= 4) {
        const segs: string[] = []
        for (let k = 0; k + 1 < nums.length; k += 2) {
          segs.push(`${k === 0 ? 'M' : 'L'} ${nums[k]} ${nums[k + 1]}`)
        }
        if (tag === 'polygon') segs.push('Z')
        const norm = normalizeSvgPathToBox100(segs.join(' '))
        if (norm) {
          elements.push(
            createShapeElement('path', {
              name: node.getAttribute('id') || 'Polígono SVG',
              x: Math.round(mapX(norm.x)),
              y: Math.round(mapY(norm.y)),
              width: Math.round(mapW(norm.width)),
              height: Math.round(mapH(norm.height)),
              fill: tag === 'polyline' ? 'transparent' : fill,
              stroke,
              strokeWidth: Math.round(strokeWidth),
              pathData: norm.pathData,
              opacity,
            }),
          )
        }
      }
      return
    }

    if (tag === 'path') {
      const d = node.getAttribute('d') ?? ''
      const norm = normalizeSvgPathToBox100(d)
      if (norm && norm.pathData) {
        elements.push(
          createShapeElement('path', {
            name: node.getAttribute('id') || 'Vetor SVG',
            x: Math.round(mapX(norm.x)),
            y: Math.round(mapY(norm.y)),
            width: Math.round(mapW(norm.width)),
            height: Math.round(mapH(norm.height)),
            fill,
            stroke,
            strokeWidth: Math.round(strokeWidth),
            pathData: norm.pathData,
            opacity,
          }),
        )
      }
      return
    }

    if (tag === 'text') {
      const content = (node.textContent ?? '').trim()
      if (content) {
        const x = Number(node.getAttribute('x') ?? 0) || 0
        const y = Number(node.getAttribute('y') ?? 0) || 0
        const fontSizePx =
          (parseSvgLengthToPx(attrOrStyle(node, 'font-size', style), 96) ?? 16) *
          ((cur.sy * scaleY + cur.sx * scaleX) / 2)
        const fSize = Math.max(8, Math.round(fontSizePx))
        const estW = Math.max(40, Math.round(content.length * fSize * 0.62))
        elements.push(
          createTextElement({
            name: node.getAttribute('id') || content.slice(0, 24),
            text: content,
            x: Math.round(mapX(x)),
            y: Math.round(Math.max(0, mapY(y) - fSize)),
            width: estW,
            height: Math.round(fSize * 1.4),
            fontSize: fSize,
            fontFamily:
              (attrOrStyle(node, 'font-family', style) ?? 'Inter')
                .split(',')[0]!
                .replace(/["']/g, '')
                .trim() || 'Inter',
            bold: (attrOrStyle(node, 'font-weight', style) ?? '').includes('bold') || Number(attrOrStyle(node, 'font-weight', style)) >= 600,
            italic: (attrOrStyle(node, 'font-style', style) ?? '') === 'italic',
            fill: fill === 'transparent' ? '#000000' : fill,
            align: 'left',
            opacity,
          }),
        )
      }
      return
    }

    if (tag === 'svg' || tag === 'g') {
      for (const child of Array.from(node.children)) {
        walk(child, cur)
      }
    }
  }

  walk(svg, { tx: 0, ty: 0, sx: 1, sy: 1 })

  return {
    elements,
    widthPx: Math.max(64, Math.round(targetWidthPx)),
    heightPx: Math.max(64, Math.round(targetHeightPx)),
    widthMm,
    heightMm,
    hasComplexFeatures,
  }
}

export function parseEpsBoundingBox(text: string): {
  widthPt: number
  heightPt: number
  widthMm: number
  heightMm: number
} | null {
  const hiRes = /%%HiResBoundingBox:\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)/.exec(text)
  const std = /%%BoundingBox:\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)/.exec(text)
  const m = hiRes ?? std
  if (!m) return null
  const x0 = Number(m[1])
  const y0 = Number(m[2])
  const x1 = Number(m[3])
  const y1 = Number(m[4])
  if (![x0, y0, x1, y1].every(Number.isFinite)) return null
  const widthPt = Math.max(1, x1 - x0)
  const heightPt = Math.max(1, y1 - y0)
  return {
    widthPt,
    heightPt,
    widthMm: Number(ptToMm(widthPt).toFixed(2)),
    heightMm: Number(ptToMm(heightPt).toFixed(2)),
  }
}

function buildPrintSpecFromMm(
  widthMm: number,
  heightMm: number,
  dpi: PrintDpi = 300,
): Partial<PrintSpec> {
  return {
    ...DEFAULT_PRINT_SPEC,
    enabled: true,
    dpi,
    trimWidthMm: Math.max(5, Math.round(widthMm * 10) / 10),
    trimHeightMm: Math.max(5, Math.round(heightMm * 10) / 10),
    bleedMm: 0,
    showPrintGuides: true,
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Falha ao ler dados da imagem.'))
    reader.readAsDataURL(blob)
  })
}

async function renderSvgToDataUrl(svgText: string, widthPx: number, heightPx: number): Promise<string> {
  const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Não foi possível rasterizar o SVG.'))
      el.src = url
    })
    const maxSide = 4096
    const scale = Math.min(1, maxSide / Math.max(widthPx, heightPx))
    const w = Math.max(1, Math.round(widthPx * scale))
    const h = Math.max(1, Math.round(heightPx * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Contexto Canvas 2D indisponível.')
    ctx.drawImage(img, 0, 0, w, h)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function importPdfOrAiFile(
  file: File,
  opts?: { dpi?: PrintDpi; maxPages?: number },
): Promise<ImportedDesignResult> {
  const buf = new Uint8Array(await file.arrayBuffer())
  const header = new TextDecoder().decode(buf.subarray(0, 16))
  if (!header.includes('%PDF-')) {
    if (file.name.toLowerCase().endsWith('.ai')) {
      throw new Error(
        'Este arquivo .ai antigo não possui stream PDF compatível. Salve no Illustrator com "Criar arquivo compatível com PDF" ou exporte em PDF/SVG.',
      )
    }
    throw new Error('Cabeçalho %PDF- não encontrado no arquivo.')
  }

  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

  const doc = await pdfjs.getDocument({ data: buf }).promise
  const totalPages = doc.numPages
  const maxPages = Math.min(totalPages, opts?.maxPages ?? 20)
  const targetDpi: PrintDpi = opts?.dpi ?? 300
  const pages: PageData[] = []
  let firstWidthPx = 1080
  let firstHeightPx = 1080
  let firstWidthMm = 210
  let firstHeightMm = 297

  for (let p = 1; p <= maxPages; p++) {
    const pdfPage = await doc.getPage(p)
    const ptVp = pdfPage.getViewport({ scale: 1 })
    const wMm = ptToMm(ptVp.width)
    const hMm = ptToMm(ptVp.height)
    const desiredW = mmToPx(wMm, targetDpi)
    const desiredH = mmToPx(hMm, targetDpi)
    const capScale = Math.min(1, 4096 / Math.max(desiredW, desiredH))
    const canvasW = Math.max(32, Math.round(desiredW * capScale))
    const canvasH = Math.max(32, Math.round(desiredH * capScale))
    const renderScale = (canvasW / Math.max(1, ptVp.width))

    const canvas = document.createElement('canvas')
    canvas.width = canvasW
    canvas.height = canvasH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Contexto Canvas 2D indisponível para renderizar PDF.')
    const renderVp = pdfPage.getViewport({ scale: renderScale })
    await pdfPage.render({ canvas, canvasContext: ctx, viewport: renderVp }).promise

    const dataUrl = canvas.toDataURL('image/png')
    const pageW = Math.min(8000, Math.max(64, desiredW))
    const pageH = Math.min(8000, Math.max(64, desiredH))
    if (p === 1) {
      firstWidthPx = pageW
      firstHeightPx = pageH
      firstWidthMm = wMm
      firstHeightMm = hMm
    }
    const imgEl = createImageElement(dataUrl, canvasW, canvasH, {
      name: `${file.name} · Pág. ${p}`,
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
      radius: 0,
    })
    pages.push({
      ...createPage(),
      width: pageW,
      height: pageH,
      elements: [imgEl],
    })
  }

  const warnings: string[] = []
  if (totalPages > maxPages) {
    warnings.push(`Importadas ${maxPages} de ${totalPages} páginas (limite por documento).`)
  }

  return {
    kind: 'document',
    name: file.name.replace(/\.(pdf|ai)$/i, ''),
    format: file.name.toLowerCase().endsWith('.ai') ? 'ai' : 'pdf',
    widthPx: firstWidthPx,
    heightPx: firstHeightPx,
    pages,
    detectedPrintSpec: buildPrintSpecFromMm(firstWidthMm, firstHeightMm, targetDpi),
    summary: `${pages.length} página(s) · ${firstWidthMm.toFixed(1)}×${firstHeightMm.toFixed(1)} mm (${targetDpi} DPI)`,
    warnings,
  }
}

export async function importPsdFile(file: File): Promise<ImportedDesignResult> {
  const { readPsd } = await import('ag-psd')
  const ab = await file.arrayBuffer()
  const psd = readPsd(ab)
  const w = Math.max(64, Math.min(8000, psd.width || 1080))
  const h = Math.max(64, Math.min(8000, psd.height || 1080))

  const resDpiRaw = psd.imageResources?.resolutionInfo?.horizontalResolution
  const detectedDpi: PrintDpi =
    resDpiRaw && resDpiRaw < 200 ? 150 : 300
  const widthMm = (w / (resDpiRaw || detectedDpi)) * MM_PER_INCH
  const heightMm = (h / (resDpiRaw || detectedDpi)) * MM_PER_INCH

  const elements: AnyElement[] = []
  const pushLayers = (layers: typeof psd.children) => {
    if (!layers) return
    for (const layer of layers) {
      if (layer.hidden) continue
      if (layer.children?.length) {
        pushLayers(layer.children)
        continue
      }
      if (layer.text?.text) {
        const fontSize = Math.max(10, Math.round(layer.text.style?.fontSize ?? 28))
        const left = layer.left ?? 40
        const top = layer.top ?? 40
        const right = layer.right ?? left + Math.max(120, layer.text.text.length * fontSize * 0.65)
        const bottom = layer.bottom ?? top + fontSize * 1.4
        const fillColor = layer.text.style?.fillColor as { r?: number; g?: number; b?: number } | undefined
        const hex =
          fillColor && typeof fillColor.r === 'number'
            ? `#${[fillColor.r, fillColor.g ?? 0, fillColor.b ?? 0]
                .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
                .join('')}`
            : '#000000'
        elements.push(
          createTextElement({
            name: layer.name || 'Texto PSD',
            text: layer.text.text,
            x: Math.round(left),
            y: Math.round(top),
            width: Math.max(40, Math.round(right - left)),
            height: Math.max(24, Math.round(bottom - top)),
            fontSize,
            fill: hex,
            align: 'left',
            opacity: typeof layer.opacity === 'number' ? layer.opacity : 1,
          }),
        )
        continue
      }
      if (layer.canvas) {
        const cw = layer.canvas.width
        const ch = layer.canvas.height
        if (cw > 0 && ch > 0) {
          const dataUrl = layer.canvas.toDataURL('image/png')
          elements.push(
            createImageElement(dataUrl, cw, ch, {
              name: layer.name || 'Camada PSD',
              x: Math.round(layer.left ?? 0),
              y: Math.round(layer.top ?? 0),
              width: cw,
              height: ch,
              radius: 0,
              opacity: typeof layer.opacity === 'number' ? layer.opacity : 1,
            }),
          )
        }
      }
    }
  }

  pushLayers(psd.children)

  if (!elements.length && psd.canvas) {
    elements.push(
      createImageElement(psd.canvas.toDataURL('image/png'), psd.canvas.width, psd.canvas.height, {
        name: file.name,
        x: 0,
        y: 0,
        width: w,
        height: h,
        radius: 0,
      }),
    )
  }

  return {
    kind: 'document',
    name: file.name.replace(/\.psd$/i, ''),
    format: 'psd',
    widthPx: w,
    heightPx: h,
    pages: [{ ...createPage(), width: w, height: h, elements }],
    detectedPrintSpec: resDpiRaw ? buildPrintSpecFromMm(widthMm, heightMm, detectedDpi) : undefined,
    summary: `${elements.length} camada(s) importada(s) · ${w}×${h} px`,
    warnings: [],
  }
}

export async function importAdvancedFile(
  file: File,
  opts?: { dpi?: PrintDpi; svgMode?: 'editable' | 'raster' },
): Promise<ImportedDesignResult> {
  const lower = file.name.toLowerCase()
  const targetDpi: PrintDpi = opts?.dpi ?? 300

  if (lower.endsWith('.designprod.json') || lower.endsWith('.json')) {
    const parsed = JSON.parse(await file.text()) as {
      name?: string
      width?: number
      height?: number
      pages?: PageData[]
      printSpec?: Partial<PrintSpec>
    }
    if (!Array.isArray(parsed.pages) || !parsed.pages.length) {
      throw new Error('Arquivo JSON do Folha DesignProd inválido (sem páginas).')
    }
    const widthPx = Number.isFinite(parsed.width) ? Number(parsed.width) : 1080
    const heightPx = Number.isFinite(parsed.height) ? Number(parsed.height) : 1080
    return {
      kind: 'document',
      name: parsed.name || file.name.replace(/\.designprod\.json$|\.json$/i, ''),
      format: 'designprod-json',
      widthPx,
      heightPx,
      pages: parsed.pages,
      detectedPrintSpec: parsed.printSpec,
      summary: `${parsed.pages.length} página(s) restaurada(s)`,
      warnings: [],
    }
  }

  if (lower.endsWith('.pdf') || lower.endsWith('.ai')) {
    return importPdfOrAiFile(file, { dpi: targetDpi })
  }

  if (lower.endsWith('.psd')) {
    return importPsdFile(file)
  }

  if (lower.endsWith('.eps')) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const text = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 64_000)))
    const bbox = parseEpsBoundingBox(text)
    if (text.includes('%PDF-')) {
      return importPdfOrAiFile(file, { dpi: targetDpi })
    }
    throw new Error(
      bbox
        ? `EPS PostScript puro detectado (${bbox.widthMm}×${bbox.heightMm} mm). Converta para PDF ou SVG para edição fiel no navegador.`
        : 'EPS PostScript puro não pode ser decodificado direto no navegador. Exporte do Corel/Illustrator como PDF ou SVG.',
    )
  }

  if (lower.endsWith('.svg') || file.type === 'image/svg+xml') {
    const svgText = await file.text()
    const parsed = parseSvgToElements(svgText, { targetDpi })
    const warnings: string[] = []
    if (opts?.svgMode === 'raster' || (!parsed.elements.length && parsed.hasComplexFeatures)) {
      const dataUrl = await renderSvgToDataUrl(svgText, parsed.widthPx, parsed.heightPx)
      const img = createImageElement(dataUrl, parsed.widthPx, parsed.heightPx, {
        name: file.name,
        x: 0,
        y: 0,
        width: parsed.widthPx,
        height: parsed.heightPx,
        radius: 0,
      })
      if (parsed.hasComplexFeatures) {
        warnings.push('SVG com filtros/gradientes complexos rasterizado em alta resolução.')
      }
      return {
        kind: 'elements',
        name: file.name.replace(/\.svg$/i, ''),
        format: 'svg-raster',
        widthPx: parsed.widthPx,
        heightPx: parsed.heightPx,
        pages: [{ ...createPage(), width: parsed.widthPx, height: parsed.heightPx, elements: [img] }],
        detectedPrintSpec:
          parsed.widthMm && parsed.heightMm
            ? buildPrintSpecFromMm(parsed.widthMm, parsed.heightMm, targetDpi)
            : undefined,
        summary: `SVG rasterizado em ${parsed.widthPx}×${parsed.heightPx} px`,
        warnings,
      }
    }

    if (parsed.hasComplexFeatures) {
      warnings.push('SVG contém máscaras/gradientes/filtros — se algum detalhe faltar, reimporte como Imagem 300 DPI.')
    }
    return {
      kind: 'elements',
      name: file.name.replace(/\.svg$/i, ''),
      format: 'svg-vector',
      widthPx: parsed.widthPx,
      heightPx: parsed.heightPx,
      pages: [{ ...createPage(), width: parsed.widthPx, height: parsed.heightPx, elements: parsed.elements }],
      detectedPrintSpec:
        parsed.widthMm && parsed.heightMm
          ? buildPrintSpecFromMm(parsed.widthMm, parsed.heightMm, targetDpi)
          : undefined,
      summary: `${parsed.elements.length} elemento(s) vetorial(is) importado(s)`,
      warnings,
    }
  }

  // Raster image (PNG, JPEG, WebP, BMP, TIFF)
  const rawBytes = new Uint8Array(await file.arrayBuffer())
  const dpiInfo = inspectRasterDpi(rawBytes, file.type)
  const dataUrl = await blobToDataUrl(file)
  const imgDims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth || 1000, height: img.naturalHeight || 1000 })
    img.onerror = () => reject(new Error(`Formato de imagem não suportado pelo navegador: ${file.name}`))
    img.src = dataUrl
  })
  const effDpi: PrintDpi = dpiInfo && dpiInfo.dpiX >= 100 && dpiInfo.dpiX <= 200 ? 150 : 300
  const widthMm = dpiInfo ? (imgDims.width / dpiInfo.dpiX) * MM_PER_INCH : null
  const heightMm = dpiInfo ? (imgDims.height / dpiInfo.dpiY) * MM_PER_INCH : null
  const el = createImageElement(dataUrl, imgDims.width, imgDims.height, {
    name: file.name,
    x: 0,
    y: 0,
    width: imgDims.width,
    height: imgDims.height,
    radius: 0,
  })

  return {
    kind: 'elements',
    name: file.name.replace(/\.[^.]+$/, ''),
    format: 'raster',
    widthPx: imgDims.width,
    heightPx: imgDims.height,
    pages: [{ ...createPage(), width: imgDims.width, height: imgDims.height, elements: [el] }],
    detectedPrintSpec:
      widthMm && heightMm ? buildPrintSpecFromMm(widthMm, heightMm, effDpi) : undefined,
    summary: dpiInfo
      ? `${imgDims.width}×${imgDims.height} px · ${dpiInfo.dpiX} DPI (${dpiInfo.source})`
      : `${imgDims.width}×${imgDims.height} px`,
    warnings: [],
  }
}

export function mmToPointsLabel(mm: number): string {
  return `${(mm * MM_TO_PT).toFixed(1)} pt`
}
