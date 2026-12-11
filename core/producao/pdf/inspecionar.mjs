/**
 * Módulo local de inspeção e verificação de PDF em Node.js puro (zero dependências externas).
 *
 * Lê estrutura PDF (1.3–2.0, incluindo /ObjStm e streams FlateDecode), caixas por página
 * (MediaBox, CropBox, TrimBox, BleedBox, ArtBox com origem explícita/herdada/derivada),
 * rotação, UserUnit, fontes incorporadas, Output Intent, separações CMYK/Spot/DeviceN/Registro,
 * sobreimpressão, transparência e camadas OCG (guias).
 *
 * Suporta acoplamento de validador externo (ex.: veraPDF, qpdf) via `opcoes.validadorExterno`.
 * Quando nenhum validador externo de conformidade PDF/X estiver conectado, registra
 * explicitamente `nao_verificado` conforme regra do projeto técnico.
 */
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';

export const MM_POR_PT = 25.4 / 72;
export const TOLERANCIA_PDF_MM = 0.05;

const PADRAO_CAMADA_GUIA = /\b(guias?|guides?|gabarito\s*·?\s*guias?)\b/i;

/* ---------------- Tokenizador e parser de objetos PDF ---------------- */

function ehEspaco(code) {
  return code === 0 || code === 9 || code === 10 || code === 12 || code === 13 || code === 32;
}

function ehDelimitador(code) {
  return (
    code === 40 || code === 41 || // ( )
    code === 60 || code === 62 || // < >
    code === 91 || code === 93 || // [ ]
    code === 123 || code === 125 || // { }
    code === 47 || code === 37 // / %
  );
}

function decodificarNomePdf(raw) {
  return raw.replace(/#([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

class LeitorPdf {
  constructor(texto, pos = 0) {
    this.texto = texto;
    this.len = texto.length;
    this.pos = pos;
  }

  pularEspacosEComentarios() {
    while (this.pos < this.len) {
      const c = this.texto.charCodeAt(this.pos);
      if (ehEspaco(c)) {
        this.pos++;
      } else if (c === 37) { // % comentário
        while (this.pos < this.len && this.texto.charCodeAt(this.pos) !== 10 && this.texto.charCodeAt(this.pos) !== 13) {
          this.pos++;
        }
      } else {
        break;
      }
    }
  }

  lerToken() {
    this.pularEspacosEComentarios();
    if (this.pos >= this.len) return null;
    const c = this.texto.charCodeAt(this.pos);

    if (c === 60 && this.texto.charCodeAt(this.pos + 1) === 60) {
      this.pos += 2;
      return { tipo: 'dict_ini' };
    }
    if (c === 62 && this.texto.charCodeAt(this.pos + 1) === 62) {
      this.pos += 2;
      return { tipo: 'dict_fim' };
    }
    if (c === 91) { this.pos++; return { tipo: 'arr_ini' }; }
    if (c === 93) { this.pos++; return { tipo: 'arr_fim' }; }
    if (c === 47) { // /Nome
      this.pos++;
      const ini = this.pos;
      while (this.pos < this.len) {
        const ch = this.texto.charCodeAt(this.pos);
        if (ehEspaco(ch) || ehDelimitador(ch)) break;
        this.pos++;
      }
      return { tipo: 'nome', valor: decodificarNomePdf(this.texto.slice(ini, this.pos)) };
    }
    if (c === 40) { // String literal (...)
      this.pos++;
      let prof = 1;
      let out = '';
      while (this.pos < this.len && prof > 0) {
        const ch = this.texto[this.pos++];
        if (ch === '\\') {
          const prox = this.texto[this.pos++];
          if (prox === 'n') out += '\n';
          else if (prox === 'r') out += '\r';
          else if (prox === 't') out += '\t';
          else if (prox === '(' || prox === ')' || prox === '\\') out += prox;
          else if (prox !== '\r' && prox !== '\n') out += prox || '';
        } else if (ch === '(') {
          prof++;
          out += ch;
        } else if (ch === ')') {
          prof--;
          if (prof > 0) out += ch;
        } else {
          out += ch;
        }
      }
      return { tipo: 'str', valor: out };
    }
    if (c === 60) { // String hex <...>
      this.pos++;
      const ini = this.pos;
      while (this.pos < this.len && this.texto.charCodeAt(this.pos) !== 62) this.pos++;
      const hex = this.texto.slice(ini, this.pos).replace(/\s+/g, '');
      if (this.pos < this.len) this.pos++;
      let out = '';
      for (let i = 0; i < hex.length; i += 2) {
        const par = hex.slice(i, i + 2).padEnd(2, '0');
        out += String.fromCharCode(parseInt(par, 16));
      }
      return { tipo: 'str', valor: out, hex: true };
    }

    // Palavra / número / booleano / null
    const ini = this.pos;
    while (this.pos < this.len) {
      const ch = this.texto.charCodeAt(this.pos);
      if (ehEspaco(ch) || ehDelimitador(ch)) break;
      this.pos++;
    }
    const raw = this.texto.slice(ini, this.pos);
    if (raw === 'true') return { tipo: 'bool', valor: true };
    if (raw === 'false') return { tipo: 'bool', valor: false };
    if (raw === 'null') return { tipo: 'null', valor: null };
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)) return { tipo: 'num', valor: Number(raw) };
    return { tipo: 'kw', valor: raw };
  }

  lerValor() {
    const tok = this.lerToken();
    if (!tok) return undefined;
    if (tok.tipo === 'dict_ini') {
      const dict = { __tipo: 'dict' };
      while (this.pos < this.len) {
        const salvo = this.pos;
        const chave = this.lerToken();
        if (!chave || chave.tipo === 'dict_fim') break;
        if (chave.tipo !== 'nome') {
          this.pos = salvo;
          break;
        }
        dict[chave.valor] = this.lerValor();
      }
      return dict;
    }
    if (tok.tipo === 'arr_ini') {
      const arr = [];
      while (this.pos < this.len) {
        const salvo = this.pos;
        const prox = this.lerToken();
        if (!prox || prox.tipo === 'arr_fim') break;
        this.pos = salvo;
        arr.push(this.lerValor());
      }
      return arr;
    }
    if (tok.tipo === 'num' && Number.isInteger(tok.valor) && tok.valor >= 0) {
      // Verifica se é referência indireta "N G R"
      const salvo = this.pos;
      const t2 = this.lerToken();
      if (t2 && t2.tipo === 'num' && Number.isInteger(t2.valor) && t2.valor >= 0) {
        const t3 = this.lerToken();
        if (t3 && t3.tipo === 'kw' && t3.valor === 'R') {
          return { __tipo: 'ref', num: tok.valor, gen: t2.valor };
        }
      }
      this.pos = salvo;
      return tok.valor;
    }
    if (tok.tipo === 'nome') return { __tipo: 'nome', valor: tok.valor };
    if (tok.tipo === 'str') return tok.valor;
    if (tok.tipo === 'bool' || tok.tipo === 'null' || tok.tipo === 'num') return tok.valor;
    return { __tipo: 'kw', valor: tok.valor };
  }
}

