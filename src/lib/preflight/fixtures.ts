import { PdfWriter } from '@/lib/pdf/pdf-writer'
import type { JobPreflightConfig } from './types'

export interface SyntheticBalcaoSample {
  id: string
  fileName: string
  titulo: string
  descricao: string
  defaultConfig: JobPreflightConfig
  buildBytes: () => Uint8Array
}

function mmToPtNum(mm: number): number {
  return Number(((mm * 72) / 25.4).toFixed(3))
}

function makeFakeIccStream(profileName: string): Uint8Array {
  const header = new Uint8Array(160)
  const enc = new TextEncoder().encode(profileName)
  header.set(new TextEncoder().encode('acsp'), 36)
  header.set(new TextEncoder().encode('desc'), 128)
  header.set(enc.subarray(0, Math.min(enc.length, 28)), 132)
  return header
}

function makeFakeJpeg(byteLength: number): Uint8Array {
  const len = Math.max(32, byteLength)
  const buf = new Uint8Array(len)
  buf[0] = 0xff
  buf[1] = 0xd8
  buf[2] = 0xff
  buf[3] = 0xd9
  return buf
}

function buildWhatsappRgbPdf(): Uint8Array {
  const pdf = new PdfWriter()
  const pagesRef = pdf.reserveObject()
  const wPt = mmToPtNum(107.3)
  const hPt = mmToPtNum(71.5)

  // 600x400 px in 107.3x71.5 mm => ~142 ppi, 9000 bytes => ~0.30 bpp
  const imgObj = pdf.addStreamObject(
    '/Type /XObject /Subtype /Image /Width 600 /Height 400 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
    makeFakeJpeg(9000),
  )

  const ops = [
    'q',
    `${wPt} 0 0 ${hPt} 0 0 cm`,
    '/Im0 Do',
    'Q',
  ].join('\n')

  const contentObj = pdf.addStreamObject('', ops)
  const pageObj = pdf.addObject(
    `<< /Type /Page /Parent ${pdf.ref(pagesRef)} /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${pdf.ref(imgObj)} >> >> /Contents ${pdf.ref(contentObj)} >>`,
  )
  pdf.defineObject(
    pagesRef,
    `<< /Type /Pages /Kids [${pdf.ref(pageObj)}] /Count 1 >>`,
  )
  const catalog = pdf.addObject(`<< /Type /Catalog /Pages ${pdf.ref(pagesRef)} >>`)
  return pdf.finalize(catalog)
}

function buildCleanPdfxFogra39(): Uint8Array {
  const pdf = new PdfWriter()
  const pagesRef = pdf.reserveObject()

  const bleedPt = mmToPtNum(3)
  const trimW = mmToPtNum(90)
  const trimH = mmToPtNum(50)
  const mediaW = mmToPtNum(96)
  const mediaH = mmToPtNum(56)

  const iccObj = pdf.addStreamObject(
    '/N 4',
    makeFakeIccStream('FOGRA39 (ISO Coated v2)'),
  )
  const csObj = pdf.addObject(`[/ICCBased ${pdf.ref(iccObj)}]`)
  const imgObj = pdf.addStreamObject(
    `/Type /XObject /Subtype /Image /Width 1200 /Height 700 /ColorSpace ${pdf.ref(csObj)} /BitsPerComponent 8 /Filter /DCTDecode`,
    makeFakeJpeg(180_000),
  )

  const fontFileObj = pdf.addStreamObject('/Length1 16', new Uint8Array(16))
  const fontDescObj = pdf.addObject(
    `<< /Type /FontDescriptor /FontName /Inter-Regular /Flags 32 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 /FontFile2 ${pdf.ref(fontFileObj)} >>`,
  )
  const fontObj = pdf.addObject(
    `<< /Type /Font /Subtype /TrueType /BaseFont /Inter-Regular /FontDescriptor ${pdf.ref(fontDescObj)} >>`,
  )

  const ops = [
    'q',
    `${mediaW} 0 0 ${mediaH} 0 0 cm`,
    '/Im0 Do',
    'Q',
    // Preto composto neutro C50 M40 Y40 K100 (TAC 230%)
    '0.5 0.4 0.4 1 k',
    '10 10 40 20 re f',
    // Texto pequeno em K100
    'BT',
    '/F1 8 Tf',
    '0 0 0 1 k',
    '20 20 Td',
    '(Texto pequeno K100) Tj',
    'ET',
    // Marca de corte fora do TrimBox
    'q 0 0 0 1 K 0.25 w 0 8.504 m 5 8.504 l S Q',
  ].join('\n')

  const contentObj = pdf.addStreamObject('', ops)
  const pageObj = pdf.addObject(
    `<< /Type /Page /Parent ${pdf.ref(pagesRef)} /MediaBox [0 0 ${mediaW} ${mediaH}] /TrimBox [${bleedPt} ${bleedPt} ${Number((bleedPt + trimW).toFixed(3))} ${Number((bleedPt + trimH).toFixed(3))}] /BleedBox [0 0 ${mediaW} ${mediaH}] /Resources << /XObject << /Im0 ${pdf.ref(imgObj)} >> /Font << /F1 ${pdf.ref(fontObj)} >> >> /Contents ${pdf.ref(contentObj)} >>`,
  )
  pdf.defineObject(
    pagesRef,
    `<< /Type /Pages /Kids [${pdf.ref(pageObj)}] /Count 1 >>`,
  )

  const oiObj = pdf.addObject(
    `<< /Type /OutputIntent /S /GTS_PDFX /OutputConditionIdentifier (FOGRA39) /OutputCondition (ISO Coated v2 FOGRA39) /Info (FOGRA39) /DestOutputProfile ${pdf.ref(iccObj)} >>`,
  )
  const catalog = pdf.addObject(
    `<< /Type /Catalog /Pages ${pdf.ref(pagesRef)} /OutputIntents [${pdf.ref(oiObj)}] >>`,
  )
  const info = pdf.addObject(
    '<< /Title (Cartao Balcao Limpo) /GTS_PDFXVersion (PDF/X-1a:2001) >>',
  )
  return pdf.finalize(catalog, info)
}

