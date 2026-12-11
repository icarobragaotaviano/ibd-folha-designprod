/**
 * Gerador puro Node.js (zero dependências) de PDFs sintéticos reais (PDF 1.4/1.6)
 * com tabela xref exata em bytes, prontos para abrir no Adobe Illustrator, Acrobat Pro,
 * RIPs de prova e validar o inspetor/verificador local em F0 (T04, T05 e T06).
 */

export const PT_POR_MM = 72 / 25.4;

function mm(valor) {
  return Number((valor * PT_POR_MM).toFixed(4));
}

function retStr(arr) {
  return '[' + arr.map(v => Number(v.toFixed(4))).join(' ') + ']';
}

class ConstrutorPdf {
  constructor(versao = '1.6') {
    this.versao = versao;
    this.objetos = []; // índice 0 => obj 1
  }

  alocar() {
    this.objetos.push(null);
    return this.objetos.length;
  }

  definir(num, corpo) {
    this.objetos[num - 1] = corpo;
    return num;
  }

  adicionar(corpo) {
    const num = this.alocar();
    this.definir(num, corpo);
    return num;
  }

  adicionarStream(dictCampos, conteudo) {
    const buf = Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo, 'latin1');
    const campos = [`/Length ${buf.length}`, ...dictCampos];
    return this.adicionar(`<< ${campos.join(' ')} >>\nstream\n${buf.toString('latin1')}\nendstream`);
  }

  construir({ rootRef, infoRef = null, encryptRef = null }) {
    const partes = [];
    let offset = 0;
    const anexar = (str) => {
      const b = Buffer.from(str, 'latin1');
      partes.push(b);
      offset += b.length;
    };

    anexar(`%PDF-${this.versao}\n%\xE2\xE3\xCF\xD3\n`);
    const offsets = [0];
    for (let i = 0; i < this.objetos.length; i++) {
      offsets.push(offset);
      anexar(`${i + 1} 0 obj\n${this.objetos[i]}\nendobj\n`);
    }

    const xrefOffset = offset;
    anexar(`xref\n0 ${this.objetos.length + 1}\n`);
    anexar('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) {
      anexar(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }

    const trailerCampos = [`/Size ${this.objetos.length + 1}`, `/Root ${rootRef} 0 R`];
    if (infoRef) trailerCampos.push(`/Info ${infoRef} 0 R`);
    if (encryptRef) trailerCampos.push(`/Encrypt ${encryptRef} 0 R`);

    anexar(`trailer\n<< ${trailerCampos.join(' ')} >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
    return Buffer.concat(partes);
  }
}

/**
 * Desenha uma seta vetorial apontando para cima + borda de corte + marca assimétrica no canto superior esquerdo.
 * Sem depender de fontes externas não embutidas (100% vetorial, compatível com PDF/X).
 */
function streamVetorialCartao({ tx, ty, tw, th, bleed, corCmyk, formaCentral }) {
  const bx = tx - bleed;
  const by = ty - bleed;
  const bw = tw + 2 * bleed;
  const bh = th + 2 * bleed;
  const cx = tx + tw / 2;
  const cy = ty + th / 2;
  const linhas = [
    'q',
    // Fundo claro na área sangrada
    `${corCmyk.fundo} k`,
    `${bx.toFixed(3)} ${by.toFixed(3)} ${bw.toFixed(3)} ${bh.toFixed(3)} re f`,
    // Moldura na TrimBox
    `${corCmyk.borda} K 0.5 w`,
    `${tx.toFixed(3)} ${ty.toFixed(3)} ${tw.toFixed(3)} ${th.toFixed(3)} re S`,
    // Triângulo assimétrico no canto superior esquerdo (referência de orientação)
    `${corCmyk.seta} k`,
    `${(tx + 8).toFixed(3)} ${(ty + th - 8).toFixed(3)} m`,
    `${(tx + 28).toFixed(3)} ${(ty + th - 8).toFixed(3)} l`,
    `${(tx + 8).toFixed(3)} ${(ty + th - 28).toFixed(3)} l f`,
    // Seta vertical no centro apontando para o topo (cabeça do leitor)
    `${corCmyk.seta} K 2 w`,
    `${cx.toFixed(3)} ${(cy - 22).toFixed(3)} m ${cx.toFixed(3)} ${(cy + 22).toFixed(3)} l S`,
    `${(cx - 10).toFixed(3)} ${(cy + 12).toFixed(3)} m ${cx.toFixed(3)} ${(cy + 24).toFixed(3)} l ${(cx + 10).toFixed(3)} ${(cy + 12).toFixed(3)} l S`,
    formaCentral || '',
    'Q'
  ];
  return linhas.filter(Boolean).join('\n');
}

/**
 * T05: PDF multipágina de 3 páginas distintas com caixas assimétricas, origens deslocadas e rotação.
 * - Página 1: 90 × 50 mm (+ 3 mm bleed), origem deslocada (5, 7 mm), rotação 0°.
 * - Página 2: herda MediaBox do nó /Pages, rotação 90°, sem TrimBox/BleedBox explícitas (ambígua).
 * - Página 3: 90 × 50 mm (+ 3 mm bleed), origem deslocada (10, 15 mm), caixas assimétricas na MediaBox.
 */
export function gerarPdfT05Multipagina() {
  const pdf = new ConstrutorPdf('1.6');
  const pagesRef = pdf.alocar();

  // Página 1
  const p1Tx = mm(12), p1Ty = mm(14), p1W = mm(90), p1H = mm(50), bleed = mm(3);
  const s1 = pdf.adicionarStream([], streamVetorialCartao({
    tx: p1Tx, ty: p1Ty, tw: p1W, th: p1H, bleed,
    corCmyk: { fundo: '0.12 0 0 0', borda: '1 0 0 0', seta: '1 0 0 0.2' },
    // 1 barra vertical indicando Página 1
    formaCentral: `1 0 0 0 k ${(p1Tx + mm(72)).toFixed(3)} ${(p1Ty + mm(15)).toFixed(3)} ${mm(4).toFixed(3)} ${mm(20).toFixed(3)} re f`
  }));
  const p1 = pdf.adicionar(`<< /Type /Page /Parent ${pagesRef} 0 R`
    + ` /MediaBox ${retStr([mm(5), mm(7), mm(115), mm(77)])}`
    + ` /CropBox ${retStr([mm(7), mm(9), mm(109), mm(71)])}`
    + ` /BleedBox ${retStr([p1Tx - bleed, p1Ty - bleed, p1Tx + p1W + bleed, p1Ty + p1H + bleed])}`
    + ` /TrimBox ${retStr([p1Tx, p1Ty, p1Tx + p1W, p1Ty + p1H])}`
    + ` /ArtBox ${retStr([p1Tx + mm(5), p1Ty + mm(5), p1Tx + p1W - mm(5), p1Ty + p1H - mm(5)])}`
    + ` /Rotate 0 /Resources << >> /Contents ${s1} 0 R >>`);

  // Página 2 (MediaBox herdada do nó /Pages, rotação 90°, sem TrimBox explícita)
  const s2 = pdf.adicionarStream([], streamVetorialCartao({
    tx: 0, ty: 0, tw: mm(90), th: mm(50), bleed: 0,
    corCmyk: { fundo: '0 0.12 0 0', borda: '0 1 0 0', seta: '0 1 0 0.2' }
  }));
  const p2 = pdf.adicionar(`<< /Type /Page /Parent ${pagesRef} 0 R /Rotate 90 /Resources << >> /Contents ${s2} 0 R >>`);

  // Página 3 (alvo do ensaio F0: caixas deslocadas e assimétricas)
  const p3Tx = mm(13), p3Ty = mm(18), p3W = mm(90), p3H = mm(50);
  const s3 = pdf.adicionarStream([], streamVetorialCartao({
    tx: p3Tx, ty: p3Ty, tw: p3W, th: p3H, bleed,
    corCmyk: { fundo: '0 0 0.18 0', borda: '0 0 0 1', seta: '0 1 1 0' },
    // 3 barras verticais identificando inequivocamente a Página 3
    formaCentral: [0, 6, 12].map(dx =>
      `0 1 1 0 k ${(p3Tx + mm(66 + dx)).toFixed(3)} ${(p3Ty + mm(15)).toFixed(3)} ${mm(3.5).toFixed(3)} ${mm(20).toFixed(3)} re f`
    ).join('\n')
  }));
  const p3 = pdf.adicionar(`<< /Type /Page /Parent ${pagesRef} 0 R`
    + ` /MediaBox ${retStr([mm(0), mm(0), mm(125), mm(88)])}`
    + ` /CropBox ${retStr([mm(8), mm(12), mm(112), mm(76)])}`
    + ` /BleedBox ${retStr([p3Tx - bleed, p3Ty - bleed, p3Tx + p3W + bleed, p3Ty + p3H + bleed])}`
    + ` /TrimBox ${retStr([p3Tx, p3Ty, p3Tx + p3W, p3Ty + p3H])}`
    + ` /Rotate 0 /Resources << >> /Contents ${s3} 0 R >>`);

  // Nó /Pages com MediaBox herdável (usada pela página 2)
  pdf.definir(pagesRef, `<< /Type /Pages /MediaBox ${retStr([0, 0, mm(90), mm(50)])} /Kids [${p1} 0 R ${p2} 0 R ${p3} 0 R] /Count 3 >>`);
  const rootRef = pdf.adicionar(`<< /Type /Catalog /Pages ${pagesRef} 0 R >>`);
  const infoRef = pdf.adicionar('<< /Title (DesignProd F0 T05 Multipagina) /Producer (DesignProd F0) >>');
  return pdf.construir({ rootRef, infoRef });
}

/**
 * T04: Cartão frente e verso assimétrico (90 × 50 mm + 3 mm de sangria) para validar orientação e viradas.
 */
export function gerarPdfT04Assimetrico({ wMm = 90, hMm = 50, sangriaMm = 3 } = {}) {
  const pdf = new ConstrutorPdf('1.6');
  const pagesRef = pdf.alocar();
  const bleed = mm(sangriaMm);
  const w = mm(wMm);
  const h = mm(hMm);
  const media = retStr([0, 0, w + 2 * bleed, h + 2 * bleed]);
  const trim = retStr([bleed, bleed, bleed + w, bleed + h]);

  // Frente: letra A vetorial + seta para cima
  const sFrente = pdf.adicionarStream([], streamVetorialCartao({
    tx: bleed, ty: bleed, tw: w, th: h, bleed,
    corCmyk: { fundo: '0.08 0 0.04 0', borda: '1 0 0 0', seta: '1 0 0 0.2' },
    formaCentral: `0 0 0 1 K 2 w ${(bleed + mm(15)).toFixed(3)} ${(bleed + mm(12)).toFixed(3)} m ${(bleed + mm(22)).toFixed(3)} ${(bleed + mm(34)).toFixed(3)} l ${(bleed + mm(29)).toFixed(3)} ${(bleed + mm(12)).toFixed(3)} l S ${(bleed + mm(17.5)).toFixed(3)} ${(bleed + mm(20)).toFixed(3)} m ${(bleed + mm(26.5)).toFixed(3)} ${(bleed + mm(20)).toFixed(3)} l S`
  }));
  const pFrente = pdf.adicionar(`<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox ${media} /BleedBox ${media} /TrimBox ${trim} /Resources << >> /Contents ${sFrente} 0 R >>`);

  // Verso: letra B vetorial + seta para cima
  const sVerso = pdf.adicionarStream([], streamVetorialCartao({
    tx: bleed, ty: bleed, tw: w, th: h, bleed,
    corCmyk: { fundo: '0 0.08 0.06 0', borda: '0 1 0 0', seta: '0 1 0 0.2' },
    formaCentral: `0 0 0 1 K 2 w ${(bleed + mm(15)).toFixed(3)} ${(bleed + mm(12)).toFixed(3)} m ${(bleed + mm(15)).toFixed(3)} ${(bleed + mm(34)).toFixed(3)} l ${(bleed + mm(27)).toFixed(3)} ${(bleed + mm(34)).toFixed(3)} l ${(bleed + mm(27)).toFixed(3)} ${(bleed + mm(23)).toFixed(3)} l ${(bleed + mm(15)).toFixed(3)} ${(bleed + mm(23)).toFixed(3)} l ${(bleed + mm(28)).toFixed(3)} ${(bleed + mm(23)).toFixed(3)} l ${(bleed + mm(28)).toFixed(3)} ${(bleed + mm(12)).toFixed(3)} l ${(bleed + mm(15)).toFixed(3)} ${(bleed + mm(12)).toFixed(3)} l S`
  }));
  const pVerso = pdf.adicionar(`<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox ${media} /BleedBox ${media} /TrimBox ${trim} /Resources << >> /Contents ${sVerso} 0 R >>`);

  pdf.definir(pagesRef, `<< /Type /Pages /Kids [${pFrente} 0 R ${pVerso} 0 R] /Count 2 >>`);
  const rootRef = pdf.adicionar(`<< /Type /Catalog /Pages ${pagesRef} 0 R >>`);
  const infoRef = pdf.adicionar('<< /Title (DesignProd F0 T04 Frente e Verso Assimetrico) /Producer (DesignProd F0) >>');
  return pdf.construir({ rootRef, infoRef });
}

/**
 * T06: PDF de produção sintético com CMYK, tinta especial IBD_Teste_Verde, sobreimpressão,
 * transparência, marcas em Registro (/Separation /All), Output Intent PDF/X-4 e opções negativas
 * para ensaios de bloqueio (guias imprimíveis, RGB, fonte não embutida, PDF protegido).
 */
export function gerarPdfT06Producao(opcoes = {}) {
  const swMm = Number(opcoes.swMm ?? 320);
  const shMm = Number(opcoes.shMm ?? 450);
  const spotNome = opcoes.spotNome || 'IBD_Teste_Verde';
  const incluirSobreimpressao = opcoes.incluirSobreimpressao !== false;
  const incluirTransparencia = opcoes.incluirTransparencia !== false;
  const incluirRegistro = opcoes.incluirRegistro !== false;
  const incluirOutputIntent = opcoes.incluirOutputIntent !== false;
  const incluirGuiaImprimivel = Boolean(opcoes.incluirGuiaImprimivel);
  const incluirGuiaOcultaNaoImprimivel = Boolean(opcoes.incluirGuiaOcultaNaoImprimivel);
  const incluirRgb = Boolean(opcoes.incluirRgb);
  const fonteNaoIncorporada = Boolean(opcoes.fonteNaoIncorporada);
  const protegido = Boolean(opcoes.protegido);

  const pdf = new ConstrutorPdf('1.6');
  const pagesRef = pdf.alocar();

  // Função tint transform simples CMYK para /Separation
  const tintFnSpot = pdf.adicionar('<< /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [0.85 0 0.75 0] /N 1 >>');
  const tintFnAll = pdf.adicionar('<< /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [1 1 1 1] /N 1 >>');
  const csSpotRef = pdf.adicionar(`[/Separation /${spotNome} /DeviceCMYK ${tintFnSpot} 0 R]`);
  const csRegRef = pdf.adicionar(`[/Separation /All /DeviceCMYK ${tintFnAll} 0 R]`);

  const gsOverprintRef = pdf.adicionar('<< /Type /ExtGState /OP true /op true /OPM 1 >>');
  const gsTranspRef = pdf.adicionar('<< /Type /ExtGState /ca 0.65 /CA 1 /BM /Multiply >>');

  const csCampos = [`/CS_Spot ${csSpotRef} 0 R`];
  if (incluirRegistro) csCampos.push(`/CS_Reg ${csRegRef} 0 R`);

  const gsCampos = [];
  if (incluirSobreimpressao) gsCampos.push(`/GS_OP ${gsOverprintRef} 0 R`);
  if (incluirTransparencia) gsCampos.push(`/GS_TR ${gsTranspRef} 0 R`);

  const fontCampos = [];
  if (fonteNaoIncorporada) {
    const fDesc = pdf.adicionar('<< /Type /FontDescriptor /FontName /Helvetica /Flags 32 /FontBBox [-166 -225 1000 931] >>');
    const fRef = pdf.adicionar(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /FontDescriptor ${fDesc} 0 R >>`);
    fontCampos.push(`/F1 ${fRef} 0 R`);
  }

  const ocgRefs = [];
  const ocgOff = [];
  if (incluirGuiaImprimivel) {
    const ocgGuia = pdf.adicionar('<< /Type /OCG /Name (Folha · Guias de montagem) /Usage << /Print << /PrintState /ON >> >> >>');
    ocgRefs.push(ocgGuia);
  }
  if (incluirGuiaOcultaNaoImprimivel) {
    const ocgGuiaOff = pdf.adicionar('<< /Type /OCG /Name (Folha · Guias de montagem) /Usage << /Print << /PrintState /OFF >> >> >>');
    ocgRefs.push(ocgGuiaOff);
    ocgOff.push(ocgGuiaOff);
  }

  const streamLinhas = [
    'q',
    // Campo magenta CMYK
    '0 1 0 0 k',
    `${mm(40).toFixed(3)} ${mm(40).toFixed(3)} ${mm(90).toFixed(3)} ${mm(50).toFixed(3)} re f`
  ];
  if (incluirSobreimpressao) {
    streamLinhas.push(
      'q /GS_OP gs /CS_Spot cs 1 scn',
      `${mm(70).toFixed(3)} ${mm(50).toFixed(3)} ${mm(60).toFixed(3)} ${mm(30).toFixed(3)} re f Q`
    );
  } else {
    streamLinhas.push(
      'q /CS_Spot cs 1 scn',
      `${mm(70).toFixed(3)} ${mm(50).toFixed(3)} ${mm(60).toFixed(3)} ${mm(30).toFixed(3)} re f Q`
    );
  }
  if (incluirTransparencia) {
    streamLinhas.push(
      'q /GS_TR gs 1 0 0 0 k',
      `${mm(50).toFixed(3)} ${mm(60).toFixed(3)} ${mm(50).toFixed(3)} ${mm(25).toFixed(3)} re f Q`
    );
  }
  if (incluirRegistro) {
    streamLinhas.push(
      'q /CS_Reg CS 1 SCN 0.35 w',
      `${mm(10).toFixed(3)} ${mm(10).toFixed(3)} m ${mm(15).toFixed(3)} ${mm(10).toFixed(3)} l S Q`
    );
  }
  if (incluirRgb) {
    streamLinhas.push('1 0 0 rg 10 10 20 20 re f');
  }
  streamLinhas.push('Q');

  const contentRef = pdf.adicionarStream([], streamLinhas.join('\n'));
  const resPartes = [`/ColorSpace << ${csCampos.join(' ')} >>`];
  if (gsCampos.length) resPartes.push(`/ExtGState << ${gsCampos.join(' ')} >>`);
  if (fontCampos.length) resPartes.push(`/Font << ${fontCampos.join(' ')} >>`);

  const wPt = mm(swMm), hPt = mm(shMm);
  const box = retStr([0, 0, wPt, hPt]);
  const grpTransp = incluirTransparencia ? ' /Group << /Type /Group /S /Transparency /CS /DeviceCMYK >>' : '';
  const pageRef = pdf.adicionar(`<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox ${box} /CropBox ${box} /TrimBox ${box} /BleedBox ${box}${grpTransp} /Resources << ${resPartes.join(' ')} >> /Contents ${contentRef} 0 R >>`);

  pdf.definir(pagesRef, `<< /Type /Pages /Kids [${pageRef} 0 R] /Count 1 >>`);

  const catalogCampos = [`/Type /Catalog`, `/Pages ${pagesRef} 0 R`];
  if (incluirOutputIntent) {
    const iccFake = pdf.adicionarStream(['/N 4'], 'ICC-PROFILE-PLACEHOLDER-FOGRA39');
    const oiRef = pdf.adicionar(`<< /Type /OutputIntent /S /GTS_PDFX /OutputConditionIdentifier (FOGRA39) /OutputCondition (ISO Coated v2) /RegistryName (http://www.color.org) /DestOutputProfile ${iccFake} 0 R >>`);
    catalogCampos.push(`/OutputIntents [${oiRef} 0 R]`);
    const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/"><pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
    const metaRef = pdf.adicionarStream(['/Type /Metadata', '/Subtype /XML'], xmp);
    catalogCampos.push(`/Metadata ${metaRef} 0 R`);
  }
  if (ocgRefs.length) {
    const ocgList = ocgRefs.map(r => `${r} 0 R`).join(' ');
    const offList = ocgOff.map(r => `${r} 0 R`).join(' ');
    catalogCampos.push(`/OCProperties << /OCGs [${ocgList}] /D << /OFF [${offList}] >> >>`);
  }

  const rootRef = pdf.adicionar(`<< ${catalogCampos.join(' ')} >>`);
  const infoRef = pdf.adicionar(`<< /Title (DesignProd F0 T06 Producao) /GTS_PDFXVersion (${incluirOutputIntent ? 'PDF/X-4' : ''}) >>`);
  const encryptRef = protegido ? pdf.adicionar('<< /Filter /Standard /V 2 /R 3 /Length 128 /P -3904 >>') : null;
  return pdf.construir({ rootRef, infoRef, encryptRef });
}
