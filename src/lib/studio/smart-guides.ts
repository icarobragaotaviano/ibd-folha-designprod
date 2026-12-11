import { mmToPx, pxToMm, type PrintSpec } from '@/lib/imposition/units'

export type SmartGuideKind =
  | 'page-center'
  | 'page-edge'
  | 'trim'
  | 'safe'
  | 'bleed'
  | 'manual'
  | 'object'

export interface SmartGuideLine {
  axis: 'x' | 'y'
  position: number
  start: number
  end: number
  kind: SmartGuideKind
  label?: string
}

export interface SpacingGuide {
  axis: 'x' | 'y'
  /** Cross-axis center coordinate where the measurement line is drawn */
  crossPos: number
  from: number
  to: number
  gapPx: number
  label: string
}

export interface SnapRect {
  x: number
  y: number
  width: number
  height: number
  rotation?: number
}

export interface SmartSnapOptions {
  pageWidth: number
  pageHeight: number
  zoom: number
  printSpec?: Pick<PrintSpec, 'enabled' | 'dpi' | 'bleedMm' | 'safeMarginMm'> | null
  manualGuides?: { axis: 'x' | 'y'; position: number }[]
  smartGuides?: boolean
  snapToPrintGuides?: boolean
  snapEqualSpacing?: boolean
  snapToGrid?: boolean
  gridSizePx?: number
  thresholdScreenPx?: number
}

export interface SmartSnapResult {
  dx: number
  dy: number
  guides: SmartGuideLine[]
  spacings: SpacingGuide[]
}

export interface ResizeSnapResult {
  box: { x: number; y: number; width: number; height: number }
  guides: SmartGuideLine[]
}

export function formatDocMeasure(
  px: number,
  printSpec?: Pick<PrintSpec, 'enabled' | 'dpi'> | null,
): string {
  if (printSpec?.enabled) {
    const mm = pxToMm(px, printSpec.dpi)
    return `${Math.abs(mm) < 0.05 ? '0.0' : mm.toFixed(1)} mm`
  }
  return `${Math.round(px)} px`
}

interface AxisTarget {
  pos: number
  kind: SmartGuideKind
  label: string
  priority: number
  crossStart: number
  crossEnd: number
}

function buildAxisTargets(
  axis: 'x' | 'y',
  others: SnapRect[],
  opts: SmartSnapOptions,
): AxisTarget[] {
  const { pageWidth, pageHeight, printSpec, manualGuides = [] } = opts
  const pageCrossEnd = axis === 'x' ? pageHeight : pageWidth
  const pageMainEnd = axis === 'x' ? pageWidth : pageHeight
  const targets: AxisTarget[] = []

  // Page center & outer edges
  targets.push(
    { pos: pageMainEnd / 2, kind: 'page-center', label: 'centro', priority: 1, crossStart: 0, crossEnd: pageCrossEnd },
    { pos: 0, kind: 'page-edge', label: printSpec?.enabled ? 'sangria' : 'borda', priority: 2, crossStart: 0, crossEnd: pageCrossEnd },
    { pos: pageMainEnd, kind: 'page-edge', label: printSpec?.enabled ? 'sangria' : 'borda', priority: 2, crossStart: 0, crossEnd: pageCrossEnd },
  )

  // Print trim / safe / bleed lines
  if (opts.snapToPrintGuides !== false && printSpec?.enabled) {
    const bleedPx = mmToPx(printSpec.bleedMm, printSpec.dpi)
    const safePx = mmToPx(printSpec.safeMarginMm, printSpec.dpi)
    if (bleedPx > 0) {
      targets.push(
        { pos: bleedPx, kind: 'trim', label: 'corte', priority: 1, crossStart: 0, crossEnd: pageCrossEnd },
        { pos: Math.max(bleedPx, pageMainEnd - bleedPx), kind: 'trim', label: 'corte', priority: 1, crossStart: 0, crossEnd: pageCrossEnd },
      )
    }
    if (safePx > 0) {
      const safeStart = bleedPx + safePx
      const safeEnd = Math.max(safeStart, pageMainEnd - bleedPx - safePx)
      targets.push(
        { pos: safeStart, kind: 'safe', label: 'segurança', priority: 2, crossStart: 0, crossEnd: pageCrossEnd },
        { pos: safeEnd, kind: 'safe', label: 'segurança', priority: 2, crossStart: 0, crossEnd: pageCrossEnd },
      )
    }
  }

  // Ruler manual guides
  for (const g of manualGuides) {
    if (g.axis !== axis) continue
    targets.push({
      pos: g.position,
      kind: 'manual',
      label: 'guia',
      priority: 1,
      crossStart: -20,
      crossEnd: pageCrossEnd + 20,
    })
  }

  // Other objects on the page
  if (opts.smartGuides !== false) {
    for (const o of others) {
      const mainStart = axis === 'x' ? o.x : o.y
      const mainSize = axis === 'x' ? o.width : o.height
      const crossStart = axis === 'x' ? o.y : o.x
      const crossEnd = crossStart + (axis === 'x' ? o.height : o.width)
      targets.push(
        { pos: mainStart, kind: 'object', label: 'alinhado', priority: 2, crossStart, crossEnd },
        { pos: mainStart + mainSize / 2, kind: 'object', label: 'alinhado', priority: 1, crossStart, crossEnd },
        { pos: mainStart + mainSize, kind: 'object', label: 'alinhado', priority: 2, crossStart, crossEnd },
      )
    }
  }

  return targets
}