function buildCmykSwopCorErrosPdf(): Uint8Array {
  const pdf = new PdfWriter()
  const pagesRef = pdf.reserveObject()
  const wPt = mmToPtNum(90)
  const hPt = mmToPtNum(50)

  const swopIcc = pdf.addStreamObject(
    '/N 4',
    makeFakeIccStream('US Web Coated (SWOP) v2'),
  )
  const csObj = pdf.addObject(`[/ICCBased ${pdf.ref(swopIcc)}]`)
  const imgObj = pdf.addStreamObject(
    `/Type /XObject /Subtype /Image /Width 1100 /Height 650 /ColorSpace ${pdf.ref(csObj)} /BitsPerComponent 8 /Filter /DCTDecode`,
    makeFakeJpeg(160_000),
  )

  const gsOverprint = pdf.addObject('<< /Type /ExtGState /op true /OP true /OPM 1 >>')
  const fontUnembedded = pdf.addObject(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  )

  const ops = [
    'q',
    `${wPt} 0 0 ${hPt} 0 0 cm`,
    '/Im0 Do',
    'Q',
    // TAC 350% (acima do teto de couché 330%)
    '0.90 0.90 0.80 0.90 k',
    '10 10 50 30 re f',
    // Preto de registro C100 M100 Y100 K100
    '1 1 1 1 k',
    '70 10 30 20 re f',
    // Texto pequeno em 4 cores
    'BT',
    '/F1 8 Tf',
    '0.4 0.3 0.3 0.9 k',
    '15 40 Td',
    '(Texto miudo 4 cores) Tj',
    'ET',
    // Branco com overprint ativado
    'q',
    '/GS1 gs',
    '0 0 0 0 k',
    '100 20 40 20 re f',
    'Q',
  ].join('\n')

  const contentObj = pdf.addStreamObject('', ops)
  const pageObj = pdf.addObject(
    `<< /Type /Page /Parent ${pdf.ref(pagesRef)} /MediaBox [0 0 ${wPt} ${hPt}] /TrimBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${pdf.ref(imgObj)} >> /ExtGState << /GS1 ${pdf.ref(gsOverprint)} >> /Font << /F1 ${pdf.ref(fontUnembedded)} >> >> /Contents ${pdf.ref(contentObj)} >>`,
  )
  pdf.defineObject(
    pagesRef,
    `<< /Type /Pages /Kids [${pdf.ref(pageObj)}] /Count 1 >>`,
  )

  const oiObj = pdf.addObject(
    `<< /Type /OutputIntent /S /GTS_PDFX /OutputConditionIdentifier (US Web Coated (SWOP) v2) /DestOutputProfile ${pdf.ref(swopIcc)} >>`,
  )
  const catalog = pdf.addObject(
    `<< /Type /Catalog /Pages ${pdf.ref(pagesRef)} /OutputIntents [${pdf.ref(oiObj)}] >>`,
  )
  const info = pdf.addObject('<< /GTS_PDFXVersion (PDF/X-1a:2001) >>')
  return pdf.finalize(catalog, info)
}

