/* Contrato Folha v2: modelo de dados, geometria exata, viradas, rastreamento e migração do v1. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./engine.js'), require('./operacoes.js'));
  } else {
    root.FolhaContratoV2 = factory(root.Folha, root.FolhaOperacoes);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (motor, operacoesV1) {
  'use strict';

  const versaoContrato = 2;
  const versaoEsquema = '2.1.0-f1';
  const revisaoMotor = operacoesV1.revisaoMotor;
  const REVISAO_BASE_CONGELADA = 'ad539827ebce6b03290aaedf6c405524de38c46f';
  const TOLERANCIA_GEOMETRIA_MM = 0.05;
  const PT_POR_MM = 72 / 25.4;
  const PADRAO_OS = /^\d{4}-\d{6}$/;

  const PATCHES_CMYK_PADRAO = Object.freeze([
    [100, 0, 0, 0], [0, 100, 0, 0], [0, 0, 100, 0], [0, 0, 0, 100],
    [50, 0, 0, 0], [0, 50, 0, 0], [0, 0, 50, 0], [0, 0, 0, 50],
    [0, 100, 100, 0], [100, 0, 100, 0], [100, 100, 0, 0], [100, 100, 100, 0],
    [50, 40, 40, 0], [50, 40, 40, 100]
  ]);

  const ESTILOS_TRABALHO = Object.freeze({
    single: Object.freeze({
      codigo: 'single',
      nome: 'Uma face',
      eixoViradaPadrao: 'nenhum',
      facesPorForma: 1,
      conjuntosChapasPorForma: 1,
      passagens: 1,
      temVerso: false,
      rotacaoVerso: 0
    }),
    sheetwise: Object.freeze({
      codigo: 'sheetwise',
      nome: 'Frente e verso separado (sheetwise)',
      eixoViradaPadrao: 'lateral',
      facesPorForma: 2,
      conjuntosChapasPorForma: 2,
      passagens: 2,
      temVerso: true,
      rotacaoVerso: 0
    }),
    turn: Object.freeze({
      codigo: 'turn',
      nome: 'Tira-retira lateral (work-and-turn)',
      eixoViradaPadrao: 'lateral',
      facesPorForma: 1,
      conjuntosChapasPorForma: 1,
      passagens: 2,
      temVerso: true,
      rotacaoVerso: 0
    }),
    tumble: Object.freeze({
      codigo: 'tumble',
      nome: 'Tira-retira pela cabeça ou pé (work-and-tumble)',
      eixoViradaPadrao: 'topo_pe',
      facesPorForma: 1,
      conjuntosChapasPorForma: 1,
      passagens: 2,
      temVerso: true,
      rotacaoVerso: 180
    }),
    perfector: Object.freeze({
      codigo: 'perfector',
      nome: 'Reversão em máquina (perfector)',
      eixoViradaPadrao: 'topo_pe',
      facesPorForma: 2,
      conjuntosChapasPorForma: 2,
      passagens: 1,
      temVerso: true,
      rotacaoVerso: 180
    })
  });

  const CAIXAS_PDF_SUPORTADAS = Object.freeze(['TrimBox', 'BleedBox', 'CropBox', 'MediaBox', 'ArtBox']);
  const ESTADOS_TRABALHO = Object.freeze([
    'rascunho',
    'planejado',
    'validado',
    'aprovado',
    'emitido',
    'revisao_aberta',
    'montagem_sem_maquina'
  ]);

  /* ---------------- Utilitários determinísticos e SHA-256 puro JS ---------------- */

  function ehObjeto(valor) {
    return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
  }

  function clonar(valor) {
    return JSON.parse(JSON.stringify(valor));
  }

  function normalizarAngulo(angulo) {
    const a = ((Number(angulo) || 0) % 360 + 360) % 360;
    return a === 0 ? 0 : a;
  }

  function jsonCanonico(valor) {
    if (valor === null || typeof valor !== 'object') return JSON.stringify(valor);
    if (Array.isArray(valor)) return '[' + valor.map(jsonCanonico).join(',') + ']';
    const chaves = Object.keys(valor).sort();
    const partes = [];
    for (const chave of chaves) {
      if (valor[chave] === undefined) continue;
      partes.push(JSON.stringify(chave) + ':' + jsonCanonico(valor[chave]));
    }
    return '{' + partes.join(',') + '}';
  }

  const K_SHA256 = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function utf8Bytes(texto) {
    const str = String(texto);
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(++i);
        const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return new Uint8Array(bytes);
  }

  function sha256Hex(texto) {
    const data = utf8Bytes(texto);
    const bitLen = data.length * 8;
    const padLen = ((data.length + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(padLen);
    buf.set(data);
    buf[data.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(padLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    const rotr = (v, n) => (v >>> n) | (v << (32 - n));

    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K_SHA256[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map(v => v.toString(16).padStart(8, '0')).join('');
  }

  function calcularHashPlano(plano) {
    const base = {
      versaoContrato: plano.versaoContrato,
      versaoEsquema: plano.versaoEsquema,
      revisaoMotor: plano.revisaoMotor,
      operacao: plano.operacao,
      os: plano.trabalho.os,
      modoPrancheta: plano.modoPrancheta,
      papel: plano.papel,
      maquina: plano.maquina,
      fontes: plano.fontes,
      paginas: plano.paginas,
      produtos: plano.produtos,
      formas: plano.formas,
      recursos: plano.recursos
    };
    return sha256Hex(jsonCanonico(base));
  }

  /* ---------------- Conversões de coordenadas e geometria exata ---------------- */

  /**
   * Converte um ponto (xMm, yMm) do espaço da folha (origem superior esquerda, Y+ para baixo)
   * para coordenadas de documento do Illustrator (pt, Y+ para cima) usando o artboardRect [L, T, R, B].
   */
  function folhaParaPrancheta(xMm, yMm, artboardRect) {
    return {
      x: artboardRect[0] + xMm * PT_POR_MM,
      y: artboardRect[1] - yMm * PT_POR_MM
    };
  }

  /**
   * Conversão inversa: coordenadas de documento do Illustrator (pt) para folha (mm).
   */
  function pranchetaParaFolha(xPt, yPt, artboardRect) {
    return {
      x: (xPt - artboardRect[0]) / PT_POR_MM,
      y: (artboardRect[1] - yPt) / PT_POR_MM
    };
  }

  /**
   * Calcula matriz afim 2D [a, b, c, d, tx, ty] para uma caixa (x, y, w, h) e rotação em graus (sentido horário na folha).
   * A translação posiciona o centro da arte rotacionada exatamente no centro da caixa de corte.
   */
  function matrizAfimPosicao(caixaCorte, anguloGraus) {
    const rad = (normalizarAngulo(anguloGraus) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad)) < 1e-12 ? 0 : Math.cos(rad);
    const sin = Math.abs(Math.sin(rad)) < 1e-12 ? 0 : Math.sin(rad);
    const cx = caixaCorte.x + caixaCorte.w / 2;
    const cy = caixaCorte.y + caixaCorte.h / 2;
    return [cos, sin, -sin, cos, cx, cy];
  }

  /**
   * Transforma os quatro cantos de uma posição para o verso, respeitando folha deslocada na chapa
   * (origemDeslocada = { x, y }) e peças rotacionadas (0°, 90°, 180°, 270°).
   * A orientação da arte é tratada em operação separada da posição da caixa.
   */
  function transformarQuatroCantos(caixa, folhaW, folhaH, eixoVirada, origemFolha = { x: 0, y: 0 }) {
    const ox = Number(origemFolha?.x) || 0;
    const oy = Number(origemFolha?.y) || 0;
    const cantos = [
      { x: caixa.x, y: caixa.y },
      { x: caixa.x + caixa.w, y: caixa.y },
      { x: caixa.x + caixa.w, y: caixa.y + caixa.h },
      { x: caixa.x, y: caixa.y + caixa.h }
    ];
    const transformados = cantos.map(pt => {
      const lx = pt.x - ox;
      const ly = pt.y - oy;
      if (eixoVirada === 'lateral') {
        return { x: ox + (folhaW - lx), y: oy + ly };
      }
      if (eixoVirada === 'topo_pe') {
        return { x: ox + lx, y: oy + (folhaH - ly) };
      }
      return { x: pt.x, y: pt.y };
    });
    const xs = transformados.map(p => p.x);
    const ys = transformados.map(p => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      cantos: transformados,
      caixa: { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
    };
  }

  function refletirPosicaoVerso(pos, folhaW, folhaH, eixoVirada, rotacaoAdicional, origemFolha = { x: 0, y: 0 }) {
    const res = transformarQuatroCantos(pos.caixaCorte, folhaW, folhaH, eixoVirada, origemFolha);
    const angulo = normalizarAngulo((pos.angulo || 0) + (rotacaoAdicional || 0));
    const sangria = pos.sangriaEfetiva || { top: 0, right: 0, bottom: 0, left: 0 };
    const sangriaVerso = eixoVirada === 'lateral'
      ? { top: sangria.top, right: sangria.left, bottom: sangria.bottom, left: sangria.right }
      : eixoVirada === 'topo_pe'
        ? { top: sangria.bottom, right: sangria.right, bottom: sangria.top, left: sangria.left }
        : { ...sangria };
    return {
      caixaCorte: res.caixa,
      cantos: res.cantos,
      angulo,
      sangriaEfetiva: sangriaVerso,
      mascara: {
        x: res.caixa.x - sangriaVerso.left,
        y: res.caixa.y - sangriaVerso.top,
        w: res.caixa.w + sangriaVerso.left + sangriaVerso.right,
        h: res.caixa.h + sangriaVerso.top + sangriaVerso.bottom
      },
      matrizAfim: matrizAfimPosicao(res.caixa, angulo)
    };
  }

  /**
   * Calcula grade uniforme de corte seco por fração exata (sem erro acumulado de arredondamento),
   * cobrindo o caso de referência T01 (T4 328 × 478 mm, perímetro 3 mm, 3 × 3 → 107⅓ × 157⅓ mm).
   */
  function calcularGradeCorteSecoFracionario(config) {
    const sw = Number(config.sw);
    const sh = Number(config.sh);
    const colunas = Number(config.colunas);
    const linhas = Number(config.linhas);
    const perimetro = Number(config.perimetro ?? 3);
    const margem = {
      left: Number(config.margemEsquerda ?? perimetro),
      right: Number(config.margemDireita ?? perimetro),
      top: Number(config.margemTopo ?? perimetro),
      bottom: Number(config.margemBase ?? perimetro)
    };
    if (!(sw > 0 && sh > 0) || !Number.isInteger(colunas) || colunas < 1 || !Number.isInteger(linhas) || linhas < 1) {
      throw new TypeError('Parâmetros inválidos para grade fracionária de corte seco.');
    }
    const blocoW = sw - margem.left - margem.right;
    const blocoH = sh - margem.top - margem.bottom;
    if (!(blocoW > 0 && blocoH > 0)) {
      throw new RangeError('As margens consomem toda a folha na grade fracionária.');
    }

    const linhasX = [];
    for (let c = 0; c <= colunas; c++) {
      linhasX.push(margem.left + (c * blocoW) / colunas);
    }
    const linhasY = [];
    for (let r = 0; r <= linhas; r++) {
      linhasY.push(margem.top + (r * blocoH) / linhas);
    }

    const posicoes = [];
    let idx = 0;
    for (let r = 0; r < linhas; r++) {
      for (let c = 0; c < colunas; c++) {
        const x0 = linhasX[c];
        const x1 = linhasX[c + 1];
        const y0 = linhasY[r];
        const y1 = linhasY[r + 1];
        const sangria = {
          left: c === 0 ? perimetro : 0,
          right: c === colunas - 1 ? perimetro : 0,
          top: r === 0 ? perimetro : 0,
          bottom: r === linhas - 1 ? perimetro : 0
        };
        const caixaCorte = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        posicoes.push({
          id: `p${idx++}`,
          coluna: c,
          linha: r,
          caixaCorte,
          sangriaEfetiva: sangria,
          mascara: {
            x: caixaCorte.x - sangria.left,
            y: caixaCorte.y - sangria.top,
            w: caixaCorte.w + sangria.left + sangria.right,
            h: caixaCorte.h + sangria.top + sangria.bottom
          },
          angulo: 0,
          matrizAfim: matrizAfimPosicao(caixaCorte, 0)
        });
      }
    }

    return {
      sw,
      sh,
      colunas,
      linhas,
      perimetro,
      bloco: { x: margem.left, y: margem.top, w: blocoW, h: blocoH },
      pecaNominal: { w: blocoW / colunas, h: blocoH / linhas },
      linhasCorte: { x: linhasX, y: linhasY },
      posicoes
    };
  }

  /**
   * Avalia a viabilidade das marcas periféricas e pinça sobre uma grade (T02).
   * Permite diferenciar regra aprovada confinada à faixa externa da sangria vs regra fora da sangria/pinça.
   */
  function avaliarFaixaMarcas(grade, perfilMaquina = {}, regraMarcas = {}) {
    const pinca = Number(perfilMaquina.pinca ?? 0);
    const pincaLado = perfilMaquina.pincaLado || 'bottom';
    const contrapinca = Number(perfilMaquina.contrapinca ?? 0);
    const exigirForaDaSangria = regraMarcas.exigirForaDaSangria !== false;
    const afastamento = Number(regraMarcas.afastamentoMm ?? 0);
    const comprimento = Number(regraMarcas.comprimentoMm ?? 3);
    const tracoPt = Number(regraMarcas.tracoPt ?? 0.35);
    const meioTracoMm = tracoPt / (2 * PT_POR_MM);

    const reservaExigida = exigirForaDaSangria
      ? grade.perimetro + afastamento + comprimento + meioTracoMm
      : Math.max(grade.perimetro, comprimento + meioTracoMm);

    const espacoDisponivel = {
      left: grade.bloco.x,
      top: grade.bloco.y,
      right: grade.sw - (grade.bloco.x + grade.bloco.w),
      bottom: grade.sh - (grade.bloco.y + grade.bloco.h)
    };

    const areaImprimivel = {
      left: pincaLado === 'left' ? pinca : (pincaLado === 'right' ? contrapinca : 0),
      top: pincaLado === 'top' ? pinca : (pincaLado === 'bottom' ? contrapinca : 0),
      right: grade.sw - (pincaLado === 'right' ? pinca : (pincaLado === 'left' ? contrapinca : 0)),
      bottom: grade.sh - (pincaLado === 'bottom' ? pinca : (pincaLado === 'top' ? contrapinca : 0))
    };

    const blocoSangrado = {
      left: grade.bloco.x - grade.perimetro,
      top: grade.bloco.y - grade.perimetro,
      right: grade.bloco.x + grade.bloco.w + grade.perimetro,
      bottom: grade.bloco.y + grade.bloco.h + grade.perimetro
    };

    const conflitos = [];
    if (blocoSangrado.left < areaImprimivel.left - 1e-7) {
      conflitos.push({
        codigo: 'CONFLITO_PINCA_ESQUERDA',
        gravidade: 'erro',
        borda: 'left',
        faltaMm: Number((areaImprimivel.left - blocoSangrado.left).toFixed(3)),
        mensagem: `Pinça/reserva esquerda (${areaImprimivel.left} mm) invade o bloco sangrado em ${(areaImprimivel.left - blocoSangrado.left).toFixed(2)} mm.`
      });
    }
    if (blocoSangrado.top < areaImprimivel.top - 1e-7) {
      conflitos.push({
        codigo: 'CONFLITO_PINCA_TOPO',
        gravidade: 'erro',
        borda: 'top',
        faltaMm: Number((areaImprimivel.top - blocoSangrado.top).toFixed(3)),
        mensagem: `Pinça/reserva superior (${areaImprimivel.top} mm) invade o bloco sangrado em ${(areaImprimivel.top - blocoSangrado.top).toFixed(2)} mm.`
      });
    }
    if (blocoSangrado.right > areaImprimivel.right + 1e-7) {
      conflitos.push({
        codigo: 'CONFLITO_PINCA_DIREITA',
        gravidade: 'erro',
        borda: 'right',
        faltaMm: Number((blocoSangrado.right - areaImprimivel.right).toFixed(3)),
        mensagem: `Pinça/reserva direita invade o bloco sangrado em ${(blocoSangrado.right - areaImprimivel.right).toFixed(2)} mm.`
      });
    }
    if (blocoSangrado.bottom > areaImprimivel.bottom + 1e-7) {
      conflitos.push({
        codigo: 'CONFLITO_PINCA_BASE',
        gravidade: 'erro',
        borda: 'bottom',
        faltaMm: Number((blocoSangrado.bottom - areaImprimivel.bottom).toFixed(3)),
        mensagem: `Pinça inferior (${pinca} mm) invade o bloco sangrado em ${(blocoSangrado.bottom - areaImprimivel.bottom).toFixed(2)} mm.`
      });
    }

    const bordasSemFaixa = [];
    for (const borda of ['left', 'right', 'top', 'bottom']) {
      const limiteLivre = borda === 'left'
        ? grade.bloco.x - areaImprimivel.left
        : borda === 'top'
          ? grade.bloco.y - areaImprimivel.top
          : borda === 'right'
            ? areaImprimivel.right - (grade.bloco.x + grade.bloco.w)
            : areaImprimivel.bottom - (grade.bloco.y + grade.bloco.h);
      if (limiteLivre < reservaExigida - 1e-7) {
        const faltaMm = Number((reservaExigida - Math.max(0, limiteLivre)).toFixed(3));
        bordasSemFaixa.push({ borda, disponivelMm: Number(limiteLivre.toFixed(3)), exigidoMm: Number(reservaExigida.toFixed(3)), faltaMm });
      }
    }

    if (bordasSemFaixa.length) {
      conflitos.push({
        codigo: 'FAIXA_MARCAS_INSUFICIENTE',
        gravidade: 'erro',
        bordas: bordasSemFaixa,
        mensagem: `A regra de marcas exige ${reservaExigida.toFixed(2)} mm livres por borda; faltam margens em ${bordasSemFaixa.map(b => b.borda).join(', ')}.`
      });
    }

    const papelMinimo = {
      sw: Number((grade.bloco.w + 2 * reservaExigida + (pincaLado === 'left' || pincaLado === 'right' ? pinca + contrapinca : 0)).toFixed(2)),
      sh: Number((grade.bloco.h + 2 * reservaExigida + (pincaLado === 'top' || pincaLado === 'bottom' ? pinca + contrapinca : 0)).toFixed(2))
    };

    // Gera marcas periféricas nas bordas livres quando viável
    const marcas = [];
    if (!conflitos.length) {
      const inicio = exigirForaDaSangria ? grade.perimetro + afastamento : Math.max(0, grade.perimetro - comprimento);
      const fim = inicio + comprimento;
      for (const x of grade.linhasCorte.x) {
        marcas.push({ eixo: 'x', borda: 'top', x1: x, y1: grade.bloco.y - fim, x2: x, y2: grade.bloco.y - inicio });
        marcas.push({ eixo: 'x', borda: 'bottom', x1: x, y1: grade.bloco.y + grade.bloco.h + inicio, x2: x, y2: grade.bloco.y + grade.bloco.h + fim });
      }
      for (const y of grade.linhasCorte.y) {
        marcas.push({ eixo: 'y', borda: 'left', x1: grade.bloco.x - fim, y1: y, x2: grade.bloco.x - inicio, y2: y });
        marcas.push({ eixo: 'y', borda: 'right', x1: grade.bloco.x + grade.bloco.w + inicio, y1: y, x2: grade.bloco.x + grade.bloco.w + fim, y2: y });
      }
    }

    return {
      viavel: conflitos.length === 0,
      confinadoNaSangria: !exigirForaDaSangria,
      espacoDisponivel,
      reservaExigidaMm: Number(reservaExigida.toFixed(3)),
      papelMinimoMm: papelMinimo,
      conflitos,
      marcas,
      linhasCorteX: grade.linhasCorte.x.length,
      linhasCorteY: grade.linhasCorte.y.length
    };
  }

  /* ---------------- Construção das entidades v2 ---------------- */

  function normalizarFontes(fontesBrutas) {
    if (!Array.isArray(fontesBrutas)) return [];
    return fontesBrutas.map((f, idx) => {
      const id = String(f.id || `FNT-${String(idx + 1).padStart(3, '0')}`);
      const paginas = Array.isArray(f.paginas)
        ? f.paginas.map((pg, pIdx) => ({
            indice: Number.isInteger(pg.indice) && pg.indice >= 1 ? pg.indice : pIdx + 1,
            rotacao: normalizarAngulo(pg.rotacao || 0),
            unidade: pg.unidade || f.unidade || 'mm',
            caixas: pg.caixas ? clonar(pg.caixas) : {},
            origemCaixas: pg.origemCaixas ? clonar(pg.origemCaixas) : {}
          }))
        : [];
      return {
        id,
        uriRelativa: String(f.uriRelativa || ''),
        tipo: String(f.tipo || 'pdf'),
        hash: f.hash ? String(f.hash) : null,
        totalPaginas: Number.isInteger(f.totalPaginas) ? f.totalPaginas : Math.max(1, paginas.length),
        unidade: f.unidade || 'mm',
        perfilCor: f.perfilCor || null,
        estadoVinculo: f.estadoVinculo || 'ok',
        paginas
      };
    });
  }

  function normalizarPaginasLeitura(paginasBrutas, totalPadrao) {
    if (Array.isArray(paginasBrutas) && paginasBrutas.length) {
      return paginasBrutas.map((pg, idx) => {
        const indiceLeitura = Number.isInteger(pg.indiceLeitura) && pg.indiceLeitura >= 1 ? pg.indiceLeitura : idx + 1;
        const tipo = pg.tipo === 'branco_intencional' || pg.tipo === 'reservado' ? pg.tipo : 'conteudo';
        return {
          id: String(pg.id || `PG-${String(indiceLeitura).padStart(4, '0')}`),
          indiceLeitura,
          tipo,
          fonteId: tipo === 'conteudo' ? (pg.fonteId || null) : null,
          paginaFonte: tipo === 'conteudo' ? (Number.isInteger(pg.paginaFonte) && pg.paginaFonte >= 1 ? pg.paginaFonte : indiceLeitura) : null,
          caixaUtil: CAIXAS_PDF_SUPORTADAS.includes(pg.caixaUtil) ? pg.caixaUtil : 'TrimBox',
          rotacaoExtra: normalizarAngulo(pg.rotacaoExtra || 0),
          recorte: pg.recorte ? clonar(pg.recorte) : null,
          revisaoConteudo: Number.isInteger(pg.revisaoConteudo) ? pg.revisaoConteudo : 1
        };
      });
    }
    const lista = [];
    for (let i = 1; i <= totalPadrao; i++) {
      lista.push({
        id: `PG-${String(i).padStart(4, '0')}`,
        indiceLeitura: i,
        tipo: 'conteudo',
        fonteId: null,
        paginaFonte: i,
        caixaUtil: 'TrimBox',
        rotacaoExtra: 0,
        recorte: null,
        revisaoConteudo: 1
      });
    }
    return lista;
  }

  function construirFormasMontagemPecas(planoV1, contexto) {
    const s = planoV1.parametros;
    const estiloInfo = ESTILOS_TRABALHO[s.style] || ESTILOS_TRABALHO.single;
    const eixoVirada = contexto.eixoVirada || estiloInfo.eixoViradaPadrao;
    const rotacaoVerso = contexto.rotacaoVerso !== undefined
      ? normalizarAngulo(contexto.rotacaoVerso)
      : (eixoVirada === 'topo_pe' ? 180 : 0);
    const paginas = contexto.paginas;
    const produtoId = contexto.produtoId;
    const secaoId = contexto.secaoId;
    const sangriaPadrao = contexto.sangriaEfetivaPadrao ?? s.bleed;
    const compartilhado = Boolean(contexto.compartilhado);
    const origemFolha = contexto.deslocamentoFolhaNaMidia || { x: 0, y: 0 };

    const formaId = 'F01';
    const faces = [];
    const v1Faces = planoV1.faces || [];
    const baseItems = v1Faces[0]?.items || [];

    // Identifica limites do bloco para sangria compartilhada
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const item of baseItems) {
      minX = Math.min(minX, item.x);
      minY = Math.min(minY, item.y);
      maxX = Math.max(maxX, item.x + item.w);
      maxY = Math.max(maxY, item.y + item.h);
    }

    function sangriaDaPosicao(item) {
      if (!compartilhado) {
        return { top: sangriaPadrao, right: sangriaPadrao, bottom: sangriaPadrao, left: sangriaPadrao };
      }
      const eps = 1e-4;
      return {
        left: Math.abs(item.x - minX) < eps ? sangriaPadrao : 0,
        top: Math.abs(item.y - minY) < eps ? sangriaPadrao : 0,
        right: Math.abs(item.x + item.w - maxX) < eps ? sangriaPadrao : 0,
        bottom: Math.abs(item.y + item.h - maxY) < eps ? sangriaPadrao : 0
      };
    }

    function resolverPaginaPorLado(ehVerso, sku) {
      if (paginas.length === 0) return null;
      if (ehVerso && paginas.length >= 2) return paginas[1];
      if (!ehVerso) return paginas[0];
      return paginas[0];
    }

    if (v1Faces.length) {
      const faceFrenteV1 = v1Faces[0];
      const ladoFrente = faceFrenteV1.id;
      const faceFrenteId = `${formaId}-${ladoFrente}`;
      const posicoesFrente = faceFrenteV1.items.map(item => {
        const ehVersoNaUnica = item.label === 'V';
        const pg = resolverPaginaPorLado(ehVersoNaUnica, item.sku);
        const sangria = sangriaDaPosicao(item);
        const caixaCorte = { x: item.x, y: item.y, w: item.w, h: item.h };
        return {
          id: `${faceFrenteId}-${item.id}`,
          itemV1Id: item.id,
          origemPosicaoId: item.source || item.id,
          formaId,
          faceId: faceFrenteId,
          ladoLogico: ehVersoNaUnica ? 'verso' : 'frente',
          produtoId,
          secaoId,
          sku: item.sku || 'A',
          paginaId: pg ? pg.id : null,
          indiceLeitura: pg ? pg.indiceLeitura : null,
          fonteId: pg ? pg.fonteId : null,
          paginaFonte: pg ? pg.paginaFonte : null,
          caixaUtil: pg ? pg.caixaUtil : 'TrimBox',
          tipoConteudo: pg ? pg.tipo : 'vazio',
          caixaCorte,
          sangriaEfetiva: sangria,
          mascara: {
            x: caixaCorte.x - sangria.left,
            y: caixaCorte.y - sangria.top,
            w: caixaCorte.w + sangria.left + sangria.right,
            h: caixaCorte.h + sangria.top + sangria.bottom
          },
          angulo: normalizarAngulo(item.angle),
          matrizAfim: matrizAfimPosicao(caixaCorte, item.angle),
          compensacao: { creepX: 0, creepY: 0, bottlingDeg: 0, pivoX: caixaCorte.x + caixaCorte.w / 2, pivoY: caixaCorte.y + caixaCorte.h / 2 },
          ajusteManual: null
        };
      });

      faces.push({
        id: faceFrenteId,
        formaId,
        lado: ladoFrente,
        nome: ladoFrente === 'forma-unica' ? `${formaId} · Forma única` : `${formaId} · Frente`,
        guiasImpressao: faceFrenteV1.guias,
        posicoes: posicoesFrente
      });

      if (estiloInfo.facesPorForma === 2) {
        const faceVersoId = `${formaId}-verso`;
        const faceVersoV1 = v1Faces[1];
        const posicoesVerso = posicoesFrente.map((pf, idx) => {
          const refl = refletirPosicaoVerso(pf, s.sw, s.sh, eixoVirada, rotacaoVerso, origemFolha);
          const pgVerso = resolverPaginaPorLado(true, pf.sku);
          return {
            id: `${faceVersoId}-${pf.itemV1Id}`,
            itemV1Id: faceVersoV1?.items?.[idx]?.id || pf.itemV1Id,
            origemPosicaoId: pf.id,
            formaId,
            faceId: faceVersoId,
            ladoLogico: 'verso',
            produtoId,
            secaoId,
            sku: pf.sku,
            paginaId: pgVerso ? pgVerso.id : null,
            indiceLeitura: pgVerso ? pgVerso.indiceLeitura : null,
            fonteId: pgVerso ? pgVerso.fonteId : null,
            paginaFonte: pgVerso ? pgVerso.paginaFonte : null,
            caixaUtil: pgVerso ? pgVerso.caixaUtil : 'TrimBox',
            tipoConteudo: pgVerso ? pgVerso.tipo : 'vazio',
            caixaCorte: refl.caixaCorte,
            sangriaEfetiva: refl.sangriaEfetiva,
            mascara: refl.mascara,
            angulo: refl.angulo,
            matrizAfim: refl.matrizAfim,
            compensacao: {
              creepX: 0,
              creepY: 0,
              bottlingDeg: 0,
              pivoX: refl.caixaCorte.x + refl.caixaCorte.w / 2,
              pivoY: refl.caixaCorte.y + refl.caixaCorte.h / 2
            },
            ajusteManual: null
          };
        });

        faces.push({
          id: faceVersoId,
          formaId,
          lado: 'verso',
          nome: `${formaId} · Verso`,
          guiasImpressao: faceVersoV1 ? faceVersoV1.guias : motor.pressGuides(s, true),
          posicoes: posicoesVerso
        });
      }
    }

    return [{
      id: formaId,
      suporte: 'folha',
      papelId: contexto.papelId,
      midiaId: contexto.midiaId,
      estiloTrabalho: estiloInfo.codigo,
      eixoVirada,
      conjuntosChapas: estiloInfo.conjuntosChapasPorForma,
      passagens: estiloInfo.passagens,
      dimensoes: { sw: s.sw, sh: s.sh },
      unidade: 'mm',
      origem: 'superior_esquerdo',
      faces
    }];
  }

  function construirFormasCadernos(planoV1, contexto) {
    const s = planoV1.parametros;
    const r = planoV1.resultado;
    const estiloInfo = ESTILOS_TRABALHO[s.style === 'single' ? 'sheetwise' : s.style] || ESTILOS_TRABALHO.sheetwise;
    const eixoVirada = contexto.eixoVirada || estiloInfo.eixoViradaPadrao;
    const paginas = contexto.paginas;
    const secBase = r.base?.[0];
    if (!r.plan?.length || !secBase) return [];

    const formas = [];
    for (let idx = 0; idx < r.plan.length; idx++) {
      const sig = r.plan[idx];
      const formaId = `F${String(idx + 1).padStart(2, '0')}`;
      const secaoId = `SEC-${String(idx + 1).padStart(2, '0')}`;

      function montarPosicoesGrade(cells2d, faceId, ladoLogico) {
        const lista = [];
        let pSeq = 0;
        for (let row = 0; row < cells2d.length; row++) {
          for (let col = 0; col < cells2d[row].length; col++) {
            const c = cells2d[row][col];
            const pairIdx = Math.floor(col / 2);
            const inPair = col % 2;
            const xBase = secBase.x
              + col * s.pw
              + pairIdx * ((secBase.millingAllowance || 0) + (secBase.faceGap || 0))
              + (inPair === 1 ? (secBase.millingAllowance || 0) : 0);
            const yBase = secBase.y + row * s.ph + (row > 0 ? (secBase.headGap || 0) : 0);
            const caixaCorte = { x: xBase + (c.dx || 0), y: yBase, w: s.pw, h: s.ph };
            const pg = !c.isBlank ? paginas.find(item => item.indiceLeitura === c.page) : null;
            const tipoConteudo = c.isBlank ? 'branco_intencional' : (pg ? pg.tipo : 'conteudo');
            const naLombadaEsquerda = inPair === 1;
            const naLombadaDireita = inPair === 0;
            const sangria = {
              left: naLombadaEsquerda ? 0 : s.bleed,
              right: naLombadaDireita ? 0 : s.bleed,
              top: s.bleed,
              bottom: s.bleed
            };
            const angulo = normalizarAngulo(c.angle);
            lista.push({
              id: `${faceId}-c${pSeq++}`,
              formaId,
              faceId,
              ladoLogico,
              produtoId: contexto.produtoId,
              secaoId,
              sku: 'A',
              folioSlot: c.slotPage,
              folio: c.isBlank ? null : c.page,
              paginaId: pg ? pg.id : null,
              indiceLeitura: c.isBlank ? null : c.page,
              fonteId: pg ? pg.fonteId : null,
              paginaFonte: pg ? pg.paginaFonte : (c.isBlank ? null : c.page),
              caixaUtil: pg ? pg.caixaUtil : 'TrimBox',
              tipoConteudo,
              caixaCorte,
              sangriaEfetiva: sangria,
              mascara: {
                x: caixaCorte.x - sangria.left,
                y: caixaCorte.y - sangria.top,
                w: caixaCorte.w + sangria.left + sangria.right,
                h: caixaCorte.h + sangria.top + sangria.bottom
              },
              angulo,
              matrizAfim: matrizAfimPosicao(caixaCorte, angulo),
              compensacao: {
                creepX: c.dx || 0,
                creepY: 0,
                bottlingDeg: 0,
                pivoX: caixaCorte.x + caixaCorte.w / 2,
                pivoY: caixaCorte.y + caixaCorte.h / 2
              },
              ajusteManual: null
            });
          }
        }
        return lista;
      }

      const faceFrenteId = `${formaId}-frente`;
      const faceVersoId = `${formaId}-verso`;
      formas.push({
        id: formaId,
        suporte: 'folha',
        papelId: contexto.papelId,
        midiaId: contexto.midiaId,
        estiloTrabalho: estiloInfo.codigo,
        eixoVirada,
        padraoDobra: sig.pattern,
        cadernoIndice: idx + 1,
        conjuntosChapas: estiloInfo.conjuntosChapasPorForma,
        passagens: estiloInfo.passagens,
        dimensoes: { sw: s.sw, sh: s.sh },
        unidade: 'mm',
        origem: 'superior_esquerdo',
        paresVersoFrente: sig.backingPairs,
        faces: [
          {
            id: faceFrenteId,
            formaId,
            lado: 'frente',
            nome: `${formaId} · Caderno ${idx + 1} · Frente`,
            guiasImpressao: motor.pressGuides(s, false),
            posicoes: montarPosicoesGrade(sig.frontCells, faceFrenteId, 'frente')
          },
          {
            id: faceVersoId,
            formaId,
            lado: 'verso',
            nome: `${formaId} · Caderno ${idx + 1} · Verso`,
            guiasImpressao: motor.pressGuides(s, true),
            posicoes: montarPosicoesGrade(sig.backCells, faceVersoId, 'verso')
          }
        ]
      });
    }
    return formas;
  }

  /* ---------------- Planejar / Validar / Aprovar / Rastrear ---------------- */

  function planejar(pedido) {
    if (!ehObjeto(pedido)) throw new TypeError('Informe o pedido de planejamento Folha v2.');
    if (pedido.versaoContrato !== undefined && pedido.versaoContrato !== versaoContrato) {
      throw new TypeError(`Versão de contrato incompatível: esperado ${versaoContrato}, recebido ${pedido.versaoContrato}.`);
    }

    const operacao = pedido.operacao || 'montar-pecas';
    const entradas = ehObjeto(pedido.entradas) ? pedido.entradas : {};
    const parametrosBrutos = ehObjeto(pedido.parametros) ? pedido.parametros : (entradas.parametros || {});
    const opcoes = ehObjeto(pedido.opcoes) ? pedido.opcoes : {};
    const agora = opcoes.agora || new Date().toISOString();
    const diagnosticos = [];

    const os = String(pedido.os || entradas.os || '0000-000000').trim();
    if (!PADRAO_OS.test(os)) {
      diagnosticos.push({
        codigo: 'OS_FORMATO_NAO_PADRAO',
        gravidade: 'aviso',
        mensagem: `Identificação da OS "${os}" fora do formato padrão XXXX-XXXXXX.`
      });
    }

    const modoPrancheta = entradas.modoPrancheta === 'ajustar_montagem' ? 'ajustar_montagem' : 'folha_maquina';
    const fontes = normalizarFontes(entradas.fontes);

    let planoV1 = null;
    let formas = [];
    let gradeFracionaria = null;
    let avaliacaoMarcas = null;
    let materializavel = false;
    let papelDim = { w: parametrosBrutos.sw || 328, h: parametrosBrutos.sh || 478 };
    let pecaDim = { w: parametrosBrutos.pw || 90, h: parametrosBrutos.ph || 50 };
    let tiragem = Number(entradas.tiragem ?? parametrosBrutos.qty ?? 1000);

    if (operacao === 'montar-grade-fracionaria') {
      gradeFracionaria = calcularGradeCorteSecoFracionario(parametrosBrutos);
      papelDim = { w: gradeFracionaria.sw, h: gradeFracionaria.sh };
      pecaDim = { w: gradeFracionaria.pecaNominal.w, h: gradeFracionaria.pecaNominal.h };
      avaliacaoMarcas = avaliarFaixaMarcas(gradeFracionaria, entradas.maquina || {}, opcoes.marcas || {});
      for (const c of avaliacaoMarcas.conflitos) diagnosticos.push(c);

      const paginas = normalizarPaginasLeitura(entradas.paginas, 1);
      const estilo = ESTILOS_TRABALHO[entradas.maquina?.estiloTrabalho || 'single'] || ESTILOS_TRABALHO.single;
      const eixoVirada = entradas.maquina?.eixoVirada || estilo.eixoViradaPadrao;
      const formaId = 'F01';
      const faceFrenteId = `${formaId}-frente`;
      const posFrente = gradeFracionaria.posicoes.map(gp => {
        const pg = paginas[0] || null;
        return {
          id: `${faceFrenteId}-${gp.id}`,
          itemV1Id: gp.id,
          origemPosicaoId: gp.id,
          formaId,
          faceId: faceFrenteId,
          ladoLogico: 'frente',
          produtoId: 'PRD-01',
          secaoId: 'SEC-01',
          sku: 'A',
          coluna: gp.coluna,
          linha: gp.linha,
          paginaId: pg ? pg.id : null,
          indiceLeitura: pg ? pg.indiceLeitura : 1,
          fonteId: pg ? pg.fonteId : null,
          paginaFonte: pg ? pg.paginaFonte : 1,
          caixaUtil: pg ? pg.caixaUtil : 'TrimBox',
          tipoConteudo: pg ? pg.tipo : 'conteudo',
          caixaCorte: gp.caixaCorte,
          sangriaEfetiva: gp.sangriaEfetiva,
          mascara: gp.mascara,
          angulo: gp.angulo,
          matrizAfim: gp.matrizAfim,
          compensacao: { creepX: 0, creepY: 0, bottlingDeg: 0, pivoX: gp.caixaCorte.x + gp.caixaCorte.w / 2, pivoY: gp.caixaCorte.y + gp.caixaCorte.h / 2 },
          ajusteManual: null
        };
      });
      const faces = [{
        id: faceFrenteId,
        formaId,
        lado: 'frente',
        nome: `${formaId} · Frente`,
        guiasImpressao: { gripper: entradas.maquina?.pincaLado || 'bottom', side: 'left', passNote: 'Grade fracionária corte seco' },
        posicoes: posFrente
      }];
      if (estilo.facesPorForma === 2) {
        const faceVersoId = `${formaId}-verso`;
        const pgVerso = paginas[1] || paginas[0] || null;
        const rotVerso = eixoVirada === 'topo_pe' ? 180 : 0;
        faces.push({
          id: faceVersoId,
          formaId,
          lado: 'verso',
          nome: `${formaId} · Verso`,
          guiasImpressao: { gripper: eixoVirada === 'topo_pe' ? 'top' : (entradas.maquina?.pincaLado || 'bottom'), side: 'right', passNote: 'Verso grade fracionária' },
          posicoes: posFrente.map(pf => {
            const refl = refletirPosicaoVerso(pf, gradeFracionaria.sw, gradeFracionaria.sh, eixoVirada, rotVerso);
            return {
              ...pf,
              id: `${faceVersoId}-${pf.itemV1Id}`,
              origemPosicaoId: pf.id,
              faceId: faceVersoId,
              ladoLogico: 'verso',
              paginaId: pgVerso ? pgVerso.id : null,
              indiceLeitura: pgVerso ? pgVerso.indiceLeitura : null,
              fonteId: pgVerso ? pgVerso.fonteId : null,
              paginaFonte: pgVerso ? pgVerso.paginaFonte : null,
              caixaUtil: pgVerso ? pgVerso.caixaUtil : 'TrimBox',
              tipoConteudo: pgVerso ? pgVerso.tipo : 'conteudo',
              caixaCorte: refl.caixaCorte,
              sangriaEfetiva: refl.sangriaEfetiva,
              mascara: refl.mascara,
              angulo: refl.angulo,
              matrizAfim: refl.matrizAfim
            };
          })
        });
      }
      formas = [{
        id: formaId,
        suporte: 'folha',
        papelId: entradas.papel?.id || 'PAP-01',
        midiaId: entradas.maquina?.midiaId || 'MID-01',
        estiloTrabalho: estilo.codigo,
        eixoVirada,
        conjuntosChapas: estilo.conjuntosChapasPorForma,
        passagens: estilo.passagens,
        dimensoes: { sw: gradeFracionaria.sw, sh: gradeFracionaria.sh },
        unidade: 'mm',
        origem: 'superior_esquerdo',
        linhasCorte: gradeFracionaria.linhasCorte,
        faces
      }];
      materializavel = avaliacaoMarcas.viavel;
    } else {
      planoV1 = operacoesV1.executar({ versaoContrato: 1, operacao, parametros: parametrosBrutos });
      const s = planoV1.parametros;
      papelDim = { w: s.sw, h: s.sh };
      pecaDim = { w: s.pw, h: s.ph };
      tiragem = s.qty;
      diagnosticos.push(...planoV1.diagnosticos);

      const totalPaginasPadrao = operacao === 'planejar-cadernos'
        ? s.pages
        : (s.style === 'single' ? 1 : 2);
      const paginas = normalizarPaginasLeitura(entradas.paginas, totalPaginasPadrao);
      const contexto = {
        paginas,
        produtoId: entradas.produtos?.[0]?.id || 'PRD-01',
        secaoId: entradas.produtos?.[0]?.partes?.[0]?.secoes?.[0]?.id || 'SEC-01',
        papelId: entradas.papel?.id || 'PAP-01',
        midiaId: entradas.maquina?.midiaId || 'MID-01',
        eixoVirada: entradas.maquina?.eixoVirada,
        rotacaoVerso: entradas.maquina?.rotacaoVerso,
        sangriaEfetivaPadrao: entradas.sangriaReal ?? s.bleed,
        compartilhado: Boolean(entradas.compartilhado),
        deslocamentoFolhaNaMidia: entradas.maquina?.deslocamentoFolhaNaMidia || { x: 0, y: 0 }
      };

      if (operacao === 'montar-pecas') {
        formas = construirFormasMontagemPecas(planoV1, contexto);
      } else if (operacao === 'planejar-cadernos') {
        formas = construirFormasCadernos(planoV1, contexto);
      }
      materializavel = planoV1.materializavel;
    }

    const totalPaginas = operacao === 'planejar-cadernos'
      ? (planoV1?.parametros?.pages || 4)
      : (entradas.paginas?.length || (planoV1?.parametros?.style && planoV1.parametros.style !== 'single' ? 2 : 1));
    const paginas = normalizarPaginasLeitura(entradas.paginas, totalPaginas);

    const estiloCodigo = (operacao === 'montar-grade-fracionaria'
      ? (entradas.maquina?.estiloTrabalho || 'single')
      : (planoV1?.parametros?.style || 'single'));
    const estiloInfo = ESTILOS_TRABALHO[estiloCodigo] || ESTILOS_TRABALHO.single;

    const produtos = Array.isArray(entradas.produtos) && entradas.produtos.length
      ? clonar(entradas.produtos)
      : [{
          id: 'PRD-01',
          nome: entradas.nomeProduto || 'Produto principal',
          tiragem,
          partes: [{
            id: 'PRT-01',
            nome: operacao === 'planejar-cadernos' ? 'Miolo' : 'Peça única',
            papelId: entradas.papel?.id || 'PAP-01',
            formatoFinal: pecaDim,
            ladoEncadernacao: entradas.ladoEncadernacao || 'esquerda',
            acabamento: planoV1?.parametros?.binding || 'refile',
            secoes: formas.length
              ? formas.map((fm, i) => ({
                  id: fm.cadernoIndice ? `SEC-${String(i + 1).padStart(2, '0')}` : 'SEC-01',
                  nome: fm.cadernoIndice ? `Caderno ${fm.cadernoIndice}` : 'Seção única',
                  paginasIds: paginas.map(pg => pg.id),
                  dobraId: fm.padraoDobra || null,
                  encarte: false,
                  versaoConteudo: 1
                }))
              : [{ id: 'SEC-01', nome: 'Seção única', paginasIds: paginas.map(pg => pg.id), dobraId: null, encarte: false, versaoConteudo: 1 }]
          }]
        }];

    const papel = {
      id: entradas.papel?.id || 'PAP-01',
      versaoPerfil: entradas.papel?.versaoPerfil || '1.0.0',
      nome: entradas.papel?.nome || `${papelDim.w} × ${papelDim.h} mm`,
      largura: papelDim.w,
      altura: papelDim.h,
      gramatura: Number(entradas.papel?.gramatura ?? planoV1?.parametros?.gsm ?? 150),
      espessuraMm: Number(entradas.papel?.espessuraMm ?? planoV1?.parametros?.caliper ?? 0.1),
      fibra: entradas.papel?.fibra || planoV1?.parametros?.grain || 'none'
    };

    const maquinaDefinida = modoPrancheta === 'folha_maquina' || Boolean(entradas.maquina?.id);
    const maquina = {
      id: entradas.maquina?.id || (maquinaDefinida ? 'MAQ-PADRAO' : null),
      versaoPerfil: entradas.maquina?.versaoPerfil || '1.0.0',
      nome: entradas.maquina?.nome || (maquinaDefinida ? 'Perfil padrão' : 'Sem máquina definida'),
      processo: entradas.maquina?.processo || planoV1?.parametros?.process || 'offset',
      estiloTrabalho: estiloInfo.codigo,
      eixoVirada: entradas.maquina?.eixoVirada || estiloInfo.eixoViradaPadrao,
      pinca: Number(entradas.maquina?.pinca ?? planoV1?.parametros?.grip ?? 0),
      contrapinca: Number(entradas.maquina?.contrapinca ?? planoV1?.parametros?.tail ?? 0),
      pincaLado: entradas.maquina?.pincaLado || 'bottom',
      chapa: {
        largura: Number(entradas.maquina?.chapa?.largura ?? planoV1?.parametros?.plateW ?? 0),
        altura: Number(entradas.maquina?.chapa?.altura ?? planoV1?.parametros?.plateH ?? 0),
        pincaChapa: Number(entradas.maquina?.chapa?.pincaChapa ?? planoV1?.parametros?.plateGrip ?? 0),
        puncao: entradas.maquina?.chapa?.puncao || planoV1?.parametros?.platePunch || 'nenhuma'
      },
      deslocamentoFolhaNaMidia: entradas.maquina?.deslocamentoFolhaNaMidia || { x: 0, y: 0 }
    };

    const estadoInicial = !maquinaDefinida
      ? 'montagem_sem_maquina'
      : (diagnosticos.some(d => d.gravidade === 'erro') ? 'rascunho' : 'planejado');

    if (!maquinaDefinida) {
      diagnosticos.push({
        codigo: 'MONTAGEM_SEM_MAQUINA',
        gravidade: 'aviso',
        mensagem: 'Modo ajustar à montagem sem perfil de máquina associado.'
      });
    }

    const revisaoBase = Number.isInteger(pedido.revisaoEsperada) ? pedido.revisaoEsperada : 0;
    const plano = {
      versaoContrato,
      versaoEsquema,
      revisaoMotor,
      revisaoBaseCongelada: REVISAO_BASE_CONGELADA,
      operacao,
      unidade: 'mm',
      origem: 'superior_esquerdo',
      modoPrancheta,
      trabalho: {
        os,
        cliente: String(entradas.cliente || ''),
        tiragem,
        estado: estadoInicial,
        revisao: revisaoBase + 1,
        revisaoBase,
        criadoEm: agora,
        atualizadoEm: agora,
        hashPlano: '',
        aprovacao: null
      },
      fontes,
      paginas,
      produtos,
      papel,
      maquina,
      formas,
      recursos: {
        dobra: { id: entradas.recursos?.dobra?.id || planoV1?.parametros?.foldPattern || null, versao: entradas.recursos?.dobra?.versao || '1.0.0' },
        marcas: { id: entradas.recursos?.marcas?.id || 'MARCAS-PADRAO', versao: entradas.recursos?.marcas?.versao || '1.0.0' },
        template: { id: entradas.recursos?.template?.id || null, versao: entradas.recursos?.template?.versao || null }
      },
      emissoes: [],
      gradeFracionaria,
      avaliacaoMarcas,
      diagnosticos,
      materializavel,
      resultadoMotor: planoV1 ? planoV1.resultado : null,
      parametrosV1: planoV1 ? planoV1.parametros : null
    };

    plano.trabalho.hashPlano = calcularHashPlano(plano);
    return plano;
  }

  function validar(plano, opcoes = {}) {
    if (!ehObjeto(plano) || plano.versaoContrato !== versaoContrato) {
      throw new TypeError('Plano Folha v2 inválido para validação.');
    }
    const ocorrencias = plano.diagnosticos.map(d => ({ ...d }));
    const fontesPorId = new Map((plano.fontes || []).map(f => [f.id, f]));

    for (const fonte of plano.fontes || []) {
      if (fonte.estadoVinculo === 'offline') {
        ocorrencias.push({
          codigo: 'VINCULO_OFFLINE',
          gravidade: 'erro',
          fonteId: fonte.id,
          mensagem: `Vínculo offline na fonte ${fonte.id} (${fonte.uriRelativa || 'sem URI'}).`
        });
      }
      for (const pg of fonte.paginas || []) {
        if (!pg.caixas?.trimBox && !pg.caixas?.bleedBox && !pg.caixas?.artBox) {
          ocorrencias.push({
            codigo: 'CAIXA_UTIL_AMBIGUA',
            gravidade: 'aviso',
            fonteId: fonte.id,
            paginaFonte: pg.indice,
            mensagem: `Página ${pg.indice} da fonte ${fonte.id} sem TrimBox/BleedBox explícita; confirmar política de corte.`
          });
        }
      }
    }

    for (const pg of plano.paginas || []) {
      if (pg.tipo === 'reservado') {
        ocorrencias.push({
          codigo: 'PAGINA_RESERVADA',
          gravidade: opcoes.permitirReservados ? 'aviso' : 'erro',
          paginaId: pg.id,
          mensagem: `Página reservada ${pg.id} (leitura ${pg.indiceLeitura}) aguarda arte final.`
        });
      }
      if (pg.tipo === 'conteudo' && pg.fonteId) {
        const fonte = fontesPorId.get(pg.fonteId);
        if (!fonte) {
          ocorrencias.push({
            codigo: 'FONTE_NAO_ENCONTRADA',
            gravidade: 'erro',
            paginaId: pg.id,
            fonteId: pg.fonteId,
            mensagem: `Fonte ${pg.fonteId} referenciada pela página ${pg.id} não consta no trabalho.`
          });
        } else if (pg.paginaFonte > fonte.totalPaginas) {
          ocorrencias.push({
            codigo: 'PAGINA_FORA_DO_INTERVALO',
            gravidade: 'erro',
            paginaId: pg.id,
            fonteId: pg.fonteId,
            mensagem: `Página ${pg.paginaFonte} excede o total (${fonte.totalPaginas}) da fonte ${fonte.id}.`
          });
        }
      }
    }

    // Conferir limites das posições dentro da folha
    for (const forma of plano.formas || []) {
      const { sw, sh } = forma.dimensoes;
      for (const face of forma.faces || []) {
        for (const pos of face.posicoes || []) {
          const m = pos.mascara || pos.caixaCorte;
          if (m.x < -1e-4 || m.y < -1e-4 || m.x + m.w > sw + 1e-4 || m.y + m.h > sh + 1e-4) {
            ocorrencias.push({
              codigo: 'POSICAO_FORA_DA_FOLHA',
              gravidade: 'erro',
              formaId: forma.id,
              faceId: face.id,
              posicaoId: pos.id,
              mensagem: `Posição ${pos.id} excede os limites da folha (${sw} × ${sh} mm).`
            });
          }
        }
      }
    }

    const temErro = ocorrencias.some(o => o.gravidade === 'erro');
    return {
      valido: !temErro && plano.materializavel,
      bloqueiaProducao: temErro || !plano.materializavel,
      permiteProvaIdentificada: true,
      revisao: plano.trabalho.revisao,
      hashPlano: plano.trabalho.hashPlano,
      ocorrencias
    };
  }

  function aprovar(plano, { aprovador, revisaoEsperada, agora } = {}) {
    if (!ehObjeto(plano) || plano.versaoContrato !== versaoContrato) {
      throw new TypeError('Plano Folha v2 inválido para aprovação.');
    }
    if (revisaoEsperada !== undefined && plano.trabalho.revisao !== revisaoEsperada) {
      throw new Error(`Revisão concorrente detectada: esperada ${revisaoEsperada}, atual ${plano.trabalho.revisao}.`);
    }
    const validacao = validar(plano);
    if (!validacao.valido) {
      throw new Error('Não é possível aprovar um plano com erros críticos de validação.');
    }
    const atualizado = clonar(plano);
    const data = agora || new Date().toISOString();
    atualizado.trabalho.aprovacao = {
      revisao: atualizado.trabalho.revisao,
      hashPlano: atualizado.trabalho.hashPlano,
      aprovador: String(aprovador || 'operador'),
      aprovadoEm: data
    };
    atualizado.trabalho.estado = 'aprovado';
    atualizado.trabalho.atualizadoEm = data;
    return atualizado;
  }

  function rastrearImpactoPagina(plano, criterio) {
    const afetadas = [];
    const formasSet = new Set();
    for (const forma of plano.formas || []) {
      for (const face of forma.faces || []) {
        for (const pos of face.posicoes || []) {
          const batePaginaId = criterio.paginaId && pos.paginaId === criterio.paginaId;
          const bateFontePagina = criterio.fonteId && criterio.paginaFonte
            && pos.fonteId === criterio.fonteId && pos.paginaFonte === criterio.paginaFonte;
          const bateLeitura = !criterio.paginaId && !criterio.fonteId
            && criterio.indiceLeitura && pos.indiceLeitura === criterio.indiceLeitura;
          if (batePaginaId || bateFontePagina || bateLeitura) {
            formasSet.add(forma.id);
            afetadas.push({
              formaId: forma.id,
              faceId: face.id,
              posicaoId: pos.id,
              paginaId: pos.paginaId,
              fonteId: pos.fonteId,
              paginaFonte: pos.paginaFonte,
              caixaCorte: clonar(pos.caixaCorte)
            });
          }
        }
      }
    }
    return {
      formasAfetadas: Array.from(formasSet),
      posicoesAfetadas: afetadas,
      totalPosicoes: afetadas.length
    };
  }

  function substituirPagina(plano, alteracao) {
    if (!ehObjeto(plano) || plano.versaoContrato !== versaoContrato) {
      throw new TypeError('Plano Folha v2 inválido.');
    }
    if (alteracao.revisaoEsperada !== undefined && plano.trabalho.revisao !== alteracao.revisaoEsperada) {
      throw new Error(`Revisão concorrente detectada: esperada ${alteracao.revisaoEsperada}, atual ${plano.trabalho.revisao}.`);
    }
    const proximo = clonar(plano);
    const impacto = rastrearImpactoPagina(proximo, alteracao);
    const agora = alteracao.agora || new Date().toISOString();

    for (const pg of proximo.paginas) {
      const bate = (alteracao.paginaId && pg.id === alteracao.paginaId)
        || (alteracao.indiceLeitura && pg.indiceLeitura === alteracao.indiceLeitura);
      if (bate) {
        if (alteracao.novoTipo) pg.tipo = alteracao.novoTipo;
        if (alteracao.novaFonteId !== undefined) pg.fonteId = alteracao.novaFonteId;
        if (alteracao.novaPaginaFonte !== undefined) pg.paginaFonte = alteracao.novaPaginaFonte;
        if (alteracao.novaCaixaUtil) pg.caixaUtil = alteracao.novaCaixaUtil;
        pg.revisaoConteudo = (pg.revisaoConteudo || 1) + 1;
      }
    }

    const posIds = new Set(impacto.posicoesAfetadas.map(p => p.posicaoId));
    for (const forma of proximo.formas) {
      for (const face of forma.faces) {
        for (const pos of face.posicoes) {
          if (!posIds.has(pos.id)) continue;
          if (alteracao.novoTipo) pos.tipoConteudo = alteracao.novoTipo;
          if (alteracao.novaFonteId !== undefined) pos.fonteId = alteracao.novaFonteId;
          if (alteracao.novaPaginaFonte !== undefined) pos.paginaFonte = alteracao.novaPaginaFonte;
          if (alteracao.novaCaixaUtil) pos.caixaUtil = alteracao.novaCaixaUtil;
        }
      }
    }

    const aprovacaoInvalidada = Boolean(proximo.trabalho.aprovacao && impacto.totalPosicoes > 0);
    if (impacto.totalPosicoes > 0) {
      proximo.trabalho.revisaoBase = proximo.trabalho.revisao;
      proximo.trabalho.revisao += 1;
      proximo.trabalho.aprovacao = null;
      proximo.trabalho.estado = 'revisao_aberta';
      proximo.trabalho.atualizadoEm = agora;
      proximo.trabalho.hashPlano = calcularHashPlano(proximo);
    }

    return {
      plano: proximo,
      aprovacaoInvalidada,
      formasAfetadas: impacto.formasAfetadas,
      posicoesAfetadas: impacto.posicoesAfetadas
    };
  }

  /* ---------------- Migração de Folha v1 para Folha v2 ---------------- */

  function migrarPlanoV1(planoV1, opcoes = {}) {
    if (!ehObjeto(planoV1) || planoV1.versaoContrato !== 1) {
      throw new TypeError('Informe um plano Folha v1 válido (versaoContrato === 1).');
    }
    const toleranciaMm = Number(opcoes.toleranciaMm ?? TOLERANCIA_GEOMETRIA_MM);
    const recalculadoV1 = operacoesV1.executar({
      versaoContrato: 1,
      operacao: planoV1.operacao,
      parametros: planoV1.parametros || {}
    });

    const planoV2 = planejar({
      versaoContrato: 2,
      os: opcoes.os || '0000-000000',
      operacao: planoV1.operacao,
      parametros: planoV1.parametros || {},
      entradas: {
        cliente: opcoes.cliente || '',
        fontes: opcoes.fontes || [],
        paginas: opcoes.paginas || undefined,
        maquina: opcoes.maquina || undefined,
        papel: opcoes.papel || undefined
      },
      opcoes: { agora: opcoes.agora }
    });

    const divergencias = [];
    let desvioMaximoMm = 0;

    if (Array.isArray(planoV1.faces) && planoV1.faces.length) {
      const facesNovas = recalculadoV1.faces || [];
      if (planoV1.faces.length !== facesNovas.length) {
        divergencias.push({
          tipo: 'QUANTIDADE_FACES',
          anterior: planoV1.faces.length,
          recalculado: facesNovas.length,
          mensagem: `Quantidade de faces mudou de ${planoV1.faces.length} para ${facesNovas.length}.`
        });
      }
      const nFaces = Math.min(planoV1.faces.length, facesNovas.length);
      for (let f = 0; f < nFaces; f++) {
        const itensAnt = planoV1.faces[f].items || [];
        const itensNov = facesNovas[f].items || [];
        if (itensAnt.length !== itensNov.length) {
          divergencias.push({
            tipo: 'QUANTIDADE_POSICOES',
            face: planoV1.faces[f].id,
            anterior: itensAnt.length,
            recalculado: itensNov.length,
            mensagem: `Face ${planoV1.faces[f].id}: contagem mudou de ${itensAnt.length} para ${itensNov.length}.`
          });
        }
        const nItens = Math.min(itensAnt.length, itensNov.length);
        for (let i = 0; i < nItens; i++) {
          const a = itensAnt[i];
          const b = itensNov[i];
          const dx = Math.abs(Number(a.x) - Number(b.x));
          const dy = Math.abs(Number(a.y) - Number(b.y));
          const dw = Math.abs(Number(a.w) - Number(b.w));
          const dh = Math.abs(Number(a.h) - Number(b.h));
          const dMax = Math.max(dx, dy, dw, dh);
          if (dMax > desvioMaximoMm) desvioMaximoMm = dMax;
          const dAng = normalizarAngulo(a.angle) !== normalizarAngulo(b.angle);
          if (dMax > toleranciaMm || dAng) {
            divergencias.push({
              tipo: 'GEOMETRIA_POSICAO',
              face: planoV1.faces[f].id,
              posicaoId: a.id || `p${i}`,
              desvioMm: Number(dMax.toFixed(6)),
              anterior: { x: a.x, y: a.y, w: a.w, h: a.h, angle: a.angle },
              recalculado: { x: b.x, y: b.y, w: b.w, h: b.h, angle: b.angle },
              mensagem: `Posição ${a.id || `p${i}`} na face ${planoV1.faces[f].id} divergiu em ${dMax.toFixed(4)} mm (tolerância ${toleranciaMm} mm).`
            });
          }
        }
      }
    }

    const revisaoAberta = divergencias.length > 0;
    if (revisaoAberta) {
      planoV2.trabalho.estado = 'revisao_aberta';
      planoV2.diagnosticos.push({
        codigo: 'MIGRACAO_V1_DIVERGENCIA',
        gravidade: 'aviso',
        mensagem: `Migração do plano v1 detectou ${divergencias.length} divergência(s) acima da tolerância (${toleranciaMm} mm); revisão aberta.`
      });
    }

    planoV2.migracao = {
      origemContrato: 1,
      revisaoMotorOrigem: planoV1.revisaoMotor || null,
      revisaoMotorAtual: revisaoMotor,
      unidadePreservada: planoV1.unidade || 'mm',
      origemPreservada: planoV1.origem || 'superior_esquerdo',
      toleranciaMm,
      desvioMaximoMm: Number(desvioMaximoMm.toFixed(6)),
      revisaoAberta,
      divergencias
    };
    planoV2.trabalho.hashPlano = calcularHashPlano(planoV2);

    return {
      plano: planoV2,
      compatibilidadeGeometrica: !revisaoAberta,
      revisaoAberta,
      desvioMaximoMm: Number(desvioMaximoMm.toFixed(6)),
      divergencias
    };
  }

  /* ---------------- Contrato de execução (pipeline + idempotência) ---------------- */

  function executarComando(pedido, estadoAtual = null) {
    if (!ehObjeto(pedido) || !pedido.comando) {
      throw new TypeError('Comando de execução inválido.');
    }
    const { comando, os, revisaoEsperada, chaveEmissao } = pedido;

    if (estadoAtual && revisaoEsperada !== undefined && estadoAtual.trabalho.revisao !== revisaoEsperada) {
      return {
        ok: false,
        comando,
        revisaoProduzida: estadoAtual.trabalho.revisao,
        diagnosticos: [{
          codigo: 'CONFLITO_REVISAO',
          gravidade: 'erro',
          mensagem: `A revisão esperada (${revisaoEsperada}) não corresponde à revisão atual (${estadoAtual.trabalho.revisao}).`
        }],
        caminhosSaida: []
      };
    }

    if (comando === 'planejar') {
      const plano = planejar({ ...pedido, versaoContrato: 2, os });
      return {
        ok: !plano.diagnosticos.some(d => d.gravidade === 'erro'),
        comando,
        revisaoProduzida: plano.trabalho.revisao,
        diagnosticos: plano.diagnosticos,
        caminhosSaida: [],
        resultado: plano
      };
    }

    if (!estadoAtual) {
      throw new Error(`O comando "${comando}" exige um plano v2 existente.`);
    }

    if (comando === 'validar') {
      const val = validar(estadoAtual, pedido.opcoes);
      return {
        ok: val.valido,
        comando,
        revisaoProduzida: estadoAtual.trabalho.revisao,
        diagnosticos: val.ocorrencias,
        caminhosSaida: [],
        resultado: val
      };
    }

    if (comando === 'aplicar' || comando === 'exportar' || comando === 'verificar') {
      // Idempotência por chaveEmissao: se já concluído, recupera o resultado sem duplicar.
      if (chaveEmissao) {
        const existente = (estadoAtual.emissoes || []).find(em => em.chaveEmissao === chaveEmissao && em.estagio === comando);
        if (existente) {
          return {
            ok: true,
            recuperado: true,
            comando,
            revisaoProduzida: estadoAtual.trabalho.revisao,
            diagnosticos: [],
            caminhosSaida: existente.arquivos.map(a => a.caminho),
            resultado: existente
          };
        }
      }
      const proximo = clonar(estadoAtual);
      const registro = {
        id: `EMI-${String((proximo.emissoes?.length || 0) + 1).padStart(4, '0')}`,
        chaveEmissao: chaveEmissao || null,
        estagio: comando,
        revisaoPlano: proximo.trabalho.revisao,
        hashPlano: proximo.trabalho.hashPlano,
        presetPdf: pedido.opcoes?.presetPdf || null,
        equipamento: proximo.maquina?.nome || null,
        avisosAceitos: clonar(pedido.opcoes?.avisosAceitos || []),
        arquivos: clonar(pedido.opcoes?.arquivos || []),
        operador: pedido.opcoes?.operador || 'operador',
        aprovador: proximo.trabalho.aprovacao?.aprovador || null,
        emitidoEm: pedido.opcoes?.agora || new Date().toISOString(),
        verificacao: pedido.opcoes?.verificacao || null
      };
      proximo.emissoes.push(registro);
      if (comando === 'exportar') proximo.trabalho.estado = 'emitido';
      return {
        ok: true,
        recuperado: false,
        comando,
        revisaoProduzida: proximo.trabalho.revisao,
        diagnosticos: [],
        caminhosSaida: registro.arquivos.map(a => a.caminho),
        resultado: registro,
        planoAtualizado: proximo
      };
    }

    throw new TypeError(`Comando desconhecido: ${comando}`);
  }

  /* ---------------- Codificação segura para a ponte Illustrator v2 (ES3) ---------------- */

  /* ---------------- Piloto F1: Marcas por face, cortes guilhotináveis e edição de poses ---------------- */

  function retSobreposto(a, b) {
    return a[0] < b[2] - 1e-6 && a[2] > b[0] + 1e-6 && a[1] < b[3] - 1e-6 && a[3] > b[1] + 1e-6;
  }

  function coordenadasUnicas(valores) {
    const ordenados = valores.slice().sort((a, b) => a - b);
    const out = [];
    for (const v of ordenados) {
      if (!out.length || v - out[out.length - 1] > 1e-4) out.push(v);
    }
    return out;
  }

  function expandirVariaveisSlug(modelo, contexto) {
    const texto = String(modelo || '{OS} · {FORMA} · {FACE} · {ESTILO} · rev.{REVISAO}');
    const variaveis = {
      OS: contexto.os || '0000-000000',
      FORMA: contexto.formaId || 'F01',
      FACE: contexto.faceNome || 'Frente',
      LADO: contexto.lado || 'frente',
      ESTILO: contexto.estiloNome || contexto.estilo || 'single',
      REVISAO: String(contexto.revisao || 1),
      DATA: String(contexto.data || '').slice(0, 10)
    };
    const expandido = texto.replace(/\{(OS|FORMA|FACE|LADO|ESTILO|REVISAO|DATA)\}/g, (_, k) => variaveis[k] || '');
    return { texto: expandido, variaveis };
  }

  function calcularMarcasFace(forma, face, maquina = {}, opcoesMarcas = {}, metaSlug = {}) {
    const sw = forma.dimensoes.sw;
    const sh = forma.dimensoes.sh;
    const posicoes = face.posicoes || [];
    const pinca = Number(maquina.pinca ?? 0);
    const contrapinca = Number(maquina.contrapinca ?? 0);
    let pincaLado = maquina.pincaLado || 'bottom';
    if (face.lado === 'verso' && forma.eixoVirada === 'topo_pe') {
      pincaLado = pincaLado === 'bottom' ? 'top' : (pincaLado === 'top' ? 'bottom' : pincaLado);
    }

    const oposto = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
    const area = [
      pincaLado === 'left' ? pinca : 0,
      pincaLado === 'top' ? pinca : 0,
      sw - (pincaLado === 'right' ? pinca : 0),
      sh - (pincaLado === 'bottom' ? pinca : 0)
    ];

    if (!posicoes.length) {
      return {
        faceId: face.id, area, pincaLado, pinca, trim: [0, 0, 0, 0], arte: [0, 0, 0, 0],
        linhas: [], miras: [], escala: [], slug: null, eixoCentral: null,
        faltantes: 0, linhasSemMarca: [], avisos: [], conflitos: []
      };
    }

    let tMinX = Infinity, tMinY = Infinity, tMaxX = -Infinity, tMaxY = -Infinity;
    let aMinX = Infinity, aMinY = Infinity, aMaxX = -Infinity, aMaxY = -Infinity;
    let maxSangria = 0;
    const xsBrutos = [], ysBrutos = [];

    for (const pos of posicoes) {
      const c = pos.caixaCorte;
      const m = pos.mascara || c;
      tMinX = Math.min(tMinX, c.x); tMinY = Math.min(tMinY, c.y);
      tMaxX = Math.max(tMaxX, c.x + c.w); tMaxY = Math.max(tMaxY, c.y + c.h);
      aMinX = Math.min(aMinX, m.x); aMinY = Math.min(aMinY, m.y);
      aMaxX = Math.max(aMaxX, m.x + m.w); aMaxY = Math.max(aMaxY, m.y + m.h);
      maxSangria = Math.max(maxSangria, c.x - m.x, c.y - m.y, (m.x + m.w) - (c.x + c.w), (m.y + m.h) - (c.y + c.h));
      xsBrutos.push(c.x, c.x + c.w);
      ysBrutos.push(c.y, c.y + c.h);
    }

    const trim = [tMinX, tMinY, tMaxX, tMaxY];
    const arte = [aMinX, aMinY, aMaxX, aMaxY];
    const xs = coordenadasUnicas(xsBrutos);
    const ys = coordenadasUnicas(ysBrutos);

    const stroke = Number(opcoesMarcas.stroke ?? 0.35);
    const folga = stroke / (2 * PT_POR_MM) + 1e-5;
    const confinarNaSangria = Boolean(opcoesMarcas.confinarNaSangria);
    const offsetPed = Number(opcoesMarcas.offset ?? 3.5);
    const offset = confinarNaSangria
      ? Math.max(folga + 0.14, 0.2)
      : Math.max(offsetPed, maxSangria + folga);
    const comprPed = Number(opcoesMarcas.comprimento ?? (confinarNaSangria ? Math.max(0.5, maxSangria - offset - folga - 0.02) : 5));
    const compr = confinarNaSangria
      ? Math.max(0.2, Math.min(comprPed, maxSangria - offset - folga - 0.02))
      : comprPed;

    const avisos = [];
    const conflitos = [];
    if (!confinarNaSangria && offset > offsetPed + 1e-4) {
      avisos.push(`Afastamento das marcas ajustado para ${offset.toFixed(2)} mm para não invadir a sangria.`);
    }

    if (arte[0] < area[0] - 1e-4 || arte[1] < area[1] - 1e-4 || arte[2] > area[2] + 1e-4 || arte[3] > area[3] + 1e-4) {
      conflitos.push({
        codigo: 'COLISAO_PINCA',
        gravidade: 'erro',
        faceId: face.id,
        mensagem: `A área sangrada na face ${face.nome} invade a pinça (${pinca} mm na borda ${pincaLado}).`
      });
    }

    const areaProtegida = confinarNaSangria ? trim : arte;
    const ocupados = [areaProtegida];
    const linhas = [];
    const miras = [];
    let escala = [];
    let slug = null;

    function reservar(b, pad) {
      const c = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
      if (c[0] < area[0] - 1e-5 || c[1] < area[1] - 1e-5 || c[2] > area[2] + 1e-5 || c[3] > area[3] + 1e-5) return false;
      if (ocupados.some(outra => retSobreposto(c, outra))) return false;
      ocupados.push(c);
      return true;
    }

    function tentarLinha(x1, y1, x2, y2) {
      const b = [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)];
      if (reservar(b, folga)) {
        linhas.push([x1, y1, x2, y2]);
        return true;
      }
      return false;
    }

    const linhasSemMarca = [];
    if (opcoesMarcas.corte !== false) {
      for (const x of xs) {
        const cima = tentarLinha(x, trim[1] - offset - compr, x, trim[1] - offset);
        const baixo = tentarLinha(x, trim[3] + offset, x, trim[3] + offset + compr);
        if (!cima && !baixo) linhasSemMarca.push({ eixo: 'x', coordenada: Number(x.toFixed(4)) });
      }
      for (const y of ys) {
        const esq = tentarLinha(trim[0] - offset - compr, y, trim[0] - offset, y);
        const dir = tentarLinha(trim[2] + offset, y, trim[2] + offset + compr, y);
        if (!esq && !dir) linhasSemMarca.push({ eixo: 'y', coordenada: Number(y.toFixed(4)) });
      }
      if (linhasSemMarca.length) {
        avisos.push(`${linhasSemMarca.length} coordenada(s) de corte sem marca periférica na face ${face.nome}.`);
      }
    }

    // Faixas horizontais livres para barra CMYK e slug (preferindo borda oposta à pinça)
    function faixasLivres(largura, altura) {
      const xCentro = (area[0] + area[2] - largura) / 2;
      const cand = {
        top: [xCentro, area[1] + 1, xCentro + largura, area[1] + 1 + altura],
        bottom: [xCentro, area[3] - 1 - altura, xCentro + largura, area[3] - 1]
      };
      return oposto[pincaLado] === 'bottom' ? [cand.bottom, cand.top] : [cand.top, cand.bottom];
    }

    if (opcoesMarcas.barra) {
      const patchW = Number(opcoesMarcas.patchW ?? 5);
      const patchH = Number(opcoesMarcas.patchH ?? 5);
      const faixa = faixasLivres(patchW * PATCHES_CMYK_PADRAO.length, patchH).find(b => reservar(b, 0.1));
      if (faixa) {
        escala = PATCHES_CMYK_PADRAO.map((cmyk, idx) => [faixa[0] + idx * patchW, faixa[1], patchW, patchH, ...cmyk]);
      } else {
        avisos.push(`Barra CMYK (${(patchW * 14).toFixed(0)} × ${patchH} mm) não coube na margem livre de ${face.nome}.`);
      }
    }

    if (opcoesMarcas.slug !== false) {
      const estiloMeta = ESTILOS_TRABALHO[forma.estiloTrabalho] || ESTILOS_TRABALHO.single;
      const expandido = expandirVariaveisSlug(opcoesMarcas.slugModelo, {
        os: metaSlug.os,
        formaId: forma.id,
        faceNome: face.nome,
        lado: face.lado,
        estilo: forma.estiloTrabalho,
        estiloNome: estiloMeta.nome,
        revisao: metaSlug.revisao,
        data: metaSlug.data
      });
      const larguraSlug = Math.min(area[2] - area[0] - 2, Math.max(36, expandido.texto.length * 1.55));
      if (larguraSlug > 10) {
        const faixas = faixasLivres(larguraSlug, 4);
        const candidatas = faixas.concat(
          faixas.map(b => [area[0] + 1, b[1], area[0] + 1 + larguraSlug, b[3]]),
          faixas.map(b => [area[2] - 1 - larguraSlug, b[1], area[2] - 1, b[3]])
        );
        const caixaSlug = candidatas.find(b => reservar(b, 0.1));
        if (caixaSlug) {
          slug = { caixa: caixaSlug, texto: expandido.texto, variaveis: expandido.variaveis };
        } else {
          avisos.push(`Identificação da OS não coube na margem livre de ${face.nome}.`);
        }
      }
    }

    if (opcoesMarcas.registro !== false) {
      const raio = 2.5, alcance = raio * 1.6, mrg = alcance + folga + 0.25;
      const cx = (area[0] + area[2]) / 2, cy = (area[1] + area[3]) / 2;
      const esq = area[0] + mrg, dir = area[2] - mrg, topo = area[1] + mrg, base = area[3] - mrg;
      const gruposCand = [
        [[cx, topo], [esq, topo], [dir, topo]],
        [[cx, base], [dir, base], [esq, base]],
        [[esq, cy], [esq, topo], [esq, base]],
        [[dir, cy], [dir, base], [dir, topo]]
      ];
      for (const lista of gruposCand) {
        const p = lista.find(c => reservar([c[0] - alcance, c[1] - alcance, c[0] + alcance, c[1] + alcance], folga));
        if (p) miras.push([p[0], p[1], raio]);
      }
      if (miras.length < 4) {
        avisos.push(`${miras.length} de 4 miras de registro couberam nas margens livres de ${face.nome}.`);
      }
    }

    let eixoCentral = null;
    if (forma.estiloTrabalho === 'turn') {
      eixoCentral = { tipo: 'vertical', x1: sw / 2, y1: 0, x2: sw / 2, y2: sh, rotulo: 'Eixo lateral (tira-retira)' };
    } else if (forma.estiloTrabalho === 'tumble') {
      eixoCentral = { tipo: 'horizontal', x1: 0, y1: sh / 2, x2: sw, y2: sh / 2, rotulo: 'Eixo topo/pé (cambalhota)' };
    }

    return {
      faceId: face.id,
      area,
      pincaLado,
      pinca,
      contrapinca,
      trim,
      arte,
      stroke,
      offset,
      comprimento: compr,
      confinarNaSangria,
      linhas,
      miras,
      escala,
      slug,
      eixoCentral,
      faltantes: linhasSemMarca.length,
      linhasSemMarca,
      avisos,
      conflitos
    };
  }

  function gerarPlanoCortes(planoV2, marcasPorFace = null) {
    const planos = [];
    for (const forma of planoV2.formas || []) {
      const faceRef = forma.faces?.[0];
      if (!faceRef || !faceRef.posicoes?.length) continue;
      const marcasFace = marcasPorFace?.[faceRef.id] || planoV2.marcasPorFace?.[faceRef.id] || null;
      const semMarcaX = new Set((marcasFace?.linhasSemMarca || []).filter(l => l.eixo === 'x').map(l => l.coordenada));
      const semMarcaY = new Set((marcasFace?.linhasSemMarca || []).filter(l => l.eixo === 'y').map(l => l.coordenada));

      const xs = coordenadasUnicas(faceRef.posicoes.flatMap(p => [p.caixaCorte.x, p.caixaCorte.x + p.caixaCorte.w]));
      const ys = coordenadasUnicas(faceRef.posicoes.flatMap(p => [p.caixaCorte.y, p.caixaCorte.y + p.caixaCorte.h]));

      // Verifica se todas as peças compartilham exatamente as mesmas grades (corte guilhotinável uniforme)
      const angulosUnicos = new Set(faceRef.posicoes.map(p => normalizarAngulo(p.angulo) % 180));
      const guilhotinavel = angulosUnicos.size <= 1;

      const passos = [];
      let ordem = 1;
      if (forma.estiloTrabalho === 'turn') {
        passos.push({ ordem: ordem++, tipo: 'divisao_central', eixo: 'x', coordenadaMm: Number((forma.dimensoes.sw / 2).toFixed(4)), temMarca: true, descricao: 'Corte central de separação (tira-retira lateral)' });
      } else if (forma.estiloTrabalho === 'tumble') {
        passos.push({ ordem: ordem++, tipo: 'divisao_central', eixo: 'y', coordenadaMm: Number((forma.dimensoes.sh / 2).toFixed(4)), temMarca: true, descricao: 'Corte central de separação (tira-retira topo/pé)' });
      }
      for (let i = 0; i < xs.length; i++) {
        const coord = Number(xs[i].toFixed(4));
        const externo = i === 0 || i === xs.length - 1;
        passos.push({
          ordem: ordem++,
          tipo: externo ? 'refile_externo' : 'corte_interno',
          eixo: 'x',
          coordenadaMm: coord,
          temMarca: !semMarcaX.has(coord),
          descricao: `${externo ? 'Refile lateral' : 'Corte vertical'} X = ${coord} mm`
        });
      }
      for (let i = 0; i < ys.length; i++) {
        const coord = Number(ys[i].toFixed(4));
        const externo = i === 0 || i === ys.length - 1;
        passos.push({
          ordem: ordem++,
          tipo: externo ? 'refile_externo' : 'corte_interno',
          eixo: 'y',
          coordenadaMm: coord,
          temMarca: !semMarcaY.has(coord),
          descricao: `${externo ? 'Refile topo/base' : 'Corte horizontal'} Y = ${coord} mm`
        });
      }

      planos.push({
        formaId: forma.id,
        sw: forma.dimensoes.sw,
        sh: forma.dimensoes.sh,
        guilhotinavel,
        totalCortes: passos.length,
        coordenadasX: xs.map(v => Number(v.toFixed(4))),
        coordenadasY: ys.map(v => Number(v.toFixed(4))),
        passos
      });
    }
    return planos;
  }

  function editarPosicao(planoV2, alteracao) {
    if (!ehObjeto(planoV2) || planoV2.versaoContrato !== versaoContrato) {
      throw new TypeError('Plano Folha v2 inválido para edição de posição.');
    }
    if (!alteracao || !alteracao.posicaoId) {
      throw new TypeError('Informe posicaoId para editar a posição.');
    }
    const proximo = clonar(planoV2);
    let encontrada = null;
    let formaAlvo = null;
    let faceAlvo = null;
    for (const fm of proximo.formas || []) {
      for (const fc of fm.faces || []) {
        for (const p of fc.posicoes || []) {
          if (p.id === alteracao.posicaoId) {
            encontrada = p;
            formaAlvo = fm;
            faceAlvo = fc;
          }
        }
      }
    }
    if (!encontrada) throw new Error(`Posição "${alteracao.posicaoId}" não encontrada no plano.`);

    if (encontrada.ajusteManual?.travado && alteracao.travado !== false &&
        (alteracao.dx || alteracao.dy || alteracao.dAngulo)) {
      throw new Error(`Posição "${alteracao.posicaoId}" está travada. Destrave antes de mover ou girar.`);
    }

    const dx = Number(alteracao.dx || 0);
    const dy = Number(alteracao.dy || 0);
    const dAngulo = Number(alteracao.dAngulo || 0);
    if (dAngulo % 90 !== 0) throw new TypeError('Rotação de ajuste deve ser múltipla de 90°.');

    const novaCaixa = {
      x: encontrada.caixaCorte.x + dx,
      y: encontrada.caixaCorte.y + dy,
      w: Math.abs(dAngulo % 180) === 90 ? encontrada.caixaCorte.h : encontrada.caixaCorte.w,
      h: Math.abs(dAngulo % 180) === 90 ? encontrada.caixaCorte.w : encontrada.caixaCorte.h
    };
    const s = encontrada.sangriaEfetiva || { top: 0, right: 0, bottom: 0, left: 0 };
    const novaMascara = {
      x: novaCaixa.x - s.left,
      y: novaCaixa.y - s.top,
      w: novaCaixa.w + s.left + s.right,
      h: novaCaixa.h + s.top + s.bottom
    };

    if (novaMascara.x < -1e-4 || novaMascara.y < -1e-4 ||
        novaMascara.x + novaMascara.w > formaAlvo.dimensoes.sw + 1e-4 ||
        novaMascara.y + novaMascara.h > formaAlvo.dimensoes.sh + 1e-4) {
      throw new RangeError(`Ajuste move a posição ${encontrada.id} para fora da folha.`);
    }

    for (const outra of faceAlvo.posicoes) {
      if (outra.id === encontrada.id) continue;
      const om = outra.mascara || outra.caixaCorte;
      if (retSobreposto(
        [novaMascara.x, novaMascara.y, novaMascara.x + novaMascara.w, novaMascara.y + novaMascara.h],
        [om.x, om.y, om.x + om.w, om.y + om.h]
      )) {
        throw new RangeError(`Ajuste gera colisão entre ${encontrada.id} e ${outra.id}.`);
      }
    }

    encontrada.caixaCorte = novaCaixa;
    encontrada.mascara = novaMascara;
    encontrada.angulo = normalizarAngulo(encontrada.angulo + dAngulo);
    encontrada.matrizAfim = matrizAfimPosicao(novaCaixa, encontrada.angulo);
    if (alteracao.tipoConteudo) encontrada.tipoConteudo = alteracao.tipoConteudo;
    if (alteracao.fonteId !== undefined) encontrada.fonteId = alteracao.fonteId;
    if (alteracao.paginaFonte !== undefined) encontrada.paginaFonte = alteracao.paginaFonte;
    if (alteracao.caixaUtil) encontrada.caixaUtil = alteracao.caixaUtil;
    encontrada.ajusteManual = {
      dx: (encontrada.ajusteManual?.dx || 0) + dx,
      dy: (encontrada.ajusteManual?.dy || 0) + dy,
      dAngulo: normalizarAngulo((encontrada.ajusteManual?.dAngulo || 0) + dAngulo),
      travado: alteracao.travado !== undefined ? Boolean(alteracao.travado) : Boolean(encontrada.ajusteManual?.travado)
    };

    if (proximo.marcasPorFace) {
      proximo.marcasPorFace[faceAlvo.id] = calcularMarcasFace(
        formaAlvo,
        faceAlvo,
        proximo.maquina,
        proximo.opcoesMarcas || {},
        { os: proximo.trabalho.os, revisao: proximo.trabalho.revisao + 1, data: alteracao.agora || proximo.trabalho.atualizadoEm }
      );
    }
    proximo.planoCortes = gerarPlanoCortes(proximo, proximo.marcasPorFace);

    const aprovacaoInvalidada = Boolean(proximo.trabalho.aprovacao);
    proximo.trabalho.revisaoBase = proximo.trabalho.revisao;
    proximo.trabalho.revisao += 1;
    proximo.trabalho.aprovacao = null;
    proximo.trabalho.estado = aprovacaoInvalidada ? 'revisao_aberta' : 'planejado';
    proximo.trabalho.atualizadoEm = alteracao.agora || new Date().toISOString();
    proximo.trabalho.hashPlano = calcularHashPlano(proximo);

    return { plano: proximo, posicao: encontrada, aprovacaoInvalidada };
  }

  /**
   * Planejador unificado do Piloto F1 (usado pelo painel CEP, CLI e testes):
   * suporta folha de máquina, ajuste à montagem (colunas×linhas) e grade fracionária (T01),
   * os 5 estilos de trabalho, corte duplo/simples, marcas por face e plano de cortes guilhotináveis.
   */
  function planejarPilotoF1(config = {}) {
    const modoPrancheta = config.modoPrancheta || 'folha_maquina';
    const estiloTrabalho = ESTILOS_TRABALHO[config.estiloTrabalho] ? config.estiloTrabalho : 'single';
    const estiloInfo = ESTILOS_TRABALHO[estiloTrabalho];
    const eixoVirada = config.eixoVirada || estiloInfo.eixoViradaPadrao;
    const corteSimples = config.corte === 'simples';
    const sangria = Number(config.bleed ?? 3);
    const folga = corteSimples ? 0 : Number(config.folga ?? 0);
    const margem = Number(config.margem ?? 5);
    const pinca = modoPrancheta === 'ajustar_montagem' ? 0 : Number(config.pinca ?? 12);
    const pincaLado = config.pincaLado || 'bottom';
    const opcoesMarcas = {
      corte: config.marcas?.corte !== false,
      offset: Number(config.marcas?.offset ?? 3.5),
      comprimento: Number(config.marcas?.comprimento ?? 5),
      stroke: Number(config.marcas?.stroke ?? 0.35),
      registro: config.marcas?.registro !== false,
      barra: Boolean(config.marcas?.barra),
      patchW: Number(config.marcas?.patchW ?? 5),
      patchH: Number(config.marcas?.patchH ?? 5),
      slug: config.marcas?.slug !== false,
      slugModelo: config.marcas?.slugModelo || '{OS} · {FORMA} · {FACE} · {ESTILO} · rev.{REVISAO}',
      confinarNaSangria: Boolean(config.marcas?.confinarNaSangria)
    };

    const fontes = Array.isArray(config.fontes) ? config.fontes : [];
    const paginas = Array.isArray(config.paginas) && config.paginas.length
      ? config.paginas
      : (estiloInfo.temVerso
          ? [
              { id: 'PG-0001', indiceLeitura: 1, tipo: 'conteudo', fonteId: fontes[0]?.id || null, paginaFonte: 1, caixaUtil: config.caixaFrente || 'BleedBox' },
              { id: 'PG-0002', indiceLeitura: 2, tipo: 'conteudo', fonteId: fontes[1]?.id || fontes[0]?.id || null, paginaFonte: fontes[1] ? 1 : 2, caixaUtil: config.caixaVerso || 'BleedBox' }
            ]
          : [{ id: 'PG-0001', indiceLeitura: 1, tipo: 'conteudo', fonteId: fontes[0]?.id || null, paginaFonte: 1, caixaUtil: config.caixaFrente || 'BleedBox' }]);

    let plano;
    if (modoPrancheta === 'grade_fracionaria') {
      plano = planejar({
        versaoContrato: 2,
        os: config.os || '2026-000001',
        operacao: 'montar-grade-fracionaria',
        parametros: {
          sw: Number(config.sw ?? 328),
          sh: Number(config.sh ?? 478),
          colunas: Number(config.colunas ?? 3),
          linhas: Number(config.linhas ?? 3),
          perimetro: sangria
        },
        entradas: {
          cliente: config.cliente || '',
          tiragem: Number(config.qty ?? 1000),
          fontes,
          paginas,
          papel: { id: config.papelId || 'PAP-01', nome: config.papelNome, gramatura: config.gsm, fibra: config.grain || 'none' },
          maquina: { id: config.maquinaId || 'MAQ-F1', nome: config.maquinaNome || 'Máquina F1', pinca, pincaLado, estiloTrabalho, eixoVirada }
        },
        opcoes: {
          agora: config.agora,
          marcas: {
            exigirForaDaSangria: !opcoesMarcas.confinarNaSangria,
            afastamentoMm: opcoesMarcas.confinarNaSangria ? 0 : opcoesMarcas.offset,
            comprimentoMm: opcoesMarcas.comprimento,
            tracoPt: opcoesMarcas.stroke
          }
        }
      });
    } else {
      const sobra = corteSimples ? sangria : 0;
      const margens = { top: margem, bottom: margem, left: margem, right: margem };
      if (opcoesMarcas.barra) {
        const bordaBarra = pincaLado === 'top' ? 'bottom' : 'top';
        margens[bordaBarra] = Math.max(margens[bordaBarra], opcoesMarcas.patchH + 3);
      }
      margens[pincaLado] += pinca;

      const params = {
        sw: Number(config.sw ?? 328),
        sh: Number(config.sh ?? 478),
        pw: Number(config.pw ?? 90),
        ph: Number(config.ph ?? 50),
        bleed: corteSimples ? 0 : sangria,
        qty: Number(config.qty ?? 1000),
        left: margens.left + sobra,
        right: margens.right + sobra,
        tail: margens.top + sobra,
        grip: margens.bottom + sobra,
        bar: 0,
        gapX: folga,
        gapY: folga,
        style: estiloTrabalho,
        orientation: config.orientation || 'auto',
        allowMixed: !corteSimples,
        grain: config.grain || 'none',
        pieceGrain: config.pieceGrain || 'free'
      };

      if (modoPrancheta === 'ajustar_montagem') {
        const colunas = Number(config.colunas ?? 2);
        const linhas = Number(config.linhas ?? 3);
        if (!Number.isInteger(colunas) || !Number.isInteger(linhas) || colunas < 1 || linhas < 1 || colunas * linhas > 600) {
          throw new TypeError('Informe linhas e colunas inteiras, com até 600 poses por montagem.');
        }
        const girar = params.orientation === 'rotate';
        params.orientation = girar ? 'rotate' : 'normal';
        const w = girar ? params.ph : params.pw;
        const h = girar ? params.pw : params.ph;
        const blocoW = colunas * (w + 2 * params.bleed) + (colunas - 1) * params.gapX;
        const blocoH = linhas * (h + 2 * params.bleed) + (linhas - 1) * params.gapY;
        const fio = opcoesMarcas.stroke / (2 * PT_POR_MM) + 0.001;
        const borda = opcoesMarcas.corte
          ? (opcoesMarcas.confinarNaSangria ? sangria : Math.max(opcoesMarcas.offset, sangria + fio) + opcoesMarcas.comprimento + fio)
          : sangria;
        const mrgBase = borda - params.bleed;
        params.left = params.right = params.tail = params.grip = mrgBase;
        if (opcoesMarcas.corte || opcoesMarcas.barra || opcoesMarcas.registro || opcoesMarcas.slug) {
          let faixaW = Math.max(opcoesMarcas.barra ? 14 * opcoesMarcas.patchW + 4 : 0, opcoesMarcas.slug ? 48 : 0);
          if (opcoesMarcas.registro) faixaW += 18;
          params.left = params.right = Math.max(mrgBase, (faixaW - blocoW) / 2);
          if (opcoesMarcas.barra) params.tail += opcoesMarcas.patchH + 3;
          if (opcoesMarcas.slug) params.grip += 6;
          if (opcoesMarcas.registro) { params.tail += 9; params.grip += 9; }
        }
        if (estiloTrabalho === 'turn') {
          params.sw = 2 * blocoW + params.gapX + params.left + params.right;
          params.sh = blocoH + params.tail + params.grip;
        } else if (estiloTrabalho === 'tumble') {
          params.sw = blocoW + params.left + params.right;
          params.sh = 2 * blocoH + params.gapY + params.tail + params.grip;
        } else {
          params.sw = blocoW + params.left + params.right;
          params.sh = blocoH + params.tail + params.grip;
        }
      }

      if (corteSimples && params.orientation === 'mixed') {
        throw new Error('Para corte simples, escolha uma grade uniforme em 0° ou 90°.');
      }

      plano = planejar({
        versaoContrato: 2,
        os: config.os || '2026-000001',
        operacao: 'montar-pecas',
        parametros: params,
        entradas: {
          cliente: config.cliente || '',
          modoPrancheta,
          sangriaReal: sangria,
          compartilhado: corteSimples,
          fontes,
          paginas,
          papel: { id: config.papelId || 'PAP-01', nome: config.papelNome, gramatura: config.gsm, fibra: config.grain || 'none' },
          maquina: modoPrancheta === 'ajustar_montagem' && !config.maquinaId
            ? { estiloTrabalho, eixoVirada, pinca: 0, pincaLado }
            : { id: config.maquinaId || 'MAQ-F1', nome: config.maquinaNome || 'Perfil máquina F1', pinca, pincaLado, estiloTrabalho, eixoVirada }
        },
        opcoes: { agora: config.agora }
      });
    }

    const marcasPorFace = {};
    for (const fm of plano.formas || []) {
      for (const fc of fm.faces || []) {
        const mFace = calcularMarcasFace(fm, fc, plano.maquina, opcoesMarcas, {
          os: plano.trabalho.os,
          revisao: plano.trabalho.revisao,
          data: plano.trabalho.criadoEm
        });
        marcasPorFace[fc.id] = mFace;
        for (const c of mFace.conflitos) plano.diagnosticos.push(c);
        for (const a of mFace.avisos) {
          plano.diagnosticos.push({ codigo: 'AVISO_MARCAS', gravidade: 'aviso', faceId: fc.id, mensagem: a });
        }
      }
    }

    plano.opcoesMarcas = opcoesMarcas;
    plano.marcasPorFace = marcasPorFace;
    plano.planoCortes = gerarPlanoCortes(plano, marcasPorFace);
    if (Object.values(marcasPorFace).some(m => m.conflitos.length > 0)) {
      plano.materializavel = false;
    }
    plano.trabalho.hashPlano = calcularHashPlano(plano);
    return plano;
  }

  /* ---------------- Codificação segura para a ponte Illustrator v2 (ES3) ---------------- */

  function escaparCampo(texto) {
    return String(texto == null ? '' : texto)
      .replace(/%/g, '%25')
      .replace(/\|/g, '%7C')
      .replace(/;/g, '%3B')
      .replace(/,/g, '%2C')
      .replace(/\r/g, '%0D')
      .replace(/\n/g, '%0A');
  }

  /**
   * Serializa uma forma do plano v2 para a ponte ExtendScript ES3 (`ibdGerarFolhaV2`) sem depender de eval/JSON.parse.
   * Registros base (F0):
   *   H|2|os|formaId|sw|sh|estilo|eixo|strokePt|incluirGuias|incluirMarcas|incluirBarra
   *   S|fonteId|uriCaminho
   *   F|faceId|lado|nomeFace
   *   P|posId|fonteId|paginaFonte|caixaUtil|tipo|x|y|w|h|ang|mx|my|mw|mh
   * Registros estendidos opcionais (F1):
   *   O|presetPdf|dividirPorFace|arteSangrada
   *   M|x1|y1|x2|y2                          (marca de corte periférica calculada)
   *   R|cx|cy|raio                           (mira de registro)
   *   B|x|y|w|h|c|m|y|k                      (patch CMYK da barra de controle)
   *   T|x1|y1|x2|y2|texto                    (slug técnico expandido)
   *   E|tipo|x1|y1|x2|y2                     (eixo central de virada turn/tumble)
   */
  function codificarParaIllustratorV2(planoV2, opcoes = {}) {
    if (!ehObjeto(planoV2) || planoV2.versaoContrato !== versaoContrato) {
      throw new TypeError('Plano Folha v2 inválido para codificação Illustrator.');
    }
    const forma = (planoV2.formas || []).find(f => !opcoes.formaId || f.id === opcoes.formaId);
    if (!forma) throw new Error('Nenhuma forma encontrada no plano v2.');

    const linhas = [];
    const strokePt = Number(opcoes.strokePt ?? planoV2.opcoesMarcas?.stroke ?? 0.35);
    const incluirGuias = opcoes.incluirGuias === false ? 0 : 1;
    const incluirMarcas = opcoes.incluirMarcas === false ? 0 : 1;
    const incluirBarra = (opcoes.incluirBarra ?? planoV2.opcoesMarcas?.barra) ? 1 : 0;

    linhas.push([
      'H',
      2,
      escaparCampo(planoV2.trabalho.os),
      escaparCampo(forma.id),
      forma.dimensoes.sw,
      forma.dimensoes.sh,
      escaparCampo(forma.estiloTrabalho),
      escaparCampo(forma.eixoVirada),
      strokePt,
      incluirGuias,
      incluirMarcas,
      incluirBarra
    ].join('|'));

    if (opcoes.presetPdf || opcoes.dividirPorFace || opcoes.arteSangrada !== undefined) {
      linhas.push([
        'O',
        escaparCampo(opcoes.presetPdf || ''),
        opcoes.dividirPorFace ? 1 : 0,
        opcoes.arteSangrada === false ? 0 : 1
      ].join('|'));
    }

    const caminhosPorFonte = opcoes.caminhosPorFonte || {};
    for (const fonte of planoV2.fontes || []) {
      const caminho = caminhosPorFonte[fonte.id] || fonte.uriRelativa || '';
      linhas.push(['S', escaparCampo(fonte.id), escaparCampo(caminho)].join('|'));
    }

    const marcasMapa = opcoes.marcasPorFace || planoV2.marcasPorFace || null;
    for (const face of forma.faces || []) {
      linhas.push(['F', escaparCampo(face.id), escaparCampo(face.lado), escaparCampo(face.nome)].join('|'));
      for (const pos of face.posicoes || []) {
        const c = pos.caixaCorte;
        const m = pos.mascara || c;
        linhas.push([
          'P',
          escaparCampo(pos.id),
          escaparCampo(pos.fonteId || ''),
          pos.paginaFonte || 0,
          escaparCampo(pos.caixaUtil || 'TrimBox'),
          escaparCampo(pos.tipoConteudo || 'vazio'),
          c.x, c.y, c.w, c.h,
          normalizarAngulo(pos.angulo),
          m.x, m.y, m.w, m.h
        ].join('|'));
        if (pos.compensacao && Math.abs(Number(pos.compensacao.bottlingDeg || 0)) > 1e-6) {
          linhas.push([
            'C',
            escaparCampo(pos.id),
            pos.compensacao.bottlingDeg,
            pos.compensacao.pivoX ?? (c.x + c.w / 2),
            pos.compensacao.pivoY ?? (c.y + c.h / 2),
            pos.compensacao.creepX || 0,
            pos.compensacao.creepY || 0
          ].join('|'));
        }
      }
      const mFace = marcasMapa?.[face.id];
      if (mFace && incluirMarcas) {
        for (const l of mFace.linhas || []) linhas.push(['M', l[0], l[1], l[2], l[3]].join('|'));
        for (const r of mFace.miras || []) linhas.push(['R', r[0], r[1], r[2]].join('|'));
        for (const b of mFace.escala || []) linhas.push(['B', b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]].join('|'));
        if (mFace.slug) {
          const sb = mFace.slug.caixa;
          linhas.push(['T', sb[0], sb[1], sb[2], sb[3], escaparCampo(mFace.slug.texto)].join('|'));
        }
        if (mFace.eixoCentral) {
          const e = mFace.eixoCentral;
          linhas.push(['E', escaparCampo(e.tipo), e.x1, e.y1, e.x2, e.y2].join('|'));
        }
        for (const db of mFace.marcasDobra || []) {
          for (const tst of db.testemunhas || []) {
            linhas.push(['D', tst[0], tst[1], tst[2], tst[3], escaparCampo(db.rotulo || 'Dobra')].join('|'));
          }
        }
        if (mFace.alceamento) {
          const al = mFace.alceamento;
          linhas.push(['K', al.x, al.y, al.w, al.h, escaparCampo(al.texto || '')].join('|'));
        }
      }
      const zonas = mFace?.zonasSeguranca || planoV2.zonasSegurancaPorFace?.[face.id] || [];
      for (const z of zonas) {
        linhas.push(['G', z.x, z.y, z.w, z.h, escaparCampo(z.rotulo || 'Zona segurança')].join('|'));
      }
    }

    return linhas.join('\n');
  }

  return {
    versaoContrato,
    versaoEsquema,
    revisaoMotor,
    REVISAO_BASE_CONGELADA,
    TOLERANCIA_GEOMETRIA_MM,
    PT_POR_MM,
    PATCHES_CMYK_PADRAO,
    ESTILOS_TRABALHO,
    CAIXAS_PDF_SUPORTADAS,
    ESTADOS_TRABALHO,
    sha256Hex,
    jsonCanonico,
    calcularHashPlano,
    folhaParaPrancheta,
    pranchetaParaFolha,
    matrizAfimPosicao,
    transformarQuatroCantos,
    refletirPosicaoVerso,
    calcularGradeCorteSecoFracionario,
    avaliarFaixaMarcas,
    calcularMarcasFace,
    gerarPlanoCortes,
    editarPosicao,
    planejarPilotoF1,
    planejar,
    validar,
    aprovar,
    rastrearImpactoPagina,
    substituirPagina,
    migrarPlanoV1,
    executarComando,
    codificarParaIllustratorV2
  };
});
