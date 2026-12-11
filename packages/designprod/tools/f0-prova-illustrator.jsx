/**
 * Prova técnica F0 para Adobe Illustrator desktop (ExtendScript ES3).
 *
 * Objetivo:
 *  1) Prova T05: colocar a página 3 de um PDF multipágina com caixas deslocadas
 *     sem diálogo, aplicar máscara e rotação (0° e 90°), salvar o AI, fechar,
 *     reabrir o AI e conferir se dimensões/posição/página permanecem íntegras,
 *     exportando o PDF para inspeção posterior via tools/verificar-pdf.mjs.
 *  2) Prova T04: montar cartão frente e verso assimétrico em T8 (238 × 328 mm),
 *     gerar 2 pranchetas identificadas (Frente e Verso com reflexão lateral),
 *     guias não imprimíveis, marcas em Registro nativo, salvar AI e exportar PDF.
 *
 * Uso no Illustrator:
 *  1. Gere as amostras: node tools/verificar-pdf.mjs --gerar-amostras ./amostras-f0
 *  2. No Illustrator: Arquivo > Scripts > Outro script > tools/f0-prova-illustrator.jsx
 *  3. Selecione a pasta ./amostras-f0 e confira o arquivo relatorio-prova-f0.json.
 */
#target illustrator

