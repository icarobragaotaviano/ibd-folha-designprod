/* Fase F3: Conectores industriais (R13 · R14 · T11) — JDF CIP4 (exportar/importar), CIP3 PPF 3.0 (guilhotina) e ticket de dobradeira. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contrato-v2.js'));
  } else {
    root.FolhaConectoresF3 = factory(root.FolhaContratoV2);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (v2) {
  'use strict';

  const PT_POR_MM = 72 / 25.4;
  const MM_POR_PT = 25.4 / 72;
  const MAX_XML_BYTES = 10 * 1024 * 1024;

  const ESTILO_PARA_JDF = Object.freeze({
    single: 'Simplex',
    sheetwise: 'WorkAndBack',
    turn: 'WorkAndTurn',
    tumble: 'WorkAndTumble',
    perfector: 'Perfecting'
  });

  const JDF_PARA_ESTILO = Object.freeze({
    Simplex: 'single',
    WorkAndBack: 'sheetwise',
    WorkAndTurn: 'turn',
    WorkAndTumble: 'tumble',
    Perfecting: 'perfector'
  });

  function arred(n, casas = 4) {
    return Number(Number(n).toFixed(casas));
  }

  function escXml(valor) {
    return String(valor == null ? '' : valor)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function unescXml(valor) {
    return String(valor == null ? '' : valor)
      .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  function escPs(valor) {
    return String(valor == null ? '' : valor)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/[\r\n]+/g, ' ');
  }

  function normAng(a) {
    const n = ((Number(a) || 0) % 360 + 360) % 360;
    return n === 0 ? 0 : n;
  }

  /* ---------------- 1. Parser XML Seguro (Zero Dependências, Bloqueio XXE/DTD) ---------------- */

  function parseXmlSeguro(xmlTexto) {
    if (typeof xmlTexto !== 'string' || !xmlTexto.trim()) {
      throw new TypeError('XML JDF vazio ou inválido.');
    }
    if (xmlTexto.length > MAX_XML_BYTES) {
      throw new Error('XML JDF excede o limite de segurança de 10 MB.');
    }
    if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(xmlTexto)) {
      throw new Error('XML bloqueado por segurança: declarações DOCTYPE/ENTITY não são permitidas.');
    }

    // Remove declaração XML, comentários e PIs
    const limpo = xmlTexto
      .replace(/^\uFEFF/, '')
      .replace(/<\?[\s\S]*?\?>/g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .trim();

    const raizVirtual = { tag: '#root', attrs: {}, children: [], text: '' };
    const pilha = [raizVirtual];
    const tagRe = /<(\/)?([A-Za-z_][\w:.-]*)((?:\s+[^<>]*?)?)(\/)?>/g;
    let ultimoFim = 0;
    let m;

    while ((m = tagRe.exec(limpo)) !== null) {
      const atual = pilha[pilha.length - 1];
      if (m.index > ultimoFim) {
        const trecho = limpo.slice(ultimoFim, m.index).trim();
        if (trecho) atual.text += (atual.text ? ' ' : '') + unescXml(trecho);
      }
      ultimoFim = tagRe.lastIndex;

      const ehFechamento = Boolean(m[1]);
      const nomeBruto = m[2];
      const nomeLocal = nomeBruto.includes(':') ? nomeBruto.split(':').pop() : nomeBruto;
      const attrsStr = m[3] || '';
      const autoFecha = Boolean(m[4]);

      if (ehFechamento) {
        if (pilha.length <= 1 || pilha[pilha.length - 1].tag !== nomeLocal) {
          throw new Error(`Tag de fechamento XML inesperada: </${nomeBruto}>.`);
        }
        pilha.pop();
      } else {
        const attrs = {};
        const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
        let am;
        while ((am = attrRe.exec(attrsStr)) !== null) {
          const chave = am[1].includes(':') ? am[1].split(':').pop() : am[1];
          attrs[chave] = unescXml(am[2] !== undefined ? am[2] : am[3]);
        }
        const no = { tag: nomeLocal, rawTag: nomeBruto, attrs, children: [], text: '' };
        atual.children.push(no);
        if (!autoFecha) pilha.push(no);
      }
    }

    if (pilha.length !== 1) {
      throw new Error(`XML JDF malformado: tag <${pilha[pilha.length - 1].tag}> não fechada.`);
    }
    if (!raizVirtual.children.length) {
      throw new Error('XML JDF sem elemento raiz.');
    }
    return raizVirtual.children[0];
  }

  function buscarNos(no, tag, acc = []) {
    if (!no) return acc;
    if (no.tag === tag) acc.push(no);
    for (const ch of no.children || []) buscarNos(ch, tag, acc);
    return acc;
  }

  function numerosLista(str) {
    return String(str || '').trim().split(/\s+/).filter(Boolean).map(Number);
  }

  /* ---------------- 2. Matemática de CTM (Folha v2 mm topo-esq ↔ CIP4 JDF pt base-esq) ---------------- */

  function calcularCtmJdf(pos, shMm) {
    const c = pos.caixaCorte;
    const ang = normAng(pos.angulo || 0);
    const bott = Number(pos.compensacao?.bottlingDeg || 0);
    const lat = ang === 90 || ang === 270;
    const w0Pt = (lat ? c.h : c.w) * PT_POR_MM;
    const h0Pt = (lat ? c.w : c.h) * PT_POR_MM;
    const xLLPt = c.x * PT_POR_MM;
    const yLLPt = (shMm - c.y - c.h) * PT_POR_MM;
    const wBoxPt = c.w * PT_POR_MM;
    const hBoxPt = c.h * PT_POR_MM;

    let mat;
    if (Math.abs(bott) > 1e-6) {
      // Rotação geral (horária em Folha = -rad em Y-up) ao redor do centro da caixa
      const rad = -((ang + bott) * Math.PI) / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      const cx = xLLPt + wBoxPt / 2;
      const cy = yLLPt + hBoxPt / 2;
      const tx = cx - (cos * (w0Pt / 2) - sin * (h0Pt / 2));
      const ty = cy - (sin * (w0Pt / 2) + cos * (h0Pt / 2));
      mat = [cos, sin, -sin, cos, tx, ty];
    } else if (ang === 90) {
      mat = [0, -1, 1, 0, xLLPt, yLLPt + hBoxPt];
    } else if (ang === 180) {
      mat = [-1, 0, 0, -1, xLLPt + wBoxPt, yLLPt + hBoxPt];
    } else if (ang === 270) {
      mat = [0, 1, -1, 0, xLLPt + wBoxPt, yLLPt];
    } else {
      mat = [1, 0, 0, 1, xLLPt, yLLPt];
    }

    const m = pos.mascara || c;
    const clipBox = [
      arred(m.x * PT_POR_MM, 3),
      arred((shMm - m.y - m.h) * PT_POR_MM, 3),
      arred((m.x + m.w) * PT_POR_MM, 3),
      arred((shMm - m.y) * PT_POR_MM, 3)
    ];

    return {
      trimSizePt: [arred(w0Pt, 3), arred(h0Pt, 3)],
      ctm: mat.map(v => arred(v, 5)),
      clipBoxPt: clipBox
    };
  }

  function decodificarCtmJdf(ctm, trimSizePt, shMm) {
    const [a, b, c, d, tx, ty] = ctm;
    const [w0, h0] = trimSizePt;
    const cantos = [
      [0, 0], [w0, 0], [w0, h0], [0, h0]
    ].map(([u, v]) => [a * u + c * v + tx, b * u + d * v + ty]);

    const minX = Math.min(...cantos.map(p => p[0]));
    const maxX = Math.max(...cantos.map(p => p[0]));
    const minY = Math.min(...cantos.map(p => p[1]));
    const maxY = Math.max(...cantos.map(p => p[1]));

    // Vetor cabeça (0, 1) -> (c, d) em Y-up => ângulo horário em tela = atan2(c, d)
    const angBruto = (Math.atan2(c, d) * 180) / Math.PI;
    const angNorm = ((angBruto % 360) + 360) % 360;
    const angulo = Math.round(angNorm / 90) * 90 % 360;
    const bottlingDeg = arred(((angBruto - angulo + 540) % 360) - 180, 3);

    const caixaCorte = {
      x: arred(minX * MM_POR_PT, 3),
      y: arred(shMm - maxY * MM_POR_PT, 3),
      w: arred((maxX - minX) * MM_POR_PT, 3),
      h: arred((maxY - minY) * MM_POR_PT, 3)
    };
    return { caixaCorte, angulo: angulo === 0 ? 0 : angulo, bottlingDeg: Math.abs(bottlingDeg) < 0.01 ? 0 : bottlingDeg };
  }

  /* ---------------- 3. Exportador e Importador JDF (R13 · T11) ---------------- */

  function exportarJdf(planoV2, opcoes = {}) {
    if (!planoV2 || planoV2.versaoContrato !== 2) {
      throw new TypeError('Plano Folha v2 inválido para exportação JDF.');
    }
    const agora = opcoes.agora || planoV2.trabalho?.atualizadoEm || new Date().toISOString();
    const os = planoV2.trabalho?.os || '2026-000001';
    const formas = planoV2.formas || [];
    if (!formas.length) throw new Error('Plano Folha v2 sem formas para exportar em JDF.');

    const workStyle = ESTILO_PARA_JDF[planoV2.maquina?.estiloTrabalho] || 'Simplex';
    const swPt = arred((planoV2.papel?.largura || formas[0].dimensoes.sw) * PT_POR_MM, 3);
    const shPt = arred((planoV2.papel?.altura || formas[0].dimensoes.sh) * PT_POR_MM, 3);
    const tipos = ['Imposition', 'ConventionalPrinting', 'Cutting'];
    if (planoV2.editorial?.padraoDobra?.dobras?.length) tipos.push('Folding');

    const grainJdf = planoV2.papel?.fibra === 'x' ? 'LongEdge' : (planoV2.papel?.fibra === 'y' ? 'ShortEdge' : 'Unknown');
    const linhas = [];
    linhas.push('<?xml version="1.0" encoding="UTF-8"?>');
    linhas.push(
      `<JDF xmlns="http://www.CIP4.org/JDFSchema_1_1" Version="1.5" ID="JDF_${escXml(os.replace(/[^A-Za-z0-9_]/g, '_'))}" ` +
      `JobID="${escXml(os)}" DescriptiveName="${escXml(planoV2.trabalho.cliente ? `${os} · ${planoV2.trabalho.cliente}` : os)}" ` +
      `Status="Waiting" Type="Combined" Types="${tipos.join(' ')}">`
    );
    linhas.push('  <AuditPool>');
    linhas.push(`    <Created AgentName="DesignProd Folha" AgentVersion="${escXml(planoV2.versaoEsquema || '2.3.0-f3')}" TimeStamp="${escXml(agora)}" />`);
    linhas.push('  </AuditPool>');

    if (planoV2.trabalho.cliente) {
      linhas.push(`  <CustomerInfo CustomerID="${escXml(planoV2.trabalho.cliente)}" />`);
    }

    linhas.push('  <ResourcePool>');
    // Mídia / Papel
    linhas.push(
      `    <Media ID="RES_MEDIA_PAPER" Class="Consumable" Status="Available" MediaType="Paper" ` +
      `DescriptiveName="${escXml(planoV2.papel?.nome || 'Folha')}" Dimension="${swPt} ${shPt}" ` +
      `GrainDirection="${grainJdf}" Weight="${Number(planoV2.papel?.gramatura || 115)}" ` +
      `Thickness="${Math.round(Number(planoV2.papel?.espessuraMm || 0.1) * 1000)}" />`
    );

    // RunList (fontes e páginas)
    const fontes = planoV2.fontes || [];
    const totalPagsRunList = Math.max(
      1,
      (planoV2.paginas || []).length,
      ...formas.flatMap(f => f.faces).flatMap(fc => fc.posicoes).map(p => Number(p.paginaFonte || p.folio || 1))
    );
    linhas.push(`    <RunList ID="RES_RUNLIST" Class="Parameter" Status="Available" NPage="${totalPagsRunList}">`);
    if (fontes.length) {
      fontes.forEach((f, idx) => {
        linhas.push(`      <RunList Run="${escXml(f.id)}" Pages="0 ~ ${Math.max(0, (f.totalPaginas || totalPagsRunList) - 1)}">`);
        linhas.push(`        <LayoutElement ElementType="Document" DescriptiveName="${escXml(f.id)}">`);
        linhas.push(`          <FileSpec URL="${escXml(f.uriRelativa || `fonte_${idx + 1}.pdf`)}" MimeType="application/pdf" />`);
        linhas.push('        </LayoutElement>');
        linhas.push('      </RunList>');
      });
    } else {
      linhas.push(`      <RunList Run="FNT-DEFAULT" Pages="0 ~ ${totalPagsRunList - 1}" />`);
    }
    linhas.push('    </RunList>');

    // StrippingParams
    linhas.push(`    <StrippingParams ID="RES_STRIPPING" Class="Parameter" Status="Available" WorkStyle="${workStyle}">`);
    if (planoV2.maquina?.pinca) {
      linhas.push(`      <GeneralID IDUsage="IBD_PincaMm" IDValue="${arred(planoV2.maquina.pinca, 2)}" />`);
      linhas.push(`      <GeneralID IDUsage="IBD_PincaLado" IDValue="${escXml(planoV2.maquina.pincaLado || 'bottom')}" />`);
    }
    linhas.push(`      <GeneralID IDUsage="IBD_EixoVirada" IDValue="${escXml(planoV2.maquina?.eixoVirada || 'lateral')}" />`);
    linhas.push(`      <GeneralID IDUsage="IBD_HashPlano" IDValue="${escXml(planoV2.trabalho.hashPlano || '')}" />`);
    linhas.push(`      <GeneralID IDUsage="IBD_HomologacaoRIP" IDValue="pendente_amostra_grafica" />`);
    linhas.push('    </StrippingParams>');

    // FoldingParams (se editorial)
    if (planoV2.editorial?.padraoDobra) {
      const ed = planoV2.editorial;
      linhas.push(
        `    <FoldingParams ID="RES_FOLDING" Class="Parameter" Status="Available" ` +
        `FoldCatalog="${escXml(ed.padraoDobra.id)}" DescriptiveName="${escXml(ed.padraoDobra.nome || ed.padraoDobra.id)}" />`
      );
    }

    // Layout -> Signature -> Sheet -> Surface -> ContentObject + MarkObject
    linhas.push('    <Layout ID="RES_LAYOUT" Class="Parameter" Status="Available">');
    for (const fm of formas) {
      const fmSwPt = arred(fm.dimensoes.sw * PT_POR_MM, 3);
      const fmShPt = arred(fm.dimensoes.sh * PT_POR_MM, 3);
      const fmWorkStyle = ESTILO_PARA_JDF[fm.estiloTrabalho] || workStyle;
      linhas.push(`      <Signature Name="${escXml(fm.id)}">`);
      linhas.push(`        <Sheet Name="${escXml(fm.id)}" SurfaceContentsBox="0 0 ${fmSwPt} ${fmShPt}" WorkStyle="${fmWorkStyle}">`);
      for (const fc of fm.faces || []) {
        const side = fc.lado === 'verso' ? 'Back' : 'Front';
        linhas.push(`          <Surface Side="${side}" DescriptiveName="${escXml(fc.nome || fc.id)}">`);
        for (const pos of fc.posicoes || []) {
          const { trimSizePt, ctm, clipBoxPt } = calcularCtmJdf(pos, fm.dimensoes.sh);
          const ord = Math.max(0, Number(pos.paginaFonte || pos.folio || 1) - 1);
          const attrs = [
            `Ord="${ord}"`,
            `DescriptiveName="${escXml(pos.id)}"`,
            `TrimSize="${trimSizePt[0]} ${trimSizePt[1]}"`,
            `TrimCTM="${ctm.join(' ')}"`,
            `CTM="${ctm.join(' ')}"`,
            `ClipBox="${clipBoxPt.join(' ')}"`,
            `SourceBox="${escXml(pos.caixaUtil || 'TrimBox')}"`,
            `ContentType="${escXml(pos.tipoConteudo || 'conteudo')}"`
          ];
          if (pos.sku) attrs.push(`SKU="${escXml(pos.sku)}"`);
          if (pos.fonteId) attrs.push(`SourceID="${escXml(pos.fonteId)}"`);
          if (pos.folio != null) attrs.push(`Folio="${pos.folio}"`);
          linhas.push(`            <ContentObject ${attrs.join(' ')} />`);
        }
        const mFace = planoV2.marcasPorFace?.[fc.id];
        if (mFace?.slug) {
          const sb = mFace.slug.caixa;
          linhas.push(
            `            <MarkObject MarkType="Slug" DescriptiveName="${escXml(mFace.slug.texto)}" ` +
            `CTM="1 0 0 1 ${arred(sb[0] * PT_POR_MM, 2)} ${arred((fm.dimensoes.sh - sb[3]) * PT_POR_MM, 2)}" />`
          );
        }
        linhas.push('          </Surface>');
      }
      linhas.push('        </Sheet>');
      linhas.push('      </Signature>');
    }
    linhas.push('    </Layout>');

    // CuttingParams
    const planosCorte = planoV2.planoCortes?.length ? planoV2.planoCortes : v2.gerarPlanoCortes(planoV2);
    linhas.push('    <CuttingParams ID="RES_CUTTING" Class="Parameter" Status="Available">');
    for (const fm of formas) {
      const face0 = fm.faces?.[0];
      if (!face0) continue;
      for (const pos of face0.posicoes || []) {
        const c = pos.caixaCorte;
        const xLL = arred(c.x * PT_POR_MM, 3);
        const yLL = arred((fm.dimensoes.sh - c.y - c.h) * PT_POR_MM, 3);
        linhas.push(
          `      <CutBlock BlockName="${escXml(pos.id)}" BlockType="CutBlock" ` +
          `BlockTrf="1 0 0 1 ${xLL} ${yLL}" BlockSize="${arred(c.w * PT_POR_MM, 3)} ${arred(c.h * PT_POR_MM, 3)}" />`
        );
      }
    }
    linhas.push('    </CuttingParams>');

    // Component (tiragem)
    linhas.push(
      `    <Component ID="RES_COMPONENT_OUT" Class="Quantity" Status="Unavailable" ComponentType="FinalProduct" ` +
      `Amount="${Math.max(1, Number(planoV2.trabalho.tiragem || 1))}" />`
    );
    linhas.push('  </ResourcePool>');

    linhas.push('  <ResourceLinkPool>');
    linhas.push('    <MediaLink rRef="RES_MEDIA_PAPER" Usage="Input" />');
    linhas.push('    <RunListLink rRef="RES_RUNLIST" Usage="Input" />');
    linhas.push('    <StrippingParamsLink rRef="RES_STRIPPING" Usage="Input" />');
    if (planoV2.editorial?.padraoDobra) linhas.push('    <FoldingParamsLink rRef="RES_FOLDING" Usage="Input" />');
    linhas.push('    <LayoutLink rRef="RES_LAYOUT" Usage="Input" />');
    linhas.push('    <CuttingParamsLink rRef="RES_CUTTING" Usage="Input" />');
    linhas.push('    <ComponentLink rRef="RES_COMPONENT_OUT" Usage="Output" />');
    linhas.push('  </ResourceLinkPool>');
    linhas.push('</JDF>');

    return {
      jdf: linhas.join('\n') + '\n',
      metadados: {
        os,
        revisaoPlano: planoV2.trabalho.revisao,
        hashPlano: planoV2.trabalho.hashPlano,
        workStyle,
        totalFormas: formas.length,
        totalCortes: planosCorte.reduce((a, p) => a + p.totalCortes, 0),
        homologacaoRip: 'pendente_amostra_grafica'
      }
    };
  }

  /**
   * Importa um arquivo JDF (CIP4 1.5/1.7) e o converte em um Plano Folha v2 completo e validável.
   */
  function importarJdf(xmlJdf, opcoes = {}) {
    const raiz = parseXmlSeguro(xmlJdf);
    if (raiz.tag !== 'JDF') {
      throw new Error(`Elemento raiz esperado <JDF>, recebido <${raiz.tag}>.`);
    }

    const agora = opcoes.agora || new Date().toISOString();
    const os = String(raiz.attrs.JobID || opcoes.osPadrao || '2026-000001').trim();
    const clienteNo = buscarNos(raiz, 'CustomerInfo')[0];
    const cliente = clienteNo?.attrs?.CustomerID || raiz.attrs.DescriptiveName || '';

    const mediaNo = buscarNos(raiz, 'Media')[0];
    const dimMediaPt = mediaNo?.attrs?.Dimension ? numerosLista(mediaNo.attrs.Dimension) : [];
    const swMedia = dimMediaPt.length >= 2 ? arred(dimMediaPt[0] * MM_POR_PT, 3) : 328;
    const shMedia = dimMediaPt.length >= 2 ? arred(dimMediaPt[1] * MM_POR_PT, 3) : 478;
    const fibra = mediaNo?.attrs?.GrainDirection === 'LongEdge' ? 'x'
      : (mediaNo?.attrs?.GrainDirection === 'ShortEdge' ? 'y' : 'none');

    const strippingNo = buscarNos(raiz, 'StrippingParams')[0];
    const generalIds = {};
    for (const gid of buscarNos(strippingNo, 'GeneralID')) {
      if (gid.attrs.IDUsage) generalIds[gid.attrs.IDUsage] = gid.attrs.IDValue;
    }
    const estiloTrabalho = JDF_PARA_ESTILO[strippingNo?.attrs?.WorkStyle] || 'single';
    const eixoVirada = generalIds.IBD_EixoVirada || (estiloTrabalho === 'tumble' ? 'topo_pe' : (estiloTrabalho === 'single' ? 'nenhum' : 'lateral'));
    const pinca = Number(generalIds.IBD_PincaMm ?? opcoes.pinca ?? 12);
    const pincaLado = generalIds.IBD_PincaLado || opcoes.pincaLado || 'bottom';

    const compNo = buscarNos(raiz, 'Component')[0];
    const tiragem = Math.max(1, parseInt(compNo?.attrs?.Amount || opcoes.tiragem || '500', 10));

    // Fontes a partir de RunList / FileSpec
    const fontes = [];
    const fileSpecs = buscarNos(raiz, 'FileSpec');
    fileSpecs.forEach((fsNo, idx) => {
      const pai = buscarNos(raiz, 'RunList').find(rl => buscarNos(rl, 'FileSpec').includes(fsNo));
      fontes.push({
        id: pai?.attrs?.Run || `FNT-JDF-${idx + 1}`,
        uriRelativa: fsNo.attrs.URL || `fonte_${idx + 1}.pdf`,
        tipo: 'pdf',
        totalPaginas: Math.max(1, parseInt(buscarNos(raiz, 'RunList')[0]?.attrs?.NPage || '99', 10)),
        estadoVinculo: 'ok'
      });
    });

    const diagnosticos = [{
      codigo: 'ORIGEM_JDF_IMPORTADO',
      gravidade: 'info',
      mensagem: `Plano importado do JDF ${raiz.attrs.ID || os} (homologação de RIP/acabamento: pendente de amostra da gráfica).`
    }];

    const sheets = buscarNos(raiz, 'Sheet');
    if (!sheets.length) {
      throw new Error('JDF não contém elementos <Sheet> em <Layout> para materializar a imposição.');
    }

    const formas = [];
    const marcasPorFace = {};

    sheets.forEach((shNo, idxS) => {
      const formaId = shNo.attrs.Name || `F${String(idxS + 1).padStart(2, '0')}`;
      const boxPt = shNo.attrs.SurfaceContentsBox ? numerosLista(shNo.attrs.SurfaceContentsBox) : [];
      const sw = boxPt.length === 4 ? arred((boxPt[2] - boxPt[0]) * MM_POR_PT, 3) : swMedia;
      const sh = boxPt.length === 4 ? arred((boxPt[3] - boxPt[1]) * MM_POR_PT, 3) : shMedia;
      const estForma = JDF_PARA_ESTILO[shNo.attrs.WorkStyle] || estiloTrabalho;
      const eixoForma = estForma === 'tumble' ? 'topo_pe' : (estForma === 'single' ? 'nenhum' : eixoVirada);

      const surfaces = buscarNos(shNo, 'Surface');
      const faces = surfaces.map((sfNo, idxF) => {
        const lado = (sfNo.attrs.Side || '').toLowerCase() === 'back' ? 'verso' : 'frente';
        const faceId = `${formaId}-${lado}${surfaces.length > 2 ? `-${idxF}` : ''}`;
        const contentObjs = buscarNos(sfNo, 'ContentObject');
        const posicoes = contentObjs.map((co, idxP) => {
          const ctm = numerosLista(co.attrs.TrimCTM || co.attrs.CTM || '1 0 0 1 0 0');
          const trimSize = numerosLista(co.attrs.TrimSize || '255.118 141.732');
          const dec = decodificarCtmJdf(ctm, trimSize, sh);
          let mascara = { ...dec.caixaCorte };
          if (co.attrs.ClipBox) {
            const cb = numerosLista(co.attrs.ClipBox);
            if (cb.length === 4) {
              mascara = {
                x: arred(cb[0] * MM_POR_PT, 3),
                y: arred(sh - cb[3] * MM_POR_PT, 3),
                w: arred((cb[2] - cb[0]) * MM_POR_PT, 3),
                h: arred((cb[3] - cb[1]) * MM_POR_PT, 3)
              };
            }
          }
          const paginaFonte = Math.max(1, parseInt(co.attrs.Ord || '0', 10) + 1);
          return {
            id: co.attrs.DescriptiveName || `${faceId}-p${idxP}`,
            formaId,
            faceId,
            ladoLogico: lado,
            sku: co.attrs.SKU || 'A',
            folio: co.attrs.Folio ? parseInt(co.attrs.Folio, 10) : null,
            fonteId: co.attrs.SourceID || fontes[0]?.id || null,
            paginaFonte,
            indiceLeitura: paginaFonte,
            caixaUtil: co.attrs.SourceBox || 'TrimBox',
            tipoConteudo: co.attrs.ContentType || 'conteudo',
            caixaCorte: dec.caixaCorte,
            sangriaEfetiva: {
              left: arred(Math.max(0, dec.caixaCorte.x - mascara.x), 3),
              top: arred(Math.max(0, dec.caixaCorte.y - mascara.y), 3),
              right: arred(Math.max(0, (mascara.x + mascara.w) - (dec.caixaCorte.x + dec.caixaCorte.w)), 3),
              bottom: arred(Math.max(0, (mascara.y + mascara.h) - (dec.caixaCorte.y + dec.caixaCorte.h)), 3)
            },
            mascara,
            angulo: dec.angulo,
            matrizAfim: v2.matrizAfimPosicao(dec.caixaCorte, dec.angulo + dec.bottlingDeg),
            compensacao: dec.bottlingDeg ? { bottlingDeg: dec.bottlingDeg } : null,
            ajusteManual: null
          };
        });

        return {
          id: faceId,
          formaId,
          lado,
          nome: sfNo.attrs.DescriptiveName || `${formaId} · ${lado === 'verso' ? 'Verso' : 'Frente'}`,
          posicoes
        };
      });

      const forma = {
        id: formaId,
        suporte: 'folha',
        papelId: mediaNo?.attrs?.ID || 'PAP-JDF',
        estiloTrabalho: estForma,
        eixoVirada: eixoForma,
        conjuntosChapas: estForma === 'single' || estForma === 'turn' || estForma === 'tumble' ? 1 : 2,
        passagens: estForma === 'single' || estForma === 'perfector' ? 1 : 2,
        dimensoes: { sw, sh },
        unidade: 'mm',
        origem: 'superior_esquerdo',
        faces
      };
      formas.push(forma);

      const maq = { pinca, pincaLado, estiloTrabalho: estForma, eixoVirada: eixoForma };
      for (const fc of faces) {
        marcasPorFace[fc.id] = v2.calcularMarcasFace(forma, fc, maq, { registro: true, barra: false }, { os, revisao: 1, data: agora });
      }
    });

    const foldNo = buscarNos(raiz, 'FoldingParams')[0];
    const plano = {
      versaoContrato: 2,
      versaoEsquema: '2.3.0-f3',
      revisaoMotor: v2.revisaoMotor,
      revisaoBaseCongelada: v2.REVISAO_BASE_CONGELADA,
      operacao: 'importar-jdf-f3',
      unidade: 'mm',
      origem: 'superior_esquerdo',
      modoPrancheta: 'folha_maquina',
      trabalho: {
        os,
        cliente,
        tiragem,
        estado: 'planejado',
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
      papel: {
        id: mediaNo?.attrs?.ID || 'PAP-JDF',
        versaoPerfil: '1.0.0',
        nome: mediaNo?.attrs?.DescriptiveName || `${swMedia} × ${shMedia} mm`,
        largura: swMedia,
        altura: shMedia,
        gramatura: Number(mediaNo?.attrs?.Weight || 115),
        espessuraMm: arred(Number(mediaNo?.attrs?.Thickness || 100) / 1000, 4),
        fibra
      },
      maquina: {
        id: 'MAQ-JDF',
        versaoPerfil: '1.0.0',
        nome: 'Importado de JDF',
        processo: 'offset',
        estiloTrabalho,
        eixoVirada,
        pinca,
        contrapinca: 5,
        pincaLado
      },
      origemJdf: {
        jdfId: raiz.attrs.ID || null,
        versaoJdf: raiz.attrs.Version || '1.5',
        foldCatalog: foldNo?.attrs?.FoldCatalog || null,
        hashPlanoOrigem: generalIds.IBD_HashPlano || null
      },
      formas,
      marcasPorFace,
      planoCortes: [],
      recursos: {
        dobra: { id: foldNo?.attrs?.FoldCatalog || null, versao: '1.0.0' },
        marcas: { id: 'MRC-JDF-F3', versao: '1.0.0' },
        template: { id: null, versao: null }
      },
      emissoes: [],
      diagnosticos,
      materializavel: formas.length > 0 && formas.every(f => f.faces.length > 0)
    };

    plano.planoCortes = v2.gerarPlanoCortes(plano, marcasPorFace);
    plano.trabalho.hashPlano = v2.calcularHashPlano(plano);
    return plano;
  }

  /* ---------------- 4. Exportador e Inspetor CIP3 PPF 3.0 para Guilhotina (R14 · T11) ---------------- */

  function exportarPpf(planoV2, opcoes = {}) {
    if (!planoV2 || planoV2.versaoContrato !== 2) {
      throw new TypeError('Plano Folha v2 inválido para exportação CIP3 PPF.');
    }
    const forma = (planoV2.formas || []).find(f => !opcoes.formaId || f.id === opcoes.formaId);
    if (!forma) throw new Error('Nenhuma forma encontrada para gerar CIP3 PPF.');

    const agora = opcoes.agora || planoV2.trabalho?.atualizadoEm || new Date().toISOString();
    const os = planoV2.trabalho?.os || '2026-000001';
    const sw = forma.dimensoes.sw;
    const sh = forma.dimensoes.sh;
    const swPt = arred(sw * PT_POR_MM, 3);
    const shPt = arred(sh * PT_POR_MM, 3);
    const gramatura = Number(planoV2.papel?.gramatura || 115);
    const espessuraPt = arred(Number(planoV2.papel?.espessuraMm || 0.1) * PT_POR_MM, 4);

    const planosCorte = planoV2.planoCortes?.length ? planoV2.planoCortes : v2.gerarPlanoCortes(planoV2);
    const corteForma = planosCorte.find(pc => pc.formaId === forma.id) || planosCorte[0];

    const linhas = [
      '%!PS-Adobe-3.0',
      '%%CIP3-File',
      `%%Creator: DesignProd Folha ${planoV2.versaoEsquema || '2.3.0-f3'}`,
      `%%CreationDate: ${agora}`,
      `%%Title: (${escPs(`${os} ${forma.id}`)})`,
      'CIP3BeginSheet',
      `  /CIP3AdmJobName (${escPs(planoV2.trabalho.cliente ? `${os} - ${planoV2.trabalho.cliente}` : os)}) def`,
      `  /CIP3AdmJobCode (${escPs(os)}) def`,
      `  /CIP3AdmSheetName (${escPs(forma.id)}) def`,
      '  /CIP3AdmMake (DesignProd) def',
      '  /CIP3AdmSoftware (DesignProd Imposicao Illustrator) def',
      `  /CIP3AdmCreationTime (${escPs(agora)}) def`,
      `  /CIP3AdmPaperExtent [${swPt} ${shPt}] def`,
      `  /CIP3AdmPaperGrammage ${gramatura} def`,
      `  /CIP3AdmPaperThickness ${espessuraPt} def`,
      '  %IBD-HomologacaoGuilhotina: pendente_amostra_controlador'
    ];

    const escreverLado = (face, nomeBloco) => {
      linhas.push(`  CIP3Begin${nomeBloco}`);
      linhas.push('    CIP3BeginCutData');
      for (const pos of face.posicoes || []) {
        const c = pos.caixaCorte;
        const xLLPt = arred(c.x * PT_POR_MM, 3);
        const yLLPt = arred((sh - c.y - c.h) * PT_POR_MM, 3);
        const wPt = arred(c.w * PT_POR_MM, 3);
        const hPt = arred(c.h * PT_POR_MM, 3);
        const rotulo = pos.sku ? `${pos.id} [${pos.sku}]` : pos.id;
        linhas.push('      CIP3BeginCutBlock');
        linhas.push(`        /CIP3BlockName (${escPs(rotulo)}) def`);
        linhas.push('        /CIP3BlockType /CutBlock def');
        linhas.push('        /CIP3BlockSubType /Product def');
        linhas.push('        /CIP3BlockElementType /Trim def');
        linhas.push(`        /CIP3BlockTrf [1 0 0 1 ${xLLPt} ${yLLPt}] def`);
        linhas.push(`        /CIP3BlockSize [${wPt} ${hPt}] def`);
        linhas.push('      CIP3EndCutBlock');
      }
      if (nomeBloco === 'Front' && corteForma?.passos?.length) {
        for (const passo of corteForma.passos) {
          const coordPt = passo.eixo === 'x'
            ? arred(passo.coordenadaMm * PT_POR_MM, 3)
            : arred((sh - passo.coordenadaMm) * PT_POR_MM, 3);
          linhas.push(`      %IBD-CutStep ${passo.ordem} ${passo.eixo} ${arred(passo.coordenadaMm, 3)} ${coordPt} (${escPs(passo.descricao)})`);
        }
      }
      linhas.push('    CIP3EndCutData');
      linhas.push(`  CIP3End${nomeBloco}`);
    };

    const faceFrente = forma.faces.find(f => f.lado !== 'verso') || forma.faces[0];
    const faceVerso = forma.faces.find(f => f.lado === 'verso') || null;
    if (faceFrente) escreverLado(faceFrente, 'Front');
    if (faceVerso) escreverLado(faceVerso, 'Back');

    linhas.push('CIP3EndSheet');
    linhas.push('%%EOF');

    return {
      ppf: linhas.join('\n') + '\n',
      metadados: {
        os,
        formaId: forma.id,
        swMm: sw,
        shMm: sh,
        totalBlocosFrente: faceFrente?.posicoes?.length || 0,
        totalBlocosVerso: faceVerso?.posicoes?.length || 0,
        totalPassosCorte: corteForma?.passos?.length || 0,
        homologacaoControlador: 'pendente_amostra_controlador'
      }
    };
  }

  function inspecionarPpf(textoPpf) {
    if (typeof textoPpf !== 'string' || !textoPpf.includes('CIP3BeginSheet') || !textoPpf.includes('CIP3EndSheet')) {
      throw new Error('Arquivo CIP3 PPF inválido ou incompleto.');
    }
    const extM = textoPpf.match(/\/CIP3AdmPaperExtent\s*\[\s*([0-9.]+)\s+([0-9.]+)\s*\]/);
    if (!extM) throw new Error('PPF sem /CIP3AdmPaperExtent.');
    const swPt = Number(extM[1]);
    const shPt = Number(extM[2]);
    const swMm = arred(swPt * MM_POR_PT, 3);
    const shMm = arred(shPt * MM_POR_PT, 3);

    const jobCode = (textoPpf.match(/\/CIP3AdmJobCode\s*\(([^)]*)\)/) || [])[1] || '';
    const sheetName = (textoPpf.match(/\/CIP3AdmSheetName\s*\(([^)]*)\)/) || [])[1] || '';

    const extrairBlocos = (secaoTexto) => {
      if (!secaoTexto) return [];
      const blocos = [];
      const re = /CIP3BeginCutBlock([\s\S]*?)CIP3EndCutBlock/g;
      let bm;
      while ((bm = re.exec(secaoTexto)) !== null) {
        const corpo = bm[1];
        const nome = (corpo.match(/\/CIP3BlockName\s*\(([^)]*)\)/) || [])[1] || '';
        const trf = corpo.match(/\/CIP3BlockTrf\s*\[\s*[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
        const sz = corpo.match(/\/CIP3BlockSize\s*\[\s*([-\d.]+)\s+([-\d.]+)\s*\]/);
        if (trf && sz) {
          const xLL = Number(trf[1]), yLL = Number(trf[2]);
          const wPt = Number(sz[1]), hPt = Number(sz[2]);
          blocos.push({
            nome,
            caixaCorteMm: {
              x: arred(xLL * MM_POR_PT, 3),
              y: arred(shMm - (yLL + hPt) * MM_POR_PT, 3),
              w: arred(wPt * MM_POR_PT, 3),
              h: arred(hPt * MM_POR_PT, 3)
            }
          });
        }
      }
      return blocos;
    };

    const frontSec = (textoPpf.match(/CIP3BeginFront([\s\S]*?)CIP3EndFront/) || [])[1] || '';
    const backSec = (textoPpf.match(/CIP3BeginBack([\s\S]*?)CIP3EndBack/) || [])[1] || '';
    const passosCorte = [];
    const stepRe = /%IBD-CutStep\s+(\d+)\s+([xy])\s+([-\d.]+)\s+([-\d.]+)\s+\(([^)]*)\)/g;
    let sm;
    while ((sm = stepRe.exec(textoPpf)) !== null) {
      passosCorte.push({
        ordem: Number(sm[1]),
        eixo: sm[2],
        coordenadaMm: Number(sm[3]),
        coordenadaPt: Number(sm[4]),
        descricao: sm[5]
      });
    }

    return {
      valido: textoPpf.includes('%!PS-Adobe-3.0') && textoPpf.includes('%%EOF'),
      os: jobCode,
      formaId: sheetName,
      folhaMm: { sw: swMm, sh: shMm },
      temFrente: Boolean(frontSec),
      temVerso: Boolean(backSec),
      blocosFrente: extrairBlocos(frontSec),
      blocosVerso: extrairBlocos(backSec),
      passosCorte
    };
  }

  /* ---------------- 5. Ticket de Dobradeira (R14 · Editorial F2→F3) ---------------- */

  function exportarTicketDobradeira(planoV2, opcoes = {}) {
    if (!planoV2 || planoV2.versaoContrato !== 2) {
      throw new TypeError('Plano Folha v2 inválido para ticket de dobradeira.');
    }
    const ed = planoV2.editorial;
    if (!ed || !ed.padraoDobra) {
      throw new Error('Ticket de dobradeira requer um plano editorial com padrão de dobra.');
    }
    const padrao = ed.padraoDobra;
    const forma0 = planoV2.formas[0];
    const sw = forma0.dimensoes.sw;
    const sh = forma0.dimensoes.sh;

    const estacoes = (padrao.dobras || []).map((d, idx) => ({
      sequencia: d.seq || (idx + 1),
      estacao: idx < 2 ? `Bolsa ${idx + 1}` : `Faca ${idx - 1}`,
      eixo: d.eixo,
      posicaoFracao: d.posicaoFracao,
      coordenadaEstimadaMm: arred((d.eixo === 'vertical' ? sw : sh) * Number(d.posicaoFracao || 0.5), 2),
      rotulo: d.rotulo || `Dobra ${idx + 1}`
    }));

    return {
      versaoTicket: 1,
      tipo: 'dobradeira',
      homologacaoEquipamento: 'pendente_amostra_dobradeira',
      os: planoV2.trabalho.os,
      revisaoPlano: planoV2.trabalho.revisao,
      hashPlano: planoV2.trabalho.hashPlano,
      geradoEm: opcoes.agora || new Date().toISOString(),
      folhaMm: { sw, sh },
      papel: {
        gramatura: planoV2.papel?.gramatura || 115,
        espessuraMm: planoV2.papel?.espessuraMm || 0.1,
        fibra: planoV2.papel?.fibra || 'y'
      },
      padraoDobra: {
        id: padrao.id,
        nome: padrao.nome,
        paginasPorCaderno: padrao.paginas,
        grade: `${padrao.cols}×${padrao.rows}`,
        ladoEntrada: padrao.ladoEntrada || 'base',
        abaPegaMm: ed.abaPegaMm || 0
      },
      encadernacao: ed.encadernacao,
      ladoEncadernacao: ed.ladoEncadernacao,
      lombadaMm: ed.lombada?.valorMm || 0,
      refileMm: ed.refile || { cabeca: 0, pe: 0, frente: 0, lombada: 0 },
      estacoesDobra: estacoes,
      cadernos: (ed.mapaAlceamento || []).map(m => ({
        ordem: m.ordemAlceamento,
        formaId: m.formaId,
        folios: `${m.folioInicio ?? '—'}-${m.folioFim ?? '—'}`,
        degrauAlceamentoMm: m.escadaAlceamento ? { x: m.escadaAlceamento.x, y: m.escadaAlceamento.y, texto: m.escadaAlceamento.texto } : null
      }))
    };
  }

  return {
    ESTILO_PARA_JDF,
    JDF_PARA_ESTILO,
    parseXmlSeguro,
    exportarJdf,
    importarJdf,
    exportarPpf,
    inspecionarPpf,
    exportarTicketDobradeira
  };
});
