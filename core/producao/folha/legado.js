/* Fase F4: Importadores e migradores de recursos legados Kodak Preps (R18 — TPL, JOB, SMK e PJTF). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contrato-v2.js'));
  } else {
    root.FolhaLegadoF4 = factory(root.FolhaContratoV2);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (v2) {
  'use strict';

  const MM_POR_PT = 25.4 / 72;

  function arred(n, casas = 3) {
    return Number(Number(n).toFixed(casas));
  }

  function mapearEstiloLegado(valor) {
    const s = String(valor || '').toLowerCase().replace(/[^a-z]/g, '');
    if (s.includes('workandback') || s.includes('sheetwise')) return 'sheetwise';
    if (s.includes('workandturn') || s.includes('turn')) return 'turn';
    if (s.includes('workandtumble') || s.includes('tumble')) return 'tumble';
    if (s.includes('perfect')) return 'perfector';
    return 'single';
  }

  /* ---------------- 1. Importador de Template/Job Kodak Preps (.tpl / .job) ---------------- */

  /**
   * Importa arquivos texto estruturados Kodak Preps (.tpl / .job) contendo diretivas %SSi*
   * e gera um Plano Folha v2 com relatório explícito de campos convertidos e limitações legadas.
   */
  function importarTemplatePrepsTpl(textoTpl, opcoes = {}) {
    if (typeof textoTpl !== 'string' || !textoTpl.trim()) {
      throw new TypeError('Conteúdo TPL/JOB Preps vazio ou inválido.');
    }
    const agora = opcoes.agora || new Date().toISOString();
    const linhas = textoTpl.replace(/\r\n/g, '\n').split('\n');

    let nomeTemplate = 'Preps-Legado';
    let jobName = opcoes.osPadrao || '2026-003001';
    let sw = 328, sh = 478;
    let estiloTrabalho = 'sheetwise';
    let pinca = 12;
    const fontes = [];
    const posFrente = [];
    const posVerso = [];
    const camposConvertidos = [];
    const camposNaoSuportados = [];

    for (const raw of linhas) {
      const linha = raw.trim();
      if (!linha || linha.startsWith('%%') || linha.startsWith('#')) continue;

      if (/^%SSiTemplateName[:\s]/i.test(linha)) {
        nomeTemplate = linha.replace(/^%SSiTemplateName[:\s]+/i, '').replace(/^"|"$/g, '').trim();
        camposConvertidos.push('SSiTemplateName');
      } else if (/^%SSiJobName[:\s]/i.test(linha)) {
        jobName = linha.replace(/^%SSiJobName[:\s]+/i, '').replace(/^"|"$/g, '').trim();
        camposConvertidos.push('SSiJobName');
      } else if (/^%SSiSheetSize[:\s]/i.test(linha)) {
        // Preps armazena em pontos PostScript (wPt hPt) ou com sufixo mm
        const ehMm = /\bmm\b/i.test(linha);
        const nums = linha.replace(/^%SSiSheetSize[:\s]+/i, '').match(/[-\d.]+/g);
        if (nums && nums.length >= 2) {
          const fator = ehMm ? 1 : MM_POR_PT;
          sw = arred(Number(nums[0]) * fator, 2);
          sh = arred(Number(nums[1]) * fator, 2);
          camposConvertidos.push('SSiSheetSize');
        }
      } else if (/^%SSiWorkStyle[:\s]/i.test(linha)) {
        estiloTrabalho = mapearEstiloLegado(linha.replace(/^%SSiWorkStyle[:\s]+/i, ''));
        camposConvertidos.push('SSiWorkStyle');
      } else if (/^%SSiGripper[:\s]/i.test(linha)) {
        const ehMm = /\bmm\b/i.test(linha);
        const m = linha.match(/([\d.]+)/);
        if (m) {
          pinca = arred(Number(m[1]) * (ehMm ? 1 : MM_POR_PT), 2);
          camposConvertidos.push('SSiGripper');
        }
      } else if (/^%SSiRunListFile[:\s]/i.test(linha)) {
        const uri = linha.replace(/^%SSiRunListFile[:\s]+/i, '').replace(/^"|"$/g, '').trim();
        fontes.push({ id: `FNT-PREPS-${fontes.length + 1}`, uriRelativa: uri, tipo: 'pdf', totalPaginas: 99, estadoVinculo: 'ok' });
        camposConvertidos.push('SSiRunListFile');
      } else if (/^%SSiPage[:\s]/i.test(linha)) {
        // Formato: %SSiPage <lado F|B> <folio> <xPt> <yPt> <wPt> <hPt> <angulo> [bleedPt]
        const ehMm = /\bmm\b/i.test(linha);
        const fator = ehMm ? 1 : MM_POR_PT;
        const partes = linha.replace(/^%SSiPage[:\s]+/i, '').replace(/\bmm\b/gi, '').trim().split(/\s+/);
        if (partes.length >= 7) {
          const lado = /^b/i.test(partes[0]) ? 'verso' : 'frente';
          const folio = Math.max(1, parseInt(partes[1], 10) || 1);
          const x = arred(Number(partes[2]) * fator, 3);
          const yBase = arred(Number(partes[3]) * fator, 3);
          const w = arred(Number(partes[4]) * fator, 3);
          const h = arred(Number(partes[5]) * fator, 3);
          const ang = ((Number(partes[6]) || 0) % 360 + 360) % 360;
          const bleed = partes[7] !== undefined ? arred(Number(partes[7]) * fator, 3) : 3;
          // Origem Preps é inferior esquerda -> converte para superior esquerda do Contrato v2
          const yTopo = arred(sh - yBase - h, 3);
          const caixaCorte = { x, y: yTopo, w, h };
          const mx0 = arred(Math.max(0, x - bleed), 3);
          const my0 = arred(Math.max(0, yTopo - bleed), 3);
          const mx1 = arred(Math.min(sw, x + w + bleed), 3);
          const my1 = arred(Math.min(sh, yTopo + h + bleed), 3);
          const mascara = { x: mx0, y: my0, w: arred(Math.max(0.01, mx1 - mx0), 3), h: arred(Math.max(0.01, my1 - my0), 3) };
          const faceId = `F01-${lado}`;
          const alvo = lado === 'verso' ? posVerso : posFrente;
          alvo.push({
            id: `${faceId}-leg${alvo.length}`,
            formaId: 'F01',
            faceId,
            ladoLogico: lado,
            folio,
            indiceLeitura: folio,
            paginaFonte: folio,
            fonteId: fontes[0]?.id || null,
            caixaUtil: 'TrimBox',
            tipoConteudo: 'conteudo',
            caixaCorte,
            sangriaEfetiva: {
              top: arred(Math.max(0, yTopo - my0), 3),
              right: arred(Math.max(0, mx1 - (x + w)), 3),
              bottom: arred(Math.max(0, my1 - (yTopo + h)), 3),
              left: arred(Math.max(0, x - mx0), 3)
            },
            mascara,
            angulo: ang === 0 ? 0 : ang,
            matrizAfim: v2.matrizAfimPosicao(caixaCorte, ang),
            ajusteManual: null
          });
          camposConvertidos.push(`SSiPage(${lado}:${folio})`);
        }
      } else if (linha.startsWith('%SSi')) {
        const chave = linha.split(/[:\s]/)[0];
        if (!camposNaoSuportados.includes(chave)) camposNaoSuportados.push(chave);
      }
    }

    if (!posFrente.length && !posVerso.length) {
      throw new Error('Arquivo TPL/JOB Preps não contém posições %SSiPage reconhecíveis.');
    }

    const eixoVirada = estiloTrabalho === 'tumble' ? 'topo_pe' : (estiloTrabalho === 'single' ? 'nenhum' : 'lateral');
    const faces = [];
    if (posFrente.length) faces.push({ id: 'F01-frente', formaId: 'F01', lado: 'frente', nome: `F01 · ${nomeTemplate} · Frente`, posicoes: posFrente });
    if (posVerso.length) faces.push({ id: 'F01-verso', formaId: 'F01', lado: 'verso', nome: `F01 · ${nomeTemplate} · Verso`, posicoes: posVerso });

    const forma = {
      id: 'F01',
      suporte: 'folha',
      estiloTrabalho,
      eixoVirada,
      conjuntosChapas: faces.length,
      passagens: faces.length,
      dimensoes: { sw, sh },
      unidade: 'mm',
      origem: 'superior_esquerdo',
      faces
    };
    const maq = { id: 'MAQ-PREPS-LEG', versaoPerfil: '1.0.0', nome: 'Migrado de Preps TPL/JOB', processo: 'offset', estiloTrabalho, eixoVirada, pinca, contrapinca: 5, pincaLado: 'bottom' };
    const marcasPorFace = {};
    for (const fc of faces) {
      marcasPorFace[fc.id] = v2.calcularMarcasFace(forma, fc, maq, { registro: true, barra: false }, { os: jobName, revisao: 1, data: agora });
    }

    const diagnosticos = [{
      codigo: 'MIGRACAO_LEGADO_PREPS',
      gravidade: 'aviso',
      mensagem: `Template/Job Preps "${nomeTemplate}" migrado (${posFrente.length + posVerso.length} posição(ões)). Revisar prova visual — homologação com amostras Preps pendente.`
    }];
    if (camposNaoSuportados.length) {
      diagnosticos.push({
        codigo: 'CAMPOS_LEGADOS_NAO_CONVERTIDOS',
        gravidade: 'aviso',
        mensagem: `Diretivas legadas ignoradas na migração automática: ${camposNaoSuportados.join(', ')}.`
      });
    }

    const plano = {
      versaoContrato: 2,
      versaoEsquema: '2.4.0-f4',
      revisaoMotor: v2.revisaoMotor,
      revisaoBaseCongelada: v2.REVISAO_BASE_CONGELADA,
      operacao: 'importar-legado-preps-f4',
      unidade: 'mm',
      origem: 'superior_esquerdo',
      modoPrancheta: 'folha_maquina',
      trabalho: {
        os: jobName,
        cliente: nomeTemplate,
        tiragem: 500,
        estado: 'revisao_aberta',
        revisao: 1,
        revisaoBase: 0,
        criadoEm: agora,
        atualizadoEm: agora,
        hashPlano: '',
        aprovacao: null
      },
      fontes,
      paginas: [],
      produtos: [],
      papel: { id: 'PAP-LEGADO', versaoPerfil: '1.0.0', nome: `${sw} × ${sh} mm (Legado)`, largura: sw, altura: sh, fibra: 'none' },
      maquina: maq,
      origemLegado: {
        formato: 'preps_tpl_job',
        nomeTemplate,
        camposConvertidos,
        camposNaoSuportados,
        homologacaoLegado: 'pendente_amostra_preps'
      },
      formas: [forma],
      marcasPorFace,
      planoCortes: [],
      recursos: {
        dobra: { id: null, versao: null },
        marcas: { id: 'MRC-LEGADO-F4', versao: '1.0.0' },
        template: { id: nomeTemplate, versao: '1.0.0' }
      },
      emissoes: [],
      diagnosticos,
      materializavel: faces.length > 0
    };
    plano.planoCortes = v2.gerarPlanoCortes(plano, marcasPorFace);
    plano.trabalho.hashPlano = v2.calcularHashPlano(plano);
    return { plano, auditoria: plano.origemLegado };
  }

  /* ---------------- 2. Importador de SmartMarks (.smk) ---------------- */

  function importarSmartMarksSmk(textoSmk, opcoes = {}) {
    if (typeof textoSmk !== 'string' || !textoSmk.trim()) {
      throw new TypeError('Arquivo SmartMarks (.smk) vazio ou inválido.');
    }
    const linhas = textoSmk.replace(/\r\n/g, '\n').split('\n');
    const conjunto = {
      id: String(opcoes.id || 'MRC-SMK-IMPORTADO'),
      versao: '1.0.0',
      unidade: 'mm',
      nome: 'Conjunto SmartMarks migrado',
      corte: false,
      offset: 3.5,
      comprimento: 5,
      stroke: 0.35,
      registro: false,
      barra: false,
      alceamento: false,
      dobra: false,
      personalizadas: [],
      origemLegado: { formato: 'preps_smk', regrasConvertidas: 0, regrasIgnoradas: [] }
    };

    for (const raw of linhas) {
      const l = raw.trim();
      if (!l || l.startsWith('#') || l.startsWith('%%')) continue;
      if (/^Name\s*=/i.test(l)) {
        conjunto.nome = l.split('=').slice(1).join('=').trim().replace(/^"|"$/g, '');
      } else if (/^Mark\s*=/i.test(l)) {
        // Ex.: Mark = CropMark; offset=3.5; length=5; stroke=0.35
        const corpo = l.split('=').slice(1).join('=').trim();
        const tokens = corpo.split(';').map(t => t.trim()).filter(Boolean);
        const tipo = (tokens[0] || '').toLowerCase();
        const kv = {};
        tokens.slice(1).forEach(tk => {
          const [k, v] = tk.split(':').length > 1 ? tk.split(':') : tk.split('=');
          if (k && v !== undefined) kv[k.trim().toLowerCase()] = v.trim();
        });

        if (tipo.includes('crop')) {
          conjunto.corte = true;
          if (kv.offset) conjunto.offset = Number(kv.offset);
          if (kv.length) conjunto.comprimento = Number(kv.length);
          if (kv.stroke) conjunto.stroke = Number(kv.stroke);
          conjunto.origemLegado.regrasConvertidas += 1;
        } else if (tipo.includes('reg')) {
          conjunto.registro = true;
          conjunto.origemLegado.regrasConvertidas += 1;
        } else if (tipo.includes('colorbar') || tipo.includes('barra')) {
          conjunto.barra = true;
          conjunto.origemLegado.regrasConvertidas += 1;
        } else if (tipo.includes('collation') || tipo.includes('alceamento')) {
          conjunto.alceamento = true;
          conjunto.origemLegado.regrasConvertidas += 1;
        } else if (tipo.includes('fold') || tipo.includes('dobra')) {
          conjunto.dobra = true;
          conjunto.origemLegado.regrasConvertidas += 1;
        } else if (tipo.includes('text') || tipo.includes('slug') || tipo.includes('custom')) {
          conjunto.personalizadas.push({ tipo: tokens[0], ancora: kv.anchor || 'sheet_bottom', texto: kv.text || '' });
          conjunto.origemLegado.regrasConvertidas += 1;
        } else {
          conjunto.origemLegado.regrasIgnoradas.push(tokens[0]);
        }
      }
    }

    if (conjunto.origemLegado.regrasConvertidas === 0) {
      throw new Error('Nenhuma regra SmartMark reconhecida no arquivo .smk.');
    }
    return conjunto;
  }

  /* ---------------- 3. Importador PJTF (Portable Job Ticket Format) ---------------- */

  function importarPjtf(textoPjtf, opcoes = {}) {
    if (typeof textoPjtf !== 'string' || !/\/PJTF|\/JobTicket|\/Sheet/i.test(textoPjtf)) {
      throw new Error('Arquivo PJTF inválido: estrutura /PJTF ou /JobTicket ausente.');
    }
    const agora = opcoes.agora || new Date().toISOString();
    const jobName = (textoPjtf.match(/\/JobName\s*\(([^)]*)\)/) || [])[1] || opcoes.osPadrao || '2026-003050';
    const mediaM = textoPjtf.match(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
    const sw = mediaM ? arred((Number(mediaM[3]) - Number(mediaM[1])) * MM_POR_PT, 2) : 328;
    const sh = mediaM ? arred((Number(mediaM[4]) - Number(mediaM[2])) * MM_POR_PT, 2) : 478;
    const estiloM = textoPjtf.match(/\/WorkStyle\s*\/([A-Za-z]+)/);
    const estiloTrabalho = estiloM ? mapearEstiloLegado(estiloM[1]) : 'sheetwise';

    const posFrente = [];
    const posVerso = [];
    // Blocos /Placement << /Side /Front /Page 1 /Rect [x1 y1 x2 y2] /Rotate 0 >>
    const plRe = /\/Placement\s*<<([\s\S]*?)>>/g;
    let pm;
    while ((pm = plRe.exec(textoPjtf)) !== null) {
      const corpo = pm[1];
      const ladoM = corpo.match(/\/Side\s*\/(Front|Back)/i);
      const lado = ladoM && /^back$/i.test(ladoM[1]) ? 'verso' : 'frente';
      const pgM = corpo.match(/\/Page\s+(\d+)/);
      const rectM = corpo.match(/\/Rect\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
      const rotM = corpo.match(/\/Rotate\s+([-\d.]+)/);
      if (!rectM) continue;
      const x1 = Number(rectM[1]) * MM_POR_PT;
      const y1 = Number(rectM[2]) * MM_POR_PT;
      const x2 = Number(rectM[3]) * MM_POR_PT;
      const y2 = Number(rectM[4]) * MM_POR_PT;
      const w = arred(x2 - x1, 3);
      const h = arred(y2 - y1, 3);
      const x = arred(x1, 3);
      const y = arred(sh - y2, 3);
      const ang = ((Number(rotM ? rotM[1] : 0)) % 360 + 360) % 360;
      const folio = pgM ? parseInt(pgM[1], 10) : 1;
      const caixaCorte = { x, y, w, h };
      const alvo = lado === 'verso' ? posVerso : posFrente;
      const faceId = `F01-${lado}`;
      alvo.push({
        id: `${faceId}-pjtf${alvo.length}`,
        formaId: 'F01',
        faceId,
        ladoLogico: lado,
        folio,
        indiceLeitura: folio,
        paginaFonte: folio,
        fonteId: null,
        caixaUtil: 'TrimBox',
        tipoConteudo: 'conteudo',
        caixaCorte,
        sangriaEfetiva: { top: 0, right: 0, bottom: 0, left: 0 },
        mascara: { ...caixaCorte },
        angulo: ang === 0 ? 0 : ang,
        matrizAfim: v2.matrizAfimPosicao(caixaCorte, ang),
        ajusteManual: null
      });
    }

    if (!posFrente.length && !posVerso.length) {
      throw new Error('PJTF não contém blocos /Placement com /Rect válido.');
    }

    const eixoVirada = estiloTrabalho === 'tumble' ? 'topo_pe' : (estiloTrabalho === 'single' ? 'nenhum' : 'lateral');
    const faces = [];
    if (posFrente.length) faces.push({ id: 'F01-frente', formaId: 'F01', lado: 'frente', nome: 'F01 · PJTF · Frente', posicoes: posFrente });
    if (posVerso.length) faces.push({ id: 'F01-verso', formaId: 'F01', lado: 'verso', nome: 'F01 · PJTF · Verso', posicoes: posVerso });

    const forma = {
      id: 'F01',
      suporte: 'folha',
      estiloTrabalho,
      eixoVirada,
      conjuntosChapas: faces.length,
      passagens: faces.length,
      dimensoes: { sw, sh },
      unidade: 'mm',
      origem: 'superior_esquerdo',
      faces
    };
    const maq = { id: 'MAQ-PJTF', versaoPerfil: '1.0.0', nome: 'Importado de PJTF', processo: 'offset', estiloTrabalho, eixoVirada, pinca: 12, contrapinca: 5, pincaLado: 'bottom' };
    const marcasPorFace = {};
    for (const fc of faces) {
      marcasPorFace[fc.id] = v2.calcularMarcasFace(forma, fc, maq, { registro: true, barra: false }, { os: jobName, revisao: 1, data: agora });
    }

    const plano = {
      versaoContrato: 2,
      versaoEsquema: '2.4.0-f4',
      revisaoMotor: v2.revisaoMotor,
      revisaoBaseCongelada: v2.REVISAO_BASE_CONGELADA,
      operacao: 'importar-pjtf-f4',
      unidade: 'mm',
      origem: 'superior_esquerdo',
      modoPrancheta: 'folha_maquina',
      trabalho: {
        os: jobName,
        cliente: 'Importado PJTF',
        tiragem: 500,
        estado: 'revisao_aberta',
        revisao: 1,
        revisaoBase: 0,
        criadoEm: agora,
        atualizadoEm: agora,
        hashPlano: '',
        aprovacao: null
      },
      fontes: [],
      paginas: [],
      produtos: [],
      papel: { id: 'PAP-PJTF', versaoPerfil: '1.0.0', nome: `${sw} × ${sh} mm (PJTF)`, largura: sw, altura: sh, fibra: 'none' },
      maquina: maq,
      origemLegado: {
        formato: 'pjtf',
        totalPosicoes: posFrente.length + posVerso.length,
        homologacaoLegado: 'pendente_amostra_pjtf'
      },
      formas: [forma],
      marcasPorFace,
      planoCortes: [],
      recursos: { dobra: { id: null, versao: null }, marcas: { id: 'MRC-PJTF-F4', versao: '1.0.0' }, template: { id: null, versao: null } },
      emissoes: [],
      diagnosticos: [{
        codigo: 'MIGRACAO_LEGADO_PJTF',
        gravidade: 'aviso',
        mensagem: `Ticket legado PJTF importado (${posFrente.length + posVerso.length} posição(ões)). Revisão aberta para conferência.`
      }],
      materializavel: true
    };
    plano.planoCortes = v2.gerarPlanoCortes(plano, marcasPorFace);
    plano.trabalho.hashPlano = v2.calcularHashPlano(plano);
    return { plano, auditoria: plano.origemLegado };
  }

  function detectarEImportarLegado(nomeArquivo, conteudo, opcoes = {}) {
    const ext = String(nomeArquivo || '').toLowerCase();
    if (ext.endsWith('.smk') || (/^Mark\s*=/im.test(conteudo) && !/%SSiPage/i.test(conteudo))) {
      return { tipo: 'conjunto_marcas', conjuntoMarcas: importarSmartMarksSmk(conteudo, opcoes), plano: null };
    }
    if (ext.endsWith('.pjtf') || /\/PJTF|\/JobTicket/i.test(conteudo)) {
      const r = importarPjtf(conteudo, opcoes);
      return { tipo: 'plano_v2', plano: r.plano, auditoria: r.auditoria };
    }
    const r = importarTemplatePrepsTpl(conteudo, opcoes);
    return { tipo: 'plano_v2', plano: r.plano, auditoria: r.auditoria };
  }

  return {
    importarTemplatePrepsTpl,
    importarSmartMarksSmk,
    importarPjtf,
    detectarEImportarLegado
  };
});
