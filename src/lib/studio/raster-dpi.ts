const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function writeU32BE(buf: Uint8Array, offset: number, value: number): void {
  buf[offset] = (value >>> 24) & 0xff
  buf[offset + 1] = (value >>> 16) & 0xff
  buf[offset + 2] = (value >>> 8) & 0xff
  buf[offset + 3] = value & 0xff
}

function readU32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset]! << 24) |
      (buf[offset + 1]! << 16) |
      (buf[offset + 2]! << 8) |
      buf[offset + 3]!) >>>
    0
  )
}

function readU16BE(buf: Uint8Array, offset: number): number {
  return (buf[offset]! << 8) | buf[offset + 1]!
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function isPng(bytes: Uint8Array): boolean {
  return bytes.length > 24 && PNG_SIG.every((b, i) => bytes[i] === b)
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length)
  writeU32BE(chunk, 0, data.length)
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i)
  }
  chunk.set(data, 8)
  const crc = crc32(chunk.subarray(4, 8 + data.length))
  writeU32BE(chunk, 8 + data.length, crc)
  return chunk
}

/** Insert or replace the PNG pHYs chunk with real pixels-per-meter for `dpi`. */
export function injectPngDpi(pngBytes: Uint8Array, dpi: number): Uint8Array {
  if (!isPng(pngBytes) || !Number.isFinite(dpi) || dpi <= 0) return pngBytes
  const ppm = Math.max(1, Math.round(dpi / 0.0254))
  const physData = new Uint8Array(9)
  writeU32BE(physData, 0, ppm)
  writeU32BE(physData, 4, ppm)
  physData[8] = 1 // meter unit
  const physChunk = makePngChunk('pHYs', physData)

  const parts: Uint8Array[] = [pngBytes.subarray(0, 8)]
  let inserted = false
  let pos = 8

  while (pos + 12 <= pngBytes.length) {
    const len = readU32BE(pngBytes, pos)
    const total = 12 + len
    if (pos + total > pngBytes.length) break
    const type = String.fromCharCode(
      pngBytes[pos + 4]!,
      pngBytes[pos + 5]!,
      pngBytes[pos + 6]!,
      pngBytes[pos + 7]!,
    )
    if (type === 'pHYs') {
      if (!inserted) {
        parts.push(physChunk)
        inserted = true
      }
    } else {
      parts.push(pngBytes.subarray(pos, pos + total))
      if (type === 'IHDR' && !inserted) {
        parts.push(physChunk)
        inserted = true
      }
    }
    pos += total
  }
  if (pos < pngBytes.length) {
    parts.push(pngBytes.subarray(pos))
  }

  const outLen = parts.reduce((acc, p) => acc + p.length, 0)
  const out = new Uint8Array(outLen)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** Write real DPI into JPEG APP0 JFIF header (or prepend a JFIF segment right after SOI). */
export function injectJpegDpi(jpegBytes: Uint8Array, dpi: number): Uint8Array {
  if (
    jpegBytes.length < 4 ||
    jpegBytes[0] !== 0xff ||
    jpegBytes[1] !== 0xd8 ||
    !Number.isFinite(dpi) ||
    dpi <= 0
  ) {
    return jpegBytes
  }

  const safeDpi = Math.max(1, Math.min(65535, Math.round(dpi)))
  const copy = new Uint8Array(jpegBytes)
  let pos = 2

  while (pos + 4 <= copy.length && copy[pos] === 0xff) {
    const marker = copy[pos + 1]!
    if (marker === 0xda || marker === 0xd9) break
    const segLen = readU16BE(copy, pos + 2)
    if (
      marker === 0xe0 &&
      segLen >= 16 &&
      pos + 16 < copy.length &&
      copy[pos + 4] === 0x4a &&
      copy[pos + 5] === 0x46 &&
      copy[pos + 6] === 0x49 &&
      copy[pos + 7] === 0x46 &&
      copy[pos + 8] === 0x00
    ) {
      copy[pos + 11] = 1 // DPI (dots per inch)
      copy[pos + 12] = (safeDpi >> 8) & 0xff
      copy[pos + 13] = safeDpi & 0xff
      copy[pos + 14] = (safeDpi >> 8) & 0xff
      copy[pos + 15] = safeDpi & 0xff
      return copy
    }
    if (segLen < 2) break
    pos += 2 + segLen
  }

  // No APP0 JFIF found → prepend an 18-byte APP0 segment right after SOI (FF D8)
  const app0 = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x01,
    0x01, // units = DPI
    (safeDpi >> 8) & 0xff, safeDpi & 0xff,
    (safeDpi >> 8) & 0xff, safeDpi & 0xff,
    0x00, 0x00,
  ])
  const out = new Uint8Array(copy.length + app0.length)
  out.set(copy.subarray(0, 2), 0)
  out.set(app0, 2)
  out.set(copy.subarray(2), 2 + app0.length)
  return out
}

export function inspectRasterDpi(
  bytes: Uint8Array,
  mime = '',
): { dpiX: number; dpiY: number; source: string } | null {
  if (isPng(bytes) || mime.includes('png')) {
    let pos = 8
    while (pos + 12 <= bytes.length) {
      const len = readU32BE(bytes, pos)
      const type = String.fromCharCode(
        bytes[pos + 4]!,
        bytes[pos + 5]!,
        bytes[pos + 6]!,
        bytes[pos + 7]!,
      )
      if (type === 'pHYs' && len === 9 && pos + 17 <= bytes.length) {
        const ppmX = readU32BE(bytes, pos + 8)
        const ppmY = readU32BE(bytes, pos + 12)
        const unit = bytes[pos + 16]
        if (unit === 1 && ppmX > 0 && ppmY > 0) {
          return {
            dpiX: Math.round(ppmX * 0.0254),
            dpiY: Math.round(ppmY * 0.0254),
            source: 'PNG pHYs',
          }
        }
      }
      pos += 12 + len
    }
    return null
  }

  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let pos = 2
    while (pos + 4 <= bytes.length && bytes[pos] === 0xff) {
      const marker = bytes[pos + 1]!
      if (marker === 0xda || marker === 0xd9) break
      const segLen = readU16BE(bytes, pos + 2)
      if (
        marker === 0xe0 &&
        segLen >= 16 &&
        bytes[pos + 4] === 0x4a &&
        bytes[pos + 5] === 0x46 &&
        bytes[pos + 6] === 0x49 &&
        bytes[pos + 7] === 0x46
      ) {
        const unit = bytes[pos + 11]
        const x = readU16BE(bytes, pos + 12)
        const y = readU16BE(bytes, pos + 14)
        if (unit === 1 && x > 0 && y > 0) return { dpiX: x, dpiY: y, source: 'JPEG JFIF' }
        if (unit === 2 && x > 0 && y > 0) {
          return { dpiX: Math.round(x * 2.54), dpiY: Math.round(y * 2.54), source: 'JPEG JFIF (cm)' }
        }
      }
      if (segLen < 2) break
      pos += 2 + segLen
    }
  }

  return null
}

export async function stampBlobDpi(blob: Blob, format: string, dpi: number): Promise<Blob> {
  if (format !== 'png' && format !== 'jpg' && format !== 'jpeg') return blob
  const raw = new Uint8Array(await blob.arrayBuffer())
  const stamped = format === 'png' ? injectPngDpi(raw, dpi) : injectJpegDpi(raw, dpi)
  return new Blob([stamped as BlobPart], { type: blob.type })
}