function findEqualSpacingOnAxis(
  axis: 'x' | 'y',
  moving: SnapRect,
  others: SnapRect[],
  tol: number,
  printSpec?: Pick<PrintSpec, 'enabled' | 'dpi'> | null,
): { delta: number; spacings: SpacingGuide[] } | null {
  if (others.length < 2) return null
  const mStart = axis === 'x' ? moving.x : moving.y
  const mSize = axis === 'x' ? moving.width : moving.height
  const mEnd = mStart + mSize
  const mCrossStart = axis === 'x' ? moving.y : moving.x
  const mCrossEnd = mCrossStart + (axis === 'x' ? moving.height : moving.width)

  // Only consider siblings that share horizontal/vertical band
  const bandSiblings = others
    .filter((o) => {
      const cStart = axis === 'x' ? o.y : o.x
      const cEnd = cStart + (axis === 'x' ? o.height : o.width)
      return Math.min(mCrossEnd, cEnd) > Math.max(mCrossStart, cStart) - 24
    })
    .map((o) => ({
      start: axis === 'x' ? o.x : o.y,
      end: (axis === 'x' ? o.x + o.width : o.y + o.height),
      crossMid: (axis === 'x' ? o.y + o.height / 2 : o.x + o.width / 2),
    }))
    .sort((a, b) => a.start - b.start)

  if (bandSiblings.length < 2) return null

  const crossMid = (mCrossStart + mCrossEnd) / 2

  // Case 1: moving box lies between two siblings L and R → equidistant midpoint
  for (let i = 0; i < bandSiblings.length; i++) {
    const left = bandSiblings[i]!
    if (left.end > mStart + tol) continue
    for (let j = i + 1; j < bandSiblings.length; j++) {
      const right = bandSiblings[j]!
      if (right.start < mEnd - tol) continue
      const freeSpace = right.start - left.end - mSize
      if (freeSpace < 2) continue
      const targetStart = left.end + freeSpace / 2
      const delta = targetStart - mStart
      if (Math.abs(delta) <= tol) {
        const gap = freeSpace / 2
        const label = formatDocMeasure(gap, printSpec)
        return {
          delta,
          spacings: [
            { axis, crossPos: crossMid, from: left.end, to: left.end + gap, gapPx: gap, label },
            { axis, crossPos: crossMid, from: right.start - gap, to: right.start, gapPx: gap, label },
          ],
        }
      }
    }
  }

  // Case 2: moving box matches gap of an adjacent pair (A, B) to its left or right
  for (let i = 0; i < bandSiblings.length - 1; i++) {
    const a = bandSiblings[i]!
    const b = bandSiblings[i + 1]!
    const refGap = b.start - a.end
    if (refGap < 2) continue

    // Moving right after B
    const afterTarget = b.end + refGap
    const dAfter = afterTarget - mStart
    if (Math.abs(dAfter) <= tol) {
      const label = formatDocMeasure(refGap, printSpec)
      return {
        delta: dAfter,
        spacings: [
          { axis, crossPos: crossMid, from: a.end, to: b.start, gapPx: refGap, label },
          { axis, crossPos: crossMid, from: b.end, to: afterTarget, gapPx: refGap, label },
        ],
      }
    }

    // Moving right before A
    const beforeTargetEnd = a.start - refGap
    const dBefore = beforeTargetEnd - mEnd
    if (Math.abs(dBefore) <= tol) {
      const label = formatDocMeasure(refGap, printSpec)
      return {
        delta: dBefore,
        spacings: [
          { axis, crossPos: crossMid, from: beforeTargetEnd, to: a.start, gapPx: refGap, label },
          { axis, crossPos: crossMid, from: a.end, to: b.start, gapPx: refGap, label },
        ],
      }
    }
  }

  return null
}

