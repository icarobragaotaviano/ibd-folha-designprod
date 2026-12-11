/* Fase F4: Rotativa multibobina e fitas (R16 · T12), crescimento de banda (R17), mosaico/mídias e PostScript (R15) e mapeamento avançado de canais (R20). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contrato-v2.js'));
  } else {
    root.FolhaIndustrialF4 = factory(root.FolhaContratoV2);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (v2) {
  'use strict';

  const VERSAO_ESQUEMA_F4 = '2.4.0-f4';
  const PT_POR_MM = 72 / 25.4;

  function arred(n, casas = 4) {
    return Number(Number(n).toFixed(casas));
  }

  function clonar(v) {
    return JSON.parse(JSON.stringify(v));
  }

  /* ---------------- 1. Crescimento de Banda / Web Growth (R17) ---------------- */

  /**
   * Calcula compensação de crescimento transversal da banda (fan-out) por unidade de impressão / separação.
   * Unidade 1 (C) serve como referência 0; unidades seguintes recebem alargamento progressivo medido
   * ou fator percentual sobre a largura da banda.
   */
  function calcularCrescimentoBanda(config = {}) {
    const larguraBobinaMm = Number(config.larguraBobinaMm ?? 840);
    const unidades = Array.isArray(config.unidades) && config.unidades.length
      ? config.unidades
      : [
          { unidade: 1, separacao: 'Cyan', crescimentoTotalMm: 0 },
          { unidade: 2, separacao: 'Magenta', crescimentoTotalMm: Number(config.crescimentoPorUnidadeMm ?? 0.12) },
          { unidade: 3, separacao: 'Yellow', crescimentoTotalMm: Number(config.crescimentoPorUnidadeMm ?? 0.12) * 2 },
          { unidade: 4, separacao: 'Black', crescimentoTotalMm: Number(config.crescimentoPorUnidadeMm ?? 0.12) * 3 }
        ];
    const modoCompensacao = config.modoCompensacao === 'encolher_primeiras' ? 'encolher_primeiras' : 'pre_compensar_unidades';
    const ripSuportaEscalaPorSeparacao = Boolean(config.ripSuportaEscalaPorSeparacao);

    const maxCresc = Math.max(...unidades.map(u => Number(u.crescimentoTotalMm || 0)), 0);
    const perfilPorSeparacao = unidades.map((u, idx) => {
      const cresc = Number(u.crescimentoTotalMm ?? 0);
      // Para compensar alargamento físico (+cresc), a chapa da unidade recebe pré-encolhimento proporcional
      const deltaCompMm = modoCompensacao === 'encolher_primeiras'
        ? (maxCresc - cresc)
        : -cresc;
      const escalaX = larguraBobinaMm > 0
        ? arred((larguraBobinaMm + deltaCompMm) / larguraBobinaMm, 6)
        : 1;
      return {
        unidade: u.unidade || (idx + 1),
        separacao: String(u.separacao || `Tinta_${idx + 1}`),
        crescimentoMedidoMm: arred(cresc, 4),
        compensacaoAplicadaMm: arred(deltaCompMm, 4),
        escalaXSeparacao: escalaX,
        deslocamentoBordaMm: arred(deltaCompMm / 2, 4)
      };
    });

    const diagnosticos = [];
    if (!ripSuportaEscalaPorSeparacao && maxCresc > 1e-4) {
      diagnosticos.push({
        codigo: 'WEB_GROWTH_DEPENDE_RIP',
        gravidade: 'aviso',
        mensagem: 'Compensação de crescimento de banda por separação requer RIP homologado com suporte a escala anamórfica por chapa (perfil medido pendente na gráfica).'
      });
    }

    return {
      larguraBobinaMm,
      modoCompensacao,
      crescimentoMaximoMm: arred(maxCresc, 4),
      ripSuportaEscalaPorSeparacao,
      homologacaoPerfil: config.perfilMedidoId ? 'perfil_informado' : 'pendente_medicao_rotativa',
      perfilPorSeparacao,
      diagnosticos
    };
  }

  /* ---------------- 2. Rotativa Multibobina e Reunião de Fitas (R16 · T12) ---------------- */

  function planejarRotativaMultibobina(config = {}) {
    const agora = config.agora || new Date().toISOString();
    const os = String(config.os || '2026-002000').trim();
    const cutoffMm = Number(config.cutoffMm ?? 578);
    const pw = Number(config.pw ?? 190);
    const ph = Number(config.ph ?? 265);
    const bleed = Number(config.bleed ?? 3);
    const tiragem = Math.max(1, parseInt(config.tiragem ?? 20000, 10));
    const modoDobradeira = config.modoDobradeira === 'collect' ? 'collect' : 'straight';
    const margemLateralMm = Number(config.margemLateralMm ?? 10);
    const margemCorteCilindroMm = Number(config.margemCorteCilindroMm ?? 8);
    const folgaFitaMm = Number(config.folgaFitaMm ?? 6);
    const linhasNoCilindro = Math.max(1, parseInt(config.linhasNoCilindro ?? 2, 10)); // 2 páginas ao redor do cilindro

    const bobinasEntrada = Array.isArray(config.bobinas) && config.bobinas.length
      ? config.bobinas
      : [
          { id: 'WEB-1', nome: 'Bobina 1 (Externa)', larguraBobinaMm: 840, fitas: 2, paginasPorFita: 8, gramatura: 60, espessuraMm: 0.065, papelId: 'PAP-ROT-LWC60' },
          { id: 'WEB-2', nome: 'Bobina 2 (Interna)', larguraBobinaMm: 840, fitas: 2, paginasPorFita: 8, gramatura: 60, espessuraMm: 0.065, papelId: 'PAP-ROT-LWC60' }
        ];

    const diagnosticos = [];
    const formas = [];
    const marcasPorFace = {};
    const resumoBobinas = [];
    const reuniaoDobradeira = [];

    const totalPaginasProduto = bobinasEntrada.reduce((acc, b) => {
      const f = Math.max(1, parseInt(b.fitas ?? 2, 10));
      const pFita = Math.max(4, parseInt(b.paginasPorFita ?? (linhasNoCilindro * 4), 10));
      return acc + f * pFita;
    }, 0);

    const copiasPorRevolucao = modoDobradeira === 'collect' ? 1 : 2;
    const revolucoes = Math.ceil(tiragem / copiasPorRevolucao);
    let folioCursor = 1;
    let ordemReuniao = 1;

    for (let bIdx = 0; bIdx < bobinasEntrada.length; bIdx++) {
      const bob = bobinasEntrada[bIdx];
      const bobId = String(bob.id || `WEB-${bIdx + 1}`);
      const sw = Number(bob.larguraBobinaMm ?? 840);
      const sh = cutoffMm;
      const numFitas = Math.max(1, parseInt(bob.fitas ?? 2, 10));
      const colsPorFita = 2; // frente/verso de cada fita dobrada ao meio
      const totalCols = numFitas * colsPorFita;
      const paginasPorFita = Math.max(4, parseInt(bob.paginasPorFita ?? (colsPorFita * linhasNoCilindro * 2), 10));
      const gramatura = Number(bob.gramatura ?? 60);
      const espessuraMm = Number(bob.espessuraMm ?? 0.065);

      const larguraNecessaria = 2 * margemLateralMm + totalCols * pw + (numFitas - 1) * folgaFitaMm + 2 * bleed;
      const alturaNecessaria = 2 * margemCorteCilindroMm + linhasNoCilindro * ph + 2 * bleed;

      if (larguraNecessaria > sw + 1e-4) {
        diagnosticos.push({
          codigo: 'BOBINA_LARGURA_EXCEDIDA',
          gravidade: 'erro',
          formaId: bobId,
          mensagem: `Bobina ${bobId} (${sw} mm) insuficiente para ${numFitas} fita(s) (${larguraNecessaria.toFixed(1)} mm necessários).`
        });
      }
      if (alturaNecessaria > sh + 1e-4) {
        diagnosticos.push({
          codigo: 'CUTOFF_EXCEDIDO',
          gravidade: 'erro',
          formaId: bobId,
          mensagem: `Cutoff do cilindro (${sh} mm) insuficiente para ${linhasNoCilindro} linha(s) de ${ph} mm (${alturaNecessaria.toFixed(1)} mm necessários).`
        });
      }

      const webGrowth = calcularCrescimentoBanda({
        larguraBobinaMm: sw,
        crescimentoPorUnidadeMm: bob.crescimentoPorUnidadeMm ?? config.crescimentoPorUnidadeMm ?? 0.12,
        unidades: bob.unidadesWebGrowth || config.unidadesWebGrowth,
        ripSuportaEscalaPorSeparacao: config.ripSuportaEscalaPorSeparacao
      });
      for (const dw of webGrowth.diagnosticos) {
        diagnosticos.push({ ...dw, formaId: bobId });
      }

      const formaId = `F${String(bIdx + 1).padStart(2, '0')}`;
      const larguraFita = colsPorFita * pw;
      const blocoW = numFitas * larguraFita + (numFitas - 1) * folgaFitaMm;
      const blocoH = linhasNoCilindro * ph;
      const xInicio = (sw - blocoW) / 2;
      const yInicio = (sh - blocoH) / 2;

      const posFrente = [];
      const posVerso = [];
      const fitasInfo = [];

      for (let f = 0; f < numFitas; f++) {
        const fitaId = `${bobId}-RIB${f + 1}`;
        const fitaX = xInicio + f * (larguraFita + folgaFitaMm);
        const foliosFita = [];

        // Distribuir fólios da fita (pares frente/verso fisicamente consistentes)
        const baseFolio = folioCursor;
        const nSlots = colsPorFita * linhasNoCilindro;
        for (let r = 0; r < linhasNoCilindro; r++) {
          for (let c = 0; c < colsPorFita; c++) {
            const slotIdx = r * colsPorFita + c;
            const folioFrente = baseFolio + slotIdx * 2;
            const folioVerso = folioFrente + 1;
            foliosFita.push(folioFrente, folioVerso);

            const x = arred(fitaX + c * pw);
            const y = arred(yInicio + r * ph);
            const ang = (linhasNoCilindro > 1 && r === 0) ? 180 : 0;
            const caixaCorte = { x, y, w: pw, h: ph };
            const bEsq = c === 1 ? 0 : bleed;
            const bDir = c === 0 ? 0 : bleed;
            const mx0 = arred(Math.max(0, x - bEsq));
            const my0 = arred(Math.max(0, y - bleed));
            const mx1 = arred(Math.min(sw, x + pw + bDir));
            const my1 = arred(Math.min(sh, y + ph + bleed));
            const mascara = {
              x: mx0,
              y: my0,
              w: arred(Math.max(0.01, mx1 - mx0)),
              h: arred(Math.max(0.01, my1 - my0))
            };

            const idF = `${formaId}-frente-r${f}_${r}_${c}`;
            posFrente.push({
              id: idF,
              formaId,
              faceId: `${formaId}-frente`,
              ladoLogico: 'frente',
              bobinaId: bobId,
              fitaId,
              ordemReuniao,
              sku: fitaId,
              folio: folioFrente,
              indiceLeitura: folioFrente,
              paginaFonte: folioFrente,
              fonteId: config.fontes?.[0]?.id || null,
              caixaUtil: 'TrimBox',
              tipoConteudo: 'conteudo',
              caixaCorte,
              sangriaEfetiva: {
                top: arred(Math.max(0, y - my0)),
                right: arred(Math.max(0, mx1 - (x + pw))),
                bottom: arred(Math.max(0, my1 - (y + ph))),
                left: arred(Math.max(0, x - mx0))
              },
              mascara,
              angulo: ang,
              matrizAfim: v2.matrizAfimPosicao(caixaCorte, ang),
              compensacao: {
                crescimentoBandaMaxMm: webGrowth.crescimentoMaximoMm,
                escalaXUltimaUnidade: webGrowth.perfilPorSeparacao[webGrowth.perfilPorSeparacao.length - 1]?.escalaXSeparacao ?? 1
              }
            });

            // Verso espelhado lateralmente na bobina (cilindro frente/verso simultâneo)
            const refl = v2.refletirPosicaoVerso(posFrente[posFrente.length - 1], sw, sh, 'lateral', 0);
            posVerso.push({
              ...clonar(posFrente[posFrente.length - 1]),
              id: `${formaId}-verso-r${f}_${r}_${c}`,
              faceId: `${formaId}-verso`,
              ladoLogico: 'verso',
              folio: folioVerso,
              indiceLeitura: folioVerso,
              paginaFonte: folioVerso,
              caixaCorte: refl.caixaCorte,
              sangriaEfetiva: refl.sangriaEfetiva,
              mascara: refl.mascara,
              angulo: refl.angulo,
              matrizAfim: refl.matrizAfim
            });
          }
        }
        folioCursor += nSlots * 2;
        fitasInfo.push({
          fitaId,
          posicaoXMm: arred(fitaX, 2),
          larguraFitaMm: arred(larguraFita, 2),
          slitterXMm: f > 0 ? arred(fitaX - folgaFitaMm / 2, 2) : null,
          folios: foliosFita.sort((a, b) => a - b)
        });
        reuniaoDobradeira.push({
          ordemReuniao: ordemReuniao++,
          bobinaId: bobId,
          fitaId,
          formaId,
          barraInversao: bIdx > 0 || f > 0,
          folioInicio: Math.min(...foliosFita),
          folioFim: Math.max(...foliosFita)
        });
      }

      const faceFrente = { id: `${formaId}-frente`, formaId, lado: 'frente', nome: `${formaId} · ${bobId} · Frente`, posicoes: posFrente };
      const faceVerso = { id: `${formaId}-verso`, formaId, lado: 'verso', nome: `${formaId} · ${bobId} · Verso`, posicoes: posVerso };

      const forma = {
        id: formaId,
        suporte: 'bobina',
        bobinaId: bobId,
        papelId: bob.papelId || 'PAP-ROT-01',
        estiloTrabalho: 'perfector',
        eixoVirada: 'lateral',
        conjuntosChapas: 2,
        passagens: 1,
        dimensoes: { sw, sh },
        unidade: 'mm',
        origem: 'superior_esquerdo',
        faces: [faceFrente, faceVerso]
      };
      formas.push(forma);

      const maq = { pinca: 0, pincaLado: 'bottom', estiloTrabalho: 'perfector', eixoVirada: 'lateral' };
      for (const fc of forma.faces) {
        marcasPorFace[fc.id] = v2.calcularMarcasFace(forma, fc, maq, { registro: true, barra: Boolean(config.barra) }, { os, revisao: 1, data: agora });
      }

      const metrosLineares = arred((revolucoes * cutoffMm) / 1000, 2);
      const areaM2 = (sw / 1000) * metrosLineares;
      const pesoKg = arred((areaM2 * gramatura) / 1000, 2);

      resumoBobinas.push({
        bobinaId: bobId,
        formaId,
        nome: bob.nome || bobId,
        larguraBobinaMm: sw,
        cutoffMm,
        gramatura,
        espessuraMm,
        fitas: fitasInfo,
        metrosLineares,
        pesoKg,
        webGrowth
      });
    }

    const temErro = diagnosticos.some(d => d.gravidade === 'erro');
    const plano = {
      versaoContrato: 2,
      versaoEsquema: VERSAO_ESQUEMA_F4,
      revisaoMotor: v2.revisaoMotor,
      revisaoBaseCongelada: v2.REVISAO_BASE_CONGELADA,
      operacao: 'planejar-rotativa-f4',
      unidade: 'mm',
      origem: 'superior_esquerdo',
      modoPrancheta: 'folha_maquina',
      trabalho: {
        os,
        cliente: String(config.cliente || ''),
        tiragem,
        estado: temErro ? 'rascunho' : 'planejado',
        revisao: 1,
        revisaoBase: 0,
        criadoEm: agora,
        atualizadoEm: agora,
        hashPlano: '',
        aprovacao: null
      },
      fontes: Array.isArray(config.fontes) ? clonar(config.fontes) : [],
      paginas: [],
      produtos: [{
        id: config.produtoId || 'PRD-ROTATIVA',
        nome: config.nomeProduto || 'Publicação Rotativa',
        tiragem,
        partes: resumoBobinas.map(rb => ({
          id: rb.bobinaId,
          nome: rb.nome,
          formaId: rb.formaId,
          fitas: rb.fitas.length
        }))
      }],
      papel: {
        id: resumoBobinas[0]?.bobinaId || 'PAP-ROT',
        versaoPerfil: '1.0.0',
        nome: `Bobina ${resumoBobinas[0]?.larguraBobinaMm || 840} mm · Cutoff ${cutoffMm} mm`,
        largura: resumoBobinas[0]?.larguraBobinaMm || 840,
        altura: cutoffMm,
        gramatura: resumoBobinas[0]?.gramatura || 60,
        espessuraMm: resumoBobinas[0]?.espessuraMm || 0.065,
        fibra: 'y'
      },
      maquina: {
        id: config.maquinaId || 'MAQ-ROT-F4',
        versaoPerfil: '1.0.0',
        nome: config.maquinaNome || 'Rotativa Multibobina',
        processo: 'rotativa_offset',
        estiloTrabalho: 'perfector',
        eixoVirada: 'lateral',
        pinca: 0,
        contrapinca: 0,
        pincaLado: 'bottom'
      },
      rotativa: {
        cutoffMm,
        modoDobradeira,
        copiasPorRevolucao,
        revolucoes,
        totalPaginasProduto,
        totalBobinas: resumoBobinas.length,
        totalFitas: reuniaoDobradeira.length,
        totalMetrosLineares: arred(resumoBobinas.reduce((a, b) => a + b.metrosLineares, 0), 2),
        totalPesoKg: arred(resumoBobinas.reduce((a, b) => a + b.pesoKg, 0), 2),
        bobinas: resumoBobinas,
        reuniaoDobradeira
      },
      formas,
      marcasPorFace,
      planoCortes: [],
      recursos: {
        dobra: { id: `ROT-${modoDobradeira.toUpperCase()}`, versao: '1.0.0' },
        marcas: { id: 'MRC-ROTATIVA-F4', versao: '1.0.0' },
        template: { id: null, versao: null }
      },
      emissoes: [],
      diagnosticos,
      materializavel: !temErro && formas.length > 0
    };

    plano.planoCortes = v2.gerarPlanoCortes(plano, marcasPorFace);
    plano.trabalho.hashPlano = v2.calcularHashPlano(plano);
    return plano;
  }

  /* ---------------- 3. Mosaico / Tiling de Mídia e Saída PostScript (R15) ---------------- */

  function planejarMosaicoMidia(config = {}) {
    const larguraTotalMm = Number(config.larguraTotalMm ?? 1800);
    const alturaTotalMm = Number(config.alturaTotalMm ?? 1200);
    const larguraMidiaMm = Number(config.larguraMidiaMm ?? 610);
    const alturaMidiaMm = Number(config.alturaMidiaMm ?? 900);
    const margemMidiaMm = Number(config.margemMidiaMm ?? 10);
    const sobreposicaoMm = Math.max(0, Number(config.sobreposicaoMm ?? 15));

    const utilW = larguraMidiaMm - 2 * margemMidiaMm;
    const utilH = alturaMidiaMm - 2 * margemMidiaMm;
    if (!(utilW > sobreposicaoMm && utilH > sobreposicaoMm)) {
      throw new Error('Área útil da mídia deve ser maior do que a sobreposição de emenda.');
    }

    const passoW = utilW - sobreposicaoMm;
    const passoH = utilH - sobreposicaoMm;
    const cols = larguraTotalMm <= utilW ? 1 : Math.ceil((larguraTotalMm - utilW) / passoW) + 1;
    const rows = alturaTotalMm <= utilH ? 1 : Math.ceil((alturaTotalMm - utilH) / passoH) + 1;

    const paineis = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const xOrig = Math.min(c * passoW, Math.max(0, larguraTotalMm - utilW));
        const yOrig = Math.min(r * passoH, Math.max(0, alturaTotalMm - utilH));
        const wRec = Math.min(utilW, larguraTotalMm - xOrig);
        const hRec = Math.min(utilH, alturaTotalMm - yOrig);
        const sobrepEsq = c > 0 ? sobreposicaoMm : 0;
        const sobrepTopo = r > 0 ? sobreposicaoMm : 0;
        const sobrepDir = c < cols - 1 ? sobreposicaoMm : 0;
        const sobrepBase = r < rows - 1 ? sobreposicaoMm : 0;

        paineis.push({
          id: `TILE-R${r + 1}C${c + 1}`,
          linha: r + 1,
          coluna: c + 1,
          janelaOrigemMm: { x: arred(xOrig, 2), y: arred(yOrig, 2), w: arred(wRec, 2), h: arred(hRec, 2) },
          posicaoMidiaMm: { x: margemMidiaMm, y: margemMidiaMm, w: arred(wRec, 2), h: arred(hRec, 2) },
          sobreposicaoMm: { esquerda: sobrepEsq, topo: sobrepTopo, direita: sobrepDir, base: sobrepBase },
          marcasEmenda: Boolean(sobrepEsq || sobrepTopo || sobrepDir || sobrepBase)
        });
      }
    }

    return {
      operacao: 'planejar-mosaico-midia-f4',
      arteOriginalMm: { w: larguraTotalMm, h: alturaTotalMm },
      midiaMm: { w: larguraMidiaMm, h: alturaMidiaMm, margemMm: margemMidiaMm },
      sobreposicaoMm,
      grade: { colunas: cols, linhas: rows, totalPaineis: paineis.length },
      areaTotalMidiaM2: arred((paineis.length * larguraMidiaMm * alturaMidiaMm) / 1e6, 3),
      paineis
    };
  }

  function exportarPostScriptResumo(planoV2, opcoes = {}) {
    if (!planoV2 || planoV2.versaoContrato !== 2) {
      throw new TypeError('Plano Folha v2 inválido para exportação PostScript.');
    }
    const formas = opcoes.formaId
      ? (planoV2.formas || []).filter(f => f.id === opcoes.formaId)
      : (planoV2.formas || []);
    if (!formas.length) throw new Error('Nenhuma forma disponível para gerar PostScript.');

    const swMaxPt = Math.ceil(Math.max(...formas.map(f => f.dimensoes.sw)) * PT_POR_MM);
    const shMaxPt = Math.ceil(Math.max(...formas.map(f => f.dimensoes.sh)) * PT_POR_MM);
    const totalPaginas = formas.reduce((acc, f) => acc + (f.faces?.length || 0), 0);

    const linhas = [
      '%!PS-Adobe-3.0',
      `%%Creator: DesignProd Folha ${planoV2.versaoEsquema || VERSAO_ESQUEMA_F4}`,
      `%%Title: (OS ${planoV2.trabalho.os})`,
      `%%BoundingBox: 0 0 ${swMaxPt} ${shMaxPt}`,
      `%%Pages: ${totalPaginas}`,
      '%%LanguageLevel: 3',
      '%%DocumentProcessColors: Cyan Magenta Yellow Black',
      '%%EndComments',
      '%%BeginProlog',
      '/rectStroke { newpath 4 2 roll moveto 1 index 0 rlineto 0 exch rlineto neg 0 rlineto closepath stroke } def',
      '%%EndProlog'
    ];

    let pageSeq = 0;
    for (const fm of formas) {
      const swPt = arred(fm.dimensoes.sw * PT_POR_MM, 3);
      const shPt = arred(fm.dimensoes.sh * PT_POR_MM, 3);
      for (const fc of fm.faces || []) {
        pageSeq += 1;
        linhas.push(`%%Page: (${fc.id}) ${pageSeq}`);
        linhas.push(`%%PageBoundingBox: 0 0 ${Math.ceil(swPt)} ${Math.ceil(shPt)}`);
        linhas.push(`<< /PageSize [${swPt} ${shPt}] >> setpagedevice`);
        linhas.push('gsave');
        linhas.push('0.35 setlinewidth');
        linhas.push('0 0 0 1 setcmykcolor');
        for (const p of fc.posicoes || []) {
          const c = p.caixaCorte;
          const xPt = arred(c.x * PT_POR_MM, 3);
          const yPt = arred((fm.dimensoes.sh - c.y - c.h) * PT_POR_MM, 3);
          const wPt = arred(c.w * PT_POR_MM, 3);
          const hPt = arred(c.h * PT_POR_MM, 3);
          linhas.push(`% Posicao ${p.id} (folio=${p.folio ?? p.paginaFonte ?? 1}, ang=${p.angulo})`);
          linhas.push(`${xPt} ${yPt} ${wPt} ${hPt} rectStroke`);
        }
        const mFace = planoV2.marcasPorFace?.[fc.id];
        if (mFace?.linhas?.length) {
          linhas.push('% Marcas de corte (Registro 100% CMYK)');
          linhas.push('1 1 1 1 setcmykcolor');
          for (const l of mFace.linhas) {
            linhas.push(
              `newpath ${arred(l[0] * PT_POR_MM, 3)} ${arred((fm.dimensoes.sh - l[1]) * PT_POR_MM, 3)} moveto ` +
              `${arred(l[2] * PT_POR_MM, 3)} ${arred((fm.dimensoes.sh - l[3]) * PT_POR_MM, 3)} lineto stroke`
            );
          }
        }
        linhas.push('grestore');
        linhas.push('showpage');
      }
    }

    linhas.push('%%Trailer');
    linhas.push('%%EOF');
    return {
      postscript: linhas.join('\n') + '\n',
      metadados: {
        os: planoV2.trabalho.os,
        totalPaginas,
        boundingBoxPt: [0, 0, swMaxPt, shMaxPt],
        homologacaoDriver: 'pendente_rip_ps'
      }
    };
  }

  /* ---------------- 4. Mapeamento Avançado de Canais e Separações (R20 Completo) ---------------- */

  function mapearCanaisProducao(config = {}) {
    const canaisFonte = Array.isArray(config.canaisFonte) ? config.canaisFonte : ['Cyan', 'Magenta', 'Yellow', 'Black'];
    const regras = config.regras || {}; // { [canal]: { acao: 'manter_spot'|'converter_cmyk'|'troca_versao'|'nao_imprimir', destino?: string, versaoId?: string } }
    const processoPadrao = new Set(['Cyan', 'Magenta', 'Yellow', 'Black']);
    const canaisTecnicosPadrao = new Set(['CutContour', 'FACA', 'Crease', 'Vinco', 'DieLine']);

    const resolvidos = [];
    const chapasImprimir = new Set();
    const chapasPorVersao = {};
    const naoImprimiveis = [];
    const diagnosticos = [];

    for (const canal of canaisFonte) {
      if (processoPadrao.has(canal)) {
        resolvidos.push({ origem: canal, acao: 'processo_cmyk', destino: canal, imprimeChapa: true });
        chapasImprimir.add(canal);
        continue;
      }

      const regra = regras[canal];
      if (!regra) {
        if (canaisTecnicosPadrao.has(canal)) {
          resolvidos.push({ origem: canal, acao: 'nao_imprimir', destino: null, imprimeChapa: false, motivo: 'Separação técnica de faca/vinco' });
          naoImprimiveis.push(canal);
        } else {
          resolvidos.push({ origem: canal, acao: 'pendente_mapeamento', destino: canal, imprimeChapa: true });
          chapasImprimir.add(canal);
          diagnosticos.push({
            codigo: 'SPOT_NAO_MAPEADA',
            gravidade: 'aviso',
            canal,
            mensagem: `Tinta especial "${canal}" sem regra explícita; mantida como chapa dedicada até confirmação.`
          });
        }
        continue;
      }

      if (regra.acao === 'nao_imprimir') {
        resolvidos.push({ origem: canal, acao: 'nao_imprimir', destino: null, imprimeChapa: false });
        naoImprimiveis.push(canal);
      } else if (regra.acao === 'converter_cmyk') {
        resolvidos.push({ origem: canal, acao: 'converter_cmyk', destino: 'CMYK', imprimeChapa: false });
        ['Cyan', 'Magenta', 'Yellow', 'Black'].forEach(c => chapasImprimir.add(c));
        diagnosticos.push({
          codigo: 'SPOT_CONVERTIDA_CMYK',
          gravidade: 'info',
          canal,
          mensagem: `Tinta especial "${canal}" convertida para quadricromia CMYK (conferir desvio de cor na prova).`
        });
      } else if (regra.acao === 'troca_versao') {
        const dest = regra.destino || 'Black';
        const ver = regra.versaoId || 'VER-01';
        resolvidos.push({ origem: canal, acao: 'troca_versao', destino: dest, versaoId: ver, imprimeChapa: true });
        if (!chapasPorVersao[ver]) chapasPorVersao[ver] = [];
        chapasPorVersao[ver].push(dest);
      } else {
        const dest = regra.destino || canal;
        resolvidos.push({ origem: canal, acao: 'manter_spot', destino: dest, imprimeChapa: true });
        chapasImprimir.add(dest);
      }
    }

    return {
      totalCanaisFonte: canaisFonte.length,
      chapasBase: Array.from(chapasImprimir),
      chapasPorVersao,
      naoImprimiveis,
      resolvidos,
      diagnosticos
    };
  }

  return {
    VERSAO_ESQUEMA_F4,
    calcularCrescimentoBanda,
    planejarRotativaMultibobina,
    planejarMosaicoMidia,
    exportarPostScriptResumo,
    mapearCanaisProducao
  };
});