(function () {
  var PT = 72 / 25.4;

  function escaparJson(s) {
    return '"' + String(s)
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n') + '"';
  }

  function serializarJson(v) {
    if (v === null || v === undefined) return 'null';
    var t = typeof v;
    if (t === 'number') return isFinite(v) ? String(v) : 'null';
    if (t === 'boolean') return v ? 'true' : 'false';
    if (t === 'string') return escaparJson(v);
    var i, partes = [];
    if (v instanceof Array) {
      for (i = 0; i < v.length; i++) partes.push(serializarJson(v[i]));
      return '[' + partes.join(',') + ']';
    }
    for (var k in v) {
      if (v.hasOwnProperty(k)) partes.push(escaparJson(k) + ':' + serializarJson(v[k]));
    }
    return '{' + partes.join(',') + '}';
  }

  function arred4(n) {
    return Math.round(n * 10000) / 10000;
  }

  function corRegistro(doc) {
    for (var i = 0; i < doc.spots.length; i++) {
      if (doc.spots[i].colorType === ColorModel.REGISTRATION) {
        var cor = new SpotColor();
        cor.spot = doc.spots[i];
        cor.tint = 100;
        return cor;
      }
    }
    throw Error('Amostra de Registro nativa não encontrada no documento CMYK.');
  }

  function colocarSemDialogo(doc, destino, arquivo, pagina, tipoCaixa) {
    var prefs = app.preferences.PDFFileOptions;
    var caixaAnt = prefs.pDFCropToBox;
    var paginaAnt = prefs.pageToOpen;
    var nivelAnt = app.userInteractionLevel;
    try {
      app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
      prefs.pDFCropToBox = tipoCaixa;
      prefs.pageToOpen = pagina;
      var item = destino.placedItems.add();
      item.file = arquivo;
      return item;
    } finally {
      try { prefs.pDFCropToBox = caixaAnt; prefs.pageToOpen = paginaAnt; } catch (_) {}
      try { app.userInteractionLevel = nivelAnt; } catch (_) {}
    }
  }

  function medirGrupoEmFolha(grupo, rect) {
    var b = grupo.geometricBounds;
    return {
      nome: grupo.name,
      xMm: arred4((b[0] - rect[0]) / PT),
      yMm: arred4((rect[1] - b[1]) / PT),
      wMm: arred4((b[2] - b[0]) / PT),
      hMm: arred4((b[1] - b[3]) / PT)
    };
  }

  function executarProvaT05(pasta) {
    var pdfOrigem = new File(pasta.fsName + '/T05-multipagina-caixas-deslocadas.pdf');
    if (!pdfOrigem.exists) throw Error('Arquivo T05-multipagina-caixas-deslocadas.pdf não encontrado na pasta.');

    var sw = 238, sh = 328;
    var doc = app.documents.add(DocumentColorSpace.CMYK, sw * PT, sh * PT);
    var rect = doc.artboards[0].artboardRect;
    doc.artboards[0].name = 'F0-T05 · Página 3';
    var camadaArte = doc.layers[0];
    camadaArte.name = 'Imposição · Arte';

    var mestre = colocarSemDialogo(doc, camadaArte, pdfOrigem, 3, PDFBoxType.PDFBLEEDBOX);
    var mb = mestre.geometricBounds;
    var origemMm = { wMm: arred4((mb[2] - mb[0]) / PT), hMm: arred4((mb[1] - mb[3]) / PT) };

    var posicoes = [
      { id: 'T05-pos1-0deg', x: 20, y: 30, w: 90, h: 50, ang: 0 },
      { id: 'T05-pos2-90deg', x: 140, y: 30, w: 50, h: 90, ang: 90 }
    ];
    var sangria = 3;
    var medidasAntes = [];
    for (var i = 0; i < posicoes.length; i++) {
      var p = posicoes[i];
      var grp = camadaArte.groupItems.add();
      grp.name = '[' + p.id + '] pág. 3 · BleedBox';
      var copia = mestre.duplicate(grp, ElementPlacement.PLACEATEND);
      if (p.ang) copia.rotate(-p.ang, true, true, true, true, Transformation.CENTER);
      var cb = copia.geometricBounds;
      copia.translate(
        rect[0] + (p.x + p.w / 2) * PT - (cb[0] + cb[2]) / 2,
        rect[1] - (p.y + p.h / 2) * PT - (cb[1] + cb[3]) / 2
      );
      var masc = grp.pathItems.rectangle(
        rect[1] - (p.y - sangria) * PT,
        rect[0] + (p.x - sangria) * PT,
        (p.w + 2 * sangria) * PT,
        (p.h + 2 * sangria) * PT
      );
      masc.filled = false;
      masc.stroked = false;
      masc.clipping = true;
      masc.zOrder(ZOrderMethod.BRINGTOFRONT);
      grp.clipped = true;
      medidasAntes.push(medirGrupoEmFolha(grp, rect));
    }
    mestre.remove();

    var arqAi = new File(pasta.fsName + '/F0-T05-pagina3.ai');
    var aiOpts = new IllustratorSaveOptions();
    aiOpts.pdfCompatible = true;
    doc.saveAs(arqAi, aiOpts);

    var arqPdf = new File(pasta.fsName + '/F0-T05-pagina3.pdf');
    var pdfOpts = new PDFSaveOptions();
    pdfOpts.artboardRange = '1';
    doc.saveAs(arqPdf, pdfOpts);
    doc.close(SaveOptions.DONOTSAVECHANGES);

    // Reabrir o AI salvo e re-medir posições e dimensões
    var docReaberto = app.open(arqAi);
    var rectReaberto = docReaberto.artboards[0].artboardRect;
    var medidasDepois = [];
    var desvioMaxMm = 0;
    var grupos = docReaberto.layers[0].groupItems;
    for (var g = 0; g < grupos.length; g++) {
      var m = medirGrupoEmFolha(grupos[g], rectReaberto);
      medidasDepois.push(m);
    }
    for (var a = 0; a < medidasAntes.length; a++) {
      for (var d = 0; d < medidasDepois.length; d++) {
        if (medidasAntes[a].nome === medidasDepois[d].nome) {
          var dx = Math.abs(medidasAntes[a].xMm - medidasDepois[d].xMm);
          var dy = Math.abs(medidasAntes[a].yMm - medidasDepois[d].yMm);
          var dw = Math.abs(medidasAntes[a].wMm - medidasDepois[d].wMm);
          var dh = Math.abs(medidasAntes[a].hMm - medidasDepois[d].hMm);
          var mx = Math.max(dx, dy, dw, dh);
          if (mx > desvioMaxMm) desvioMaxMm = mx;
        }
      }
    }
    docReaberto.close(SaveOptions.DONOTSAVECHANGES);

    return {
      arquivoOrigem: pdfOrigem.fsName,
      arquivoAi: arqAi.fsName,
      arquivoPdf: arqPdf.fsName,
      tamanhoOrigemBleedBoxMm: origemMm,
      medidasAntesReabrir: medidasAntes,
      medidasDepoisReabrir: medidasDepois,
      desvioMaximoReaberturaMm: arred4(desvioMaxMm),
      conferenciaVisualObrigatoria: 'Abra F0-T05-pagina3.ai e F0-T05-pagina3.pdf e confirme as 3 barras verticais da Página 3 (não 1 barra da Página 1).'
    };
  }

  function executarProvaT04(pasta) {
    var pdfOrigem = new File(pasta.fsName + '/T04-cartao-frente-verso-assimetrico.pdf');
    if (!pdfOrigem.exists) throw Error('Arquivo T04-cartao-frente-verso-assimetrico.pdf não encontrado na pasta.');

    var sw = 238, sh = 328, w = 90, h = 50, sangria = 3;
    var doc = app.documents.add(DocumentColorSpace.CMYK, sw * PT, sh * PT);
    var rFrente = doc.artboards[0].artboardRect;
    doc.artboards[0].name = 'F01 · Frente';
    var dxAb = (sw + 20) * PT;
    var abVerso = doc.artboards.add([rFrente[0] + dxAb, rFrente[1], rFrente[2] + dxAb, rFrente[3]]);
    abVerso.name = 'F01 · Verso';
    var rVerso = abVerso.artboardRect;

    var camadaArte = doc.layers[0];
    camadaArte.name = 'Imposição · Arte';
    var camadaGuias = doc.layers.add();
    camadaGuias.name = 'Imposição · Guias';
    camadaGuias.printable = false;
    var camadaMarcas = doc.layers.add();
    camadaMarcas.name = 'Imposição · Marcas técnicas';
    var reg = corRegistro(doc);

    var mestreF = colocarSemDialogo(doc, camadaArte, pdfOrigem, 1, PDFBoxType.PDFBLEEDBOX);
    var mestreV = colocarSemDialogo(doc, camadaArte, pdfOrigem, 2, PDFBoxType.PDFBLEEDBOX);

    var frentePos = [
      { id: 'F01-frente-p0', x: 24, y: 40 },
      { id: 'F01-frente-p1', x: 124, y: 40 }
    ];

    function aplicarLado(mestre, rect, posLista, ehVerso) {
      var grupoLado = camadaArte.groupItems.add();
      grupoLado.name = ehVerso ? 'F01 · Verso' : 'F01 · Frente';
      for (var i = 0; i < posLista.length; i++) {
        var x = ehVerso ? (sw - posLista[i].x - w) : posLista[i].x;
        var y = posLista[i].y;
        var grp = grupoLado.groupItems.add();
        grp.name = '[' + (ehVerso ? posLista[i].id.replace('frente', 'verso') : posLista[i].id) + '] pág. ' + (ehVerso ? 2 : 1);
        var copia = mestre.duplicate(grp, ElementPlacement.PLACEATEND);
        var cb = copia.geometricBounds;
        copia.translate(
          rect[0] + (x + w / 2) * PT - (cb[0] + cb[2]) / 2,
          rect[1] - (y + h / 2) * PT - (cb[1] + cb[3]) / 2
        );
        var masc = grp.pathItems.rectangle(rect[1] - (y - sangria) * PT, rect[0] + (x - sangria) * PT, (w + 2 * sangria) * PT, (h + 2 * sangria) * PT);
        masc.filled = false; masc.stroked = false; masc.clipping = true;
        masc.zOrder(ZOrderMethod.BRINGTOFRONT);
        grp.clipped = true;

        var gCorte = camadaGuias.pathItems.rectangle(rect[1] - y * PT, rect[0] + x * PT, w * PT, h * PT);
        gCorte.filled = false; gCorte.stroked = true; gCorte.strokeWidth = 0.25;
      }
      var slug = camadaMarcas.textFrames.add();
      slug.contents = 'F0-T04 · T8 238x328 · ' + (ehVerso ? 'VERSO (sheetwise)' : 'FRENTE (sheetwise)');
      slug.textRange.characterAttributes.size = 7;
      slug.textRange.characterAttributes.fillColor = reg;
      slug.left = rect[0] + 6 * PT;
      slug.top = rect[1] - (sh - 6) * PT;
    }

    aplicarLado(mestreF, rFrente, frentePos, false);
    aplicarLado(mestreV, rVerso, frentePos, true);
    mestreF.remove();
    mestreV.remove();
    camadaGuias.locked = true;
    camadaMarcas.locked = true;

    var arqAi = new File(pasta.fsName + '/F0-T04-frente-verso-T8.ai');
    var aiOpts = new IllustratorSaveOptions();
    aiOpts.pdfCompatible = true;
    doc.saveAs(arqAi, aiOpts);

    var arqPdf = new File(pasta.fsName + '/F0-T04-frente-verso-T8.pdf');
    var pdfOpts = new PDFSaveOptions();
    pdfOpts.artboardRange = '1-2';
    doc.saveAs(arqPdf, pdfOpts);
    doc.close(SaveOptions.DONOTSAVECHANGES);

    return {
      arquivoOrigem: pdfOrigem.fsName,
      arquivoAi: arqAi.fsName,
      arquivoPdf: arqPdf.fsName,
      pranchetas: 2,
      estilo: 'sheetwise'
    };
  }

  var sistemaAnt = app.coordinateSystem;
  try {
    app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
    var pasta = Folder.selectDialog('Selecione a pasta com as amostras F0 (geradas por tools/verificar-pdf.mjs)');
    if (!pasta) return;

    var relatorio = {
      fase: 'F0',
      illustratorVersao: String(app.version),
      sistemaOperacional: String($.os),
      provaT05: executarProvaT05(pasta),
      provaT04: executarProvaT04(pasta)
    };

    var arqRel = new File(pasta.fsName + '/relatorio-prova-f0.json');
    arqRel.encoding = 'UTF-8';
    arqRel.open('w');
    arqRel.write(serializarJson(relatorio));
    arqRel.close();

    alert(
      'Provas F0 concluídas.\n\n' +
      'Relatório salvo em:\n' + arqRel.fsName + '\n\n' +
      'Desvio máximo após reabrir T05: ' + relatorio.provaT05.desvioMaximoReaberturaMm + ' mm.\n' +
      'Rode tools/verificar-pdf.mjs nos PDFs exportados e confira visualmente a Página 3 e a virada A/B.'
    );
  } catch (erro) {
    alert('Falha na prova F0: ' + erro.message);
  } finally {
    app.coordinateSystem = sistemaAnt;
  }
})();