function snapAxis(
  axis: 'x' | 'y',
  moving: SnapRect,
  targets: AxisTarget[],
  tol: number,
): { delta: number; matches: AxisTarget[] } | null {
  const start = axis === 'x' ? moving.x : moving.y
  const size = axis === 'x' ? moving.width : moving.height
  const center = start + size / 2
  const end = start + size
  const edges = [start, center, end]

  let bestDist = Infinity
  let bestDelta = 0
  let bestPriority = 99
  let bestTargetPos = 0

  for (const t of targets) {
    for (const edge of edges) {
      const d = t.pos - edge
      const abs = Math.abs(d)
      if (abs > tol) continue
      if (abs < bestDist - 0.15 || (Math.abs(abs - bestDist) <= 0.15 && t.priority < bestPriority)) {
        bestDist = abs
        bestDelta = d
        bestPriority = t.priority
        bestTargetPos = t.pos
      }
    }
  }

  if (!Number.isFinite(bestDist)) return null

  const matches = targets.filter((t) => Math.abs(t.pos - bestTargetPos) < 0.05)
  return { delta: bestDelta, matches }
}

function toSmartGuideLine(
  axis: 'x' | 'y',
  movingAfterSnap: SnapRect,
  matches: AxisTarget[],
  pageWidth: number,
  pageHeight: number,
): SmartGuideLine {
  const first = matches[0]!
  const mCrossStart = axis === 'x' ? movingAfterSnap.y : movingAfterSnap.x
  const mCrossEnd = mCrossStart + (axis === 'x' ? movingAfterSnap.height : movingAfterSnap.width)

  if (first.kind !== 'object') {
    const fullEnd = axis === 'x' ? pageHeight : pageWidth
    return {
      axis,
      position: first.pos,
      start: 0,
      end: fullEnd,
      kind: first.kind,
      label: first.label,
    }
  }

  let start = mCrossStart
  let end = mCrossEnd
  for (const m of matches) {
    start = Math.min(start, m.crossStart)
    end = Math.max(end, m.crossEnd)
  }
  return {
    axis,
    position: first.pos,
    start,
    end,
    kind: 'object',
    label: 'alinhado',
  }
}

