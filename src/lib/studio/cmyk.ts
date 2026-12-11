export interface CmykColor {
  c: number // 0..1
  m: number // 0..1
  y: number // 0..1
  k: number // 0..1
}

function parseHexChannels(color: string): [number, number, number] {
  const raw = color.trim().toLowerCase()
  const named: Record<string, string> = {
    white: '#ffffff',
    black: '#000000',
    transparent: '#000000',
  }
  const normalized = named[raw] ?? raw
  const hex = normalized.startsWith('#') ? normalized.slice(1) : normalized
  const expanded =
    hex.length === 3
      ? hex
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : hex.length === 8
        ? hex.slice(0, 6)
        : hex
  if (expanded.length !== 6 || /[^0-9a-f]/.test(expanded)) {
    return [0, 0, 0]
  }
  return [
    parseInt(expanded.slice(0, 2), 16),
    parseInt(expanded.slice(2, 4), 16),
    parseInt(expanded.slice(4, 6), 16),
  ]
}

export function rgbToCmyk(
  r: number,
  g: number,
  b: number,
  opts?: { forceBlackKOnly?: boolean },
): CmykColor {
  const nr = Math.min(1, Math.max(0, r))
  const ng = Math.min(1, Math.max(0, g))
  const nb = Math.min(1, Math.max(0, b))

  // Neutral grayscale / crisp black: avoid rich 4-color muddy black in press output
  if (
    opts?.forceBlackKOnly &&
    Math.abs(nr - ng) < 0.012 &&
    Math.abs(ng - nb) < 0.012 &&
    nr <= 0.18
  ) {
    return { c: 0, m: 0, y: 0, k: Number((1 - nr).toFixed(4)) }
  }

  const k = 1 - Math.max(nr, ng, nb)
  if (k >= 0.9999) {
    return { c: 0, m: 0, y: 0, k: 1 }
  }
  const denom = 1 - k
  return {
    c: Number(((1 - nr - k) / denom).toFixed(4)),
    m: Number(((1 - ng - k) / denom).toFixed(4)),
    y: Number(((1 - nb - k) / denom).toFixed(4)),
    k: Number(k.toFixed(4)),
  }
}

export function hexToCmyk(
  color: string,
  opts?: { forceBlackKOnly?: boolean },
): CmykColor {
  const [r, g, b] = parseHexChannels(color)
  return rgbToCmyk(r / 255, g / 255, b / 255, opts)
}

export function cmykToHex(cmyk: CmykColor): string {
  const r = Math.round(255 * (1 - cmyk.c) * (1 - cmyk.k))
  const g = Math.round(255 * (1 - cmyk.m) * (1 - cmyk.k))
  const b = Math.round(255 * (1 - cmyk.y) * (1 - cmyk.k))
  const toHex = (n: number) => Math.min(255, Math.max(0, n)).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
}

export function formatCmyk(cmyk: CmykColor): string {
  const pct = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100)
  return `C${pct(cmyk.c)} M${pct(cmyk.m)} Y${pct(cmyk.y)} K${pct(cmyk.k)}`
}

export function totalInkCoverage(cmyk: CmykColor): number {
  return Math.round((cmyk.c + cmyk.m + cmyk.y + cmyk.k) * 100)
}

export function isInkCoverageHigh(cmyk: CmykColor, limit = 300): boolean {
  return totalInkCoverage(cmyk) > limit
}

function pdfNum4(n: number): string {
  const s = n.toFixed(4)
  return s.replace(/\.?0+$/, '') || '0'
}

/** Convert PDF `r g b rg` / `r g b RG` operators into DeviceCMYK `c m y k k` / `c m y k K`. */
export function convertPdfStreamRgbToCmyk(
  ops: string,
  opts?: { forceBlackKOnly?: boolean },
): string {
  const forceBlackKOnly = opts?.forceBlackKOnly ?? true
  return ops.replace(
    /(-?(?:\d*\.\d+|\d+))\s+(-?(?:\d*\.\d+|\d+))\s+(-?(?:\d*\.\d+|\d+))\s+(rg|RG)\b/g,
    (_full, rs: string, gs: string, bs: string, op: string) => {
      const cmyk = rgbToCmyk(Number(rs), Number(gs), Number(bs), { forceBlackKOnly })
      const cmykOp = op === 'rg' ? 'k' : 'K'
      return `${pdfNum4(cmyk.c)} ${pdfNum4(cmyk.m)} ${pdfNum4(cmyk.y)} ${pdfNum4(cmyk.k)} ${cmykOp}`
    },
  )
}
