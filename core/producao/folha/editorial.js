/* Fase F2: Editorial, biblioteca/editor de dobras, shingling/bottling, corte e empilhamento, produtos mistos, repetição/rótulos e versões de chapas. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./engine.js'),
      require('./operacoes.js'),
      require('./contrato-v2.js')
    );
  } else {
    root.FolhaEditorialF2 = factory(root.Folha, root.FolhaOperacoes, root.FolhaContratoV2);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (motor, operacoesV1, v2) {
  'use strict';

  const VERSAO_ESQUEMA_F2 = '2.2.0-f2';

  function clonar(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function normAng(a) {
    const n = ((Number(a) || 0) % 360 + 360) % 360;
    return n === 0 ? 0 : n;
  }

  function rad(graus) {
    return (graus * Math.PI) / 180;
  }

  function rotacionarPonto(x, y, cx, cy, graus) {
    const r = rad(graus);
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    const dx = x - cx;
    const dy = y - cy;
    return {
      x: Number((cx + dx * cos - dy * sin).toFixed(6)),
      y: Number((cy + dx * sin + dy * cos).toFixed(6))
    };
  }

  /* ---------------- 1. Biblioteca e Editor de Padrões de Dobra (R07) ---------------- */

  const PADROES_DOBRA_F2 = Object.freeze({
    'F4-1': Object.freeze({
      id: 'F4-1',
      versao: '1.0.0',
      unidade: 'mm',
      nome: '4 páginas · 2×1 · 1 dobra vertical',
      paginas: 4,
      cols: 2,
      rows: 1,
      ladoEntrada: 'base',
      abaPegaMm: 0,
      refilePadrao: { cabeca: 0, pe: 0, frente: 0, lombada: 0 },
      dobras: [{ seq: 1, eixo: 'vertical', posicaoFracao: 0.5, rotulo: '1ª dobra · Lombada vertical' }],
      mapaFrente: [[{ slot: 4, angulo: 0 }, { slot: 1, angulo: 0 }]],
      mapaVerso: [[{ slot: 2, angulo: 0 }, { slot: 3, angulo: 0 }]]
    }),
    'F8-1': Object.freeze({
      id: 'F8-1',
      versao: '1.0.0',
      unidade: 'mm',
      nome: '8 páginas · 2×2 · 2 dobras em cruz',
      paginas: 8,
      cols: 2,
      rows: 2,
      ladoEntrada: 'base',
      abaPegaMm: 0,
      refilePadrao: { cabeca: 4, pe: 0, frente: 0, lombada: 0 },
      dobras: [
        { seq: 1, eixo: 'horizontal', posicaoFracao: 0.5, rotulo: '1ª dobra · Horizontal (cabeça)' },
        { seq: 2, eixo: 'vertical', posicaoFracao: 0.5, rotulo: '2ª dobra · Lombada vertical' }
      ],
      mapaFrente: [
        [{ slot: 5, angulo: 180 }, { slot: 4, angulo: 180 }],
        [{ slot: 8, angulo: 0 }, { slot: 1, angulo: 0 }]
      ],
      mapaVerso: [
        [{ slot: 3, angulo: 180 }, { slot: 6, angulo: 180 }],
        [{ slot: 2, angulo: 0 }, { slot: 7, angulo: 0 }]
      ]
    }),
    'F8-2': Object.freeze({
      id: 'F8-2',
      versao: '1.0.0',
      unidade: 'mm',
      nome: '8 páginas · 4×1 · Dobra paralela dupla',
      paginas: 8,
      cols: 4,
      rows: 1,
      ladoEntrada: 'base',
      abaPegaMm: 0,
      refilePadrao: { cabeca: 0, pe: 0, frente: 3, lombada: 0 },
      dobras: [
        { seq: 1, eixo: 'vertical', posicaoFracao: 0.5, rotulo: '1ª dobra · Vertical central' },
        { seq: 2, eixo: 'vertical', posicaoFracao: 0.25, rotulo: '2ª dobra · Paralela esquerda' },
        { seq: 3, eixo: 'vertical', posicaoFracao: 0.75, rotulo: '2ª dobra · Paralela direita' }
      ],
      mapaFrente: [[{ slot: 8, angulo: 0 }, { slot: 1, angulo: 0 }, { slot: 6, angulo: 0 }, { slot: 3, angulo: 0 }]],
      mapaVerso: [[{ slot: 4, angulo: 0 }, { slot: 5, angulo: 0 }, { slot: 2, angulo: 0 }, { slot: 7, angulo: 0 }]]
    }),
    'F12-1': Object.freeze({
      id: 'F12-1',
      versao: '1.0.0',
      unidade: 'mm',
      nome: '12 páginas · 3×2 · 1 paralela + 2 cruzadas',
      paginas: 12,
      cols: 3,
      rows: 2,
      ladoEntrada: 'base',
      abaPegaMm: 0,
      refilePadrao: { cabeca: 4, pe: 0, frente: 3, lombada: 0 },
      dobras: [
        { seq: 1, eixo: 'horizontal', posicaoFracao: 0.5, rotulo: '1ª dobra · Horizontal (cabeça)' },
        { seq: 2, eixo: 'vertical', posicaoFracao: 1 / 3, rotulo: '2ª dobra · Vertical 1/3' },
        { seq: 3, eixo: 'vertical', posicaoFracao: 2 / 3, rotulo: '3ª dobra · Vertical 2/3' }
      ],
      mapaFrente: [
        [{ slot: 9, angulo: 180 }, { slot: 8, angulo: 180 }, { slot: 5, angulo: 180 }],
        [{ slot: 12, angulo: 0 }, { slot: 1, angulo: 0 }, { slot: 4, angulo: 0 }]
      ],
      mapaVerso: [
        [{ slot: 6, angulo: 180 }, { slot: 7, angulo: 180 }, { slot: 10, angulo: 180 }],
        [{ slot: 3, angulo: 0 }, { slot: 2, angulo: 0 }, { slot: 11, angulo: 0 }]
      ]
    }),
    'F16-1': Object.freeze({
      id: 'F16-1',
      versao: '1.0.0',
      unidade: 'mm',
      nome: '16 páginas · 4×2 · 3 dobras em cruz',
      paginas: 16,
      cols: 4,
      rows: 2,
      ladoEntrada: 'base',
      abaPegaMm: 0,
      refilePadrao: { cabeca: 4, pe: 0, frente: 4, lombada: 0 },
      dobras: [
        { seq: 1, eixo: 'vertical', posicaoFracao: 0.5, rotulo: '1ª dobra · Vertical central' },
        { seq: 2, eixo: 'horizontal', posicaoFracao: 0.5, rotulo: '2ª dobra · Horizontal (cabeça)' },
        { seq: 3, eixo: 'vertical', posicaoFracao: 0.25, rotulo: '3ª dobra · Lombada vertical' }
      ],
      mapaFrente: [
        [{ slot: 5, angulo: 180 }, { slot: 12, angulo: 180 }, { slot: 9, angulo: 180 }, { slot: 8, angulo: 180 }],
        [{ slot: 4, angulo: 0 }, { slot: 13, angulo: 0 }, { slot: 16, angulo: 0 }, { slot: 1, angulo: 0 }]
      ],
      mapaVerso: [
        [{ slot: 7, angulo: 180 }, { slot: 10, angulo: 180 }, { slot: 11, angulo: 180 }, { slot: 6, angulo: 180 }],
        [{ slot: 2, angulo: 0 }, { slot: 15, angulo: 0 }, { slot: 14, angulo: 0 }, { slot: 3, angulo: 0 }]
      ]
    }),
    'LOOSE-2': Object.freeze({
      id: 'LOOSE-2',
      versao: '1.0.0',
      unidade: 'mm',
      nome: 'Folhas soltas 2-up (Wire-o / Espiral / Bloco)',
      paginas: 4,
      cols: 2,
      rows: 1,
      ladoEntrada: 'base',
      abaPegaMm: 0,
      refilePadrao: { cabeca: 0, pe: 0, frente: 0, lombada: 0 },
      dobras: [],
      mapaFrente: [[{ slot: 1, angulo: 0 }, { slot: 3, angulo: 0 }]],
      mapaVerso: [[{ slot: 4, angulo: 0 }, { slot: 2, angulo: 0 }]]
    })
  });

  function validarPadraoDobra(def) {
    if (!def || !def.id) throw new TypeError('Padrão de dobra exige um "id".');
    const rows = def.mapaFrente?.length || 0;
    const cols = rows ? def.mapaFrente[0]?.length || 0 : 0;
    if (!(rows >= 1 && cols >= 1)) throw new TypeError('Mapa de frente do padrão de dobra inválido.');
    if (!Array.isArray(def.mapaVerso) || def.mapaVerso.length !== rows ||
        def.mapaVerso.some(r => !Array.isArray(r) || r.length !== cols)) {
      throw new TypeError('Mapa de verso deve ter a mesma grade linhas × colunas da frente.');
    }
    const paginas = rows * cols * 2;
    const vistos = new Set();
    const pares = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const fc = def.mapaFrente[r][c];
        const bc = def.mapaVerso[r][cols - 1 - c];
        if (!Number.isInteger(fc?.slot) || !Number.isInteger(bc?.slot)) {
          throw new TypeError(`Slot inválido em (${r},${c}).`);
        }
        vistos.add(fc.slot);
        vistos.add(bc.slot);
        const valido = Math.abs(fc.slot - bc.slot) === 1 && Math.min(fc.slot, bc.slot) % 2 === 1;
        pares.push({ frente: fc.slot, verso: bc.slot, valido });
        if (!valido) {
          throw new Error(`Pareamento frente/verso inválido na folha física (${r},${c}): ${fc.slot} contra ${bc.slot}.`);
        }
      }
    }
    for (let p = 1; p <= paginas; p++) {
      if (!vistos.has(p)) throw new Error(`Fólio ${p} ausente no padrão de dobra "${def.id}".`);
    }
    return { paginas, cols, rows, pares };
  }

  function criarPadraoDobra(def) {
    const info = validarPadraoDobra(def);
    return {
      id: String(def.id),
      versao: def.versao || '1.0.0',
      unidade: 'mm',
      nome: def.nome || `${info.paginas} páginas · ${info.cols}×${info.rows} personalizado`,
      paginas: info.paginas,
      cols: info.cols,
      rows: info.rows,
      ladoEntrada: def.ladoEntrada || 'base',
      abaPegaMm: Number(def.abaPegaMm || 0),
      refilePadrao: {
        cabeca: Number(def.refilePadrao?.cabeca || 0),
        pe: Number(def.refilePadrao?.pe || 0),
        frente: Number(def.refilePadrao?.frente || 0),
        lombada: Number(def.refilePadrao?.lombada || 0)
      },
      dobras: clonar(def.dobras || []),
      mapaFrente: clonar(def.mapaFrente),
      mapaVerso: clonar(def.mapaVerso),
      paresVersoFrente: info.pares
    };
  }

  function espelharPadraoDobra(padrao, eixo = 'horizontal') {
    const copia = clonar(padrao);
    if (eixo === 'horizontal') {
      copia.mapaFrente = copia.mapaFrente.map(row => row.slice().reverse());
      copia.mapaVerso = copia.mapaVerso.map(row => row.slice().reverse());
      copia.id = `${padrao.id}-RTL`;
      copia.nome = `${padrao.nome} (Espelhado / Lombada à direita)`;
    } else if (eixo === 'vertical') {
      copia.mapaFrente = copia.mapaFrente.slice().reverse();
      copia.mapaVerso = copia.mapaVerso.slice().reverse();
      copia.id = `${padrao.id}-VFLIP`;
      copia.nome = `${padrao.nome} (Espelhado vertical)`;
    }
    validarPadraoDobra(copia);
    return copia;
  }

  function rotacionarPadraoDobra(padrao, graus = 90) {
    const g = normAng(graus);
    if (g === 0) return clonar(padrao);
    if (g % 90 !== 0) throw new TypeError('Rotação de grade de dobra deve ser múltipla de 90°.');
    let atual = clonar(padrao);
    const passos = g / 90;
    for (let s = 0; s < passos; s++) {
      const r = atual.rows, c = atual.cols;
      const rotMatriz = (mat, somaAng) => {
        const nova = Array.from({ length: c }, () => new Array(r));
        for (let i = 0; i < r; i++) {
          for (let j = 0; j < c; j++) {
            const cel = mat[i][j];
            nova[j][r - 1 - i] = { slot: cel.slot, angulo: normAng(cel.angulo + somaAng) };
          }
        }
        return nova;
      };
      // Para frente (+90° horário), olhando o verso pelo lado oposto a folha gira -90° e mantém pareamento físico
      atual.mapaFrente = rotMatriz(atual.mapaFrente, 90);
      const novaVerso = Array.from({ length: c }, () => new Array(r));
      for (let i = 0; i < r; i++) {
        for (let j = 0; j < c; j++) {
          const cel = atual.mapaVerso[i][j];
          novaVerso[c - 1 - j][i] = { slot: cel.slot, angulo: normAng(cel.angulo - 90) };
        }
      }
      atual.mapaVerso = novaVerso;
      atual.rows = c;
      atual.cols = r;
    }
    validarPadraoDobra(atual);
    atual.id = `${padrao.id}-R${g}`;
    atual.nome = `${padrao.nome} (Rotacionado ${g}°)`;
    return atual;
  }

  /* ---------------- 2. Compensações Shingling (Creep) e Bottling (R08) ---------------- */

  function calcularShingling(config = {}) {
    const modo = config.modo || 'auto'; // 'zero' | 'manual' | 'auto'
    const folhas = Math.max(1, Number(config.folhasProfundidade || 1));
    const espessuraMm = Number(config.espessuraMm ?? 0.1);
    const fatorCalibracao = Number(config.fatorCalibracao ?? (Math.PI / 2));
    const sinal = config.sinal === -1 ? -1 : 1; // +1 empurra para a lombada (encolhe caderno interno)
    const modoAplicacao = config.modoAplicacao === 'escalar' ? 'escalar' : 'deslocar';
    const incluirVertical = Boolean(config.incluirVertical);

    let totalHorizontalMm = 0;
    if (modo === 'manual') totalHorizontalMm = Number(config.valorHorizontalMm ?? config.valorTotalMm ?? 0);
    else if (modo === 'auto' && folhas > 1) {
      totalHorizontalMm = Number(((folhas - 1) * espessuraMm * fatorCalibracao).toFixed(4));
    }

    let totalVerticalMm = 0;
    if (incluirVertical) {
      if (modo === 'manual') totalVerticalMm = Number(config.valorVerticalMm ?? (totalHorizontalMm * 0.5));
      else if (modo === 'auto' && folhas > 1) {
        totalVerticalMm = Number((((folhas - 1) * espessuraMm * fatorCalibracao) * 0.5).toFixed(4));
      }
    }

    const denom = Math.max(1, folhas - 1);
    return {
      modo,
      modoAplicacao,
      unidade: 'mm',
      sinal,
      fatorCalibracao: Number(fatorCalibracao.toFixed(6)),
      folhasProfundidade: folhas,
      totalHorizontalMm,
      totalVerticalMm,
      extremos: {
        externoMm: 0,
        internoMm: totalHorizontalMm,
        internoVerticalMm: totalVerticalMm
      },
      calcularParaFolha(indiceProfundidade) {
        if (folhas <= 1 || modo === 'zero') return { horizontalMm: 0, verticalMm: 0 };
        const t = Math.max(0, Math.min(1, indiceProfundidade / denom));
        return {
          horizontalMm: Number((totalHorizontalMm * t * sinal).toFixed(4)),
          verticalMm: Number((totalVerticalMm * t * sinal).toFixed(4))
        };
      }
    };
  }

  function resolverPivoBottling(caixaCorte, tipoPivo, colNaDupla) {
    if (tipoPivo && typeof tipoPivo === 'object' && Number.isFinite(tipoPivo.x) && Number.isFinite(tipoPivo.y)) {
      return { x: tipoPivo.x, y: tipoPivo.y, tipo: 'personalizado' };
    }
    const xLombada = colNaDupla === 0 ? (caixaCorte.x + caixaCorte.w) : caixaCorte.x;
    if (tipoPivo === 'lombada_cabeca') return { x: xLombada, y: caixaCorte.y, tipo: 'lombada_cabeca' };
    if (tipoPivo === 'lombada_pe') return { x: xLombada, y: caixaCorte.y + caixaCorte.h, tipo: 'lombada_pe' };
    if (tipoPivo === 'centro') return { x: caixaCorte.x + caixaCorte.w / 2, y: caixaCorte.y + caixaCorte.h / 2, tipo: 'centro' };
    return { x: xLombada, y: caixaCorte.y + caixaCorte.h / 2, tipo: 'lombada_centro' };
  }

  function calcularBottlingCelula({ caixaCorte, colNaDupla, profundidade, totalFolhas, configBottling = {}, ehVerso = false }) {
    const modo = configBottling.modo || 'zero'; // 'zero' | 'manual' | 'progressivo'
    const tipoPivo = configBottling.pivo || 'lombada_centro';
    const pivo = resolverPivoBottling(caixaCorte, tipoPivo, colNaDupla);
    const maxDeg = Number(configBottling.anguloGraus ?? configBottling.anguloDeg ?? 0);
    const sinalBase = (colNaDupla === 0 ? 1 : -1) * (ehVerso ? -1 : 1);

    let anguloDeg = 0;
    if (modo === 'manual') {
      anguloDeg = Number((maxDeg * sinalBase).toFixed(4));
    } else if (modo === 'progressivo') {
      const fator = totalFolhas > 1 ? (profundidade + 1) / totalFolhas : 1;
      anguloDeg = Number((maxDeg * fator * sinalBase).toFixed(4));
    }

    const cruzesAntes = [
      { canto: 'SE', x: caixaCorte.x, y: caixaCorte.y },
      { canto: 'SD', x: caixaCorte.x + caixaCorte.w, y: caixaCorte.y },
      { canto: 'ID', x: caixaCorte.x + caixaCorte.w, y: caixaCorte.y + caixaCorte.h },
      { canto: 'IE', x: caixaCorte.x, y: caixaCorte.y + caixaCorte.h }
    ];
    const cruzesDepois = cruzesAntes.map(cr => ({
      canto: cr.canto,
      ...rotacionarPonto(cr.x, cr.y, pivo.x, pivo.y, anguloDeg)
    }));

    return {
      modo,
      bottlingDeg: anguloDeg,
      pivoX: Number(pivo.x.toFixed(4)),
      pivoY: Number(pivo.y.toFixed(4)),
      tipoPivo: pivo.tipo,
      ordemTransformacoes: ['escala', 'bottling_rotacao_pivo', 'creep_translacao', 'rotacao_imposicao', 'translacao_folha'],
      cruzesReferencia: { antes: cruzesAntes, depois: cruzesDepois }
    };
  }

  /* ---------------- 3. Marcas Editoriais: Escada de Alceamento, Dobras e Código de Barras (R05 avançado) ---------------- */

  function calcularEscadaAlceamento(secBase, indiceCaderno, totalCadernos, opcoes = {}) {
    const w = Number(opcoes.larguraMm ?? 3);
    const h = Number(opcoes.alturaMm ?? 8);
    const passo = Number(opcoes.passoMm ?? h);
    const xLombada = secBase.x + secBase.w / 2 - w / 2;
    const margemTopo = Number(opcoes.margemTopoMm ?? 12);
    const yMax = Math.max(secBase.y + margemTopo, secBase.y + secBase.h - margemTopo - h);
    const span = Math.max(0, yMax - (secBase.y + margemTopo));
    const yBruto = secBase.y + margemTopo + indiceCaderno * passo;
    const y = totalCadernos > 1 && (totalCadernos - 1) * passo > span
      ? secBase.y + margemTopo + (indiceCaderno * span) / (totalCadernos - 1)
      : yBruto;

    return {
      cadernoIndice: indiceCaderno + 1,
      totalCadernos,
      x: Number(xLombada.toFixed(4)),
      y: Number(y.toFixed(4)),
      w,
      h,
      texto: `C${String(indiceCaderno + 1).padStart(2, '0')}`,
      tinta: 'Registration'
    };
  }

  function calcularMarcasDobra(secBase, padrao, opcoes = {}) {
    const compr = Number(opcoes.comprimentoMm ?? 5);
    const afast = Number(opcoes.afastamentoMm ?? 3.5);
    const marcas = [];
    for (const dobra of padrao.dobras || []) {
      const frac = Number(dobra.posicaoFracao ?? 0.5);
      if (dobra.eixo === 'vertical') {
        const x = Number((secBase.x + secBase.w * frac).toFixed(4));
        marcas.push({
          seq: dobra.seq,
          eixo: 'vertical',
          rotulo: dobra.rotulo,
          linhaInterna: [x, secBase.y, x, secBase.y + secBase.h],
          testemunhas: [
            [x, secBase.y - afast - compr, x, secBase.y - afast],
            [x, secBase.y + secBase.h + afast, x, secBase.y + secBase.h + afast + compr]
          ]
        });
      } else {
        const y = Number((secBase.y + secBase.h * frac).toFixed(4));
        marcas.push({
          seq: dobra.seq,
          eixo: 'horizontal',
          rotulo: dobra.rotulo,
          linhaInterna: [secBase.x, y, secBase.x + secBase.w, y],
          testemunhas: [
            [secBase.x - afast - compr, y, secBase.x - afast, y],
            [secBase.x + secBase.w + afast, y, secBase.x + secBase.w + afast + compr, y]
          ]
        });
      }
    }
    return marcas;
  }

  function validarCodigoBarras(marca, forma, areaImprimivel) {
    const zonaLivre = Number(marca.zonaLivreMm ?? 2.5);
    const x1 = Number(marca.x) - zonaLivre;
    const y1 = Number(marca.y) - zonaLivre;
    const x2 = Number(marca.x) + Number(marca.larguraMm) + zonaLivre;
    const y2 = Number(marca.y) + Number(marca.alturaMm) + zonaLivre;
    const dentro = x1 >= areaImprimivel[0] - 1e-4 && y1 >= areaImprimivel[1] - 1e-4 &&
      x2 <= areaImprimivel[2] + 1e-4 && y2 <= areaImprimivel[3] + 1e-4;
    return {
      id: marca.id || 'BARCODE-01',
      conteudo: String(marca.conteudo || ''),
      simbologia: marca.simbologia || 'Code128',
      dimensoesMm: { w: Number(marca.larguraMm), h: Number(marca.alturaMm) },
      zonaLivreMm: zonaLivre,
      caixaTotalMm: [x1, y1, x2, y2],
      valido: dentro && Number(marca.larguraMm) >= 12 && Number(marca.alturaMm) >= 6,
      motivo: dentro ? null : 'Código de barras ou sua zona livre ultrapassa a área imprimível.'
    };
  }

  /* ---------------- 4. Planejador Editorial Completo F2 (R06, R07, R08, T07, T08) ---------------- */

  function mapearPaginasDoCaderno(encadernacao, paginasPorCaderno, indiceCaderno, totalPadded, folioInicial) {
    const mapa = {};
    if (encadernacao === 'saddle') {
      const metade = paginasPorCaderno / 2;
      const iniBaixo = indiceCaderno * metade + 1;
      const iniAlto = totalPadded - (indiceCaderno + 1) * metade + 1;
      for (let k = 1; k <= metade; k++) mapa[k] = iniBaixo + (k - 1);
      for (let k = 1; k <= metade; k++) mapa[metade + k] = iniAlto + (k - 1);
    } else {
      const ini = indiceCaderno * paginasPorCaderno + 1;
      for (let k = 1; k <= paginasPorCaderno; k++) mapa[k] = ini + (k - 1);
    }
    const desloc = (Number(folioInicial) || 1) - 1;
    if (desloc !== 0) {
      for (const k of Object.keys(mapa)) mapa[k] += desloc;
    }
    return mapa;
  }

  function calcularLombadaMm({ totalPaginas, encadernacao, espessuraMm, lombadaMedidaMm }) {
    if (Number.isFinite(lombadaMedidaMm) && lombadaMedidaMm > 0) {
      return { valorMm: Number(lombadaMedidaMm.toFixed(2)), origem: 'medida' };
    }
    const folhas = Math.ceil(totalPaginas / 2);
    const cola = encadernacao === 'perfect' ? 0.5 : (encadernacao === 'sewn' ? 1.2 : (encadernacao === 'wireo' || encadernacao === 'spiral' ? 2.5 : 0));
    return { valorMm: Number((folhas * espessuraMm + cola).toFixed(2)), origem: 'estimada' };
  }

  function planejarEditorialF2(config = {}) {
    const agora = config.agora || new Date().toISOString();
    const os = String(config.os || '2026-000700').trim();
    const sw = Number(config.sw ?? 328);
    const sh = Number(config.sh ?? 478);
    const pw = Number(config.pw ?? 148);
    const ph = Number(config.ph ?? 210);
    const bleed = Number(config.bleed ?? 3);
    const qty = Number(config.qty ?? 500);
    const paginasOriginais = Math.max(1, parseInt(config.paginas ?? 8, 10));
    const folioInicial = Math.max(1, parseInt(config.folioInicial ?? 1, 10));
    const encadernacao = config.encadernacao || 'saddle'; // 'saddle' | 'perfect' | 'sewn' | 'wireo' | 'spiral' | 'come_and_go'
    const ladoEncadernacao = config.ladoEncadernacao || 'esquerda'; // 'esquerda' | 'direita' | 'topo'
    const estiloTrabalho = config.estiloTrabalho || 'sheetwise';
    const eixoVirada = config.eixoVirada || (ladoEncadernacao === 'topo' ? 'topo_pe' : 'lateral');
    const margem = Number(config.margem ?? 8);
    const pinca = Number(config.pinca ?? 12);
    const pincaLado = config.pincaLado || 'bottom';
    const espessuraMm = Number(config.espessuraMm ?? 0.1);
    const fresagemMm = (encadernacao === 'perfect' || encadernacao === 'wireo' || encadernacao === 'spiral') ? Number(config.fresagemMm ?? 0) : 0;
    const reservaLombadaMm = Number(config.reservaLombadaMm ?? 0);

    // Zona de furação Wire-o / Espiral (ex.: T08 -> 11 mm furo + 3 mm segurança = 14 mm)
    const furoMm = Number(config.furoMm ?? (encadernacao === 'wireo' || encadernacao === 'spiral' ? 11 : 0));
    const segurancaFuroMm = Number(config.segurancaFuroMm ?? (encadernacao === 'wireo' || encadernacao === 'spiral' ? 3 : 0));
    const zonaFuracaoMm = Number(config.zonaFuracaoMm ?? (furoMm + segurancaFuroMm));

    // Resolve padrão de dobra (biblioteca ou personalizado + espelhamento RTL / rotação)
    let padrao = typeof config.padraoDobra === 'object' && config.padraoDobra !== null
      ? criarPadraoDobra(config.padraoDobra)
      : clonar(PADROES_DOBRA_F2[config.padraoDobra] || (encadernacao === 'wireo' || encadernacao === 'spiral' ? PADROES_DOBRA_F2['LOOSE-2'] : PADROES_DOBRA_F2['F4-1']));

    if (ladoEncadernacao === 'direita') padrao = espelharPadraoDobra(padrao, 'horizontal');
    if (config.rotacaoPadrao) padrao = rotacionarPadraoDobra(padrao, config.rotacaoPadrao);

    const paginasPorCaderno = padrao.paginas;
    const totalPadded = Math.ceil(paginasOriginais / paginasPorCaderno) * paginasPorCaderno;
    const numCadernos = totalPadded / paginasPorCaderno;
    const brancosAdicionados = totalPadded - paginasOriginais;
    const isLoose = encadernacao === 'wireo' || encadernacao === 'spiral';

    const refile = {
      cabeca: Number(config.refile?.cabeca ?? padrao.refilePadrao?.cabeca ?? 0),
      pe: Number(config.refile?.pe ?? padrao.refilePadrao?.pe ?? 0),
      frente: Number(config.refile?.frente ?? padrao.refilePadrao?.frente ?? 0),
      lombada: Number(config.refile?.lombada ?? padrao.refilePadrao?.lombada ?? 0)
    };
    const abaPegaMm = Number(config.abaPegaMm ?? padrao.abaPegaMm ?? 0);

    const lombada = calcularLombadaMm({
      totalPaginas: totalPadded,
      encadernacao,
      espessuraMm,
      lombadaMedidaMm: config.lombadaMedidaMm
    });

    const folhasProfundidade = isLoose
      ? 1
      : (encadernacao === 'saddle' ? (totalPadded / 4) : Math.max(1, paginasPorCaderno / 4));

    const shingling = calcularShingling({
      modo: isLoose ? 'zero' : (config.creep?.modo ?? 'auto'),
      valorHorizontalMm: config.creep?.valorHorizontalMm ?? config.creep?.horizontalMm ?? config.creep?.valorTotalMm,
      valorVerticalMm: config.creep?.valorVerticalMm,
      incluirVertical: padrao.rows > 1 && config.creep?.incluirVertical !== false,
      folhasProfundidade,
      espessuraMm,
      fatorCalibracao: config.creep?.fatorCalibracao,
      sinal: config.creep?.sinal,
      modoAplicacao: config.creep?.modoAplicacao
    });

    // Área útil na folha
    const areaX = margem + (pincaLado === 'left' ? pinca : 0);
    const areaY = margem + (pincaLado === 'top' ? pinca : 0);
    const areaW = sw - 2 * margem - (pincaLado === 'left' || pincaLado === 'right' ? pinca : 0);
    const areaH = sh - 2 * margem - (pincaLado === 'top' || pincaLado === 'bottom' ? pinca : 0);

    const calhaLombada = fresagemMm * 2 + reservaLombadaMm + refile.lombada;
    const calhaFrente = padrao.cols > 2 ? refile.frente : 0;
    const calhaCabeca = padrao.rows > 1 ? refile.cabeca : 0;
    const secW = padrao.cols * pw + Math.floor(padrao.cols / 2) * calhaLombada + calhaFrente + abaPegaMm;
    const secH = padrao.rows * ph + calhaCabeca + refile.pe;
    const secX = areaX + (areaW - secW) / 2;
    const secY = areaY + (areaH - secH) / 2;
    const secBase = { x: secX, y: secY, w: secW, h: secH };

    const diagnosticos = [];
    let cabeNaFolha = (secX - bleed >= areaX - 1e-4) && (secY - bleed >= areaY - 1e-4) &&
      (secX + secW + bleed <= areaX + areaW + 1e-4) && (secY + secH + bleed <= areaY + areaH + 1e-4);

    if (!cabeNaFolha) {
      diagnosticos.push({
        codigo: 'CADERNO_EXCEDE_FOLHA',
        gravidade: 'erro',
        mensagem: `Caderno aberto (${secW.toFixed(1)} × ${secH.toFixed(1)} mm + sangria ${bleed} mm) excede a área imprimível (${areaW.toFixed(1)} × ${areaH.toFixed(1)} mm).`
      });
    }
    if (brancosAdicionados > 0) {
      diagnosticos.push({
        codigo: 'BRANCOS_INTENCIONAIS',
        gravidade: 'aviso',
        mensagem: `${brancosAdicionados} página(s) em branco intencional adicionada(s) para fechar ${numCadernos} caderno(s) de ${paginasPorCaderno} págs.`
      });
    }

    const fontes = Array.isArray(config.fontes) ? clonar(config.fontes) : [];
    const paginasEntrada = Array.isArray(config.paginasEntrada) ? config.paginasEntrada : [];
    const paginasLeitura = [];
    for (let i = 1; i <= totalPadded; i++) {
      const idxReal = i + folioInicial - 1;
      const custom = paginasEntrada.find(p => p.indiceLeitura === idxReal);
      const ehBranco = i > paginasOriginais || custom?.tipo === 'branco_intencional';
      paginasLeitura.push({
        id: custom?.id || `PG-${String(idxReal).padStart(4, '0')}`,
        indiceLeitura: idxReal,
        tipo: ehBranco ? 'branco_intencional' : (custom?.tipo || 'conteudo'),
        fonteId: ehBranco ? null : (custom?.fonteId || fontes[0]?.id || null),
        paginaFonte: ehBranco ? null : (custom?.paginaFonte || i),
        caixaUtil: custom?.caixaUtil || config.caixaPadrao || 'TrimBox',
        rotacaoExtra: normAng(custom?.rotacaoExtra || 0),
        caixaArteCritica: custom?.caixaArteCritica || null
      });
    }

    const formas = [];
    const marcasPorFace = {};
    const zonasSegurancaPorFace = {};
    const mapaAlceamento = [];
    const opcoesMarcas = {
      corte: config.marcas?.corte !== false,
      offset: Number(config.marcas?.offset ?? 3.5),
      comprimento: Number(config.marcas?.comprimento ?? 5),
      stroke: Number(config.marcas?.stroke ?? 0.35),
      registro: config.marcas?.registro !== false,
      barra: Boolean(config.marcas?.barra),
      patchW: Number(config.marcas?.patchW ?? 5),
      patchH: Number(config.marcas?.patchH ?? 5),
      alceamento: config.marcas?.alceamento !== false && !isLoose,
      dobra: config.marcas?.dobra !== false && padrao.dobras.length > 0
    };

    function profundidadeFolha(folioLocal) {
      if (isLoose) return 0;
      if (encadernacao === 'saddle') {
        const d1 = Math.floor((folioLocal - 1) / 2);
        const d2 = Math.floor((totalPadded - folioLocal) / 2);
        return Math.min(d1, d2);
      }
      const loc = ((folioLocal - 1) % paginasPorCaderno) + 1;
      return Math.min(Math.floor((loc - 1) / 2), Math.floor((paginasPorCaderno - loc) / 2));
    }

    // Come and Go: combina 2 seções (ex.: caderno A + caderno B invertido) por forma quando solicitado
    const modoComeAndGo = encadernacao === 'come_and_go';
    for (let sigIdx = 0; sigIdx < numCadernos; sigIdx++) {
      const formaId = `F${String(sigIdx + 1).padStart(2, '0')}`;
      const secaoId = `SEC-${String(sigIdx + 1).padStart(2, '0')}`;
      const slotMap = mapearPaginasDoCaderno(
        encadernacao === 'saddle' ? 'saddle' : 'perfect',
        paginasPorCaderno,
        sigIdx,
        totalPadded,
        folioInicial
      );

      const construirFace = (mapaGrade, lado) => {
        const faceId = `${formaId}-${lado}`;
        const ehVerso = lado === 'verso';
        const posicoes = [];
        const zonasFace = [];
        let pSeq = 0;

        for (let r = 0; r < padrao.rows; r++) {
          for (let c = 0; c < padrao.cols; c++) {
            const cel = mapaGrade[r][c];
            const folio = slotMap[cel.slot];
            const folioBase1 = folio - (folioInicial - 1);
            const prof = profundidadeFolha(folioBase1);
            const shift = shingling.calcularParaFolha(prof);
            const colDupla = c % 2;
            const parIdx = Math.floor(c / 2);
            const dirLombada = colDupla === 0 ? 1 : -1;
            const dirCabeca = padrao.rows > 1 ? (r === 0 ? 1 : -1) : 0;

            const xBase = secX + c * pw + parIdx * (calhaLombada + calhaFrente) + (colDupla === 1 ? calhaLombada : 0);
            const yBase = secY + r * ph + (r > 0 ? calhaCabeca : 0);
            const ehEscalar = shingling.modoAplicacao === 'escalar' && Math.abs(shift.horizontalMm) > 1e-6;
            const reducaoW = ehEscalar ? Math.min(pw * 0.2, Math.abs(shift.horizontalMm)) : 0;
            const wEfetivo = Number((pw - reducaoW).toFixed(4));
            const escalaX = Number((wEfetivo / pw).toFixed(6));
            const x0 = ehEscalar
              ? (colDupla === 0 ? (xBase + reducaoW) : xBase)
              : (xBase + shift.horizontalMm * dirLombada);
            const y0 = yBase + shift.verticalMm * dirCabeca;
            const caixaCorte = { x: Number(x0.toFixed(4)), y: Number(y0.toFixed(4)), w: wEfetivo, h: ph };

            let ang = normAng(cel.angulo);
            if (ladoEncadernacao === 'topo' && ehVerso) ang = normAng(ang + 180);
            if (modoComeAndGo && c >= Math.floor(padrao.cols / 2)) ang = normAng(ang + 180);

            const bott = calcularBottlingCelula({
              caixaCorte,
              colNaDupla: colDupla,
              profundidade: prof,
              totalFolhas: folhasProfundidade,
              configBottling: config.bottling || {},
              ehVerso
            });

            const pg = paginasLeitura.find(item => item.indiceLeitura === folio);
            const ehBranco = !pg || pg.tipo === 'branco_intencional';
            const naLombadaEsq = !isLoose && colDupla === 1;
            const naLombadaDir = !isLoose && colDupla === 0;
            const sangria = {
              left: naLombadaEsq ? 0 : bleed,
              right: naLombadaDir ? 0 : bleed,
              top: bleed,
              bottom: bleed
            };

            const posId = `${faceId}-c${pSeq++}`;
            posicoes.push({
              id: posId,
              formaId,
              faceId,
              ladoLogico: lado,
              produtoId: config.produtoId || 'PRD-01',
              secaoId,
              sku: 'A',
              folioSlot: cel.slot,
              folio: ehBranco ? null : folio,
              paginaId: pg ? pg.id : null,
              indiceLeitura: ehBranco ? null : folio,
              fonteId: ehBranco ? null : (pg?.fonteId || null),
              paginaFonte: ehBranco ? null : (pg?.paginaFonte || folioBase1),
              caixaUtil: pg ? pg.caixaUtil : 'TrimBox',
              tipoConteudo: pg ? pg.tipo : 'branco_intencional',
              extremoCaderno: sigIdx === 0 ? 'externa' : (sigIdx === numCadernos - 1 ? 'interna' : 'intermediaria'),
              caixaCorte,
              sangriaEfetiva: sangria,
              mascara: {
                x: Number((caixaCorte.x - sangria.left).toFixed(4)),
                y: Number((caixaCorte.y - sangria.top).toFixed(4)),
                w: Number((caixaCorte.w + sangria.left + sangria.right).toFixed(4)),
                h: Number((caixaCorte.h + sangria.top + sangria.bottom).toFixed(4))
              },
              angulo: ang,
              matrizAfim: v2.matrizAfimPosicao(caixaCorte, ang + bott.bottlingDeg),
              compensacao: {
                modoAplicacao: shingling.modoAplicacao,
                escalaX,
                creepX: Number((shift.horizontalMm * dirLombada).toFixed(4)),
                creepY: Number((shift.verticalMm * dirCabeca).toFixed(4)),
                profundidadeFisica: prof,
                bottlingDeg: bott.bottlingDeg,
                pivoX: bott.pivoX,
                pivoY: bott.pivoY,
                tipoPivo: bott.tipoPivo,
                ordemTransformacoes: bott.ordemTransformacoes,
                cruzesReferencia: bott.cruzesReferencia
              },
              ajusteManual: null
            });

            // Zona de segurança Wire-o / Espiral (espelha no verso quando encadernação lateral)
            if (isLoose && zonaFuracaoMm > 0) {
              let bordaZona = ladoEncadernacao;
              if (ehVerso && ladoEncadernacao === 'esquerda') bordaZona = 'direita';
              else if (ehVerso && ladoEncadernacao === 'direita') bordaZona = 'esquerda';
              const zRet = bordaZona === 'esquerda'
                ? { x: caixaCorte.x, y: caixaCorte.y, w: zonaFuracaoMm, h: caixaCorte.h }
                : bordaZona === 'direita'
                  ? { x: caixaCorte.x + caixaCorte.w - zonaFuracaoMm, y: caixaCorte.y, w: zonaFuracaoMm, h: caixaCorte.h }
                  : { x: caixaCorte.x, y: caixaCorte.y, w: caixaCorte.w, h: zonaFuracaoMm };
              zonasFace.push({
                posicaoId: posId,
                borda: bordaZona,
                furoMm,
                segurancaMm: segurancaFuroMm,
                totalMm: zonaFuracaoMm,
                rotulo: `Zona furação ${zonaFuracaoMm} mm (${furoMm}+${segurancaFuroMm})`,
                ...zRet
              });

              // Auditar se arte crítica da página invade a zona de furação (T08)
              if (pg?.caixaArteCritica) {
                const ac = pg.caixaArteCritica; // relativo ao corte da página { x, y, w, h }
                const invadiu = bordaZona === 'esquerda'
                  ? ac.x < zonaFuracaoMm - 1e-4
                  : bordaZona === 'direita'
                    ? (ac.x + ac.w) > (pw - zonaFuracaoMm) + 1e-4
                    : ac.y < zonaFuracaoMm - 1e-4;
                if (invadiu) {
                  diagnosticos.push({
                    codigo: 'CONFLITO_ZONA_FURACAO',
                    gravidade: 'erro',
                    formaId,
                    faceId,
                    posicaoId: posId,
                    mensagem: `Arte crítica da página ${pg.indiceLeitura} invade a zona de furação de ${zonaFuracaoMm} mm na borda ${bordaZona}.`
                  });
                }
              }
            }
          }
        }

        zonasSegurancaPorFace[faceId] = zonasFace;
        return {
          id: faceId,
          formaId,
          lado,
          nome: `${formaId} · Caderno ${sigIdx + 1} · ${ehVerso ? 'Verso' : 'Frente'}`,
          guiasImpressao: motor.pressGuides({ sw, sh, style: estiloTrabalho, mode: 'book', process: config.processo || 'offset' }, ehVerso),
          posicoes
        };
      };

      const faceFrente = construirFace(padrao.mapaFrente, 'frente');
      const faceVerso = construirFace(padrao.mapaVerso, 'verso');
      const forma = {
        id: formaId,
        suporte: 'folha',
        papelId: config.papelId || 'PAP-01',
        midiaId: config.midiaId || 'MID-01',
        estiloTrabalho,
        eixoVirada,
        padraoDobra: padrao.id,
        cadernoIndice: sigIdx + 1,
        extremo: sigIdx === 0 ? 'externa' : (sigIdx === numCadernos - 1 ? 'interna' : 'intermediaria'),
        conjuntosChapas: 2,
        passagens: estiloTrabalho === 'perfector' ? 1 : 2,
        dimensoes: { sw, sh },
        unidade: 'mm',
        origem: 'superior_esquerdo',
        faces: [faceFrente, faceVerso]
      };
      formas.push(forma);

      const maq = { pinca, pincaLado, estiloTrabalho, eixoVirada };
      const escada = opcoesMarcas.alceamento ? calcularEscadaAlceamento(secBase, sigIdx, numCadernos) : null;
      const dobrasMarcas = opcoesMarcas.dobra ? calcularMarcasDobra(secBase, padrao, opcoesMarcas) : [];

      for (const fc of forma.faces) {
        const mFace = v2.calcularMarcasFace(forma, fc, maq, opcoesMarcas, { os, revisao: 1, data: agora });
        mFace.marcasDobra = dobrasMarcas;
        mFace.alceamento = fc.lado === 'frente' ? escada : null;
        mFace.zonasSeguranca = zonasSegurancaPorFace[fc.id] || [];
        marcasPorFace[fc.id] = mFace;
      }

      const foliosCaderno = Object.values(slotMap).filter(f => f <= paginasOriginais + folioInicial - 1).sort((a, b) => a - b);
      mapaAlceamento.push({
        ordemAlceamento: sigIdx + 1,
        formaId,
        secaoId,
        padraoDobra: padrao.id,
        folioInicio: foliosCaderno[0] ?? null,
        folioFim: foliosCaderno[foliosCaderno.length - 1] ?? null,
        escadaAlceamento: escada
      });
    }

    const plano = {
      versaoContrato: 2,
      versaoEsquema: VERSAO_ESQUEMA_F2,
      revisaoMotor: v2.revisaoMotor,
      revisaoBaseCongelada: v2.REVISAO_BASE_CONGELADA,
      operacao: 'planejar-cadernos-f2',
      unidade: 'mm',
      origem: 'superior_esquerdo',
      modoPrancheta: 'folha_maquina',
      trabalho: {
        os,
        cliente: String(config.cliente || ''),
        tiragem: qty,
        estado: diagnosticos.some(d => d.gravidade === 'erro') ? 'rascunho' : 'planejado',
        revisao: 1,
        revisaoBase: 0,
        criadoEm: agora,
        atualizadoEm: agora,
        hashPlano: '',
        aprovacao: null
      },
      fontes,
      paginas: paginasLeitura,
      produtos: [{
        id: config.produtoId || 'PRD-01',
        nome: config.nomeProduto || 'Publicação editorial',
        tiragem: qty,
        partes: [{
          id: config.parteId || 'PRT-MIOLO',
          nome: config.nomeParte || 'Miolo',
          papelId: config.papelId || 'PAP-01',
          formatoFinal: { w: pw, h: ph },
          ladoEncadernacao,
          acabamento: encadernacao,
          lombadaMm: lombada.valorMm,
          zonaFuracaoMm: isLoose ? zonaFuracaoMm : 0,
          secoes: mapaAlceamento.map(m => ({ id: m.secaoId, formaId: m.formaId, dobraId: padrao.id }))
        }]
      }],
      papel: {
        id: config.papelId || 'PAP-01',
        versaoPerfil: config.papelVersao || '1.0.0',
        nome: config.papelNome || `${sw} × ${sh} mm`,
        largura: sw,
        altura: sh,
        gramatura: Number(config.gsm ?? 115),
        espessuraMm,
        fibra: config.fibra || 'y'
      },
      maquina: {
        id: config.maquinaId || 'MAQ-ED-F2',
        versaoPerfil: '1.0.0',
        nome: config.maquinaNome || 'Perfil editorial F2',
        processo: config.processo || 'offset',
        estiloTrabalho,
        eixoVirada,
        pinca,
        contrapinca: Number(config.contrapinca ?? margem),
        pincaLado
      },
      editorial: {
        encadernacao,
        ladoEncadernacao,
        padraoDobra: padrao,
        paginasOriginais,
        paginasComBrancos: totalPadded,
        brancosAdicionados,
        lombada,
        fresagemMm,
        reservaLombadaMm,
        abaPegaMm,
        refile,
        zonaFuracaoMm: isLoose ? zonaFuracaoMm : 0,
        shingling: {
          modo: shingling.modo,
          modoAplicacao: shingling.modoAplicacao,
          sinal: shingling.sinal,
          unidade: shingling.unidade,
          totalHorizontalMm: shingling.totalHorizontalMm,
          totalVerticalMm: shingling.totalVerticalMm,
          extremos: shingling.extremos
        },
        mapaAlceamento
      },
      formas,
      opcoesMarcas,
      marcasPorFace,
      zonasSegurancaPorFace,
      planoCortes: [],
      recursos: {
        dobra: { id: padrao.id, versao: padrao.versao || '1.0.0' },
        marcas: { id: 'MRC-EDITORIAL-F2', versao: '1.0.0' },
        template: { id: null, versao: null }
      },
      emissoes: [],
      diagnosticos,
      materializavel: cabeNaFolha && !diagnosticos.some(d => d.gravidade === 'erro')
    };

    plano.planoCortes = v2.gerarPlanoCortes(plano, marcasPorFace);
    plano.trabalho.hashPlano = v2.calcularHashPlano(plano);
    return plano;
  }

  /* ---------------- 5. Come and Go com dois produtos e Montagem de Produtos Mistos (R06 & T08) ---------------- */

  function avaliarCompatibilidadeComeAndGo(prodA, prodB) {
    const motivos = [];
    if (Math.abs(prodA.pw - prodB.pw) > 0.05 || Math.abs(prodA.ph - prodB.ph) > 0.05) {
      motivos.push(`Formatos finais incompatíveis: ${prodA.pw}×${prodA.ph} mm vs ${prodB.pw}×${prodB.ph} mm.`);
    }
    if (prodA.papelId !== prodB.papelId) {
      motivos.push(`Papéis distintos: ${prodA.papelId} vs ${prodB.papelId}.`);
    }
    if ((prodA.estiloTrabalho || 'sheetwise') !== (prodB.estiloTrabalho || 'sheetwise')) {
      motivos.push(`Estilos de virada incompatíveis: ${prodA.estiloTrabalho} vs ${prodB.estiloTrabalho}.`);
    }
    if ((prodA.paginas || 0) !== (prodB.paginas || 0)) {
      motivos.push(`Contagens de páginas distintas para pareamento simétrico: ${prodA.paginas} vs ${prodB.paginas}.`);
    }
    return { compativel: motivos.length === 0, incompatibilidades: motivos };
  }

  function planejarComeAndGoMisto(config = {}) {
    const prodA = config.produtoA;
    const prodB = config.produtoB;
    if (!prodA || !prodB) throw new TypeError('Informe produtoA e produtoB para Come and Go misto.');
    const comp = avaliarCompatibilidadeComeAndGo(prodA, prodB);
    if (!comp.compativel) {
      return {
        ok: false,
        compativel: false,
        incompatibilidades: comp.incompatibilidades,
        plano: null
      };
    }

    // Monta as duas seções lado a lado (metade esquerda = Produto A, metade direita = Produto B invertido 180°)
    const paginasTotal = prodA.paginas;
    const planoA = planejarEditorialF2({
      os: config.os || '2026-000750',
      sw: config.sw, sh: config.sh,
      pw: prodA.pw, ph: prodA.ph, bleed: config.bleed ?? 3,
      paginas: paginasTotal,
      padraoDobra: config.padraoDobra || 'F4-1',
      encadernacao: 'perfect',
      papelId: prodA.papelId,
      estiloTrabalho: prodA.estiloTrabalho || 'sheetwise',
      pinca: config.pinca ?? 12,
      margem: config.margem ?? 8
    });

    const sw = config.sw, sh = config.sh;
    const formasCombinadas = planoA.formas.map((fmA, idx) => {
      const formaId = `F${String(idx + 1).padStart(2, '0')}`;
      const combinarFace = (faceA, lado) => {
        const posCombinadas = [];
        // Produto A deslocado para a metade esquerda da folha
        const wBloco = Math.max(...faceA.posicoes.map(p => p.caixaCorte.x + p.caixaCorte.w)) -
          Math.min(...faceA.posicoes.map(p => p.caixaCorte.x));
        const xMinA = Math.min(...faceA.posicoes.map(p => p.caixaCorte.x));
        const dxEsq = (sw / 4 - wBloco / 2) - xMinA;
        const dxDir = (3 * sw / 4 - wBloco / 2) - xMinA;

        for (const p of faceA.posicoes) {
          posCombinadas.push({
            ...clonar(p),
            id: `${formaId}-${lado}-A-${p.folioSlot}`,
            produtoId: prodA.id || 'PRD-A',
            secaoId: `SEC-A-${idx + 1}`,
            caixaCorte: { ...p.caixaCorte, x: Number((p.caixaCorte.x + dxEsq).toFixed(4)) },
            mascara: { ...p.mascara, x: Number((p.mascara.x + dxEsq).toFixed(4)) }
          });
          // Produto B rotacionado 180° na metade direita (Come and Go)
          posCombinadas.push({
            ...clonar(p),
            id: `${formaId}-${lado}-B-${p.folioSlot}`,
            produtoId: prodB.id || 'PRD-B',
            secaoId: `SEC-B-${idx + 1}`,
            angulo: normAng(p.angulo + 180),
            caixaCorte: { ...p.caixaCorte, x: Number((p.caixaCorte.x + dxDir).toFixed(4)) },
            mascara: { ...p.mascara, x: Number((p.mascara.x + dxDir).toFixed(4)) }
          });
        }
        return { ...faceA, id: `${formaId}-${lado}`, nome: `${formaId} · Come and Go · ${lado === 'verso' ? 'Verso' : 'Frente'}`, posicoes: posCombinadas };
      };
      return {
        ...fmA,
        id: formaId,
        modoComeAndGo: true,
        produtosNaForma: [prodA.id || 'PRD-A', prodB.id || 'PRD-B'],
        faces: [combinarFace(fmA.faces[0], 'frente'), combinarFace(fmA.faces[1], 'verso')]
      };
    });

    return {
      ok: true,
      compativel: true,
      incompatibilidades: [],
      plano: {
        ...planoA,
        operacao: 'planejar-come-and-go',
        produtos: [
          { id: prodA.id || 'PRD-A', nome: prodA.nome || 'Produto A', tiragem: prodA.tiragem || 500 },
          { id: prodB.id || 'PRD-B', nome: prodB.nome || 'Produto B', tiragem: prodB.tiragem || 500 }
        ],
        formas: formasCombinadas
      }
    };
  }

  /**
   * R06 / T08: Monta um produto multipartes (ex.: capa em papel próprio + miolo + encarte),
   * calcula lombada a partir do miolo, verifica zona de furação Wire-o (ex.: 11+3 = 14 mm)
   * e avalia se partes compartilham forma ou exigem formas separadas.
   */
  function planejarProdutoMistoF2(config = {}) {
    const os = String(config.os || '2026-000800').trim();
    const partesConfig = Array.isArray(config.partes) ? config.partes : [];
    if (!partesConfig.length) throw new TypeError('Informe ao menos uma parte do produto.');

    const parteMiolo = partesConfig.find(p => p.papelTipo === 'miolo' || p.id === 'miolo') || partesConfig[0];
    const lombadaMiolo = calcularLombadaMm({
      totalPaginas: parteMiolo.paginas || 16,
      encadernacao: config.encadernacao || parteMiolo.encadernacao || 'perfect',
      espessuraMm: parteMiolo.espessuraMm ?? 0.1,
      lombadaMedidaMm: config.lombadaMedidaMm
    });

    const resultadosPartes = [];
    const todasFormas = [];
    const diagnosticos = [];
    let seqForma = 1;

    for (const parte of partesConfig) {
      let planoParte;
      if (parte.papelTipo === 'capa') {
        const orelha = Number(parte.orelhaMm ?? 0);
        const larguraAberta = Number((2 * parte.pw + lombadaMiolo.valorMm + 2 * orelha).toFixed(2));
        planoParte = v2.planejarPilotoF1({
          os,
          cliente: config.cliente || '',
          sw: parte.sw, sh: parte.sh,
          pw: larguraAberta, ph: parte.ph,
          bleed: parte.bleed ?? 3,
          qty: config.tiragem ?? 500,
          margem: parte.margem ?? 8,
          pinca: parte.pinca ?? 12,
          estiloTrabalho: parte.estiloTrabalho || 'sheetwise',
          papelId: parte.papelId || 'PAP-CAPA',
          papelNome: parte.papelNome || 'Papel Capa',
          gsm: parte.gsm ?? 300,
          marcas: { registro: true, barra: Boolean(parte.barra) }
        });
      } else {
        planoParte = planejarEditorialF2({
          os,
          cliente: config.cliente || '',
          produtoId: config.produtoId || 'PRD-MISTO',
          parteId: parte.id || 'PRT-01',
          nomeParte: parte.nome || parte.papelTipo || 'Parte',
          sw: parte.sw, sh: parte.sh,
          pw: parte.pw, ph: parte.ph,
          bleed: parte.bleed ?? 3,
          qty: config.tiragem ?? 500,
          paginas: parte.paginas ?? 8,
          padraoDobra: parte.padraoDobra || 'F4-1',
          encadernacao: parte.encadernacao || config.encadernacao || 'saddle',
          ladoEncadernacao: parte.ladoEncadernacao || config.ladoEncadernacao || 'esquerda',
          espessuraMm: parte.espessuraMm ?? 0.1,
          gsm: parte.gsm ?? 115,
          papelId: parte.papelId || 'PAP-MIOLO',
          papelNome: parte.papelNome || 'Papel Miolo',
          pinca: parte.pinca ?? 12,
          margem: parte.margem ?? 8,
          furoMm: parte.furoMm,
          segurancaFuroMm: parte.segurancaFuroMm,
          zonaFuracaoMm: parte.zonaFuracaoMm,
          paginasEntrada: parte.paginasEntrada,
          creep: parte.creep,
          bottling: parte.bottling
        });
      }

      const formasParte = (planoParte.formas || []).map(fm => {
        const novoId = `F${String(seqForma++).padStart(2, '0')}`;
        return {
          ...fm,
          id: novoId,
          parteId: parte.id || parte.papelTipo,
          papelTipo: parte.papelTipo || 'miolo',
          papelId: parte.papelId || fm.papelId
        };
      });
      todasFormas.push(...formasParte);
      for (const d of planoParte.diagnosticos || []) {
        diagnosticos.push({ ...d, parteId: parte.id || parte.papelTipo });
      }
      resultadosPartes.push({
        id: parte.id || parte.papelTipo,
        nome: parte.nome || parte.papelTipo,
        papelTipo: parte.papelTipo || 'miolo',
        papelId: parte.papelId,
        gsm: parte.gsm,
        lombadaMm: parte.papelTipo === 'capa' ? lombadaMiolo.valorMm : 0,
        zonaFuracaoMm: planoParte.editorial?.zonaFuracaoMm || 0,
        formasIds: formasParte.map(f => f.id),
        materializavel: planoParte.materializavel,
        plano: planoParte
      });
    }

    const papeisDistintos = Array.from(new Set(resultadosPartes.map(p => p.papelId)));
    const planoUnificado = {
      versaoContrato: 2,
      versaoEsquema: VERSAO_ESQUEMA_F2,
      revisaoMotor: v2.revisaoMotor,
      operacao: 'planejar-produto-misto-f2',
      unidade: 'mm',
      origem: 'superior_esquerdo',
      trabalho: {
        os,
        cliente: String(config.cliente || ''),
        tiragem: config.tiragem ?? 500,
        estado: diagnosticos.some(d => d.gravidade === 'erro') ? 'rascunho' : 'planejado',
        revisao: 1,
        hashPlano: ''
      },
      lombadaMiolo,
      papeisDistintos,
      partes: resultadosPartes,
      formas: todasFormas,
      diagnosticos,
      materializavel: resultadosPartes.every(p => p.materializavel) && !diagnosticos.some(d => d.gravidade === 'erro')
    };
    planoUnificado.trabalho.hashPlano = v2.sha256Hex(v2.jsonCanonico({
      os, partes: resultadosPartes.map(p => ({ id: p.id, papelId: p.papelId, formasIds: p.formasIds }))
    }));
    return planoUnificado;
  }

  /* ---------------- 6. Corte e Empilhamento / Cut & Stack (R07 & T09) ---------------- */

  function planejarCorteEmpilhamento(config = {}) {
    const os = String(config.os || '2026-000900').trim();
    const totalRegistros = Math.max(1, parseInt(config.totalRegistros ?? 500, 10));
    const inicioNumero = parseInt(config.inicioNumero ?? 1, 10);
    const digitos = Math.max(1, parseInt(config.digitos ?? 5, 10));
    const prefixo = String(config.prefixo || '');
    const colunas = Math.max(1, parseInt(config.colunas ?? 4, 10));
    const linhas = Math.max(1, parseInt(config.linhas ?? 1, 10));
    const sw = Number(config.sw ?? 328);
    const sh = Number(config.sh ?? 478);
    const pw = Number(config.pw ?? 70);
    const ph = Number(config.ph ?? 100);
    const bleed = Number(config.bleed ?? 3);
    const gapX = Number(config.gapX ?? 0);
    const gapY = Number(config.gapY ?? 0);
    const margem = Number(config.margem ?? 8);
    const pinca = Number(config.pinca ?? 12);
    const sentidoEmpilhamento = config.sentidoEmpilhamento === 'base_para_topo' ? 'base_para_topo' : 'topo_para_base';
    const frenteEVerso = Boolean(config.frenteEVerso);

    const pilhas = colunas * linhas;
    const totalFolhas = Math.ceil(totalRegistros / pilhas);
    const blocoW = colunas * (pw + 2 * bleed) + (colunas - 1) * gapX;
    const blocoH = linhas * (ph + 2 * bleed) + (linhas - 1) * gapY;
    const x0 = (sw - blocoW) / 2 + bleed;
    const y0 = (sh - pinca - blocoH) / 2 + bleed;

    const formatarReg = (num) => prefixo + String(num).padStart(digitos, '0');
    const folhas = [];
    for (let s = 0; s < totalFolhas; s++) {
      const posicoes = [];
      let pIdx = 0;
      for (let r = 0; r < linhas; r++) {
        for (let c = 0; c < colunas; c++) {
          const pilha = r * colunas + c;
          const ordemNaPilha = sentidoEmpilhamento === 'base_para_topo' ? (totalFolhas - 1 - s) : s;
          const seqZero = pilha * totalFolhas + ordemNaPilha;
          const existe = seqZero < totalRegistros;
          const numero = existe ? (inicioNumero + seqZero) : null;
          posicoes.push({
            id: `S${String(s + 1).padStart(3, '0')}-p${pIdx++}`,
            pilha: pilha + 1,
            coluna: c,
            linha: r,
            registroNumero: numero,
            registroTexto: existe ? formatarReg(numero) : null,
            tipoConteudo: existe ? 'conteudo' : 'branco_intencional',
            caixaCorte: {
              x: Number((x0 + c * (pw + 2 * bleed + gapX)).toFixed(4)),
              y: Number((y0 + r * (ph + 2 * bleed + gapY)).toFixed(4)),
              w: pw,
              h: ph
            },
            angulo: 0
          });
        }
      }
      folhas.push({
        indiceFolha: s + 1,
        frente: posicoes,
        verso: frenteEVerso
          ? posicoes.map(p => ({
              ...p,
              id: p.id + 'v',
              caixaCorte: { ...p.caixaCorte, x: Number((sw - p.caixaCorte.x - p.caixaCorte.w).toFixed(4)) }
            }))
          : null
      });
    }

    const ordemCortes = [
      { passo: 1, acao: 'Refilar bordas externas do bloco inteiro na guilhotina' },
      ...(linhas > 1 ? [{ passo: 2, acao: `Separar as ${linhas} faixas horizontais` }] : []),
      ...(colunas > 1 ? [{ passo: linhas > 1 ? 3 : 2, acao: `Cortar as ${colunas} colunas mantendo a ordem das ${pilhas} pilhas` }] : []),
      { passo: 4, acao: `Empilhar pilha 1 sobre pilha 2 ... até pilha ${pilhas} (${sentidoEmpilhamento})` }
    ];

    return {
      versaoContrato: 2,
      versaoEsquema: VERSAO_ESQUEMA_F2,
      operacao: 'planejar-corte-empilhamento',
      os,
      totalRegistros,
      pilhas,
      colunas,
      linhas,
      totalFolhas,
      brancosFinais: totalFolhas * pilhas - totalRegistros,
      sentidoEmpilhamento,
      frenteEVerso,
      dimensoesFolha: { sw, sh },
      ordemCortes,
      primeiraFolha: folhas[0],
      ultimaFolha: folhas[folhas.length - 1],
      folhas
    };
  }

  function reconstruirSequenciaEmpilhamento(plano) {
    const sequencia = [];
    for (let pilha = 1; pilha <= plano.pilhas; pilha++) {
      const listaPilha = [];
      for (const folha of plano.folhas) {
        const pos = folha.frente.find(p => p.pilha === pilha);
        if (pos && pos.registroTexto !== null) listaPilha.push(pos.registroTexto);
      }
      if (plano.sentidoEmpilhamento === 'base_para_topo') listaPilha.reverse();
      sequencia.push(...listaPilha);
    }
    return sequencia;
  }

  /* ---------------- 7. Repetição, Rótulos e Embalagens (R09) ---------------- */

  function planejarRepeticaoEmbalagem(config = {}) {
    const os = String(config.os || '2026-000950').trim();
    const sw = Number(config.sw ?? 320);
    const sh = Number(config.sh ?? 450);
    const pw = Number(config.pw ?? 60);
    const ph = Number(config.ph ?? 40);
    const bleed = Number(config.bleed ?? 2);
    const colunas = Math.max(1, parseInt(config.colunas ?? 4, 10));
    const linhas = Math.max(1, parseInt(config.linhas ?? 8, 10));
    const passoX = Number(config.passoX ?? (pw + 2 * bleed + Number(config.gapX ?? 2)));
    const passoY = Number(config.passoY ?? (ph + 2 * bleed + Number(config.gapY ?? 2)));
    const escalonamento = {
      eixo: config.escalonamento?.eixo || 'nenhum', // 'nenhum' | 'linha' | 'coluna'
      deslocamentoMm: Number(config.escalonamento?.deslocamentoMm ?? 0),
      alternarSinal: config.escalonamento?.alternarSinal !== false
    };
    const rotacaoAlternada = Boolean(config.rotacaoAlternada);
    const skus = Array.isArray(config.skus) && config.skus.length ? config.skus : [{ id: 'SKU-A', fonteId: null, paginaFonte: 1 }];
    const modoPreenchimento = config.preenchimento?.modo || 'todos'; // 'todos' | 'por_coluna' | 'por_linha' | 'xadrez' | 'mapa'
    const mapaCelulas = config.preenchimento?.celulas || {};
    const obstaculos = Array.isArray(config.obstaculos) ? config.obstaculos : [];
    const margemEsq = Number(config.margemEsquerda ?? 10);
    const margemTopo = Number(config.margemTopo ?? 10);

    const posicoes = [];
    const bloqueadas = [];
    const contagemPorSku = {};
    const diagnosticos = [];

    if (config.faca?.gapMinimoMm) {
      const gapEfetivoX = passoX - pw;
      const gapEfetivoY = passoY - ph;
      if (gapEfetivoX < config.faca.gapMinimoMm - 1e-4 || gapEfetivoY < config.faca.gapMinimoMm - 1e-4) {
        diagnosticos.push({
          codigo: 'GAP_FACA_INSUFICIENTE',
          gravidade: 'aviso',
          mensagem: `Passo informado gera intervalo (${Math.min(gapEfetivoX, gapEfetivoY).toFixed(2)} mm) abaixo do mínimo da faca (${config.faca.gapMinimoMm} mm).`
        });
      }
    }

    const sobrepoe = (a, b) => a.x < b.x + b.w - 1e-5 && a.x + a.w > b.x + 1e-5 && a.y < b.y + b.h - 1e-5 && a.y + a.h > b.y + 1e-5;

    let seq = 0;
    for (let r = 0; r < linhas; r++) {
      for (let c = 0; c < colunas; c++) {
        const shiftX = escalonamento.eixo === 'linha'
          ? (escalonamento.alternarSinal ? ((r % 2) * escalonamento.deslocamentoMm) : (r * escalonamento.deslocamentoMm))
          : 0;
        const shiftY = escalonamento.eixo === 'coluna'
          ? (escalonamento.alternarSinal ? ((c % 2) * escalonamento.deslocamentoMm) : (c * escalonamento.deslocamentoMm))
          : 0;

        const x = Number((margemEsq + c * passoX + shiftX).toFixed(4));
        const y = Number((margemTopo + r * passoY + shiftY).toFixed(4));
        const caixaCorte = { x, y, w: pw, h: ph };
        const mascara = { x: x - bleed, y: y - bleed, w: pw + 2 * bleed, h: ph + 2 * bleed };

        const fora = mascara.x < -1e-4 || mascara.y < -1e-4 || mascara.x + mascara.w > sw + 1e-4 || mascara.y + mascara.h > sh + 1e-4;
        const obst = obstaculos.find(o => sobrepoe(mascara, o));
        if (fora || obst) {
          bloqueadas.push({
            linha: r,
            coluna: c,
            motivo: fora ? 'FORA_DA_FOLHA' : `OBSTACULO:${obst.id || obst.motivo || 'reservado'}`
          });
          continue;
        }

        const chaveMapa = `${r},${c}`;
        let skuObj;
        if (modoPreenchimento === 'mapa' && mapaCelulas[chaveMapa]) {
          skuObj = mapaCelulas[chaveMapa];
        } else if (modoPreenchimento === 'por_coluna') {
          skuObj = skus[c % skus.length];
        } else if (modoPreenchimento === 'por_linha') {
          skuObj = skus[r % skus.length];
        } else if (modoPreenchimento === 'xadrez') {
          skuObj = skus[(r + c) % skus.length];
        } else {
          skuObj = skus[0];
        }

        const ang = rotacaoAlternada && ((r + c) % 2 === 1) ? 180 : 0;
        const skuId = skuObj.id || skuObj.sku || 'SKU-A';
        contagemPorSku[skuId] = (contagemPorSku[skuId] || 0) + 1;

        posicoes.push({
          id: `F01-frente-r${r}c${c}`,
          formaId: 'F01',
          faceId: 'F01-frente',
          ladoLogico: 'frente',
          linha: r,
          coluna: c,
          sku: skuId,
          fonteId: skuObj.fonteId || null,
          paginaFonte: skuObj.paginaFonte || 1,
          caixaUtil: skuObj.caixaUtil || 'BleedBox',
          tipoConteudo: skuObj.tipo || 'conteudo',
          caixaCorte,
          sangriaEfetiva: { top: bleed, right: bleed, bottom: bleed, left: bleed },
          mascara,
          angulo: ang,
          matrizAfim: v2.matrizAfimPosicao(caixaCorte, ang),
          indiceSeq: seq++
        });
      }
    }

    const agora = config.agora || new Date().toISOString();
    const forma = {
      id: 'F01',
      suporte: config.suporte || 'folha',
      estiloTrabalho: 'single',
      eixoVirada: 'nenhum',
      conjuntosChapas: 1,
      passagens: 1,
      dimensoes: { sw, sh },
      unidade: 'mm',
      origem: 'superior_esquerdo',
      faces: [{ id: 'F01-frente', formaId: 'F01', lado: 'frente', nome: 'F01 · Repetição', posicoes }]
    };

    const plano = {
      versaoContrato: 2,
      versaoEsquema: VERSAO_ESQUEMA_F2,
      revisaoMotor: v2.revisaoMotor,
      revisaoBaseCongelada: v2.REVISAO_BASE_CONGELADA,
      operacao: 'planejar-repeticao-f2',
      unidade: 'mm',
      origem: 'superior_esquerdo',
      modoPrancheta: 'folha_maquina',
      trabalho: {
        os,
        cliente: String(config.cliente || ''),
        tiragem: Number(config.qty ?? 1000),
        estado: posicoes.length > 0 ? 'planejado' : 'rascunho',
        revisao: 1,
        revisaoBase: 0,
        criadoEm: agora,
        atualizadoEm: agora,
        hashPlano: '',
        aprovacao: null
      },
      fontes: Array.isArray(config.fontes) ? config.fontes : [],
      paginas: [],
      produtos: [{
        id: config.produtoId || 'PRD-ROTULO',
        nome: config.nomeProduto || 'Repetição / Rótulos',
        tiragem: Number(config.qty ?? 1000),
        partes: [{
          id: 'PRT-ROTULO',
          nome: 'Rótulos',
          formatoFinal: { w: pw, h: ph },
          skus: Object.keys(contagemPorSku)
        }]
      }],
      papel: { id: config.papelId || 'PAP-ROTULO', versaoPerfil: '1.0.0', nome: config.papelNome || `${sw} × ${sh} mm`, largura: sw, altura: sh, fibra: config.fibra || 'none' },
      maquina: { id: config.maquinaId || 'MAQ-ROTULO', versaoPerfil: '1.0.0', nome: config.maquinaNome || 'Repetição / Rótulos', pinca: Number(config.pinca ?? 0), contrapinca: 0, pincaLado: config.pincaLado || 'bottom', estiloTrabalho: 'single', eixoVirada: 'nenhum' },
      repeticao: {
        colunas, linhas, passoX, passoY, escalonamento, rotacaoAlternada, modoPreenchimento,
        faca: config.faca ? { id: config.faca.id || 'FACA-01', spot: config.faca.spot || 'CutContour', gapMinimoMm: config.faca.gapMinimoMm || 0 } : null,
        obstaculos,
        bloqueadas,
        contagemPorSku
      },
      formas: [forma],
      opcoesMarcas: config.marcas || {},
      marcasPorFace: {},
      planoCortes: [],
      recursos: {
        dobra: { id: null, versao: null },
        marcas: { id: 'MRC-REPETICAO-F2', versao: '1.0.0' },
        template: { id: null, versao: null }
      },
      emissoes: [],
      diagnosticos,
      materializavel: posicoes.length > 0
    };
    plano.marcasPorFace = {
      'F01-frente': v2.calcularMarcasFace(forma, forma.faces[0], plano.maquina, config.marcas || {}, { os, revisao: 1, data: agora })
    };
    plano.planoCortes = v2.gerarPlanoCortes(plano, plano.marcasPorFace);
    plano.trabalho.hashPlano = v2.calcularHashPlano(plano);
    return plano;
  }

  /* ---------------- 8. Versões de Conteúdo e Matriz de Chapas (R20 base F2) ---------------- */

  function planejarVersoesChapas(planoBase, opcoes = {}) {
    const baseComum = Array.isArray(opcoes.canaisBaseComum) && opcoes.canaisBaseComum.length
      ? opcoes.canaisBaseComum.slice()
      : ['Cyan', 'Magenta', 'Yellow'];
    const versoes = Array.isArray(opcoes.versoes) ? opcoes.versoes : [];
    if (!versoes.length) throw new TypeError('Informe ao menos uma versão de conteúdo.');

    const formasBase = planoBase.formas || [];
    const totalLados = formasBase.reduce((acc, fm) => acc + (fm.faces?.length || 0), 0);
    const mapeamentoCores = opcoes.mapeamentoCores || {};

    const resolverNomeCanal = (c) => mapeamentoCores[c] || c;
    const canaisBaseResolvidos = baseComum.map(resolverNomeCanal);

    const saidasPorVersao = [];
    let totalChapasTroca = 0;

    for (const ver of versoes) {
      const canaisVariante = (ver.canaisEspecificos || ['Black']).map(resolverNomeCanal);
      const formasSelecionadas = Array.isArray(ver.formasIds) && ver.formasIds.length
        ? formasBase.filter(f => ver.formasIds.includes(f.id))
        : formasBase;
      const ladosVer = formasSelecionadas.reduce((acc, fm) => acc + (fm.faces?.length || 0), 0);
      const chapasTrocaVer = ladosVer * canaisVariante.length;
      totalChapasTroca += chapasTrocaVer;

      saidasPorVersao.push({
        versaoId: ver.id,
        nome: ver.nome || ver.id,
        tiragem: Number(ver.tiragem ?? 0),
        formasIds: formasSelecionadas.map(f => f.id),
        canaisCompartilhados: canaisBaseResolvidos,
        canaisEspecificos: canaisVariante,
        todasSeparacoesSaida: Array.from(new Set([...canaisBaseResolvidos, ...canaisVariante])),
        chapasEspecificasGeradas: chapasTrocaVer
      });
    }

    const chapasBaseComum = totalLados * canaisBaseResolvidos.length;
    const totalChapasEfetivas = chapasBaseComum + totalChapasTroca;
    const chapasSemCompartilhamento = saidasPorVersao.reduce(
      (acc, s) => acc + (s.formasIds.length ? formasBase.filter(f => s.formasIds.includes(f.id)).reduce((a, f) => a + f.faces.length, 0) : 0) * s.todasSeparacoesSaida.length,
      0
    );

    return {
      os: planoBase.trabalho?.os || '',
      canaisBaseComum: canaisBaseResolvidos,
      mapeamentoCores,
      chapasBaseComum,
      totalChapasTroca,
      totalChapasEfetivas,
      chapasEconomizadas: Math.max(0, chapasSemCompartilhamento - totalChapasEfetivas),
      versoes: saidasPorVersao
    };
  }

  /* ---------------- 9. Boneco Numerado Imprimível (R07 & T07) ---------------- */

  function gerarBonecoHtml(planoEditorial) {
    const ed = planoEditorial.editorial;
    if (!ed) throw new TypeError('Informe um plano editorial F2 para gerar o boneco numerado.');
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const paginasSvg = [];

    for (const forma of planoEditorial.formas || []) {
      for (const face of forma.faces || []) {
        const sw = forma.dimensoes.sw, sh = forma.dimensoes.sh;
        const m = planoEditorial.marcasPorFace?.[face.id];
        const elems = [`<rect x="0" y="0" width="${sw}" height="${sh}" fill="#fff" stroke="#181a1f" stroke-width="0.7" />`];

        for (const p of face.posicoes) {
          const c = p.caixaCorte;
          const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
          const rotTotal = p.angulo + (p.compensacao?.bottlingDeg || 0);
          elems.push(`<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" fill="${p.tipoConteudo === 'branco_intencional' ? '#f4f4f2' : '#eef3e1'}" stroke="#2f3542" stroke-width="0.5" />`);
          elems.push(`<g transform="translate(${cx},${cy}) rotate(${rotTotal})">`);
          elems.push(`<line x1="0" y1="8" x2="0" y2="-10" stroke="#181a1f" stroke-width="0.7" />`);
          elems.push(`<polyline points="-4,-5 0,-10 4,-5" fill="none" stroke="#181a1f" stroke-width="0.7" />`);
          elems.push(`<text x="0" y="2" text-anchor="middle" font-size="14" font-family="monospace" font-weight="700" fill="#181a1f">${p.folio !== null ? p.folio : 'BR'}</text>`);
          elems.push(`<text x="0" y="16" text-anchor="middle" font-size="3.6" font-family="monospace" fill="#4b5263">creep ${p.compensacao?.creepX || 0}mm · bott ${p.compensacao?.bottlingDeg || 0}°</text>`);
          elems.push('</g>');
        }
        for (const db of m?.marcasDobra || []) {
          const l = db.linhaInterna;
          elems.push(`<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="#1f66b0" stroke-width="0.6" stroke-dasharray="3 2" />`);
        }
        if (m?.alceamento) {
          const a = m.alceamento;
          elems.push(`<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" fill="#181a1f" />`);
        }
        for (const z of m?.zonasSeguranca || []) {
          elems.push(`<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="rgba(217,91,106,0.22)" stroke="#c13244" stroke-width="0.5" stroke-dasharray="2 1" />`);
        }
        paginasSvg.push(`<section class="folha-boneco"><h2>${esc(face.nome)} · Padrão ${esc(ed.padraoDobra.id)}</h2><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sw} ${sh}" width="420">${elems.join('')}</svg></section>`);
      }
    }

    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Boneco Numerado · OS ${esc(planoEditorial.trabalho.os)}</title><style>body{font-family:monospace;margin:20px;color:#181a1f}h1{font-size:16px}.folha-boneco{margin:16px 0;page-break-after:always;border:1px solid #ccc;padding:12px}</style></head><body><h1>Boneco Numerado · OS ${esc(planoEditorial.trabalho.os)} · ${esc(ed.padraoDobra.nome)} · ${ed.paginasOriginais} págs. (${ed.brancosAdicionados} branco(s)) · Lombada ${ed.lombada.valorMm} mm</h1>${paginasSvg.join('')}</body></html>`;
  }

  return {
    VERSAO_ESQUEMA_F2,
    PADROES_DOBRA_F2,
    validarPadraoDobra,
    criarPadraoDobra,
    espelharPadraoDobra,
    rotacionarPadraoDobra,
    calcularShingling,
    calcularBottlingCelula,
    calcularEscadaAlceamento,
    calcularMarcasDobra,
    validarCodigoBarras,
    calcularLombadaMm,
    planejarEditorialF2,
    avaliarCompatibilidadeComeAndGo,
    planejarComeAndGoMisto,
    planejarProdutoMistoF2,
    planejarCorteEmpilhamento,
    reconstruirSequenciaEmpilhamento,
    planejarRepeticaoEmbalagem,
    planejarVersoesChapas,
    gerarBonecoHtml
  };
});