export function computeSmartSnap(
  moving: SnapRect,
  others: SnapRect[],
  opts: SmartSnapOptions,
): SmartSnapResult {
  const tol = (opts.thresholdScreenPx ?? 7) / Math.max(0.15, opts.zoom || 1)
  const guides: SmartGuideLine[] = []
  const spacings: SpacingGuide[] = []

  const xTargets = buildAxisTargets('x', others, opts)
  const yTargets = buildAxisTargets('y', others, opts)

  let dx = 0
  let dy = 0

  const xMatch = opts.smartGuides === false ? null : snapAxis('x', moving, xTargets, tol)
  if (xMatch) {
    dx = xMatch.delta
  } else if (opts.smartGuides !== false && opts.snapEqualSpacing !== false) {
    const eqX = findEqualSpacingOnAxis('x', moving, others, tol, opts.printSpec)
    if (eqX) {
      dx = eqX.delta
      spacings.push(...eqX.spacings)
    }
  }

  if (dx === 0 && opts.snapToGrid && (opts.gridSizePx ?? 0) >= 4) {
    const gs = opts.gridSizePx!
    dx = Math.round(moving.x / gs) * gs - moving.x
  }

  const yMatch = opts.smartGuides === false ? null : snapAxis('y', moving, yTargets, tol)
  if (yMatch) {
    dy = yMatch.delta
  } else if (opts.smartGuides !== false && opts.snapEqualSpacing !== false) {
    const eqY = findEqualSpacingOnAxis('y', moving, others, tol, opts.printSpec)
    if (eqY) {
      dy = eqY.delta
      spacings.push(...eqY.spacings)
    }
  }

  if (dy === 0 && opts.snapToGrid && (opts.gridSizePx ?? 0) >= 4) {
    const gs = opts.gridSizePx!
    dy = Math.round(moving.y / gs) * gs - moving.y
  }

  const snappedRect: SnapRect = {
    x: moving.x + dx,
    y: moving.y + dy,
    width: moving.width,
    height: moving.height,
  }

  if (xMatch) {
    guides.push(toSmartGuideLine('x', snappedRect, xMatch.matches, opts.pageWidth, opts.pageHeight))
  }
  if (yMatch) {
    guides.push(toSmartGuideLine('y', snappedRect, yMatch.matches, opts.pageWidth, opts.pageHeight))
  }

  return { dx, dy, guides, spacings }
}

export function computeResizeSnap(
  oldBox: { x: number; y: number; width: number; height: number },
  newBox: { x: number; y: number; width: number; height: number },
  others: SnapRect[],
  opts: SmartSnapOptions,
): ResizeSnapResult {
  if (opts.smartGuides === false) {
    return { box: newBox, guides: [] }
  }
  const tol = (opts.thresholdScreenPx ?? 7) / Math.max(0.15, opts.zoom || 1)
  const box = { ...newBox }
  const guides: SmartGuideLine[] = []

  const leftMoved = Math.abs(newBox.x - oldBox.x) > 0.25
  const rightMoved = Math.abs(newBox.x + newBox.width - (oldBox.x + oldBox.width)) > 0.25
  const topMoved = Math.abs(newBox.y - oldBox.y) > 0.25
  const bottomMoved = Math.abs(newBox.y + newBox.height - (oldBox.y + oldBox.height)) > 0.25

  const xTargets = buildAxisTargets('x', others, opts)
  const yTargets = buildAxisTargets('y', others, opts)

  if (leftMoved) {
    const hit = xTargets.find((t) => Math.abs(t.pos - box.x) <= tol)
    if (hit) {
      const right = box.x + box.width
      if (right - hit.pos >= 8) {
        box.x = hit.pos
        box.width = right - hit.pos
        guides.push(toSmartGuideLine('x', box, [hit], opts.pageWidth, opts.pageHeight))
      }
    }
  } else if (rightMoved) {
    const r = box.x + box.width
    const hit = xTargets.find((t) => Math.abs(t.pos - r) <= tol)
    if (hit && hit.pos - box.x >= 8) {
      box.width = hit.pos - box.x
      guides.push(toSmartGuideLine('x', box, [hit], opts.pageWidth, opts.pageHeight))
    }
  }

  if (topMoved) {
    const hit = yTargets.find((t) => Math.abs(t.pos - box.y) <= tol)
    if (hit) {
      const bottom = box.y + box.height
      if (bottom - hit.pos >= 8) {
        box.y = hit.pos
        box.height = bottom - hit.pos
        guides.push(toSmartGuideLine('y', box, [hit], opts.pageWidth, opts.pageHeight))
      }
    }
  } else if (bottomMoved) {
    const b = box.y + box.height
    const hit = yTargets.find((t) => Math.abs(t.pos - b) <= tol)
    if (hit && hit.pos - box.y >= 8) {
      box.height = hit.pos - box.y
      guides.push(toSmartGuideLine('y', box, [hit], opts.pageWidth, opts.pageHeight))
    }
  }

  return { box, guides }
}
