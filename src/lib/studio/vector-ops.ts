import { mmToPx, type PrintSpec } from '@/lib/imposition/units'
import { uid, type AnyElement } from '@/lib/types'

export type TrimEdge = 'left' | 'right' | 'top' | 'bottom' | 'center-h' | 'center-v'

export function fitToBleedPatch(pageWidth: number, pageHeight: number) {
  return {
    x: 0,
    y: 0,
    width: Math.max(8, Math.round(pageWidth)),
    height: Math.max(8, Math.round(pageHeight)),
    rotation: 0,
  }
}

function getTrimBounds(
  pageWidth: number,
  pageHeight: number,
  printSpec?: Pick<PrintSpec, 'enabled' | 'dpi' | 'bleedMm' | 'safeMarginMm'> | null,
  useSafeMargin = false,
) {
  if (!printSpec?.enabled) {
    return { left: 0, top: 0, right: pageWidth, bottom: pageHeight }
  }
  const bleedPx = mmToPx(printSpec.bleedMm, printSpec.dpi)
  const inset = useSafeMargin ? bleedPx + mmToPx(printSpec.safeMarginMm, printSpec.dpi) : bleedPx
  return {
    left: inset,
    top: inset,
    right: Math.max(inset + 8, pageWidth - inset),
    bottom: Math.max(inset + 8, pageHeight - inset),
  }
}

export function centerInTrimPatch(
  el: Pick<AnyElement, 'width' | 'height'>,
  pageWidth: number,
  pageHeight: number,
  printSpec?: Pick<PrintSpec, 'enabled' | 'dpi' | 'bleedMm' | 'safeMarginMm'> | null,
) {
  const b = getTrimBounds(pageWidth, pageHeight, printSpec, false)
  return {
    x: Math.round(b.left + (b.right - b.left - el.width) / 2),
    y: Math.round(b.top + (b.bottom - b.top - el.height) / 2),
  }
}

export function alignToTrimEdgePatch(
  el: Pick<AnyElement, 'x' | 'y' | 'width' | 'height'>,
  edge: TrimEdge,
  pageWidth: number,
  pageHeight: number,
  printSpec?: Pick<PrintSpec, 'enabled' | 'dpi' | 'bleedMm' | 'safeMarginMm'> | null,
  toSafeMargin = false,
): { x?: number; y?: number } {
  const b = getTrimBounds(pageWidth, pageHeight, printSpec, toSafeMargin)
  switch (edge) {
    case 'left':
      return { x: Math.round(b.left) }
    case 'right':
      return { x: Math.round(b.right - el.width) }
    case 'center-h':
      return { x: Math.round(b.left + (b.right - b.left - el.width) / 2) }
    case 'top':
      return { y: Math.round(b.top) }
    case 'bottom':
      return { y: Math.round(b.bottom - el.height) }
    case 'center-v':
      return { y: Math.round(b.top + (b.bottom - b.top - el.height) / 2) }
  }
}

function cloneWithNewIds(el: AnyElement, dx: number, dy: number): AnyElement {
  const copy = JSON.parse(JSON.stringify(el)) as AnyElement
  copy.id = uid(copy.type)
  copy.x = Math.round((copy.x + dx) * 100) / 100
  copy.y = Math.round((copy.y + dy) * 100) / 100
  if (copy.type === 'group' && 'children' in copy && Array.isArray(copy.children)) {
    copy.children = copy.children.map((ch) => cloneWithNewIds(ch, dx, dy))
  }
  return copy
}

export function buildStepAndRepeatElements(
  sourceElements: AnyElement[],
  opts: { cols: number; rows: number; gapX: number; gapY: number },
): AnyElement[] {
  if (!sourceElements.length) return []
  const cols = Math.max(1, Math.min(20, Math.round(opts.cols)))
  const rows = Math.max(1, Math.min(20, Math.round(opts.rows)))
  if (cols === 1 && rows === 1) return []

  const minX = Math.min(...sourceElements.map((e) => e.x))
  const minY = Math.min(...sourceElements.map((e) => e.y))
  const maxX = Math.max(...sourceElements.map((e) => e.x + e.width))
  const maxY = Math.max(...sourceElements.map((e) => e.y + e.height))
  const stepX = Math.max(1, maxX - minX) + opts.gapX
  const stepY = Math.max(1, maxY - minY) + opts.gapY

  const created: AnyElement[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue
      const dx = c * stepX
      const dy = r * stepY
      for (const el of sourceElements) {
        created.push(cloneWithNewIds(el, dx, dy))
      }
    }
  }
  return created
}