function buildInternoP3TransparenciaPdf(): Uint8Array {
  const pdf = new PdfWriter()
  const pagesRef = pdf.reserveObject()
  const bleedPt = mmToPtNum(3)
  const trimW = mmToPtNum(148)
  const trimH = mmToPtNum(210)
  const mediaW = mmToPtNum(154)
  const mediaH = mmToPtNum(216)

  const p3Icc = pdf.addStreamObject('/N 3', makeFakeIccStream('Display P3'))
  const p3Cs = pdf.addObject(`[/ICCBased ${pdf.ref(p3Icc)}]`)
  const srgbIcc = pdf.addStreamObject(
    '/N 3',
    makeFakeIccStream('sRGB IEC61966-2.1'),
  )
  const srgbCs = pdf.addObject(`[/ICCBased ${pdf.ref(srgbIcc)}]`)

  const photoObj = pdf.addStreamObject(
    `/Type /XObject /Subtype /Image /Width 1200 /Height 900 /ColorSpace ${pdf.ref(p3Cs)} /BitsPerComponent 8 /Filter /DCTDecode`,
    makeFakeJpeg(220_000),
  )
  const logoObj = pdf.addStreamObject(
    `/Type /XObject /Subtype /Image /Width 240 /Height 120 /ColorSpace ${pdf.ref(srgbCs)} /BitsPerComponent 8`,
    new Uint8Array(1024),
  )
  const smaskObj = pdf.addStreamObject(
    '/Type /XObject /Subtype /Image /Width 200 /Height 200 /ColorSpace /DeviceGray /BitsPerComponent 8',
    new Uint8Array(1000),
  )
  const jpxObj = pdf.addStreamObject(
    `/Type /XObject /Subtype /Image /Width 200 /Height 200 /ColorSpace /DeviceCMYK /BitsPerComponent 8 /Filter /JPXDecode /SMask ${pdf.ref(smaskObj)}`,
    new Uint8Array(1200),
  )
  const gsTrans = pdf.addObject('<< /Type /ExtGState /ca 0.6 /CA 0.6 /BM /Multiply >>')
  const fontFileObj = pdf.addStreamObject('/Length1 16', new Uint8Array(16))
  const fontDescObj = pdf.addObject(
    `<< /Type /FontDescriptor /FontName /Inter-Bold /Flags 32 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 /FontFile2 ${pdf.ref(fontFileObj)} >>`,
  )
  const fontObj = pdf.addObject(
    `<< /Type /Font /Subtype /TrueType /BaseFont /Inter-Bold /FontDescriptor ${pdf.ref(fontDescObj)} >>`,
  )

  const photoWPt = mmToPtNum(90)
  const photoHPt = mmToPtNum(67.5)
  const logoWPt = mmToPtNum(20)
  const logoHPt = mmToPtNum(10)
  const jpxPt = mmToPtNum(15)

  const ops = [
    `q ${photoWPt} 0 0 ${photoHPt} 20 20 cm /ImPhoto Do Q`,
    `q ${logoWPt} 0 0 ${logoHPt} 20 240 cm /ImLogo Do Q`,
    `q /GS1 gs ${jpxPt} 0 0 ${jpxPt} 20 300 cm /ImJpx Do Q`,
    // TAC 340% em arquivo interno -> corrige_e_segue
    '0.90 0.80 0.80 0.90 k 10 10 30 30 re f',
    'BT /F1 14 Tf 0 0 0 1 k 30 30 Td (Titulo Vivo) Tj ET',
  ].join('\n')

  const contentObj = pdf.addStreamObject('', ops)
  const pageObj = pdf.addObject(
    `<< /Type /Page /Parent ${pdf.ref(pagesRef)} /MediaBox [0 0 ${mediaW} ${mediaH}] /TrimBox [${bleedPt} ${bleedPt} ${Number((bleedPt + trimW).toFixed(3))} ${Number((bleedPt + trimH).toFixed(3))}] /BleedBox [0 0 ${mediaW} ${mediaH}] /Group << /S /Transparency /CS /DeviceCMYK >> /Resources << /XObject << /ImPhoto ${pdf.ref(photoObj)} /ImLogo ${pdf.ref(logoObj)} /ImJpx ${pdf.ref(jpxObj)} >> /ExtGState << /GS1 ${pdf.ref(gsTrans)} >> /Font << /F1 ${pdf.ref(fontObj)} >> >> /Contents ${pdf.ref(contentObj)} >>`,
  )
  pdf.defineObject(
    pagesRef,
    `<< /Type /Pages /Kids [${pdf.ref(pageObj)}] /Count 1 >>`,
  )
  const catalog = pdf.addObject(`<< /Type /Catalog /Pages ${pdf.ref(pagesRef)} >>`)
  return pdf.finalize(catalog)
}

