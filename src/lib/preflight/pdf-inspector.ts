import type {
  PdfBoxMm,
  PdfFontFacts,
  PdfImageFacts,
  PdfInspectionFacts,
  PdfOverprintOccurrence,
  PdfPageFacts,
  PdfRichBlackOccurrence,
  PdfSmallColorTextOccurrence,
  PdfTacOccurrence,
  PdfTransparencyOccurrence,
} from './types'

const PT_TO_MM = 25.4 / 72
const latin1Decoder = new TextDecoder('latin1')

interface RawPdfObject {
  num: number
  gen: number
  body: string
  dict: string
  streamStart: number | null
  streamEnd: number | null
}

interface ExtGStateInfo {
  ca: number | null
  CA: number | null
  bm: string | null
  hasSMask: boolean
  op: boolean | null
  OP: boolean | null
}

type Matrix6 = [number, number, number, number, number, number]

const IDENTITY_MATRIX: Matrix6 = [1, 0, 0, 1, 0, 0]

function multiplyMatrix(m1: Matrix6, m2: Matrix6): Matrix6 {
  return [
    m1[0] * m2[0] + m1[1] * m2[2],
    m1[0] * m2[1] + m1[1] * m2[3],
    m1[2] * m2[0] + m1[3] * m2[2],
    m1[2] * m2[1] + m1[3] * m2[3],
    m1[4] * m2[0] + m1[5] * m2[2] + m2[4],
    m1[4] * m2[1] + m1[5] * m2[3] + m2[5],
  ]
}

function getExtension(fileName: string): string {
  const clean = fileName.trim().toLowerCase()
  const idx = clean.lastIndexOf('.')
  return idx >= 0 ? clean.slice(idx) : ''
}

function formatCmykPct(c: number, m: number, y: number, k: number): string {
  const p = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100)
  return `C${p(c)} M${p(m)} Y${p(y)} K${p(k)}`
}

function parseRef(token: string | null | undefined): number | null {
  if (!token) return null
  const m = token.match(/^\s*(\d+)\s+\d+\s+R\s*$/)
  return m ? Number(m[1]) : null
}

function findFirstRef(token: string | null | undefined): number | null {
  if (!token) return null
  const m = token.match(/(\d+)\s+\d+\s+R/)
  return m ? Number(m[1]) : null
}

function findMatchingDictEnd(text: string, startIndex: number): number {
  if (startIndex < 0) return -1
  let depth = 0
  let i = startIndex
  while (i < text.length - 1) {
    if (text[i] === '(') {
      let parenDepth = 1
      i++
      while (i < text.length && parenDepth > 0) {
        if (text[i] === '\\') {
          i += 2
          continue
        }
        if (text[i] === '(') parenDepth++
        else if (text[i] === ')') parenDepth--
        i++
      }
      continue
    }
    if (text[i] === '<' && text[i + 1] === '<') {
      depth++
      i += 2
      continue
    }
    if (text[i] === '>' && text[i + 1] === '>') {
      depth--
      i += 2
      if (depth === 0) return i
      continue
    }
    i++
  }
  return -1
}

function extractTopDict(body: string): string {
  const idx = body.indexOf('<<')
  if (idx === -1) return body
  const end = findMatchingDictEnd(body, idx)
  return end > idx ? body.slice(idx, end) : body
}

function extractDictEntry(dict: string, key: string): string | null {
  const keyNeedle = `/${key}`
  let i = 0
  let depth = 0
  while (i < dict.length) {
    const ch = dict[i]!
    if (ch === '(') {
      let parenDepth = 1
      i++
      while (i < dict.length && parenDepth > 0) {
        if (dict[i] === '\\') {
          i += 2
          continue
        }
        if (dict[i] === '(') parenDepth++
        else if (dict[i] === ')') parenDepth--
        i++
      }
      continue
    }
    if (ch === '<' && dict[i + 1] === '<') {
      depth++
      i += 2
      continue
    }
    if (ch === '>' && dict[i + 1] === '>') {
      depth--
      i += 2
      continue
    }
    if (depth === 1 && dict.startsWith(keyNeedle, i)) {
      const after = dict[i + keyNeedle.length]
      if (!after || /[\s/<>\[\]()%]/.test(after)) {
        let j = i + keyNeedle.length
        while (j < dict.length && /\s/.test(dict[j]!)) j++
        if (j >= dict.length) return null
        if (dict[j] === '<' && dict[j + 1] === '<') {
          const end = findMatchingDictEnd(dict, j)
          return end > j ? dict.slice(j, end) : null
        }
        if (dict[j] === '[') {
          let arrDepth = 0
          const start = j
          while (j < dict.length) {
            if (dict[j] === '[') arrDepth++
            else if (dict[j] === ']') {
              arrDepth--
              if (arrDepth === 0) return dict.slice(start, j + 1)
            }
            j++
          }
          return null
        }
        if (dict[j] === '(') {
          const start = j
          let parenDepth = 1
          j++
          while (j < dict.length && parenDepth > 0) {
            if (dict[j] === '\\') {
              j += 2
              continue
            }
            if (dict[j] === '(') parenDepth++
            else if (dict[j] === ')') parenDepth--
            j++
          }
          return parenDepth === 0 ? dict.slice(start, j) : null
        }
        const rest = dict.slice(j)
        const refMatch = rest.match(/^(\d+\s+\d+\s+R)/)
        if (refMatch) return refMatch[1]!
        const tokMatch = rest.match(/^(\S+?)(?=[\s/<>\[\]()%]|$)/)
        return tokMatch ? tokMatch[1]! : null
      }
    }
    i++
  }
  return null
}

function parseDictNameMap(dict: string): Record<string, string> {
  const result: Record<string, string> = {}
  const inner = dict.trim().replace(/^<<|>>$/g, '')
  let i = 0
  while (i < inner.length) {
    while (i < inner.length && /\s/.test(inner[i]!)) i++
    if (inner[i] !== '/') {
      i++
      continue
    }
    const nameMatch = inner.slice(i).match(/^\/([^\s/<>\[\]()]+)/)
    if (!nameMatch) {
      i++
      continue
    }
    const key = nameMatch[1]!
    const value = extractDictEntry(dict, key)
    if (value) result[key] = value
    i += nameMatch[0].length + (value ? value.length : 0)
  }
  return result
}