function ehRef(v) { return Boolean(v && typeof v === 'object' && v.__tipo === 'ref'); }
function ehDict(v) { return Boolean(v && typeof v === 'object' && v.__tipo === 'dict'); }
function ehNome(v) { return Boolean(v && typeof v === 'object' && v.__tipo === 'nome'); }
function nomeDe(v) { return ehNome(v) ? v.valor : (typeof v === 'string' ? v : null); }

/* ---------------- Extração de objetos, streams e /ObjStm ---------------- */

function descomprimirStream(rawBuf, filtro) {
  const filtros = Array.isArray(filtro)
    ? filtro.map(nomeDe).filter(Boolean)
    : (nomeDe(filtro) ? [nomeDe(filtro)] : []);
  let dados = rawBuf;
  for (const f of filtros) {
    if (f === 'FlateDecode' || f === 'Fl') {
      try {
        dados = inflateSync(dados);
      } catch {
        return null;
      }
    } else {
      return null;
    }
  }
  return dados;
}

function parsearDocumentoPdf(buffer) {
  const texto = buffer.toString('latin1');
  const mCab = texto.slice(0, 1024).match(/%PDF-(\d+\.\d+)/);
  if (!mCab) {
    throw new Error('Arquivo não contém cabeçalho %PDF válido.');
  }
  const versaoPdf = mCab[1];
  const objetos = new Map();

  // Varredura de objetos indiretos "N G obj ... endobj" (mantém última definição em atualizações incrementais)
  const reObj = /(?:^|[\r\n\s])(\d+)\s+(\d+)\s+obj(?:\s|(?=[<\[(/%]))/g;
  let match;
  while ((match = reObj.exec(texto)) !== null) {
    const num = Number(match[1]);
    const gen = Number(match[2]);
    const iniCorpo = reObj.lastIndex;
    const leitor = new LeitorPdf(texto, iniCorpo);
    const valor = leitor.lerValor();
    leitor.pularEspacosEComentarios();

    let streamRaw = null;
    if (texto.startsWith('stream', leitor.pos)) {
      let sPos = leitor.pos + 6;
      if (texto.charCodeAt(sPos) === 13 && texto.charCodeAt(sPos + 1) === 10) sPos += 2;
      else if (texto.charCodeAt(sPos) === 10 || texto.charCodeAt(sPos) === 13) sPos += 1;

      const fimStream = texto.indexOf('endstream', sPos);
      if (fimStream !== -1) {
        let fimDados = fimStream;
        if (fimDados > sPos && texto.charCodeAt(fimDados - 1) === 10) fimDados--;
        if (fimDados > sPos && texto.charCodeAt(fimDados - 1) === 13) fimDados--;
        streamRaw = buffer.subarray(sPos, fimDados);
        reObj.lastIndex = fimStream + 9;
      }
    }
    objetos.set(num, { num, gen, valor, streamRaw });
  }

  // Expansão de Object Streams (/Type /ObjStm) comuns em PDF 1.5+ / Illustrator
  for (const obj of Array.from(objetos.values())) {
    if (ehDict(obj.valor) && nomeDe(obj.valor.Type) === 'ObjStm' && obj.streamRaw) {
      const dec = descomprimirStream(obj.streamRaw, obj.valor.Filter);
      const n = Number(obj.valor.N || 0);
      const first = Number(obj.valor.First || 0);
      if (!dec || !(n > 0) || !(first >= 0)) continue;
      const strStm = dec.toString('latin1');
      const cab = strStm.slice(0, first).trim().split(/\s+/).map(Number);
      for (let i = 0; i < n && i * 2 + 1 < cab.length; i++) {
        const objNum = cab[i * 2];
        const offset = first + cab[i * 2 + 1];
        const proxOff = (i + 1 < n && (i + 1) * 2 + 1 < cab.length) ? first + cab[(i + 1) * 2 + 1] : strStm.length;
        const leitor = new LeitorPdf(strStm.slice(offset, proxOff), 0);
        const val = leitor.lerValor();
        if (!objetos.has(objNum)) {
          objetos.set(objNum, { num: objNum, gen: 0, valor: val, streamRaw: null });
        }
      }
    }
  }

  // Coleta trailers tradicionais e XRef streams (o último prevalece em atualizações incrementais)
  const trailers = [];
  const reTrailer = /\btrailer\s*<</g;
  let tm;
  while ((tm = reTrailer.exec(texto)) !== null) {
    const leitor = new LeitorPdf(texto, tm.index + tm[0].length - 2);
    const d = leitor.lerValor();
    if (ehDict(d)) trailers.push(d);
  }
  for (const obj of objetos.values()) {
    if (ehDict(obj.valor) && nomeDe(obj.valor.Type) === 'XRef') {
      trailers.push(obj.valor);
    }
  }

  const trailer = Object.assign({ __tipo: 'dict' }, ...trailers);

  function resolver(v, visitados = new Set()) {
    let atual = v;
    while (ehRef(atual)) {
      if (visitados.has(atual.num)) return null;
      visitados.add(atual.num);
      const encontrado = objetos.get(atual.num);
      if (!encontrado) return null;
      atual = encontrado.valor;
    }
    return atual;
  }

  function resolverObjeto(v) {
    if (!ehRef(v)) return { valor: v, streamRaw: null };
    return objetos.get(v.num) || null;
  }

  function textoStream(obj) {
    if (!obj || !obj.streamRaw) return '';
    const raw = obj.valor?.Filter ? descomprimirStream(obj.streamRaw, obj.valor.Filter) : obj.streamRaw;
    return raw ? raw.toString('latin1') : '';
  }

  return { versaoPdf, objetos, trailer, resolver, resolverObjeto, textoStream };
}

/* ---------------- Conversão de caixas e inspeção de páginas ---------------- */

function lerRetangulo(valor, resolver) {
  const arr = resolver(valor);
  if (!Array.isArray(arr) || arr.length !== 4) return null;
  const nums = arr.map(n => Number(resolver(n)));
  if (!nums.every(Number.isFinite)) return null;
  const [x0, y0, x1, y1] = nums;
  return [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
}

function caixaParaMetricas(retPt, userUnit = 1) {
  if (!retPt) return null;
  const fator = MM_POR_PT * userUnit;
  const [x0, y0, x1, y1] = retPt;
  const wPt = x1 - x0;
  const hPt = y1 - y0;
  return {
    pt: [x0, y0, x1, y1],
    mm: [
      Number((x0 * fator).toFixed(4)),
      Number((y0 * fator).toFixed(4)),
      Number((x1 * fator).toFixed(4)),
      Number((y1 * fator).toFixed(4))
    ],
    wPt: Number(wPt.toFixed(4)),
    hPt: Number(hPt.toFixed(4)),
    wMm: Number((wPt * fator).toFixed(4)),
    hMm: Number((hPt * fator).toFixed(4)),
    origemDeslocada: Math.abs(x0) > 1e-4 || Math.abs(y0) > 1e-4
  };
}

function coletarPaginas(doc, noRef, herdado, saida, visitados = new Set()) {
  if (ehRef(noRef)) {
    if (visitados.has(noRef.num)) return;
    visitados.add(noRef.num);
  }
  const no = doc.resolver(noRef);
  if (!ehDict(no)) return;
  const tipo = nomeDe(doc.resolver(no.Type));

  const mediaBoxPropria = no.MediaBox ? lerRetangulo(no.MediaBox, doc.resolver) : null;
  const cropBoxPropria = no.CropBox ? lerRetangulo(no.CropBox, doc.resolver) : null;
  const rotateProprio = no.Rotate !== undefined ? Number(doc.resolver(no.Rotate)) : null;
  const resourcesProprio = no.Resources ? doc.resolver(no.Resources) : null;

  const proxHerdado = {
    mediaBox: mediaBoxPropria || herdado.mediaBox,
    cropBox: cropBoxPropria || herdado.cropBox,
    rotate: Number.isFinite(rotateProprio) ? rotateProprio : herdado.rotate,
    resources: resourcesProprio || herdado.resources
  };

  if (tipo === 'Pages' && Array.isArray(doc.resolver(no.Kids))) {
    for (const kid of doc.resolver(no.Kids)) {
      coletarPaginas(doc, kid, proxHerdado, saida, visitados);
    }
    return;
  }

  if (tipo === 'Page') {
    const userUnit = Number(doc.resolver(no.UserUnit)) || 1;
    const rotacao = ((((Number.isFinite(rotateProprio) ? rotateProprio : herdado.rotate) || 0) % 360) + 360) % 360;

    const mediaPt = mediaBoxPropria || herdado.mediaBox;
    const cropPt = cropBoxPropria || herdado.cropBox || mediaPt;
    const trimPtExplicita = no.TrimBox ? lerRetangulo(no.TrimBox, doc.resolver) : null;
    const bleedPtExplicita = no.BleedBox ? lerRetangulo(no.BleedBox, doc.resolver) : null;
    const artPtExplicita = no.ArtBox ? lerRetangulo(no.ArtBox, doc.resolver) : null;

    const origemCaixas = {
      mediaBox: mediaBoxPropria ? 'explicita' : (herdado.mediaBox ? 'herdada' : 'ausente'),
      cropBox: cropBoxPropria ? 'explicita' : (herdado.cropBox ? 'herdada' : (mediaPt ? 'derivada' : 'ausente')),
      trimBox: trimPtExplicita ? 'explicita' : (cropPt ? 'derivada' : 'ausente'),
      bleedBox: bleedPtExplicita ? 'explicita' : (cropPt ? 'derivada' : 'ausente'),
      artBox: artPtExplicita ? 'explicita' : 'ausente'
    };

    const caixas = {
      mediaBox: caixaParaMetricas(mediaPt, userUnit),
      cropBox: caixaParaMetricas(cropPt, userUnit),
      trimBox: caixaParaMetricas(trimPtExplicita || cropPt, userUnit),
      bleedBox: caixaParaMetricas(bleedPtExplicita || cropPt, userUnit),
      artBox: caixaParaMetricas(artPtExplicita, userUnit)
    };

    const caixaUtilAmbigua = origemCaixas.trimBox !== 'explicita'
      && origemCaixas.bleedBox !== 'explicita'
      && origemCaixas.artBox !== 'explicita';

    const refDim = caixas.trimBox || caixas.cropBox || caixas.mediaBox;
    const girada90 = rotacao === 90 || rotacao === 270;
    const dimensoesEfetivasMm = refDim
      ? { w: girada90 ? refDim.hMm : refDim.wMm, h: girada90 ? refDim.wMm : refDim.hMm }
      : null;

    saida.push({
      indice: saida.length + 1,
      rotacao,
      userUnit,
      unidade: 'mm',
      caixas,
      origemCaixas,
      caixaUtilAmbigua,
      dimensoesEfetivasMm,
      noPagina: no,
      resourcesEfetivos: resourcesProprio || herdado.resources
    });
  }
}

/* ---------------- Inspeção de recursos, tintas, transparência e fontes ---------------- */

function analisarColorSpace(doc, csVal, acc, prof = 0) {
  if (prof > 6) return;
  const cs = doc.resolver(csVal);
  if (ehNome(cs)) {
    const n = cs.valor;
    if (n === 'DeviceCMYK') acc.espacosCor.add('DeviceCMYK');
    else if (n === 'DeviceRGB') acc.espacosCor.add('DeviceRGB');
    else if (n === 'DeviceGray') acc.espacosCor.add('DeviceGray');
    return;
  }
  if (!Array.isArray(cs) || !cs.length) return;
  const familia = nomeDe(doc.resolver(cs[0]));
  if (!familia) return;
  acc.espacosCor.add(familia);

  if (familia === 'Separation') {
    const tinta = nomeDe(doc.resolver(cs[1]));
    if (tinta === 'All') acc.temRegistro = true;
    else if (tinta && tinta !== 'None') acc.tintasEspeciais.add(tinta);
    if (cs[2]) analisarColorSpace(doc, cs[2], acc, prof + 1);
  } else if (familia === 'DeviceN') {
    const tintas = doc.resolver(cs[1]);
    if (Array.isArray(tintas)) {
      for (const t of tintas) {
        const nome = nomeDe(doc.resolver(t));
        if (!nome || nome === 'None') continue;
        if (nome === 'All') acc.temRegistro = true;
        else if (!['Cyan', 'Magenta', 'Yellow', 'Black'].includes(nome)) acc.tintasEspeciais.add(nome);
        else acc.espacosCor.add('DeviceCMYK');
      }
    }
    if (cs[2]) analisarColorSpace(doc, cs[2], acc, prof + 1);
  } else if (familia === 'ICCBased') {
    const objIcc = doc.resolverObjeto(cs[1]);
    const nCanais = Number(doc.resolver(objIcc?.valor?.N));
    if (nCanais === 4) acc.espacosCor.add('ICCBased-CMYK');
    else if (nCanais === 3) acc.espacosCor.add('ICCBased-RGB');
    else if (nCanais === 1) acc.espacosCor.add('ICCBased-Gray');
  } else if (familia === 'Indexed' && cs[1]) {
    analisarColorSpace(doc, cs[1], acc, prof + 1);
  }
}

function inspecionarResources(doc, resVal, acc, xobjectsVisitados = new Set()) {
  const res = doc.resolver(resVal);
  if (!ehDict(res)) return;

  // ColorSpaces
  const csDict = doc.resolver(res.ColorSpace);
  if (ehDict(csDict)) {
    for (const [chave, val] of Object.entries(csDict)) {
      if (chave === '__tipo') continue;
      analisarColorSpace(doc, val, acc);
    }
  }

  // ExtGStates (sobreimpressão e transparência)
  const gsDict = doc.resolver(res.ExtGState);
  if (ehDict(gsDict)) {
    for (const [chave, val] of Object.entries(gsDict)) {
      if (chave === '__tipo') continue;
      const gs = doc.resolver(val);
      if (!ehDict(gs)) continue;
      const opStroke = doc.resolver(gs.OP);
      const opFill = doc.resolver(gs.op);
      const opm = doc.resolver(gs.OPM);
      if (opStroke === true || opFill === true) {
        acc.sobreimpressao.ativa = true;
        acc.sobreimpressao.estados.push({
          nome: chave,
          OP: opStroke === true,
          op: opFill === true,
          OPM: Number.isFinite(opm) ? opm : 0
        });
      }
      const CA = Number(doc.resolver(gs.CA));
      const ca = Number(doc.resolver(gs.ca));
      const bm = nomeDe(doc.resolver(gs.BM));
      const smask = doc.resolver(gs.SMask);
      const temSmask = smask !== undefined && nomeDe(smask) !== 'None';
      if ((Number.isFinite(CA) && CA < 1) || (Number.isFinite(ca) && ca < 1) || (bm && bm !== 'Normal') || temSmask) {
        acc.transparencia.presente = true;
        acc.transparencia.ocorrencias.push({
          origem: `ExtGState/${chave}`,
          CA: Number.isFinite(CA) ? CA : 1,
          ca: Number.isFinite(ca) ? ca : 1,
          BM: bm || 'Normal',
          SMask: temSmask
        });
      }
    }
  }

  // Fontes
  const fontDict = doc.resolver(res.Font);
  if (ehDict(fontDict)) {
    for (const [chave, val] of Object.entries(fontDict)) {
      if (chave === '__tipo') continue;
      const f = doc.resolver(val);
      if (!ehDict(f)) continue;
      const subtipo = nomeDe(doc.resolver(f.Subtype)) || 'Desconhecido';
      const baseFont = nomeDe(doc.resolver(f.BaseFont)) || chave;
      let incorporada = subtipo === 'Type3';
      let desc = doc.resolver(f.FontDescriptor);
      if (!ehDict(desc) && subtipo === 'Type0') {
        const descend = doc.resolver(f.DescendantFonts);
        if (Array.isArray(descend) && descend.length) {
          const cid = doc.resolver(descend[0]);
          if (ehDict(cid)) desc = doc.resolver(cid.FontDescriptor);
        }
      }
      if (ehDict(desc)) {
        if (desc.FontFile || desc.FontFile2 || desc.FontFile3) incorporada = true;
      }
      if (!acc.fontesMapa.has(`${baseFont}:${subtipo}`)) {
        acc.fontesMapa.set(`${baseFont}:${subtipo}`, { nome: baseFont, subtipo, incorporada });
      }
    }
  }

  // XObjects (imagens e Form XObjects recursivos)
  const xoDict = doc.resolver(res.XObject);
  if (ehDict(xoDict)) {
    for (const [chave, val] of Object.entries(xoDict)) {
      if (chave === '__tipo') continue;
      if (ehRef(val)) {
        if (xobjectsVisitados.has(val.num)) continue;
        xobjectsVisitados.add(val.num);
      }
      const xoObj = doc.resolverObjeto(val);
      const xo = xoObj?.valor;
      if (!ehDict(xo)) continue;
      const sub = nomeDe(doc.resolver(xo.Subtype));
      if (sub === 'Image') {
        acc.imagens.push({
          nome: chave,
          larguraPx: Number(doc.resolver(xo.Width)) || 0,
          alturaPx: Number(doc.resolver(xo.Height)) || 0,
          bitsPorComponente: Number(doc.resolver(xo.BitsPerComponent)) || 0
        });
        if (xo.ColorSpace) analisarColorSpace(doc, xo.ColorSpace, acc);
        if (xo.SMask) {
          acc.transparencia.presente = true;
          acc.transparencia.ocorrencias.push({ origem: `Image/${chave}`, SMask: true });
        }
      } else if (sub === 'Form') {
        const grp = doc.resolver(xo.Group);
        if (ehDict(grp) && nomeDe(doc.resolver(grp.S)) === 'Transparency') {
          acc.transparencia.presente = true;
          acc.transparencia.ocorrencias.push({ origem: `Form/${chave}`, grupoTransparencia: true });
        }
        if (xo.Resources) inspecionarResources(doc, xo.Resources, acc, xobjectsVisitados);
        analisarOperadoresStream(doc.textoStream(xoObj), acc);
      }
    }
  }
}

function analisarOperadoresStream(conteudo, acc) {
  if (!conteudo) return;
  // Detecta uso direto de operadores de cor DeviceCMYK / DeviceRGB / DeviceGray no stream
  if (/(?:^|\s)[\d.]+\s+[\d.]+\s+[\d.]+\s+[\d.]+\s+[kK](?:\s|$)/.test(conteudo)) {
    acc.espacosCor.add('DeviceCMYK');
  }
  if (/(?:^|\s)[\d.]+\s+[\d.]+\s+[\d.]+\s+(?:rg|RG)(?:\s|$)/.test(conteudo)) {
    acc.espacosCor.add('DeviceRGB');
  }
  if (/(?:^|\s)[\d.]+\s+[gG](?:\s|$)/.test(conteudo)) {
    acc.espacosCor.add('DeviceGray');
  }
}

function inspecionarCamadasOcg(doc, catalogo) {
  const ocp = doc.resolver(catalogo?.OCProperties);
  if (!ehDict(ocp)) return [];
  const ocgs = doc.resolver(ocp.OCGs);
  if (!Array.isArray(ocgs)) return [];

  const offNums = new Set();
  const def = doc.resolver(ocp.D);
  if (ehDict(def)) {
    const offList = doc.resolver(def.OFF);
    if (Array.isArray(offList)) {
      for (const ref of offList) if (ehRef(ref)) offNums.add(ref.num);
    }
  }

  const camadas = [];
  for (const item of ocgs) {
    const refNum = ehRef(item) ? item.num : null;
    const ocg = doc.resolver(item);
    if (!ehDict(ocg)) continue;
    const nome = String(doc.resolver(ocg.Name) || '');
    const usage = doc.resolver(ocg.Usage);
    const printUsage = ehDict(usage) ? doc.resolver(usage.Print) : null;
    const printState = ehDict(printUsage) ? nomeDe(doc.resolver(printUsage.PrintState)) : null;
    const visivelInicial = refNum !== null ? !offNums.has(refNum) : true;
    const imprimivel = printState ? printState !== 'OFF' : visivelInicial;
    camadas.push({
      nome,
      visivelInicial,
      imprimivel,
      pareceGuia: PADRAO_CAMADA_GUIA.test(nome)
    });
  }
  return camadas;
}

function inspecionarOutputIntentsEMetadados(doc, catalogo) {
  const intentsRaw = doc.resolver(catalogo?.OutputIntents);
  const outputIntents = [];
  if (Array.isArray(intentsRaw)) {
    for (const item of intentsRaw) {
      const oi = doc.resolver(item);
      if (!ehDict(oi)) continue;
      outputIntents.push({
        subtipo: nomeDe(doc.resolver(oi.S)) || null,
        identificador: String(doc.resolver(oi.OutputConditionIdentifier) || ''),
        condicao: String(doc.resolver(oi.OutputCondition) || ''),
        registro: String(doc.resolver(oi.RegistryName) || ''),
        temPerfilIcc: Boolean(oi.DestOutputProfile)
      });
    }
  }

  let pdfxDeclarado = null;
  const info = doc.resolver(doc.trailer?.Info);
  if (ehDict(info)) {
    const gts = doc.resolver(info.GTS_PDFXVersion);
    if (typeof gts === 'string' && gts.trim()) pdfxDeclarado = gts.trim();
  }
  const metaObj = doc.resolverObjeto(catalogo?.Metadata);
  const xmp = doc.textoStream(metaObj);
  if (!pdfxDeclarado && xmp) {
    const m = xmp.match(/<pdfxid:GTS_PDFXVersion>([^<]+)<\/pdfxid:GTS_PDFXVersion>/i)
      || xmp.match(/GTS_PDFXVersion=["']([^"']+)["']/i);
    if (m) pdfxDeclarado = m[1].trim();
  }

  return { outputIntents, pdfxDeclarado };
}

/* ---------------- API pública: inspecionarPdf e verificarPdfProducao ---------------- */

export async function inspecionarPdf(entrada) {
  const buffer = Buffer.isBuffer(entrada) ? entrada : await readFile(entrada);
  const hashSha256 = createHash('sha256').update(buffer).digest('hex');
  const doc = parsearDocumentoPdf(buffer);

  const protegido = Boolean(doc.trailer.Encrypt);
  if (protegido) {
    return {
      versaoPdf: doc.versaoPdf,
      tamanhoBytes: buffer.length,
      hashSha256,
      protegido: true,
      totalPaginas: 0,
      paginas: [],
      espacosCor: [],
      tintasEspeciais: [],
      temRegistro: false,
      sobreimpressao: { ativa: false, estados: [] },
      transparencia: { presente: false, ocorrencias: [] },
      fontes: [],
      imagens: [],
      camadasOcg: [],
      outputIntents: [],
      pdfxDeclarado: null
    };
  }

  const catalogo = doc.resolver(doc.trailer.Root);
  if (!ehDict(catalogo)) {
    throw new Error('Catálogo /Root não encontrado no PDF.');
  }

  const paginasBrutas = [];
  coletarPaginas(doc, catalogo.Pages, { mediaBox: null, cropBox: null, rotate: 0, resources: null }, paginasBrutas);

  const acc = {
    espacosCor: new Set(),
    tintasEspeciais: new Set(),
    temRegistro: false,
    sobreimpressao: { ativa: false, estados: [] },
    transparencia: { presente: false, ocorrencias: [] },
    fontesMapa: new Map(),
    imagens: []
  };

  for (const pg of paginasBrutas) {
    const grp = doc.resolver(pg.noPagina.Group);
    if (ehDict(grp) && nomeDe(doc.resolver(grp.S)) === 'Transparency') {
      acc.transparencia.presente = true;
      acc.transparencia.ocorrencias.push({ origem: `Page/${pg.indice}`, grupoTransparencia: true });
    }
    inspecionarResources(doc, pg.resourcesEfetivos, acc);

    const contents = pg.noPagina.Contents;
    if (ehRef(contents)) {
      analisarOperadoresStream(doc.textoStream(doc.resolverObjeto(contents)), acc);
    } else if (Array.isArray(doc.resolver(contents))) {
      for (const ref of doc.resolver(contents)) {
        analisarOperadoresStream(doc.textoStream(doc.resolverObjeto(ref)), acc);
      }
    }
  }

  const camadasOcg = inspecionarCamadasOcg(doc, catalogo);
  const { outputIntents, pdfxDeclarado } = inspecionarOutputIntentsEMetadados(doc, catalogo);

  return {
    versaoPdf: doc.versaoPdf,
    tamanhoBytes: buffer.length,
    hashSha256,
    protegido: false,
    totalPaginas: paginasBrutas.length,
    paginas: paginasBrutas.map(({ noPagina, resourcesEfetivos, ...limpa }) => limpa),
    espacosCor: Array.from(acc.espacosCor).sort(),
    tintasEspeciais: Array.from(acc.tintasEspeciais).sort(),
    temRegistro: acc.temRegistro,
    sobreimpressao: acc.sobreimpressao,
    transparencia: acc.transparencia,
    fontes: Array.from(acc.fontesMapa.values()),
    imagens: acc.imagens,
    camadasOcg,
    outputIntents,
    pdfxDeclarado
  };
}

/**
 * Executa a verificação local de um PDF de produção exportado, comparando contra expectativas
 * (dimensões de folha, número de páginas, tintas esperadas, sobreimpressão, transparência,
 * ausência de guias imprimíveis, Output Intent e conformidade PDF/X plugável).
 */
export async function verificarPdfProducao(entrada, opcoes = {}) {
  const inspecao = await inspecionarPdf(entrada);
  const toleranciaMm = Number(opcoes.toleranciaMm ?? TOLERANCIA_PDF_MM);
  const ocorrencias = [];

  if (inspecao.protegido) {
    ocorrencias.push({
      codigo: 'PDF_PROTEGIDO',
      gravidade: 'critico',
      mensagem: 'PDF protegido/criptografado (/Encrypt); liberação bloqueada.'
    });
    return {
      bloqueiaProducao: true,
      permiteProvaIdentificada: false,
      conformidadePdfX: { status: 'nao_verificado', validador: null, declarado: null },
      ocorrencias,
      inspecao
    };
  }

  if (inspecao.totalPaginas === 0) {
    ocorrencias.push({
      codigo: 'PDF_SEM_PAGINAS',
      gravidade: 'critico',
      mensagem: 'O PDF exportado não possui páginas válidas.'
    });
  }

  // 1. Conferência de quantidade de páginas e dimensões contra o plano esperado
  if (Number.isInteger(opcoes.paginasEsperadas) && inspecao.totalPaginas !== opcoes.paginasEsperadas) {
    ocorrencias.push({
      codigo: 'CONTAGEM_PAGINAS_DIVERGENTE',
      gravidade: 'critico',
      mensagem: `Esperadas ${opcoes.paginasEsperadas} página(s), encontradas ${inspecao.totalPaginas}.`
    });
  }

  if (opcoes.dimensoesEsperadasMm) {
    const { w, h } = opcoes.dimensoesEsperadasMm;
    for (const pg of inspecao.paginas) {
      const dim = pg.dimensoesEfetivasMm;
      if (!dim) continue;
      const dw = Math.abs(dim.w - w);
      const dh = Math.abs(dim.h - h);
      if (dw > toleranciaMm || dh > toleranciaMm) {
        ocorrencias.push({
          codigo: 'DIMENSAO_PAGINA_DIVERGENTE',
          gravidade: 'critico',
          pagina: pg.indice,
          mensagem: `Página ${pg.indice} mede ${dim.w.toFixed(2)} × ${dim.h.toFixed(2)} mm; esperado ${w.toFixed(2)} × ${h.toFixed(2)} mm (tolerância ${toleranciaMm} mm).`
        });
      }
    }
  }

  // 2. Caixas ambíguas
  for (const pg of inspecao.paginas) {
    if (pg.caixaUtilAmbigua) {
      ocorrencias.push({
        codigo: 'CAIXA_UTIL_AMBIGUA',
        gravidade: opcoes.exigirTrimBox ? 'critico' : 'aviso',
        pagina: pg.indice,
        mensagem: `Página ${pg.indice} não possui TrimBox/BleedBox explícita (derivada de ${pg.origemCaixas.cropBox === 'explicita' ? 'CropBox' : 'MediaBox'}).`
      });
    }
  }

  // 3. Fontes não incorporadas
  for (const fonte of inspecao.fontes) {
    if (!fonte.incorporada) {
      ocorrencias.push({
        codigo: 'FONTE_NAO_INCORPORADA',
        gravidade: 'critico',
        fonte: fonte.nome,
        mensagem: `Fonte "${fonte.nome}" (${fonte.subtipo}) não está incorporada no PDF.`
      });
    }
  }

  // 4. Espaços de cor, RGB inesperado, tintas especiais e Registro
  if (opcoes.proibirRgb !== false && (inspecao.espacosCor.includes('DeviceRGB') || inspecao.espacosCor.includes('ICCBased-RGB'))) {
    ocorrencias.push({
      codigo: 'RGB_ENCONTRADO',
      gravidade: 'critico',
      mensagem: 'Conteúdo em RGB detectado no PDF de produção CMYK.'
    });
  }
  if (Array.isArray(opcoes.tintasEspeciaisEsperadas)) {
    for (const spot of opcoes.tintasEspeciaisEsperadas) {
      if (!inspecao.tintasEspeciais.includes(spot)) {
        ocorrencias.push({
          codigo: 'TINTA_ESPECIAL_AUSENTE',
          gravidade: 'critico',
          tinta: spot,
          mensagem: `Tinta especial esperada "${spot}" não encontrada nas separações do PDF.`
        });
      }
    }
  }
  if (opcoes.exigirRegistro && !inspecao.temRegistro) {
    ocorrencias.push({
      codigo: 'REGISTRO_AUSENTE',
      gravidade: 'critico',
      mensagem: 'Nenhuma marca em cor de Registro (/Separation /All) encontrada no PDF.'
    });
  }
  if (opcoes.exigirSobreimpressao && !inspecao.sobreimpressao.ativa) {
    ocorrencias.push({
      codigo: 'SOBREIMPRESSAO_AUSENTE',
      gravidade: 'critico',
      mensagem: 'Sobreimpressão esperada não foi detectada nos estados gráficos do PDF.'
    });
  }
  if (opcoes.esperarTransparenciaViva && !inspecao.transparencia.presente) {
    ocorrencias.push({
      codigo: 'TRANSPARENCIA_ACHATADA',
      gravidade: 'aviso',
      mensagem: 'Transparência viva esperada não foi encontrada (possível achatamento na exportação).'
    });
  }

  // 5. Guias imprimíveis vazadas no PDF de produção
  const guiasImprimiveis = inspecao.camadasOcg.filter(c => c.pareceGuia && c.imprimivel);
  if (guiasImprimiveis.length) {
    ocorrencias.push({
      codigo: 'GUIAS_NO_PDF_PRODUCAO',
      gravidade: 'critico',
      camadas: guiasImprimiveis.map(g => g.nome),
      mensagem: `Camada(s) de guias imprimíveis presentes no PDF de produção: ${guiasImprimiveis.map(g => g.nome).join(', ')}.`
    });
  }

  // 6. Output Intent e conformidade PDF/X (validador externo plugável)
  const temOutputIntentPdfX = inspecao.outputIntents.some(oi => oi.subtipo === 'GTS_PDFX');
  if (opcoes.perfilPdfX && !temOutputIntentPdfX) {
    ocorrencias.push({
      codigo: 'OUTPUT_INTENT_AUSENTE',
      gravidade: 'critico',
      mensagem: `Output Intent PDF/X (/S /GTS_PDFX) ausente para perfil ${opcoes.perfilPdfX}.`
    });
  }

  let conformidadePdfX = {
    status: 'nao_verificado',
    validador: null,
    declarado: inspecao.pdfxDeclarado,
    outputIntentPresente: temOutputIntentPdfX
  };

  if (opcoes.validadorExterno && typeof opcoes.validadorExterno.validar === 'function') {
    const ext = await opcoes.validadorExterno.validar(entrada, opcoes);
    conformidadePdfX = {
      status: ext.conforme ? 'aprovado' : 'reprovado',
      validador: opcoes.validadorExterno.nome || 'externo',
      declarado: inspecao.pdfxDeclarado,
      outputIntentPresente: temOutputIntentPdfX,
      detalhes: ext.detalhes || null
    };
    if (!ext.conforme) {
      ocorrencias.push({
        codigo: 'PDFX_NAO_CONFORME',
        gravidade: 'critico',
        mensagem: ext.mensagem || 'Validador externo reprovou a conformidade PDF/X.'
      });
    }
  } else {
    ocorrencias.push({
      codigo: 'CONFORMIDADE_PDFX_NAO_VERIFICADA',
      gravidade: 'nao_verificado',
      mensagem: 'Conformidade normativa PDF/X não verificada localmente (nenhum validador externo conectado); encaminhar para verificação independente (ex.: veraPDF/Acrobat/RIP).'
    });
  }

  const temCritico = ocorrencias.some(o => o.gravidade === 'critico');
  return {
    bloqueiaProducao: temCritico,
    permiteProvaIdentificada: true,
    conformidadePdfX,
    ocorrencias,
    inspecao
  };
}
