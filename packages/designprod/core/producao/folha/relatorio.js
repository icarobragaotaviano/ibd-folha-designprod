/* Gerador de relatório técnico HTML/SVG e manifesto de emissão do Contrato Folha v2 (Piloto F1). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./contrato-v2.js'));
  } else {
    root.FolhaRelatorio = factory(root.FolhaContratoV2);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (v2) {
  'use strict';

  function esc(texto) {
    return String(texto == null ? '' : texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function num(valor, casas = 2) {
    const n = Number(valor);
    return Number.isFinite(n) ? n.toFixed(casas).replace(/\.?0+$/, '') : '0';
  }

  function cmykParaCss(c, m, y, k) {
    const r = Math.round(255 * (1 - c / 100) * (1 - k / 100));
    const g = Math.round(255 * (1 - m / 100) * (1 - k / 100));
    const b = Math.round(255 * (1 - y / 100) * (1 - k / 100));
    return `rgb(${r},${g},${b})`;
  }

  function svgSetaCabeca(cx, cy, tamanho, angulo, cor, texto) {
    const t = Math.max(3, Math.min(tamanho, 14));
    const half = t * 0.45;
    return [
      `<g transform="translate(${cx.toFixed(2)},${cy.toFixed(2)}) rotate(${angulo})">`,
      `<line x1="0" y1="${half.toFixed(2)}" x2="0" y2="${(-half).toFixed(2)}" stroke="${cor}" stroke-width="${Math.max(0.45, t * 0.1).toFixed(2)}" />`,
      `<polyline points="${(-half * 0.55).toFixed(2)},${(-half * 0.35).toFixed(2)} 0,${(-half).toFixed(2)} ${(half * 0.55).toFixed(2)},${(-half * 0.35).toFixed(2)}" fill="none" stroke="${cor}" stroke-width="${Math.max(0.45, t * 0.1).toFixed(2)}" />`,
      `<text x="0" y="${(half + t * 0.65).toFixed(2)}" text-anchor="middle" font-size="${Math.max(2.8, t * 0.52).toFixed(2)}" font-family="monospace" font-weight="700" fill="${cor}">${esc(texto)}</text>`,
      '</g>'
    ].join('');
  }

  /**
   * Renderiza miniatura SVG vetorial fiel às coordenadas reais em mm (origem superior esquerda).
   * Suporta vista simples (`frente`, `verso`, `forma-unica`) ou `sobreporFace` (verso espelhado sobre frente).
   */
  function renderizarMiniaturaSvg(forma, face, marcas, opcoes = {}) {
    const sw = forma.dimensoes.sw;
    const sh = forma.dimensoes.sh;
    const partes = [];
    partes.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sw} ${sh}" width="${opcoes.larguraPx || 320}" role="img" aria-label="${esc(face.nome)}">`);
    partes.push(`<rect x="0" y="0" width="${sw}" height="${sh}" fill="#f7f6f1" stroke="#3a404d" stroke-width="0.6" />`);

    // Faixa de pinça
    if (marcas && marcas.pinca > 0) {
      const a = marcas.area;
      if (a[0] > 0) partes.push(`<rect x="0" y="0" width="${a[0]}" height="${sh}" fill="#f2c674" opacity="0.65" />`);
      if (a[1] > 0) partes.push(`<rect x="0" y="0" width="${sw}" height="${a[1]}" fill="#f2c674" opacity="0.65" />`);
      if (a[2] < sw) partes.push(`<rect x="${a[2]}" y="0" width="${sw - a[2]}" height="${sh}" fill="#f2c674" opacity="0.65" />`);
      if (a[3] < sh) partes.push(`<rect x="0" y="${a[3]}" width="${sw}" height="${sh - a[3]}" fill="#f2c674" opacity="0.65" />`);
    }

    // Paleta determinística para distinguir múltiplos SKUs em Gang / Repetição
    const paletaSku = [
      ['#d5e4b0', '#4a5c3f'],
      ['#fde7bd', '#8c5e08'],
      ['#d6e6f5', '#275d8f'],
      ['#ebd9f2', '#6a3d7d'],
      ['#f7d8cc', '#9c4527']
    ];
    const skusUnicos = Array.from(new Set((face.posicoes || []).map(p => p.sku).filter(Boolean)));
    const usarPaletaSku = skusUnicos.length > 1;

    // Posições da face principal
    for (const pos of face.posicoes || []) {
      const c = pos.caixaCorte;
      const m = pos.mascara || c;
      const ehBranco = pos.tipoConteudo === 'branco_intencional';
      const ehReservado = pos.tipoConteudo === 'reservado';
      const ehVerso = pos.ladoLogico === 'verso';
      const idxSku = usarPaletaSku && pos.sku ? skusUnicos.indexOf(pos.sku) : -1;
      const corSku = idxSku >= 0 ? paletaSku[idxSku % paletaSku.length] : null;
      const fill = ehBranco ? '#ffffff' : (ehReservado ? '#f8e1e4' : (corSku ? corSku[0] : (ehVerso ? '#cfe2f3' : '#d5e4b0')));
      const stroke = ehReservado ? '#c43e4f' : (corSku ? corSku[1] : (ehVerso ? '#2c6aa0' : '#4a5c3f'));
      partes.push(`<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" fill="#e8ecd8" opacity="0.55" />`);
      partes.push(`<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" fill="${fill}" stroke="${stroke}" stroke-width="0.45"${ehBranco ? ' stroke-dasharray="2 1.5"' : ''} />`);
      const rotulo = ehBranco
        ? 'BRANCO'
        : (ehReservado ? 'RESERV.' : (usarPaletaSku && pos.sku
          ? `${pos.sku}`
          : (pos.sku && pos.sku !== 'A'
            ? `${pos.sku}`
            : (pos.folio != null ? `p${pos.folio}` : `${ehVerso ? 'B' : 'A'}·p${pos.paginaFonte || pos.indiceLeitura || 1}`))));
      const angTotal = (pos.angulo || 0) + (pos.compensacao?.bottlingDeg || 0);
      partes.push(svgSetaCabeca(c.x + c.w / 2, c.y + c.h / 2, Math.min(c.w, c.h) * 0.34, angTotal, stroke, rotulo));
    }

    // Zonas de segurança (ex.: Wire-o / Espiral)
    for (const z of marcas?.zonasSeguranca || []) {
      partes.push(`<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="rgba(217,91,106,0.22)" stroke="#c13244" stroke-width="0.45" stroke-dasharray="2 1" />`);
    }

    // Sobreposição do verso sobre a frente (conferência visual de casamento frente/verso)
    if (opcoes.sobreporVerso && opcoes.sobreporVerso.posicoes) {
      const eixo = forma.eixoVirada || 'lateral';
      for (const pv of opcoes.sobreporVerso.posicoes) {
        const c = pv.caixaCorte;
        // Projeta o verso de volta para o sistema da frente para conferir alinhamento de cada cartão
        const projX = eixo === 'lateral' ? (sw - c.x - c.w) : c.x;
        const projY = eixo === 'topo_pe' ? (sh - c.y - c.h) : c.y;
        partes.push(`<rect x="${projX}" y="${projY}" width="${c.w}" height="${c.h}" fill="rgba(44,106,160,0.22)" stroke="#1f5f99" stroke-width="0.6" stroke-dasharray="2.5 1.5" />`);
        partes.push(svgSetaCabeca(projX + c.w / 2 + Math.min(c.w, 16) * 0.22, projY + c.h / 2, Math.min(c.w, c.h) * 0.26, pv.angulo || 0, '#1f5f99', `V·p${pv.folio ?? pv.paginaFonte ?? 2}`));
      }
    }

    // Eixo de virada / divisão central
    if (marcas?.eixoCentral) {
      const e = marcas.eixoCentral;
      partes.push(`<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="#d95b6a" stroke-width="0.7" stroke-dasharray="4 2" />`);
    } else if (opcoes.sobreporVerso) {
      if (forma.eixoVirada === 'topo_pe') {
        partes.push(`<line x1="0" y1="${sh / 2}" x2="${sw}" y2="${sh / 2}" stroke="#d95b6a" stroke-width="0.7" stroke-dasharray="4 2" />`);
      } else {
        partes.push(`<line x1="${sw / 2}" y1="0" x2="${sw / 2}" y2="${sh}" stroke="#d95b6a" stroke-width="0.7" stroke-dasharray="4 2" />`);
      }
    }

    // Marcas de dobra, escada de alceamento, corte, miras, barra CMYK e slug
    if (marcas) {
      for (const db of marcas.marcasDobra || []) {
        if (db.linhaInterna) {
          const li = db.linhaInterna;
          partes.push(`<line x1="${li[0]}" y1="${li[1]}" x2="${li[2]}" y2="${li[3]}" stroke="#1f66b0" stroke-width="0.45" stroke-dasharray="3 2" />`);
        }
        for (const tst of db.testemunhas || []) {
          partes.push(`<line x1="${tst[0]}" y1="${tst[1]}" x2="${tst[2]}" y2="${tst[3]}" stroke="#1f66b0" stroke-width="0.4" stroke-dasharray="2 1" />`);
        }
      }
      if (marcas.alceamento) {
        const al = marcas.alceamento;
        partes.push(`<rect x="${al.x}" y="${al.y}" width="${al.w}" height="${al.h}" fill="#171713" />`);
      }
      for (const l of marcas.linhas || []) {
        partes.push(`<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="#171713" stroke-width="0.35" />`);
      }
      for (const m of marcas.miras || []) {
        const d = m[2] * 1.6;
        partes.push(`<circle cx="${m[0]}" cy="${m[1]}" r="${m[2]}" fill="none" stroke="#171713" stroke-width="0.35" />`);
        partes.push(`<line x1="${m[0] - d}" y1="${m[1]}" x2="${m[0] + d}" y2="${m[1]}" stroke="#171713" stroke-width="0.35" />`);
        partes.push(`<line x1="${m[0]}" y1="${m[1] - d}" x2="${m[0]}" y2="${m[1] + d}" stroke="#171713" stroke-width="0.35" />`);
      }
      for (const b of marcas.escala || []) {
        partes.push(`<rect x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" fill="${cmykParaCss(b[4], b[5], b[6], b[7])}" />`);
      }
      if (marcas.slug) {
        partes.push(`<text x="${marcas.slug.caixa[0]}" y="${marcas.slug.caixa[3] - 0.6}" font-size="2.6" font-family="monospace" fill="#171713">${esc(marcas.slug.texto)}</text>`);
      }
    }

    partes.push('</svg>');
    return partes.join('');
  }

  function gerarRelatorioImposicao(planoV2, opcoes = {}) {
    if (!planoV2 || planoV2.versaoContrato !== 2) {
      throw new TypeError('Plano Folha v2 inválido para geração de relatório.');
    }
    const formas = planoV2.formas || [];
    const estiloMeta = v2.ESTILOS_TRABALHO[planoV2.maquina?.estiloTrabalho] || v2.ESTILOS_TRABALHO.single;
    const planosCorte = planoV2.planoCortes?.length ? planoV2.planoCortes : v2.gerarPlanoCortes(planoV2);
    const verificacaoPdf = opcoes.verificacaoPdf || null;

    const brancosIntencionais = [];
    const facesOmitidas = [];
    if (planoV2.maquina?.estiloTrabalho === 'single') {
      facesOmitidas.push({ formaId: formas[0]?.id || 'F01', lado: 'verso', motivo: 'Estilo Uma face — verso não impresso.' });
    }
    for (const fm of formas) {
      for (const fc of fm.faces || []) {
        for (const p of fc.posicoes || []) {
          if (p.tipoConteudo === 'branco_intencional') {
            brancosIntencionais.push({ formaId: fm.id, faceId: fc.id, posicaoId: p.id });
          }
        }
      }
    }

    const blocosFormasHtml = formas.map(fm => {
      const facesHtml = (fm.faces || []).map(fc => {
        const mFace = planoV2.marcasPorFace?.[fc.id] || null;
        const svg = renderizarMiniaturaSvg(fm, fc, mFace, { larguraPx: 300 });
        return `<figure class="card-face"><figcaption><strong>${esc(fc.nome)}</strong> · ${fc.posicoes.length} pose(s)</figcaption>${svg}</figure>`;
      });
      if (fm.faces?.length === 2) {
        const mFrente = planoV2.marcasPorFace?.[fm.faces[0].id] || null;
        const svgSob = renderizarMiniaturaSvg(fm, fm.faces[0], mFrente, { larguraPx: 300, sobreporVerso: fm.faces[1] });
        facesHtml.push(`<figure class="card-face"><figcaption><strong>${esc(fm.id)} · Verso sobreposto à frente</strong> · Eixo ${esc(fm.eixoVirada)}</figcaption>${svgSob}</figure>`);
      }
      return `<section class="bloco"><h2>Forma ${esc(fm.id)} · ${num(fm.dimensoes.sw)} × ${num(fm.dimensoes.sh)} mm</h2><div class="grade-faces">${facesHtml.join('')}</div></section>`;
    }).join('');

    const linhasPosicoes = [];
    for (const fm of formas) {
      for (const fc of fm.faces || []) {
        for (const p of fc.posicoes || []) {
          const compInfo = p.compensacao && (p.compensacao.creepX || p.compensacao.creepY || p.compensacao.bottlingDeg)
            ? ` · creep ${num(p.compensacao.creepX)}/${num(p.compensacao.creepY)} mm · bott ${num(p.compensacao.bottlingDeg, 3)}°`
            : '';
          linhasPosicoes.push(
            `<tr><td>${esc(fm.id)}</td><td>${esc(fc.lado)}</td><td><code>${esc(p.id)}</code></td>` +
            `<td>${esc(p.tipoConteudo)}</td><td>${esc(p.fonteId || p.sku || '—')}</td><td>${p.folio ?? p.paginaFonte ?? '—'}</td>` +
            `<td>${esc(p.caixaUtil || '—')}</td><td>${num(p.caixaCorte.x)}, ${num(p.caixaCorte.y)}</td>` +
            `<td>${num(p.caixaCorte.w)} × ${num(p.caixaCorte.h)}</td><td>${p.angulo}°${esc(compInfo)}</td></tr>`
          );
        }
      }
    }

    const linhasCortes = [];
    for (const pc of planosCorte) {
      for (const passo of pc.passos) {
        linhasCortes.push(
          `<tr><td>${esc(pc.formaId)}</td><td>${passo.ordem}</td><td>${esc(passo.eixo.toUpperCase())}</td>` +
          `<td>${num(passo.coordenadaMm, 3)} mm</td><td>${esc(passo.descricao)}</td>` +
          `<td>${passo.temMarca ? 'Sim' : '<strong>Sem marca</strong>'}</td></tr>`
        );
      }
    }

    const linhasDiag = (planoV2.diagnosticos || []).map(d =>
      `<li><strong>[${esc(d.gravidade || 'info')}] ${esc(d.codigo || '')}</strong> — ${esc(d.mensagem)}</li>`
    ).join('') || '<li>Nenhuma ocorrência registrada no planejamento.</li>';

    const ed = planoV2.editorial || null;
    const blocoEditorialHtml = ed
      ? `<section class="bloco"><h2>Plano editorial e cadernos (Fase F2)</h2>` +
        `<p>Padrão de dobra: <strong>${esc(ed.padraoDobra?.id)} (${esc(ed.padraoDobra?.nome)})</strong> · ` +
        `Acabamento: <strong>${esc(ed.encadernacao)}</strong> (${esc(ed.ladoEncadernacao)}) · ` +
        `Páginas: <strong>${ed.paginasOriginais}</strong> (+${ed.brancosAdicionados} branco(s)) · ` +
        `Lombada: <strong>${num(ed.lombada?.valorMm, 2)} mm</strong> · ` +
        `Creep H/V: <strong>${num(ed.shingling?.totalHorizontalMm, 3)} / ${num(ed.shingling?.totalVerticalMm, 3)} mm</strong>` +
        (ed.zonaFuracaoMm ? ` · Zona furação Wire-o: <strong>${num(ed.zonaFuracaoMm, 2)} mm</strong>` : '') +
        `</p>` +
        `<table><thead><tr><th>Ordem</th><th>Forma</th><th>Seção</th><th>Dobra</th><th>Fólios</th><th>Degrau alceamento</th></tr></thead>` +
        `<tbody>${(ed.mapaAlceamento || []).map(m =>
          `<tr><td>${m.ordemAlceamento}</td><td>${esc(m.formaId)}</td><td>${esc(m.secaoId)}</td><td>${esc(m.padraoDobra)}</td>` +
          `<td>${m.folioInicio ?? '—'}–${m.folioFim ?? '—'}</td><td>${m.escadaAlceamento ? esc(m.escadaAlceamento.texto + ' @ Y=' + num(m.escadaAlceamento.y, 1) + 'mm') : '—'}</td></tr>`
        ).join('')}</tbody></table></section>`
      : '';

    const rep = planoV2.repeticao || null;
    const blocoRepeticaoHtml = rep
      ? `<section class="bloco"><h2>Repetição e rótulos (R09)</h2>` +
        `<p>Grade: <strong>${rep.colunas} × ${rep.linhas}</strong> · Passo X/Y: <strong>${num(rep.passoX, 2)} / ${num(rep.passoY, 2)} mm</strong> · ` +
        `Escalonamento: <strong>${esc(rep.escalonamento?.eixo || 'nenhum')} (${num(rep.escalonamento?.deslocamentoMm || 0, 2)} mm)</strong> · ` +
        `Rotação alternada: <strong>${rep.rotacaoAlternada ? 'Sim' : 'Não'}</strong> · ` +
        `Preenchimento: <strong>${esc(rep.modoPreenchimento)}</strong> · ` +
        `Contagem por SKU: <strong>${esc(Object.entries(rep.contagemPorSku || {}).map(([k, v]) => `${k}=${v}`).join(', '))}</strong>` +
        (rep.bloqueadas?.length ? ` · Células bloqueadas: <strong>${rep.bloqueadas.length}</strong>` : '') + `</p></section>`
      : '';

    const matriz = opcoes.matrizChapas || null;
    const blocoVersoesHtml = matriz
      ? `<section class="bloco"><h2>Versões de conteúdo e matriz de chapas (R20)</h2>` +
        `<p>Base compartilhada: <strong>${esc((matriz.canaisBaseComum || []).join(', '))}</strong> (${matriz.chapasBaseComum} chapa(s)) · ` +
        `Chapas de troca: <strong>${matriz.totalChapasTroca}</strong> · Total efetivo: <strong>${matriz.totalChapasEfetivas}</strong> · ` +
        `Economia: <strong>${matriz.chapasEconomizadas} chapa(s)</strong></p>` +
        `<table><thead><tr><th>Versão</th><th>Tiragem</th><th>Formas</th><th>Base</th><th>Troca</th><th>Chapas troca</th></tr></thead>` +
        `<tbody>${(matriz.versoes || []).map(vr =>
          `<tr><td>${esc(vr.nome)}</td><td>${vr.tiragem}</td><td>${esc((vr.formasIds || []).join(', '))}</td>` +
          `<td>${esc((vr.canaisCompartilhados || []).join(', '))}</td><td>${esc((vr.canaisEspecificos || []).join(', '))}</td><td>${vr.chapasEspecificasGeradas}</td></tr>`
        ).join('')}</tbody></table></section>`
      : '';

    const csDados = opcoes.corteEmpilhamento || null;
    const blocoCutStackHtml = csDados
      ? `<section class="bloco"><h2>Corte e empilhamento · Cut &amp; Stack (T09)</h2>` +
        `<p>Registros: <strong>${csDados.totalRegistros}</strong> · Grade: <strong>${csDados.colunas} × ${csDados.linhas}</strong> (${csDados.pilhas} pilhas) · ` +
        `Folhas: <strong>${csDados.totalFolhas}</strong> · Sentido: <strong>${esc(csDados.sentidoEmpilhamento)}</strong></p>` +
        `<p>Primeira folha: <code>${esc((csDados.primeiraFolha?.frente || []).map(p => p.registroTexto || 'BR').join(' · '))}</code> · ` +
        `Última folha: <code>${esc((csDados.ultimaFolha?.frente || []).map(p => p.registroTexto || 'BR').join(' · '))}</code></p></section>`
      : '';

    const gang = planoV2.gang || null;
    const blocoGangHtml = gang
      ? `<section class="bloco"><h2>Gang automático guilhotinável (R11 · T10)</h2>` +
        `<p>SKUs: <strong>${gang.totalSkus}</strong> · Formas: <strong>${gang.totalFormas}</strong> · Folhas: <strong>${gang.totalFolhas}</strong> · ` +
        `Custo total: <strong>R$ ${num(gang.custoTotal, 2)}</strong> (separado: R$ ${num(gang.custoSeparadoBaseline, 2)} · economia: <strong>R$ ${num(gang.economiaVsSeparado, 2)}</strong>) · ` +
        `Guilhotinável: <strong>${gang.guilhotinavel ? 'Sim' : 'Não'}</strong></p>` +
        `<p>${esc(gang.decisao || '')}</p>` +
        `<table><thead><tr><th>SKU</th><th>Forma</th><th>Poses</th><th>Tiragem pedida</th><th>Produzido</th><th>Sobra (un.)</th><th>Sobra (%)</th></tr></thead>` +
        `<tbody>${(gang.skus || []).map(s =>
          `<tr><td><strong>${esc(s.skuId)}</strong></td><td>${esc(s.formaId)}</td><td>${s.poses}</td><td>${s.tiragemPedida}</td><td>${s.tiragemProduzida}</td><td>${s.sobraUnidades}</td><td>${num(s.sobraPct, 2)}%</td></tr>`
        ).join('')}</tbody></table></section>`
      : '';

    const conectoresGerados = opcoes.conectoresGerados || null;
    const blocoConectoresHtml = Array.isArray(conectoresGerados) && conectoresGerados.length
      ? `<section class="bloco"><h2>Conectores industriais (R13 · R14) / Fluxo (R19)</h2>` +
        `<table><thead><tr><th>Conector</th><th>Arquivo</th><th>Status de homologação</th></tr></thead>` +
        `<tbody>${conectoresGerados.map(c =>
          `<tr><td>${esc(c.tipo)}</td><td><code>${esc(c.arquivo)}</code></td><td>${esc(c.status)}</td></tr>`
        ).join('')}</tbody></table></section>`
      : '';

    const rot = planoV2.rotativa || null;
    const blocoRotativaHtml = rot
      ? `<section class="bloco"><h2>Rotativa multibobina e crescimento de banda (R16 · R17 · T12)</h2>` +
        `<p>Cutoff: <strong>${num(rot.cutoffMm, 1)} mm</strong> · Dobradeira: <strong>${esc(rot.modoDobradeira)}</strong> · ` +
        `Bobinas: <strong>${rot.totalBobinas}</strong> · Fitas reunidas: <strong>${rot.totalFitas}</strong> · ` +
        `Revoluções: <strong>${rot.revolucoes}</strong> · Consumo: <strong>${num(rot.totalMetrosLineares, 1)} m (${num(rot.totalPesoKg, 1)} kg)</strong></p>` +
        `<table><thead><tr><th>Ordem</th><th>Bobina</th><th>Fita</th><th>Forma</th><th>Fólios</th><th>Barra inversão</th></tr></thead>` +
        `<tbody>${(rot.reuniaoDobradeira || []).map(r =>
          `<tr><td>${r.ordemReuniao}</td><td>${esc(r.bobinaId)}</td><td>${esc(r.fitaId)}</td><td>${esc(r.formaId)}</td><td>${r.folioInicio}–${r.folioFim}</td><td>${r.barraInversao ? 'Sim' : 'Direta'}</td></tr>`
        ).join('')}</tbody></table></section>`
      : '';

    const mos = opcoes.mosaicoMidia || null;
    const blocoMosaicoHtml = mos
      ? `<section class="bloco"><h2>Mosaico / Tiling de mídia (R15)</h2>` +
        `<p>Arte: <strong>${num(mos.arteOriginalMm.w, 1)} × ${num(mos.arteOriginalMm.h, 1)} mm</strong> · ` +
        `Mídia: <strong>${num(mos.midiaMm.w, 1)} × ${num(mos.midiaMm.h, 1)} mm</strong> · ` +
        `Sobreposição: <strong>${num(mos.sobreposicaoMm, 1)} mm</strong> · ` +
        `Grade: <strong>${mos.grade.colunas} × ${mos.grade.linhas} (${mos.grade.totalPaineis} painéis · ${num(mos.areaTotalMidiaM2, 2)} m²)</strong></p></section>`
      : '';

    const mc = opcoes.mapeamentoCanais || null;
    const blocoCanaisHtml = mc
      ? `<section class="bloco"><h2>Mapeamento de canais e separações (R20)</h2>` +
        `<p>Chapas base: <strong>${esc((mc.chapasBase || []).join(', '))}</strong> · Não imprimíveis (faca/técnico): <strong>${esc((mc.naoImprimiveis || []).join(', ') || 'nenhum')}</strong></p></section>`
      : '';

    const leg = planoV2.origemLegado || null;
    const blocoLegadoHtml = leg
      ? `<section class="bloco"><h2>Auditoria de migração legada (R18)</h2>` +
        `<p>Formato: <strong>${esc(leg.formato)}</strong> · Homologação: <strong>${esc(leg.homologacaoLegado || 'pendente')}</strong>` +
        (leg.camposNaoSuportados?.length ? ` · Campos ignorados: <code>${esc(leg.camposNaoSuportados.join(', '))}</code>` : '') +
        `</p></section>`
      : '';

    const blocoVerifHtml = verificacaoPdf
      ? `<section class="bloco"><h2>Verificação do PDF exportado</h2>` +
        `<p>Bloqueia produção: <strong>${verificacaoPdf.bloqueiaProducao ? 'SIM' : 'NÃO'}</strong> · ` +
        `Conformidade PDF/X: <strong>${esc(verificacaoPdf.conformidadePdfX?.status || 'nao_verificado')}</strong> · ` +
        `Separações especiais: <strong>${esc((verificacaoPdf.inspecao?.tintasEspeciais || []).join(', ') || 'nenhuma')}</strong> · ` +
        `Registro (/All): <strong>${verificacaoPdf.inspecao?.temRegistro ? 'Sim' : 'Não'}</strong> · ` +
        `Sobreimpressão: <strong>${verificacaoPdf.inspecao?.sobreimpressao?.ativa ? 'Sim' : 'Não'}</strong></p>` +
        `<ul>${(verificacaoPdf.ocorrencias || []).map(o => `<li><strong>[${esc(o.gravidade)}] ${esc(o.codigo)}</strong> — ${esc(o.mensagem)}</li>`).join('')}</ul></section>`
      : '';

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Relatório de Imposição · OS ${esc(planoV2.trabalho.os)}</title>
<style>
  body { font-family: "Space Grotesk", "Segoe UI", system-ui, sans-serif; color: #181a1f; background: #fff; margin: 24px; font-size: 12px; line-height: 1.45; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #181a1f; padding-bottom: 12px; margin-bottom: 16px; }
  .marca { display: inline-block; background: #f0c419; color: #16181d; font-weight: 800; padding: 3px 8px; border-radius: 4px; margin-right: 8px; }
  h1 { margin: 0; font-size: 18px; }
  h2 { margin: 0 0 8px; font-size: 14px; border-bottom: 1px solid #d4d8e0; padding-bottom: 4px; }
  .meta { font-family: monospace; font-size: 11px; color: #464c5a; }
  .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 16px; }
  .kpi { border: 1px solid #d4d8e0; border-radius: 6px; padding: 8px; }
  .kpi dt { font-size: 10px; text-transform: uppercase; color: #5c6370; }
  .kpi dd { margin: 2px 0 0; font-weight: 700; font-size: 13px; }
  .bloco { margin-bottom: 18px; page-break-inside: avoid; }
  .grade-faces { display: flex; flex-wrap: wrap; gap: 12px; }
  .card-face { margin: 0; border: 1px solid #d4d8e0; border-radius: 6px; padding: 8px; background: #fafaf8; }
  .card-face figcaption { font-size: 11px; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border: 1px solid #d4d8e0; padding: 4px 6px; text-align: left; }
  th { background: #f2f4f7; }
  code { font-family: monospace; font-size: 10.5px; }
  .assinaturas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 24px; }
  .assinatura { border-top: 1px solid #181a1f; padding-top: 6px; font-size: 11px; color: #464c5a; }
</style>
</head>
<body>
<header>
  <div>
    <h1><span class="marca">IBD</span>Relatório de Imposição · OS ${esc(planoV2.trabalho.os)}</h1>
    <div class="meta">Cliente: ${esc(planoV2.trabalho.cliente || '—')} · Estado: ${esc(planoV2.trabalho.estado)} · Aprovação: ${planoV2.trabalho.aprovacao ? esc(planoV2.trabalho.aprovacao.aprovador + ' em ' + planoV2.trabalho.aprovacao.aprovadoEm) : 'Pendente'}</div>
  </div>
  <div class="meta">
    Rev. ${planoV2.trabalho.revisao} · Contrato v${planoV2.versaoContrato} (${esc(planoV2.versaoEsquema)})<br/>
    Hash: <code>${esc((planoV2.trabalho.hashPlano || '').slice(0, 16))}</code>
  </div>
</header>

<dl class="kpis">
  <div class="kpi"><dt>Papel / Folha</dt><dd>${num(planoV2.papel.largura)} × ${num(planoV2.papel.altura)} mm</dd></div>
  <div class="kpi"><dt>Estilo de trabalho</dt><dd>${esc(estiloMeta.nome)}</dd></div>
  <div class="kpi"><dt>Pinça / Borda</dt><dd>${num(planoV2.maquina.pinca)} mm (${esc(planoV2.maquina.pincaLado)})</dd></div>
  <div class="kpi"><dt>Tiragem / Folhas</dt><dd>${planoV2.trabalho.tiragem} un. · ${planoV2.resultadoMotor?.total ?? gang?.totalFolhas ?? rot?.revolucoes ?? formas.length} ${(planoV2.resultadoMotor?.total || gang?.totalFolhas) ? 'folhas' : (rot ? 'rev.' : 'forma(s)')}</dd></div>
</dl>

${blocosFormasHtml}
${blocoEditorialHtml}
${blocoRepeticaoHtml}
${blocoGangHtml}
${blocoRotativaHtml}
${blocoMosaicoHtml}
${blocoCanaisHtml}
${blocoLegadoHtml}
${blocoVersoesHtml}
${blocoCutStackHtml}
${blocoConectoresHtml}

<section class="bloco">
  <h2>Mapa de posições (${linhasPosicoes.length})</h2>
  <table>
    <thead><tr><th>Forma</th><th>Face</th><th>ID Posição</th><th>Tipo</th><th>Fonte / SKU</th><th>Pág.</th><th>Caixa</th><th>X, Y (mm)</th><th>L × A (mm)</th><th>Âng. / Comp.</th></tr></thead>
    <tbody>${linhasPosicoes.join('')}</tbody>
  </table>
</section>

<section class="bloco">
  <h2>Plano de cortes guilhotináveis</h2>
  <table>
    <thead><tr><th>Forma</th><th>#</th><th>Eixo</th><th>Coord.</th><th>Descrição</th><th>Testemunha</th></tr></thead>
    <tbody>${linhasCortes.join('')}</tbody>
  </table>
</section>

<section class="bloco">
  <h2>Ocorrências, brancos e faces omitidas</h2>
  <p>Brancos intencionais: <strong>${brancosIntencionais.length}</strong> · Faces omitidas: <strong>${facesOmitidas.length}</strong></p>
  <ul>${linhasDiag}</ul>
</section>

${blocoVerifHtml}

<div class="assinaturas">
  <div class="assinatura">Pré-impressão · conferência digital</div>
  <div class="assinatura">Impressão · registro, virada e chapas</div>
  <div class="assinatura">Acabamento · corte, leitura e frente/verso</div>
</div>
</body>
</html>`;

    return {
      html,
      dados: {
        os: planoV2.trabalho.os,
        revisao: planoV2.trabalho.revisao,
        hashPlano: planoV2.trabalho.hashPlano,
        estado: planoV2.trabalho.estado,
        aprovacao: planoV2.trabalho.aprovacao,
        estiloTrabalho: planoV2.maquina.estiloTrabalho,
        eixoVirada: planoV2.maquina.eixoVirada,
        totalFormas: formas.length,
        totalPosicoes: linhasPosicoes.length,
        brancosIntencionais,
        facesOmitidas,
        planosCorte,
        editorial: ed ? { padraoDobra: ed.padraoDobra?.id, lombadaMm: ed.lombada?.valorMm, mapaAlceamento: ed.mapaAlceamento } : null,
        repeticao: rep ? { contagemPorSku: rep.contagemPorSku, bloqueadas: rep.bloqueadas?.length || 0 } : null,
        gang: gang ? { totalFormas: gang.totalFormas, totalFolhas: gang.totalFolhas, custoTotal: gang.custoTotal, economiaVsSeparado: gang.economiaVsSeparado } : null,
        rotativa: rot ? { cutoffMm: rot.cutoffMm, totalBobinas: rot.totalBobinas, totalFitas: rot.totalFitas, revolucoes: rot.revolucoes } : null,
        mosaicoMidia: mos ? { totalPaineis: mos.grade.totalPaineis } : null,
        mapeamentoCanais: mc ? { chapasBase: mc.chapasBase, naoImprimiveis: mc.naoImprimiveis } : null,
        origemLegado: leg,
        conectoresGerados: conectoresGerados || [],
        matrizChapas: matriz,
        corteEmpilhamento: csDados ? { totalRegistros: csDados.totalRegistros, totalFolhas: csDados.totalFolhas } : null,
        verificacaoPdf
      }
    };
  }

  function gerarManifestoEmissao(planoV2, opcoes = {}) {
    const agora = opcoes.agora || new Date().toISOString();
    return {
      versaoManifesto: 1,
      versaoContrato: planoV2.versaoContrato,
      versaoEsquema: planoV2.versaoEsquema,
      revisaoMotor: planoV2.revisaoMotor,
      os: planoV2.trabalho.os,
      revisaoPlano: planoV2.trabalho.revisao,
      hashPlano: planoV2.trabalho.hashPlano,
      aprovacao: planoV2.trabalho.aprovacao,
      emitidoEm: agora,
      operador: opcoes.operador || 'operador',
      presetPdf: opcoes.presetPdf || null,
      equipamento: planoV2.maquina?.nome || null,
      avisosAceitos: opcoes.avisosAceitos || [],
      arquivos: opcoes.arquivos || [],
      verificacaoPdf: opcoes.verificacaoPdf || null
    };
  }

  return {
    renderizarMiniaturaSvg,
    gerarRelatorioImposicao,
    gerarManifestoEmissao
  };
});