function parsePdfLiteral(raw: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\([()\\])/g, '$1')
      .trim()
  }
  if (trimmed.startsWith('<') && trimmed.endsWith('>') && !trimmed.startsWith('<<')) {
    const hex = trimmed.slice(1, -1).replace(/\s+/g, '')
    let out = ''
    for (let i = 0; i + 1 < hex.length; i += 2) {
      const code = parseInt(hex.slice(i, i + 2), 16)
      if (code >= 32 && code <= 126) out += String.fromCharCode(code)
    }
    return out.trim() || null
  }
  return trimmed.replace(/^\//, '').trim() || null
}

function parseBoxMm(raw: string | null): PdfBoxMm | null {
  if (!raw) return null
  const m = raw.match(
    /\[\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\]/,
  )
  if (!m) return null
  const x1 = Number(m[1])
  const y1 = Number(m[2])
  const x2 = Number(m[3])
  const y2 = Number(m[4])
  return {
    xMm: Number((Math.min(x1, x2) * PT_TO_MM).toFixed(2)),
    yMm: Number((Math.min(y1, y2) * PT_TO_MM).toFixed(2)),
    widthMm: Number((Math.abs(x2 - x1) * PT_TO_MM).toFixed(2)),
    heightMm: Number((Math.abs(y2 - y1) * PT_TO_MM).toFixed(2)),
  }
}

function parsePdfObjects(
  bytes: Uint8Array,
  text: string,
): Map<number, RawPdfObject> {
  const objects = new Map<number, RawPdfObject>()
  const objRegex = /(?:^|[\r\n])\s*(\d+)\s+(\d+)\s+obj\b/g
  let match: RegExpExecArray | null

  while ((match = objRegex.exec(text)) !== null) {
    const num = Number(match[1])
    const gen = Number(match[2])
    const bodyStart = match.index + match[0].length
    let dictStart = bodyStart
    while (dictStart < text.length && /\s/.test(text[dictStart]!)) dictStart++
    const isDictObj = text[dictStart] === '<' && text[dictStart + 1] === '<'
    const dictEndOffset = isDictObj ? findMatchingDictEnd(text, dictStart) : -1
    const searchFrom = dictEndOffset > bodyStart ? dictEndOffset : bodyStart
    const postDict = text.slice(searchFrom, Math.min(text.length, searchFrom + 32))
    const streamRel = postDict.match(/^\s*stream(?:\r\n|\n|\r)/)

    let streamStart: number | null = null
    let streamEnd: number | null = null
    let endObjPos = -1

    if (streamRel) {
      streamStart = searchFrom + streamRel[0].length
      const dictText = dictEndOffset > bodyStart ? text.slice(bodyStart, dictEndOffset) : ''
      const lenMatch = dictText.match(/\/Length\s+(\d+)\b(?!\s+\d+\s+R)/)
      if (lenMatch) {
        const declaredLen = Number(lenMatch[1])
        const candidateEnd = streamStart + declaredLen
        if (candidateEnd <= bytes.length) {
          streamEnd = candidateEnd
          const afterStream = text.indexOf('endobj', candidateEnd)
          endObjPos = afterStream !== -1 ? afterStream : candidateEnd
        }
      }
      if (streamEnd === null) {
        const endStreamPos = text.indexOf('endstream', streamStart)
        if (endStreamPos !== -1) {
          streamEnd = endStreamPos
          const afterStream = text.indexOf('endobj', endStreamPos)
          endObjPos = afterStream !== -1 ? afterStream : endStreamPos
        }
      }
    } else {
      endObjPos = text.indexOf('endobj', bodyStart)
    }

    if (endObjPos === -1) endObjPos = Math.min(text.length, bodyStart + 4096)
    const body =
      streamStart !== null
        ? text.slice(bodyStart, streamStart)
        : text.slice(bodyStart, endObjPos)
    objects.set(num, {
      num,
      gen,
      body,
      dict: extractTopDict(body),
      streamStart,
      streamEnd,
    })

    if (endObjPos > objRegex.lastIndex) {
      objRegex.lastIndex = endObjPos + 6
    }
  }

  return objects
}

async function decompressFlate(raw: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format)
      const writer = ds.writable.getWriter()
      await writer.write(new Uint8Array(raw))
      await writer.close()
      const buf = await new Response(ds.readable).arrayBuffer()
      return new Uint8Array(buf)
    } catch {
      // try next format
    }
  }
  return null
}

async function readObjectStreamBytes(
  obj: RawPdfObject,
  fileBytes: Uint8Array,
): Promise<Uint8Array | null> {
  if (obj.streamStart === null || obj.streamEnd === null) return null
  const slice = fileBytes.subarray(obj.streamStart, obj.streamEnd)
  if (/\/Filter\s*(?:\[\s*)?\/FlateDecode\b/.test(obj.dict)) {
    const inflated = await decompressFlate(slice)
    return inflated ?? slice
  }
  return slice
}

const KNOWN_ICC_NAMES: Array<[RegExp, string]> = [
  [/srgb/i, 'sRGB IEC61966-2.1'],
  [/display\s*p3/i, 'Display P3'],
  [/adobe\s*rgb/i, 'Adobe RGB (1998)'],
  [/fogra\s*39|iso\s*coated\s*v2/i, 'FOGRA39 (ISO Coated v2)'],
  [/fogra\s*51|pso\s*coated\s*v3/i, 'PSO Coated v3 (FOGRA51)'],
  [/fogra\s*52|pso\s*uncoated\s*v3/i, 'PSO Uncoated v3 (FOGRA52)'],
  [/swop/i, 'US Web Coated (SWOP) v2'],
  [/gracol/i, 'GRACoL 2006'],
  [/japan\s*color/i, 'Japan Color 2001 Coated'],
  [/accuriopress|c4080/i, 'AccurioPress C4080'],
]

function detectIccNameFromBytes(iccBytes: Uint8Array): string | null {
  const ascii = latin1Decoder.decode(iccBytes).replace(/\0+/g, ' ')
  for (const [pattern, canonical] of KNOWN_ICC_NAMES) {
    if (pattern.test(ascii)) return canonical
  }
  const descIdx = ascii.indexOf('desc')
  if (descIdx !== -1) {
    const window = ascii.slice(descIdx, Math.min(ascii.length, descIdx + 180))
    const readable = window.match(/[A-Za-z0-9][A-Za-z0-9 ._()\-/]{4,48}/g)
    if (readable && readable.length > 0) {
      const candidate = readable.find(
        (s) => !/^desc$|^mluc$|^enUS$/i.test(s.trim()),
      )
      if (candidate) return candidate.trim()
    }
  }
  return null
}

function detectJpegEmbeddedIcc(jpegBytes: Uint8Array): string | null {
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    return null
  }
  let i = 2
  while (i + 4 < jpegBytes.length) {
    if (jpegBytes[i] !== 0xff) {
      i++
      continue
    }
    const marker = jpegBytes[i + 1]!
    if (marker === 0xda || marker === 0xd9) break
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2
      continue
    }
    const segLen = (jpegBytes[i + 2]! << 8) | jpegBytes[i + 3]!
    if (marker === 0xe2 && i + 16 < jpegBytes.length) {
      const header = latin1Decoder.decode(jpegBytes.subarray(i + 4, i + 16))
      if (header.startsWith('ICC_PROFILE')) {
        const end = Math.min(jpegBytes.length, i + 2 + segLen)
        return (
          detectIccNameFromBytes(jpegBytes.subarray(i + 18, end)) ??
          'Perfil ICC incorporado (JPEG APP2)'
        )
      }
    }
    i += 2 + Math.max(2, segLen)
  }
  return null
}