export const SYNTHETIC_BALCAO_SAMPLES: SyntheticBalcaoSample[] = [
  {
    id: 'whatsapp-rgb',
    fileName: 'balcao-01-whatsapp-rgb.pdf',
    titulo: 'Foto RGB de WhatsApp/Celular (142 ppi)',
    descricao:
      'PDF sem sangria, sem PDF/X e com imagem JPEG DeviceRGB comprimida a 142 ppi efetivos.',
    defaultConfig: {
      jobId: 'OS-1042',
      substrato: 'couche',
      perfil_saida_esperado: 'FOGRA39',
      origem_arquivo: 'cliente',
      formato_esperado_mm: { largura: 105, altura: 70 },
      sangria_esperada_mm: 3,
      exigir_transparencia_achatada: true,
      exigir_texto_em_curvas: false,
      exigir_marcas_corte: false,
      exigir_pdfx: true,
    },
    buildBytes: buildWhatsappRgbPdf,
  },
  {
    id: 'pdfx-fogra39',
    fileName: 'balcao-02-pdfx-fogra39.pdf',
    titulo: 'PDF/X-1a Limpo (FOGRA39 · Couché)',
    descricao:
      'Cartão 90×50 mm com sangria 3 mm, marcas de corte, Output Intent FOGRA39, fonte incorporada e K100.',
    defaultConfig: {
      jobId: 'OS-1043',
      substrato: 'couche',
      perfil_saida_esperado: 'FOGRA39',
      origem_arquivo: 'cliente',
      formato_esperado_mm: { largura: 90, altura: 50 },
      sangria_esperada_mm: 3,
      exigir_transparencia_achatada: true,
      exigir_texto_em_curvas: false,
      exigir_marcas_corte: true,
      exigir_pdfx: true,
    },
    buildBytes: buildCleanPdfxFogra39,
  },
  {
    id: 'cmyk-swop-cor',
    fileName: 'balcao-03-cmyk-swop-erros-cor.pdf',
    titulo: 'CMYK SWOP + TAC 350% + Overprint + Fonte não incorporada',
    descricao:
      'PDF de cliente com perfil de outra praça (SWOP v2), TAC acima do teto, preto de registro, texto 8pt em 4 cores e overprint no branco.',
    defaultConfig: {
      jobId: 'OS-1044',
      substrato: 'couche',
      perfil_saida_esperado: 'FOGRA39',
      origem_arquivo: 'cliente',
      formato_esperado_mm: { largura: 90, altura: 50 },
      sangria_esperada_mm: 3,
      exigir_transparencia_achatada: true,
      exigir_texto_em_curvas: false,
      exigir_marcas_corte: false,
      exigir_pdfx: true,
    },
    buildBytes: buildCmykSwopCorErrosPdf,
  },
  {
    id: 'interno-p3-transparencia',
    fileName: 'balcao-04-interno-p3-transparencia.pdf',
    titulo: 'Arquivo Interno (Display P3 + sRGB + Transparência + JPX)',
    descricao:
      'Arte interna com imagens RGB com perfil ICC, grupo de transparência, JPEG2000 com máscara e texto vivo.',
    defaultConfig: {
      jobId: 'OS-1045',
      substrato: 'couche',
      perfil_saida_esperado: 'FOGRA39',
      origem_arquivo: 'interno',
      formato_esperado_mm: { largura: 148, altura: 210 },
      sangria_esperada_mm: 3,
      exigir_transparencia_achatada: true,
      exigir_texto_em_curvas: true,
      exigir_marcas_corte: false,
      exigir_pdfx: false,
    },
    buildBytes: buildInternoP3TransparenciaPdf,
  },
  {
    id: 'png-cliente',
    fileName: 'balcao-05-arte-cliente.png',
    titulo: 'PNG Enviado para Impressão (Extensão Incompatível)',
    descricao: 'Arquivo PNG recebido no balcão fora do fluxo PDF.',
    defaultConfig: {
      jobId: 'OS-1046',
      substrato: 'couche',
      perfil_saida_esperado: 'FOGRA39',
      origem_arquivo: 'cliente',
      sangria_esperada_mm: 3,
      exigir_transparencia_achatada: true,
      exigir_texto_em_curvas: false,
      exigir_marcas_corte: false,
      exigir_pdfx: true,
    },
    buildBytes: () =>
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
  },
  {
    id: 'pdf-corrompido',
    fileName: 'balcao-06-arquivo-corrompido.pdf',
    titulo: 'PDF Corrompido / Truncado',
    descricao: 'Arquivo PDF sem tabela xref nem %%EOF.',
    defaultConfig: {
      jobId: 'OS-1047',
      substrato: 'nao_revestido',
      perfil_saida_esperado: 'PSO Uncoated v3 (FOGRA52)',
      origem_arquivo: 'cliente',
      sangria_esperada_mm: 3,
      exigir_transparencia_achatada: true,
      exigir_texto_em_curvas: false,
      exigir_marcas_corte: false,
      exigir_pdfx: true,
    },
    buildBytes: () => new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Broken true >>'),
  },
]