function parseExtGState(dict: string): ExtGStateInfo {
  const caMatch = dict.match(/\/ca\s+(-?\d+(?:\.\d+)?)/)
  const CAMatch = dict.match(/\/CA\s+(-?\d+(?:\.\d+)?)/)
  const bmMatch = dict.match(/\/BM\s+\/([A-Za-z0-9]+)/)
  const opMatch = dict.match(/\/op\s+(true|false)/)
  const OPMatch = dict.match(/\/OP\s+(true|false)/)
  const smask = extractDictEntry(dict, 'SMask')
  const hasSMask = Boolean(smask && !/^\/?None$/i.test(smask.trim()))
  return {
    ca: caMatch ? Number(caMatch[1]) : null,
    CA: CAMatch ? Number(CAMatch[1]) : null,
    bm: bmMatch ? bmMatch[1]! : null,
    hasSMask,
    op: opMatch ? opMatch[1] === 'true' : null,
    OP: OPMatch ? OPMatch[1] === 'true' : null,
  }
}

function tokenizeContentStream(streamText: string): string[] {
  const tokens: string[] = []
  let i = 0
  while (i < streamText.length) {
    const ch = streamText[i]!
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '%') {
      while (i < streamText.length && streamText[i] !== '\n' && streamText[i] !== '\r') i++
      continue
    }
    if (ch === '(') {
      const start = i
      let depth = 1
      i++
      while (i < streamText.length && depth > 0) {
        if (streamText[i] === '\\') {
          i += 2
          continue
        }
        if (streamText[i] === '(') depth++
        else if (streamText[i] === ')') depth--
        i++
      }
      tokens.push(streamText.slice(start, i))
      continue
    }
    if (ch === '[') {
      const start = i
      let depth = 1
      i++
      while (i < streamText.length && depth > 0) {
        if (streamText[i] === '(') {
          i++
          while (i < streamText.length) {
            if (streamText[i] === '\\') {
              i += 2
              continue
            }
            if (streamText[i] === ')') break
            i++
          }
        } else if (streamText[i] === '[') depth++
        else if (streamText[i] === ']') depth--
        i++
      }
      tokens.push(streamText.slice(start, i))
      continue
    }
    if (ch === '<' && streamText[i + 1] === '<') {
      const end = findMatchingDictEnd(streamText, i)
      if (end > i) {
        tokens.push(streamText.slice(i, end))
        i = end
        continue
      }
    }
    if (ch === '<') {
      const end = streamText.indexOf('>', i + 1)
      if (end !== -1) {
        tokens.push(streamText.slice(i, end + 1))
        i = end + 1
        continue
      }
    }
    const start = i
    if (ch === '/') {
      i++
      while (i < streamText.length && !/[\s/<>\[\]()%]/.test(streamText[i]!)) i++
      tokens.push(streamText.slice(start, i))
      continue
    }
    while (i < streamText.length && !/[\s/<>\[\]()%]/.test(streamText[i]!)) i++
    if (i > start) tokens.push(streamText.slice(start, i))
    else i++
  }
  return tokens
}

function resolveDictByEntry(
  rawEntry: string | null,
  objects: Map<number, RawPdfObject>,
): string | null {
  if (!rawEntry) return null
  const ref = parseRef(rawEntry)
  if (ref !== null) return objects.get(ref)?.dict ?? null
  return rawEntry
}

function isFontEmbedded(
  fontDict: string,
  objects: Map<number, RawPdfObject>,
): boolean {
  const fdRef = parseRef(extractDictEntry(fontDict, 'FontDescriptor'))
  if (fdRef !== null) {
    const fd = objects.get(fdRef)?.dict ?? ''
    if (/\/FontFile(?:2|3)?\b/.test(fd)) return true
    return false
  }
  const fdInline = extractDictEntry(fontDict, 'FontDescriptor')
  if (fdInline && /\/FontFile(?:2|3)?\b/.test(fdInline)) return true
  const descEntry = extractDictEntry(fontDict, 'DescendantFonts')
  if (descEntry) {
    const refs = [...descEntry.matchAll(/(\d+)\s+\d+\s+R/g)]
    for (const r of refs) {
      const cidDict = objects.get(Number(r[1]))?.dict ?? ''
      if (isFontEmbedded(cidDict, objects)) return true
    }
  }
  return false
}

export async function inspectFileForPreflight(
  fileName: string,
  bytes: Uint8Array,
): Promise<PdfInspectionFacts> {
  const extension = getExtension(fileName)
  const isPdfExtension = extension === '.pdf'
  const headerSlice = latin1Decoder.decode(bytes.subarray(0, Math.min(bytes.length, 32)))
  const pdfVersionMatch = headerSlice.match(/%PDF-(\d+\.\d+)/)

  const baseFacts: PdfInspectionFacts = {
    fileName,
    fileSizeBytes: bytes.length,
    extension,
    isPdfExtension,
    isCompatiblePrintExtension: isPdfExtension,
    syntaxValid: false,
    syntaxErrors: [],
    encrypted: false,
    pdfVersion: pdfVersionMatch ? pdfVersionMatch[1]! : null,
    pdfxVersion: null,
    pageCount: 0,
    pages: [],
    outputIntents: [],
    iccProfilesFound: [],
    cmykProfileNames: [],
    images: [],
    hasRgbVectorObjects: false,
    maxTac: null,
    tacOccurrences: [],
    richBlackOccurrences: [],
    smallColorTextOccurrences: [],
    fonts: [],
    hasLiveText: false,
    overprintOccurrences: [],
    transparencyOccurrences: [],
  }

  if (!isPdfExtension) {
    baseFacts.syntaxErrors.push(
      `Extensão ${extension || '(sem extensão)'} incompatível com fluxo de impressão PDF.`,
    )
    return baseFacts
  }

  if (!pdfVersionMatch) {
    baseFacts.syntaxErrors.push('Cabeçalho %PDF- ausente ou inválido.')
    return baseFacts
  }

  const text = latin1Decoder.decode(bytes)
  const hasEof = /%%EOF\s*$/.test(text.slice(-1024))
  const hasXref = /\bxref\b/.test(text) || /\/Type\s*\/XRef\b/.test(text)
  const hasStartXref = /\bstartxref\b/.test(text)

  if (!hasXref) baseFacts.syntaxErrors.push('Tabela xref ou XRef stream ausente.')
  if (!hasStartXref) baseFacts.syntaxErrors.push('Ponteiro startxref ausente.')
  if (!hasEof) baseFacts.syntaxErrors.push('Marcador %%EOF ausente no final do arquivo.')

  baseFacts.encrypted = /\/Encrypt\b/.test(text)
  const pdfxMatch = text.match(/\/GTS_PDFXVersion\s*\(([^)]+)\)/) ??
    text.match(/<pdfx:GTS_PDFXVersion>([^<]+)<\/pdfx:GTS_PDFXVersion>/i)
  if (pdfxMatch) baseFacts.pdfxVersion = pdfxMatch[1]!.trim()

  const objects = parsePdfObjects(bytes, text)
  const iccSet = new Set<string>()
  const cmykIccSet = new Set<string>()

  const catalogObj = [...objects.values()].find((o) =>
    /\/Type\s*\/Catalog\b/.test(o.dict),
  )

  if (catalogObj) {
    const oiEntry = extractDictEntry(catalogObj.dict, 'OutputIntents')
    if (oiEntry) {
      const oiRefs = [...oiEntry.matchAll(/(\d+)\s+\d+\s+R/g)].map((m) =>
        Number(m[1]),
      )
      const oiDicts =
        oiRefs.length > 0
          ? oiRefs.map((n) => objects.get(n)?.dict ?? '').filter(Boolean)
          : [oiEntry]

      for (const oiDict of oiDicts) {
        const identifier = parsePdfLiteral(
          extractDictEntry(oiDict, 'OutputConditionIdentifier'),
        )
        const condition = parsePdfLiteral(
          extractDictEntry(oiDict, 'OutputCondition'),
        )
        const info = parsePdfLiteral(extractDictEntry(oiDict, 'Info'))
        const destRef = parseRef(extractDictEntry(oiDict, 'DestOutputProfile'))
        let profileName: string | null = null
        if (destRef !== null) {
          const iccObj = objects.get(destRef)
          if (iccObj) {
            const iccBytes = await readObjectStreamBytes(iccObj, bytes)
            if (iccBytes) profileName = detectIccNameFromBytes(iccBytes)
          }
        }
        const bestName = identifier || profileName || condition || info
        if (bestName) iccSet.add(bestName)
        baseFacts.outputIntents.push({
          identifier,
          condition,
          info,
          profileName: bestName,
        })
      }
    }
  }

  const pageObjects = [...objects.values()].filter((o) =>
    /\/Type\s*\/Page\b(?!s)/.test(o.dict),
  )

  baseFacts.pageCount = pageObjects.length
  baseFacts.syntaxValid =
    baseFacts.syntaxErrors.length === 0 && pageObjects.length > 0
  if (pageObjects.length === 0) {
    baseFacts.syntaxErrors.push('Nenhuma página (/Type /Page) encontrada no PDF.')
  }

  const seenFonts = new Set<string>()
  const seenImages = new Set<string>()

  async function resolveColorSpaceInfo(
    csValue: string | null,
    resourcesDict: string | null,
  ): Promise<{
    kind: PdfImageFacts['colorSpace']
    iccName: string | null
    hasEmbeddedIcc: boolean
  }> {
    let raw = csValue?.trim() ?? null
    if (!raw) return { kind: 'Other', iccName: null, hasEmbeddedIcc: false }

    if (raw.startsWith('/') && resourcesDict) {
      const csMapDict = resolveDictByEntry(
        extractDictEntry(resourcesDict, 'ColorSpace'),
        objects,
      )
      if (csMapDict) {
        const mapped = extractDictEntry(csMapDict, raw.slice(1))
        if (mapped) raw = mapped.trim()
      }
    }

    const refNum = parseRef(raw)
    if (refNum !== null) {
      raw = objects.get(refNum)?.dict ?? raw
    }

    if (/\/DeviceRGB\b/.test(raw)) {
      return { kind: 'DeviceRGB', iccName: null, hasEmbeddedIcc: false }
    }
    if (/\/DeviceCMYK\b/.test(raw)) {
      return { kind: 'DeviceCMYK', iccName: null, hasEmbeddedIcc: false }
    }
    if (/\/DeviceGray\b/.test(raw)) {
      return { kind: 'DeviceGray', iccName: null, hasEmbeddedIcc: false }
    }
    if (/\/ICCBased\b/.test(raw)) {
      const iccRef = findFirstRef(raw)
      let iccName: string | null = null
      let nChannels: number | null = null
      if (iccRef !== null) {
        const iccObj = objects.get(iccRef)
        if (iccObj) {
          const nMatch = iccObj.dict.match(/\/N\s+(\d+)/)
          if (nMatch) nChannels = Number(nMatch[1])
          const iccBytes = await readObjectStreamBytes(iccObj, bytes)
          if (iccBytes) iccName = detectIccNameFromBytes(iccBytes)
        }
      }
      if (iccName) {
        iccSet.add(iccName)
        if (nChannels === 4) cmykIccSet.add(iccName)
      }
      return {
        kind: 'ICCBased',
        iccName,
        hasEmbeddedIcc: true,
      }
    }
    if (/\/Separation\b/.test(raw)) {
      return { kind: 'Separation', iccName: null, hasEmbeddedIcc: false }
    }
    if (/\/Indexed\b/.test(raw)) {
      return { kind: 'Indexed', iccName: null, hasEmbeddedIcc: false }
    }
    return { kind: 'Other', iccName: null, hasEmbeddedIcc: false }
  }

  async function inspectContentStream(
    streamText: string,
    resourcesDict: string | null,
    pageNumber: number,
    initialCtm: Matrix6,
    trimBox: PdfBoxMm | null,
    visitedForms: Set<number>,
  ): Promise<{ hasCropMarks: boolean }> {
    let hasCropMarks = false
    const xObjectDict = resolveDictByEntry(
      resourcesDict ? extractDictEntry(resourcesDict, 'XObject') : null,
      objects,
    )
    const xObjectMap = xObjectDict ? parseDictNameMap(xObjectDict) : {}

    const gsDict = resolveDictByEntry(
      resourcesDict ? extractDictEntry(resourcesDict, 'ExtGState') : null,
      objects,
    )
    const gsMap = gsDict ? parseDictNameMap(gsDict) : {}

    const fontDictRes = resolveDictByEntry(
      resourcesDict ? extractDictEntry(resourcesDict, 'Font') : null,
      objects,
    )
    const fontMap = fontDictRes ? parseDictNameMap(fontDictRes) : {}

    interface GState {
      ctm: Matrix6
      fillSpace: 'DeviceGray' | 'DeviceRGB' | 'DeviceCMYK' | 'ICCBased' | 'Other'
      strokeSpace: 'DeviceGray' | 'DeviceRGB' | 'DeviceCMYK' | 'ICCBased' | 'Other'
      fillCmyk: [number, number, number, number] | null
      strokeCmyk: [number, number, number, number] | null
      fillRgb: [number, number, number] | null
      strokeRgb: [number, number, number] | null
      fillGray: number | null
      strokeGray: number | null
      opFill: boolean
      opStroke: boolean
      fontName: string | null
      fontSizePt: number
      tmScaleY: number
      inText: boolean
    }

    const createDefaultState = (ctm: Matrix6): GState => ({
      ctm,
      fillSpace: 'DeviceGray',
      strokeSpace: 'DeviceGray',
      fillCmyk: null,
      strokeCmyk: null,
      fillRgb: null,
      strokeRgb: null,
      fillGray: 0,
      strokeGray: 0,
      opFill: false,
      opStroke: false,
      fontName: null,
      fontSizePt: 12,
      tmScaleY: 1,
      inText: false,
    })

    const stack: GState[] = []
    let state = createDefaultState(initialCtm)
    const operands: string[] = []
    let lastPathOutsideTrim = false

    const tokens = tokenizeContentStream(streamText)
    for (const tok of tokens) {
      const isOperator =
        /^[A-Za-z*'"]+[0-9*]*$/.test(tok) && !/^(true|false|null)$/.test(tok)

      if (!isOperator) {
        operands.push(tok)
        continue
      }

      const op = tok
      const nums = (count: number): number[] =>
        operands.slice(-count).map((v) => Number(v))

      if (op === 'q') {
        stack.push({ ...state, ctm: [...state.ctm] as Matrix6 })
      } else if (op === 'Q') {
        const popped = stack.pop()
        if (popped) state = popped
      } else if (op === 'cm' && operands.length >= 6) {
        const [a, b, c, d, e, f] = nums(6)
        if ([a, b, c, d, e, f].every(Number.isFinite)) {
          state.ctm = multiplyMatrix([a!, b!, c!, d!, e!, f!], state.ctm)
        }
      } else if (op === 'gs' && operands.length >= 1) {
        const gsName = operands[operands.length - 1]!.replace(/^\//, '')
        const gsEntry = gsMap[gsName]
        const gsBody = resolveDictByEntry(gsEntry ?? null, objects)
        if (gsBody) {
          const info = parseExtGState(gsBody)
          if (info.op !== null) state.opFill = info.op
          if (info.OP !== null) state.opStroke = info.OP
          if (info.ca !== null && info.ca < 0.999) {
            baseFacts.transparencyOccurrences.push({
              pageNumber,
              kind: 'extgstate_alpha',
              detail: `/ExtGState /${gsName} com opacidade de preenchimento ca=${info.ca}`,
            })
          }
          if (info.CA !== null && info.CA < 0.999) {
            baseFacts.transparencyOccurrences.push({
              pageNumber,
              kind: 'extgstate_alpha',
              detail: `/ExtGState /${gsName} com opacidade de traço CA=${info.CA}`,
            })
          }
          if (info.bm && info.bm !== 'Normal' && info.bm !== 'Compatible') {
            baseFacts.transparencyOccurrences.push({
              pageNumber,
              kind: 'blend_mode',
              detail: `/ExtGState /${gsName} com BlendMode /${info.bm}`,
            })
          }
          if (info.hasSMask) {
            baseFacts.transparencyOccurrences.push({
              pageNumber,
              kind: 'smask',
              detail: `/ExtGState /${gsName} com máscara suave (/SMask)`,
            })
          }
        }
      } else if ((op === 'k' || op === 'K') && operands.length >= 4) {
        const [c, m, y, k] = nums(4)
        if ([c, m, y, k].every(Number.isFinite)) {
          const tuple: [number, number, number, number] = [c!, m!, y!, k!]
          if (op === 'k') {
            state.fillSpace = 'DeviceCMYK'
            state.fillCmyk = tuple
            state.fillRgb = null
            state.fillGray = null
          } else {
            state.strokeSpace = 'DeviceCMYK'
            state.strokeCmyk = tuple
            state.strokeRgb = null
            state.strokeGray = null
          }
          const tac = Math.round((c! + m! + y! + k!) * 100)
          const label = formatCmykPct(c!, m!, y!, k!)
          const tacEntry: PdfTacOccurrence = {
            pageNumber,
            tacPercent: tac,
            cmykLabel: label,
            context: op === 'k' ? 'preenchimento vetorial/texto' : 'traço vetorial',
          }
          baseFacts.tacOccurrences.push(tacEntry)
          if (!baseFacts.maxTac || tac > baseFacts.maxTac.tacPercent) {
            baseFacts.maxTac = tacEntry
          }
          if (c! >= 0.99 && m! >= 0.99 && y! >= 0.99 && k! >= 0.99) {
            baseFacts.richBlackOccurrences.push({
              pageNumber,
              cmykLabel: label,
              isRegistrationBlack: true,
              context: op === 'k' ? 'preenchimento C100 M100 Y100 K100' : 'traço C100 M100 Y100 K100',
            })
          } else if (
            k! >= 0.95 &&
            (c! > 0.01 || m! > 0.01 || y! > 0.01) &&
            (Math.abs(c! * 100 - 50) > 15 ||
              Math.abs(m! * 100 - 40) > 15 ||
              Math.abs(y! * 100 - 40) > 15)
          ) {
            baseFacts.richBlackOccurrences.push({
              pageNumber,
              cmykLabel: label,
              isRegistrationBlack: false,
              context: 'preto composto fora do padrão neutro',
            })
          }
        }
      } else if ((op === 'rg' || op === 'RG') && operands.length >= 3) {
        const [r, g, b] = nums(3)
        if ([r, g, b].every(Number.isFinite)) {
          baseFacts.hasRgbVectorObjects = true
          if (op === 'rg') {
            state.fillSpace = 'DeviceRGB'
            state.fillRgb = [r!, g!, b!]
            state.fillCmyk = null
            state.fillGray = null
          } else {
            state.strokeSpace = 'DeviceRGB'
            state.strokeRgb = [r!, g!, b!]
            state.strokeCmyk = null
            state.strokeGray = null
          }
        }
      } else if ((op === 'g' || op === 'G') && operands.length >= 1) {
        const [gray] = nums(1)
        if (Number.isFinite(gray)) {
          if (op === 'g') {
            state.fillSpace = 'DeviceGray'
            state.fillGray = gray!
            state.fillCmyk = null
            state.fillRgb = null
          } else {
            state.strokeSpace = 'DeviceGray'
            state.strokeGray = gray!
            state.strokeCmyk = null
            state.strokeRgb = null
          }
        }
      } else if ((op === 'cs' || op === 'CS') && operands.length >= 1) {
        const csToken = operands[operands.length - 1]!
        const csInfo = await resolveColorSpaceInfo(csToken, resourcesDict)
        if (csInfo.kind === 'ICCBased' || csInfo.kind === 'DeviceRGB') {
          if (csInfo.kind === 'DeviceRGB') baseFacts.hasRgbVectorObjects = true
        }
      } else if ((op === 'm' || op === 're') && operands.length >= 2 && trimBox) {
        const [px, py] = nums(2)
        if (Number.isFinite(px) && Number.isFinite(py)) {
          const absX = state.ctm[0] * px! + state.ctm[2] * py! + state.ctm[4]
          const absY = state.ctm[1] * px! + state.ctm[3] * py! + state.ctm[5]
          const xMm = absX * PT_TO_MM
          const yMm = absY * PT_TO_MM
          if (
            xMm < trimBox.xMm - 0.5 ||
            yMm < trimBox.yMm - 0.5 ||
            xMm > trimBox.xMm + trimBox.widthMm + 0.5 ||
            yMm > trimBox.yMm + trimBox.heightMm + 0.5
          ) {
            lastPathOutsideTrim = true
          }
        }
      } else if (op === 'S' || op === 's' || op === 'f' || op === 'F' || op === 'f*' || op === 'B' || op === 'B*') {
        if ((op === 'S' || op === 's' || op === 'B' || op === 'B*') && lastPathOutsideTrim) {
          hasCropMarks = true
        }
        lastPathOutsideTrim = false

        if ((op === 'f' || op === 'F' || op === 'f*' || op === 'B' || op === 'B*') && state.opFill) {
          if (
            state.fillCmyk &&
            state.fillCmyk[0] <= 0.01 &&
            state.fillCmyk[1] <= 0.01 &&
            state.fillCmyk[2] <= 0.01 &&
            state.fillCmyk[3] <= 0.01
          ) {
            baseFacts.overprintOccurrences.push({
              pageNumber,
              colorLabel: 'C0 M0 Y0 K0 (Branco)',
              reason: 'Overprint ativado em preenchimento branco (objeto pode desaparecer).',
            })
          } else if (
            (state.fillRgb &&
              state.fillRgb[0] >= 0.99 &&
              state.fillRgb[1] >= 0.99 &&
              state.fillRgb[2] >= 0.99) ||
            (state.fillGray !== null && state.fillGray >= 0.99)
          ) {
            baseFacts.overprintOccurrences.push({
              pageNumber,
              colorLabel: 'Branco',
              reason: 'Overprint ativado em preenchimento branco (objeto pode desaparecer).',
            })
          } else if (
            state.fillCmyk &&
            (state.fillCmyk[0] > 0.01 ||
              state.fillCmyk[1] > 0.01 ||
              state.fillCmyk[2] > 0.01) &&
            state.fillCmyk[3] < 0.85
          ) {
            baseFacts.overprintOccurrences.push({
              pageNumber,
              colorLabel: formatCmykPct(...state.fillCmyk),
              reason: 'Overprint inesperado em preenchimento colorido que deveria vazar (knockout).',
            })
          }
        }
        if ((op === 'S' || op === 's' || op === 'B' || op === 'B*') && state.opStroke) {
          if (
            state.strokeCmyk &&
            state.strokeCmyk[0] <= 0.01 &&
            state.strokeCmyk[1] <= 0.01 &&
            state.strokeCmyk[2] <= 0.01 &&
            state.strokeCmyk[3] <= 0.01
          ) {
            baseFacts.overprintOccurrences.push({
              pageNumber,
              colorLabel: 'C0 M0 Y0 K0 (Branco)',
              reason: 'Overprint ativado em traço branco (objeto pode desaparecer).',
            })
          }
        }
      } else if (op === 'BT') {
        state.inText = true
        state.tmScaleY = 1
      } else if (op === 'ET') {
        state.inText = false
      } else if (op === 'Tf' && operands.length >= 2) {
        const fontName = operands[operands.length - 2]!.replace(/^\//, '')
        const size = Number(operands[operands.length - 1])
        state.fontName = fontName
        if (Number.isFinite(size) && size > 0) state.fontSizePt = size
      } else if (op === 'Tm' && operands.length >= 6) {
        const [, , c, d] = nums(6)
        if (Number.isFinite(c) && Number.isFinite(d)) {
          const scale = Math.hypot(c!, d!)
          if (scale > 0) state.tmScaleY = scale
        }
      } else if ((op === 'Tj' || op === 'TJ') && operands.length >= 1) {
        baseFacts.hasLiveText = true
        const rawText = operands[operands.length - 1]!
        const sample = rawText.replace(/[()[\]]/g, '').slice(0, 32).trim() || '(texto)'
        const ctmScaleY = Math.hypot(state.ctm[2], state.ctm[3]) || 1
        const effectiveSizePt = Number(
          (state.fontSizePt * state.tmScaleY * ctmScaleY).toFixed(1),
        )
        if (effectiveSizePt <= 12 && state.fillCmyk) {
          const [c, m, y, k] = state.fillCmyk
          const nonZeroChannels = [c, m, y, k].filter((v) => v > 0.01).length
          if (nonZeroChannels >= 3 && (c > 0.01 || m > 0.01 || y > 0.01)) {
            baseFacts.smallColorTextOccurrences.push({
              pageNumber,
              fontSizePt: effectiveSizePt,
              colorLabel: formatCmykPct(c, m, y, k),
              sampleText: sample,
            })
          }
        }
        if (state.opFill && state.fillCmyk) {
          const [c, m, y, k] = state.fillCmyk
          if (c <= 0.01 && m <= 0.01 && y <= 0.01 && k <= 0.01) {
            baseFacts.overprintOccurrences.push({
              pageNumber,
              colorLabel: 'Texto branco (C0 M0 Y0 K0)',
              reason: 'Overprint ativado em texto branco (risco de sumir na impressão).',
            })
          }
        }
      } else if (op === 'Do' && operands.length >= 1) {
        const resName = operands[operands.length - 1]!.replace(/^\//, '')
        const xRef = parseRef(xObjectMap[resName])
        if (xRef !== null) {
          const xObj = objects.get(xRef)
          if (xObj) {
            if (/\/Subtype\s*\/Form\b/.test(xObj.dict) && !visitedForms.has(xRef)) {
              visitedForms.add(xRef)
              if (/\/Group\b/.test(xObj.dict) && /\/Transparency\b/.test(xObj.dict)) {
                baseFacts.transparencyOccurrences.push({
                  pageNumber,
                  kind: 'group',
                  detail: `Form XObject /${resName} com grupo de transparência (/S /Transparency)`,
                })
              }
              const formBytes = await readObjectStreamBytes(xObj, bytes)
              if (formBytes) {
                const formRes = resolveDictByEntry(
                  extractDictEntry(xObj.dict, 'Resources'),
                  objects,
                )
                const sub = await inspectContentStream(
                  latin1Decoder.decode(formBytes),
                  formRes ?? resourcesDict,
                  pageNumber,
                  state.ctm,
                  trimBox,
                  visitedForms,
                )
                if (sub.hasCropMarks) hasCropMarks = true
              }
            } else if (/\/Subtype\s*\/Image\b/.test(xObj.dict)) {
              const wMatch = xObj.dict.match(/\/Width\s+(\d+)/)
              const hMatch = xObj.dict.match(/\/Height\s+(\d+)/)
              const widthPx = wMatch ? Number(wMatch[1]) : 0
              const heightPx = hMatch ? Number(hMatch[1]) : 0
              const widthPt = Math.hypot(state.ctm[0], state.ctm[1])
              const heightPt = Math.hypot(state.ctm[2], state.ctm[3])
              const placedWidthMm =
                widthPt > 1 ? Number((widthPt * PT_TO_MM).toFixed(2)) : null
              const placedHeightMm =
                heightPt > 1 ? Number((heightPt * PT_TO_MM).toFixed(2)) : null
              const effectivePpi =
                widthPx > 0 && heightPx > 0 && widthPt > 1 && heightPt > 1
                  ? Math.round(
                      Math.min(
                        widthPx / (widthPt / 72),
                        heightPx / (heightPt / 72),
                      ),
                    )
                  : null

              const filterEntry = extractDictEntry(xObj.dict, 'Filter')
              const isJpeg = Boolean(filterEntry && /\/DCTDecode\b/.test(filterEntry))
              const isJpeg2000 = Boolean(
                filterEntry && /\/JPXDecode\b/.test(filterEntry),
              )
              const hasSMask = /\/SMask\b/.test(xObj.dict)
              const csEntry = extractDictEntry(xObj.dict, 'ColorSpace')
              const csInfo = await resolveColorSpaceInfo(csEntry, resourcesDict)

              let iccProfileName = csInfo.iccName
              let hasEmbeddedIcc = csInfo.hasEmbeddedIcc
              let bitsPerPixel: number | null = null

              if (xObj.streamStart !== null && xObj.streamEnd !== null) {
                const rawStreamLen = Math.max(0, xObj.streamEnd - xObj.streamStart)
                if (widthPx > 0 && heightPx > 0) {
                  bitsPerPixel = Number(
                    ((rawStreamLen * 8) / (widthPx * heightPx)).toFixed(2),
                  )
                }
                if (isJpeg && !hasEmbeddedIcc) {
                  const jpegBytes = bytes.subarray(xObj.streamStart, xObj.streamEnd)
                  const app2Icc = detectJpegEmbeddedIcc(jpegBytes)
                  if (app2Icc) {
                    iccProfileName = app2Icc
                    hasEmbeddedIcc = true
                    iccSet.add(app2Icc)
                    if (csInfo.kind === 'DeviceCMYK') cmykIccSet.add(app2Icc)
                  }
                }
              }

              const isWhatsAppName = /whatsapp|wa\d{4}|img[-_]\d+/i.test(fileName)
              const isLowResRgbJpeg =
                isJpeg &&
                (csInfo.kind === 'DeviceRGB' ||
                  (csInfo.kind === 'ICCBased' &&
                    /srgb/i.test(iccProfileName ?? ''))) &&
                ((effectivePpi !== null && effectivePpi < 240) ||
                  (bitsPerPixel !== null && bitsPerPixel < 0.45))
              const isWhatsAppOrCellphoneHeuristic =
                (isWhatsAppName && csInfo.kind === 'DeviceRGB') || isLowResRgbJpeg

              const usageKind: PdfImageFacts['usageKind'] =
                isJpeg || widthPx * heightPx >= 60_000
                  ? 'foto'
                  : widthPx > 0 && heightPx > 0
                    ? 'chapado_logo'
                    : 'desconhecido'

              const imgKey = `${pageNumber}:${resName}:${xRef}:${effectivePpi ?? 'na'}`
              if (!seenImages.has(imgKey)) {
                seenImages.add(imgKey)
                baseFacts.images.push({
                  pageNumber,
                  resourceName: resName,
                  widthPx,
                  heightPx,
                  placedWidthMm,
                  placedHeightMm,
                  effectivePpi,
                  colorSpace: csInfo.kind,
                  iccProfileName,
                  hasEmbeddedIcc,
                  filter: filterEntry?.replace(/\s+/g, ' ').trim() ?? null,
                  bitsPerPixel,
                  isJpeg,
                  isJpeg2000,
                  hasSMask,
                  isWhatsAppOrCellphoneHeuristic,
                  usageKind,
                })
              }

              if (hasSMask) {
                baseFacts.transparencyOccurrences.push({
                  pageNumber,
                  kind: isJpeg2000 ? 'jpx_transparent' : 'smask',
                  detail: `Imagem /${resName} com canal alfa /SMask${isJpeg2000 ? ' em JPEG2000 (/JPXDecode)' : ''}`,
                })
              } else if (isJpeg2000) {
                baseFacts.transparencyOccurrences.push({
                  pageNumber,
                  kind: 'jpx_transparent',
                  detail: `Imagem /${resName} em formato JPEG2000 (/JPXDecode) com risco de transparência`,
                })
              }
            }
          }
        }
      }

      operands.length = 0
    }

    for (const [fontAlias, fontEntry] of Object.entries(fontMap)) {
      const fontRef = parseRef(fontEntry)
      const fontDict = fontRef !== null ? objects.get(fontRef)?.dict : fontEntry
      if (!fontDict) continue
      const baseFontMatch = fontDict.match(/\/BaseFont\s+\/([^\s/<>\[\]()]+)/)
      const subtypeMatch = fontDict.match(/\/Subtype\s+\/([^\s/<>\[\]()]+)/)
      const fontName = baseFontMatch ? baseFontMatch[1]! : fontAlias
      const key = `${pageNumber}:${fontName}`
      if (seenFonts.has(key)) continue
      seenFonts.add(key)
      baseFacts.fonts.push({
        pageNumber,
        name: fontName,
        subtype: subtypeMatch ? subtypeMatch[1]! : 'Desconhecido',
        embedded: isFontEmbedded(fontDict, objects),
      })
    }

    return { hasCropMarks }
  }

  for (let idx = 0; idx < pageObjects.length; idx++) {
    const pageObj = pageObjects[idx]!
    const pageNumber = idx + 1

    let mediaBox = parseBoxMm(extractDictEntry(pageObj.dict, 'MediaBox'))
    if (!mediaBox) {
      const parentRef = parseRef(extractDictEntry(pageObj.dict, 'Parent'))
      if (parentRef !== null) {
        const parentDict = objects.get(parentRef)?.dict ?? ''
        mediaBox = parseBoxMm(extractDictEntry(parentDict, 'MediaBox'))
      }
    }
    const trimBox = parseBoxMm(extractDictEntry(pageObj.dict, 'TrimBox'))
    const bleedBox = parseBoxMm(extractDictEntry(pageObj.dict, 'BleedBox'))
    const cropBox = parseBoxMm(extractDictEntry(pageObj.dict, 'CropBox'))

    if (/\/Group\b/.test(pageObj.dict) && /\/Transparency\b/.test(pageObj.dict)) {
      baseFacts.transparencyOccurrences.push({
        pageNumber,
        kind: 'group',
        detail: `Página ${pageNumber} com Transparency Group (/S /Transparency)`,
      })
    }

    const resourcesDict = resolveDictByEntry(
      extractDictEntry(pageObj.dict, 'Resources'),
      objects,
    )

    const contentsEntry = extractDictEntry(pageObj.dict, 'Contents')
    const contentRefs = contentsEntry
      ? [...contentsEntry.matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => Number(m[1]))
      : []

    let combinedStream = ''
    for (const cRef of contentRefs) {
      const cObj = objects.get(cRef)
      if (!cObj) continue
      const cBytes = await readObjectStreamBytes(cObj, bytes)
      if (cBytes) combinedStream += `${latin1Decoder.decode(cBytes)}\n`
    }

    let hasCropMarks = false
    if (combinedStream) {
      const streamResult = await inspectContentStream(
        combinedStream,
        resourcesDict,
        pageNumber,
        IDENTITY_MATRIX,
        trimBox,
        new Set<number>(),
      )
      hasCropMarks = streamResult.hasCropMarks
    }

    const pageFacts: PdfPageFacts = {
      pageNumber,
      mediaBox,
      trimBox,
      bleedBox,
      cropBox,
      hasCropMarks,
    }
    baseFacts.pages.push(pageFacts)
  }

  baseFacts.iccProfilesFound = [...iccSet]
  baseFacts.cmykProfileNames = [...cmykIccSet]
  return baseFacts
}
