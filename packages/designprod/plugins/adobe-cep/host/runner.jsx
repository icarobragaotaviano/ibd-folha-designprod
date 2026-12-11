/* ExtendScript host runner (ES3) para extensao CEP IBD Ferramentas. */
function ibdExecutarArquivo(caminho) {
  try {
    var f = new File(caminho);
    if (!f.exists) {
      return 'ERRO:Arquivo nao encontrado -> ' + caminho;
    }
    $.evalFile(f);
    return 'OK';
  } catch (e) {
    var msg = (e && e.message) ? String(e.message) : String(e);
    if (e && e.line) msg += ' (linha ' + e.line + ')';
    return 'ERRO:' + msg;
  }
}

/* Ponte Illustrator: nenhuma expressão do plano é executada pelo ExtendScript. */
function ibdLerGeometriaFolha(texto) {
  if (typeof texto !== 'string' || texto.length > 300000) throw Error('Plano Folha inválido.');
  function numeros(linha, total) {
    var valores = linha.split(',');
    if (valores.length !== total) throw Error('Geometria incompleta.');
    for (var i = 0; i < total; i++) {
      if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(valores[i])) throw Error('Medida inválida.');
      valores[i] = Number(valores[i]);
      if (!isFinite(valores[i])) throw Error('Medida fora da faixa.');
    }
    return valores;
  }
  var partes = texto.split('|');
  var cab = numeros(partes[0], 6);
  var w = cab[1], h = cab[2], sangria = cab[3], copiar = cab[4] === 1;
  if (cab[0] !== 1 || w <= 0 || h <= 0 || w > 5000 || h > 5000 || sangria < 0 ||
      (cab[4] !== 0 && cab[4] !== 1) || (cab[5] !== 1 && cab[5] !== 2) || partes.length !== cab[5] + 1 ||
      (copiar && cab[5] !== 1)) throw Error('Cabeçalho Folha inválido.');

  var faces = [], tolerancia = 0.0001;
  for (var f = 1; f < partes.length; f++) {
    var linhas = partes[f].split(';'), face = [];
    if (linhas.length > 1400) throw Error('O plano excede o limite de posições do adaptador.');
    for (var j = 0; j < linhas.length; j++) {
      var p = numeros(linhas[j], 5);
      if (p[2] <= 0 || p[3] <= 0 || p[0] - sangria < -tolerancia || p[1] - sangria < -tolerancia ||
          p[0] + p[2] + sangria > w + tolerancia || p[1] + p[3] + sangria > h + tolerancia ||
          p[4] % 90 !== 0 || Math.abs(p[4]) > 360) throw Error('Peça fora da folha ou com rotação incompatível.');
      face.push(p);
    }
    faces.push(face);
  }
  return { w: w, h: h, sangria: sangria, copiar: copiar, faces: faces };
}

function ibdAplicarFolha(texto) {
  var camadas = [], pranchetas = [], sistema, doc, ativa, camadaAtiva;
  try {
    var plano = ibdLerGeometriaFolha(texto);
    if (!app.documents.length) throw Error('Abra um documento no Illustrator.');
    doc = app.activeDocument;
    sistema = app.coordinateSystem;
    ativa = doc.artboards.getActiveArtboardIndex();
    camadaAtiva = doc.activeLayer;
    app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
    var pt = 72 / 25.4, origemX = -Infinity, origemY = -Infinity, original;
    if (plano.copiar) {
      var selecao = doc.selection;
      if (!selecao || selecao.length !== 1 || typeof selecao[0].duplicate !== 'function') {
        throw Error('Selecione um objeto ou grupo para repetir a arte.');
      }
      original = selecao[0];
      var limites = original.visibleBounds;
      var largura = (limites[2] - limites[0]) / pt, altura = (limites[1] - limites[3]) / pt;
      var itens = plano.faces[0];
      for (var k = 0; k < itens.length; k++) {
        var item = itens[k], girado = Math.abs(item[4] % 180) === 90;
        if (Math.abs(item[2] - (girado ? altura : largura)) > 0.25 ||
            Math.abs(item[3] - (girado ? largura : altura)) > 0.25) {
          throw Error('A seleção deve ter o tamanho final das peças do plano (tolerância 0,25 mm).');
        }
      }
    }
    if (!confirm('Criar ' + plano.faces.length + ' prancheta(s) de imposição e suas camadas no documento aberto?')) return 'Cancelado.';

    var arteLimites = doc.visibleBounds;
    origemX = Math.max(origemX, arteLimites[2]);
    origemY = Math.max(origemY, arteLimites[1]);
    for (var i = 0; i < doc.artboards.length; i++) {
      var caixa = doc.artboards[i].artboardRect;
      origemX = Math.max(origemX, caixa[2]);
      origemY = Math.max(origemY, caixa[1]);
    }
    origemX += 15 * pt;
    var corCorte = new CMYKColor(); corCorte.magenta = 100;
    var corSangria = new CMYKColor(); corSangria.cyan = 100;
    function retangulo(destino, p, folga, cor) {
      var caminho = destino.pathItems.rectangle(origemY - (p[1] - folga) * pt, origemX + (p[0] - folga) * pt,
        (p[2] + 2 * folga) * pt, (p[3] + 2 * folga) * pt);
      caminho.filled = false;
      caminho.stroked = true;
      caminho.strokeColor = cor;
      caminho.strokeWidth = 0.25;
      if (folga) caminho.strokeDashes = [2, 2];
    }

    for (var f = 0; f < plano.faces.length; f++) {
      var prancheta = doc.artboards.add([origemX, origemY, origemX + plano.w * pt, origemY - plano.h * pt]);
      pranchetas.push(prancheta);
      prancheta.name = 'Folha ' + (doc.artboards.length) + ' · Face ' + (f + 1);
      var arte = original ? doc.layers.add() : null;
      if (arte) { camadas.push(arte); arte.name = 'Folha · Arte'; }
      var tecnicas = doc.layers.add();
      camadas.push(tecnicas);
      tecnicas.name = 'Folha · Corte e sangria · Face ' + (f + 1);
      for (var j = 0; j < plano.faces[f].length; j++) {
        var p = plano.faces[f][j];
        if (original) {
          var copia = original.duplicate(arte, ElementPlacement.PLACEATEND);
          if (p[4]) copia.rotate(-p[4], true, true, true, true, Transformation.CENTER);
          var b = copia.visibleBounds;
          copia.translate(origemX + p[0] * pt - b[0], origemY - p[1] * pt - b[1]);
        }
        if (plano.sangria) retangulo(tecnicas, p, plano.sangria, corSangria);
        retangulo(tecnicas, p, 0, corCorte);
      }
      origemX += (plano.w + 15) * pt;
    }
    return 'OK';
  } catch (erro) {
    for (var c = camadas.length - 1; c >= 0; c--) try { camadas[c].remove(); } catch (_) {}
    for (var a = pranchetas.length - 1; a >= 0; a--) try { pranchetas[a].remove(); } catch (_) {}
    return 'ERRO: ' + erro.message;
  } finally {
    if (doc) {
      try { doc.artboards.setActiveArtboardIndex(ativa); } catch (_) {}
      try { doc.activeLayer = camadaAtiva; } catch (_) {}
    }
    if (sistema !== undefined) app.coordinateSystem = sistema;
  }
}

/* A produção usa o documento CMYK e a posição real da prancheta recém-criada. */
function ibdLerTecnicasFolha(texto, plano) {
  if (typeof texto !== 'string' || texto.length > 300000) throw Error('Marcas Folha inválidas.');
  function numeros(linha, total) {
    var campos = linha.split(',');
    if (campos.length !== total) throw Error('Marcas Folha incompletas.');
    for (var i = 0; i < total; i++) {
      if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(campos[i])) throw Error('Medida técnica inválida.');
      campos[i] = Number(campos[i]);
      if (!isFinite(campos[i])) throw Error('Medida técnica fora da faixa.');
    }
    return campos;
  }
  function lista(bloco, total, max) {
    var linhas = bloco ? bloco.split(';') : [];
    if (linhas.length > max) throw Error('Quantidade de marcas fora da faixa.');
    for (var i = 0; i < linhas.length; i++) linhas[i] = numeros(linhas[i], total);
    return linhas;
  }
  function dentro(x, y) { return x >= 0 && y >= 0 && x <= plano.w && y <= plano.h; }
  function caixa(b) { return dentro(b[0], b[1]) && dentro(b[2], b[3]) && b[2] > b[0] && b[3] > b[1]; }

  var partes = texto.split('|');
  if (partes.length !== 6 || plano.faces.length !== 1 || plano.copiar) throw Error('A montagem de produção aceita uma frente por documento.');
  var opt = numeros(partes[0], 5);
  var trim = numeros(partes[1], 4);
  if (opt[0] < 0 || opt[2] < 0.25 || opt[2] > 0.5 || !caixa(trim) ||
      opt[1] % 1 || opt[1] < 0 || opt[1] > 1 || opt[3] % 1 || opt[3] < 0 || opt[3] > 1 ||
      opt[4] % 1 || opt[4] < 0 || opt[4] > 1 || (opt[1] ? plano.sangria !== 0 : plano.sangria !== opt[0])) {
    throw Error('Opções de montagem inválidas.');
  }
  var eps = 0.0001;
  if (trim[0] - opt[0] < -eps || trim[1] - opt[0] < -eps ||
      trim[2] + opt[0] > plano.w + eps || trim[3] + opt[0] > plano.h + eps) throw Error('Sangria fora da folha.');
  var itens = plano.faces[0];
  for (var p = 0; p < itens.length; p++) {
    var item = itens[p];
    if (item[0] < trim[0] - eps || item[1] < trim[1] - eps ||
        item[0] + item[2] > trim[2] + eps || item[1] + item[3] > trim[3] + eps) throw Error('Pose fora dos limites do bloco.');
  }
  var linhas = lista(partes[2], 4, 5600), miras = lista(partes[3], 3, 4), escala = lista(partes[4], 8, 14);
  var os = partes[5] ? numeros(partes[5], 4) : null;
  var i, b, raio;
  for (i = 0; i < linhas.length; i++) {
    b = linhas[i];
    if (!dentro(b[0], b[1]) || !dentro(b[2], b[3]) || (b[0] === b[2]) === (b[1] === b[3])) throw Error('Marca de corte inválida.');
  }
  for (i = 0; i < miras.length; i++) {
    b = miras[i];
    raio = b[2] * 1.6;
    if (raio <= 0 || !caixa([b[0] - raio, b[1] - raio, b[0] + raio, b[1] + raio])) throw Error('Mira fora da folha.');
  }
  for (i = 0; i < escala.length; i++) {
    b = escala[i];
    if (!caixa([b[0], b[1], b[0] + b[2], b[1] + b[3]])) throw Error('Patch fora da folha.');
    for (var canal = 4; canal < 8; canal++) if (b[canal] < 0 || b[canal] > 100) throw Error('Valor CMYK inválido.');
  }
  if (os && !caixa(os)) throw Error('Identificação fora da folha.');
  return { sangria: opt[0], compartilhado: opt[1] === 1, stroke: opt[2], vincular: opt[3] === 1,
    sangrada: opt[4] === 1, trim: trim, linhas: linhas, miras: miras, escala: escala, os: os };
}

function ibdCorRegistroFolha(doc) {
  for (var i = 0; i < doc.spots.length; i++) {
    var spot = doc.spots[i];
    if (spot.colorType === ColorModel.REGISTRATION) {
      var cor = new SpotColor();
      cor.spot = spot;
      cor.tint = 100;
      return cor;
    }
  }
  throw Error('O documento não oferece uma amostra de Registro nativa.');
}

function ibdGerarFolha(texto, tecnicas, identificacao, salvarPDF) {
  var doc, sistema, prefs, caixaPDF, paginaPDF;
  try {
    var plano = ibdLerGeometriaFolha(texto);
    var t = ibdLerTecnicasFolha(tecnicas, plano);
    if (typeof identificacao !== 'string' || identificacao.length > 80 || /[\x00-\x1f\x7f]/.test(identificacao)) {
      throw Error('Identificação da OS inválida.');
    }
    var arquivo, itens = plano.faces[0];
    if (t.vincular) {
      var filtro = /windows/i.test($.os) ? 'Arquivos de arte:*.pdf;*.ai;*.eps;*.psd;*.tif;*.tiff;*.jpg;*.jpeg;*.png' : function (f) {
        return f instanceof Folder || /\.(pdf|ai|eps|psd|tiff?|jpe?g|png)$/i.test(f.name);
      };
      arquivo = File.openDialog('Selecione a arte (PDF, AI, EPS, PSD, TIFF, JPEG ou PNG)', filtro, false);
      if (!arquivo) return 'Cancelado.';
      if (!arquivo.exists || !/\.(pdf|ai|eps|psd|tiff?|jpe?g|png)$/i.test(arquivo.name)) throw Error('Selecione um arquivo PDF, AI, EPS, PSD, TIFF, JPEG ou PNG válido.');
    }

    var pt = 72 / 25.4;
    sistema = app.coordinateSystem;
    app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;
    doc = app.documents.add(DocumentColorSpace.CMYK, plano.w * pt, plano.h * pt);
    var aba = doc.artboards[0], borda = aba.artboardRect;
    aba.name = identificacao || 'Folha de máquina';
    function x(mm) { return borda[0] + mm * pt; }
    function y(mm) { return borda[1] - mm * pt; }
    function ret(container, b) {
      return container.pathItems.rectangle(y(b[1]), x(b[0]), (b[2] - b[0]) * pt, (b[3] - b[1]) * pt);
    }

    if (arquivo) {
      var arte = doc.layers[0];
      arte.name = 'Folha · Arte vinculada';
      if (/\.(pdf|ai)$/i.test(arquivo.name)) {
        prefs = app.preferences.PDFFileOptions;
        caixaPDF = prefs.pDFCropToBox;
        paginaPDF = prefs.pageToOpen;
        prefs.pDFCropToBox = t.sangrada ? PDFBoxType.PDFBLEEDBOX : PDFBoxType.PDFTRIMBOX;
        prefs.pageToOpen = 1;
      }
      var fonte = doc.placedItems.add();
      fonte.file = arquivo;
      if (prefs) {
        prefs.pDFCropToBox = caixaPDF;
        prefs.pageToOpen = paginaPDF;
        prefs = null;
      }
      var tamanho = fonte.geometricBounds;
      var adicional = t.sangrada ? t.sangria : 0;
      var imagem = /\.(psd|tiff?|jpe?g|png)$/i.test(arquivo.name);
      var larguraFonte = tamanho[2] - tamanho[0], alturaFonte = tamanho[1] - tamanho[3];
      if (!(larguraFonte > 0 && alturaFonte > 0)) throw Error('O arquivo vinculado não tem dimensões válidas.');
      var w = (tamanho[2] - tamanho[0]) / pt - 2 * adicional;
      var h = (tamanho[1] - tamanho[3]) / pt - 2 * adicional;
      var tolerancia = 0.05;
      for (var i = 0; !imagem && i < itens.length; i++) {
        var p = itens[i], girou = Math.abs(p[4] % 180) === 90;
        if (Math.abs(p[2] - (girou ? h : w)) > tolerancia || Math.abs(p[3] - (girou ? w : h)) > tolerancia) {
          throw Error('A arte posicionada mede ' + (w + 2 * adicional).toFixed(2) + ' × ' +
            (h + 2 * adicional).toFixed(2) + ' mm. Confira o formato, a caixa e a opção de sangria. A arte precisa servir a todas as poses.');
        }
      }
      for (var j = 0; j < itens.length; j++) {
        var pose = itens[j];
        var copia = fonte.duplicate(arte, ElementPlacement.PLACEATEND);
        if (imagem) {
          var lateral = Math.abs(pose[4] % 180) === 90;
          var alvoW = ((lateral ? pose[3] : pose[2]) + 2 * adicional) * pt;
          var alvoH = ((lateral ? pose[2] : pose[3]) + 2 * adicional) * pt;
          var escala = 100 * Math.max(alvoW / larguraFonte, alvoH / alturaFonte);
          copia.resize(escala, escala);
        }
        if (pose[4]) copia.rotate(-pose[4], true, true, true, true, Transformation.CENTER);
        var bounds = copia.geometricBounds;
        copia.translate(x(pose[0] + pose[2] / 2) - (bounds[0] + bounds[2]) / 2,
          y(pose[1] + pose[3] / 2) - (bounds[1] + bounds[3]) / 2);
        if (imagem || (t.compartilhado && adicional)) {
          var grupo = arte.groupItems.add();
          copia.move(grupo, ElementPlacement.PLACEATEND);
          var corte = ret(grupo, [
            !t.compartilhado || Math.abs(pose[0] - t.trim[0]) < 0.0001 ? pose[0] - adicional : pose[0],
            !t.compartilhado || Math.abs(pose[1] - t.trim[1]) < 0.0001 ? pose[1] - adicional : pose[1],
            !t.compartilhado || Math.abs(pose[0] + pose[2] - t.trim[2]) < 0.0001 ? pose[0] + pose[2] + adicional : pose[0] + pose[2],
            !t.compartilhado || Math.abs(pose[1] + pose[3] - t.trim[3]) < 0.0001 ? pose[1] + pose[3] + adicional : pose[1] + pose[3]
          ]);
          corte.filled = false;
          corte.stroked = false;
          corte.clipping = true;
          corte.zOrder(ZOrderMethod.BRINGTOFRONT);
          grupo.clipped = true;
        }
      }
      fonte.remove();
    }

    if (!arquivo) {
      var guias = doc.layers[0];
      guias.name = 'Folha · Guias de montagem';
      guias.printable = false;
      var corCorte = new CMYKColor();
      var corSangria = new CMYKColor();
      corCorte.magenta = 100;
      corSangria.cyan = 100;
      var guia = function (b, folga, cor) {
        var path = ret(guias, [b[0] - folga, b[1] - folga, b[2] + folga, b[3] + folga]);
        path.filled = false;
        path.stroked = true;
        path.strokeWidth = 0.25;
        path.strokeColor = cor;
        if (folga) path.strokeDashes = [2, 2];
      };
      if (t.compartilhado && t.sangria) guia(t.trim, t.sangria, corSangria);
      for (var g = 0; g < itens.length; g++) {
        var item = itens[g], caixa = [item[0], item[1], item[0] + item[2], item[1] + item[3]];
        if (!t.compartilhado && t.sangria) guia(caixa, t.sangria, corSangria);
        guia(caixa, 0, corCorte);
      }
      guias.locked = true;
    }

    var camada = doc.layers.add();
    camada.name = 'Folha · Marcas técnicas';
    var registro = t.linhas.length || t.miras.length || t.os ? ibdCorRegistroFolha(doc) : null;
    function fio(path) {
      path.filled = false;
      path.stroked = true;
      path.strokeWidth = t.stroke;
      path.strokeColor = registro;
      path.strokeCap = StrokeCap.BUTTENDCAP;
    }
    function linha(b) {
      var path = camada.pathItems.add();
      path.setEntirePath([[x(b[0]), y(b[1])], [x(b[2]), y(b[3])]]);
      fio(path);
    }
    for (var l = 0; l < t.linhas.length; l++) linha(t.linhas[l]);
    for (var m = 0; m < t.miras.length; m++) {
      var mira = t.miras[m], mx = mira[0], my = mira[1], r = mira[2], d = r * 1.6;
      fio(camada.pathItems.ellipse(y(my - r), x(mx - r), 2 * r * pt, 2 * r * pt));
      linha([mx - d, my, mx + d, my]);
      linha([mx, my - d, mx, my + d]);
    }
    if (t.escala.length) {
      var barra = camada.groupItems.add();
      barra.name = 'Folha · Barra CMYK';
      for (var e = 0; e < t.escala.length; e++) {
        var b = t.escala[e], cmyk = new CMYKColor();
        cmyk.cyan = b[4]; cmyk.magenta = b[5]; cmyk.yellow = b[6]; cmyk.black = b[7];
        var patch = ret(barra, [b[0], b[1], b[0] + b[2], b[1] + b[3]]);
        patch.stroked = false;
        patch.filled = true;
        patch.fillColor = cmyk;
      }
    }

    var obs = '';
    if (t.os && identificacao) {
      var slug = camada.textFrames.add();
      slug.contents = identificacao;
      var atributos = slug.textRange.characterAttributes;
      atributos.size = 7;
      atributos.fillColor = registro;
      var maxW = (t.os[2] - t.os[0]) * pt, maxH = (t.os[3] - t.os[1]) * pt;
      while (atributos.size > 5 && (slug.width > maxW || slug.height > maxH)) atributos.size -= 0.5;
      if (slug.width <= maxW && slug.height <= maxH) {
        slug.left = x(t.os[0]);
        slug.top = y(t.os[1]);
      } else {
        slug.remove();
        obs = ' A identificação não coube no espaço disponível.';
      }
    }
    camada.locked = true;
    if (salvarPDF === true) {
      try {
        var destino = File.saveDialog('Salvar montagem em PDF', '*.pdf');
        if (!destino) return 'OK A montagem continua aberta. Salvamento cancelado.' + obs;
        if (!/\.pdf$/i.test(destino.name)) {
          destino = new File(destino.fsName + '.pdf');
          if (destino.exists && !confirm('Substituir o PDF existente?')) return 'OK A montagem continua aberta.' + obs;
        }
        var pdf = new PDFSaveOptions();
        pdf.artboardRange = '1';
        doc.saveAs(destino, pdf);
        return 'OK PDF salvo em ' + destino.fsName + '.' + obs;
      } catch (erroSalvar) {
        return 'OK A montagem continua aberta. Falha ao salvar o PDF: ' + erroSalvar.message;
      }
    }
    return 'OK' + obs;
  } catch (erro) {
    if (doc) try { doc.close(SaveOptions.DONOTSAVECHANGES); } catch (_) {}
    return 'ERRO: ' + erro.message;
  } finally {
    if (prefs) {
      try { prefs.pDFCropToBox = caixaPDF; prefs.pageToOpen = paginaPDF; } catch (_) {}
    }
    if (sistema !== undefined) app.coordinateSystem = sistema;
  }
}

/* ---------------- Ponte v2 (F0): PDF multipágina por página/caixa e múltiplas faces ---------------- */

function ibdDesescaparCampoV2(texto) {
  return String(texto)
    .replace(/%0A/g, '\n')
    .replace(/%0D/g, '\r')
    .replace(/%2C/g, ',')
    .replace(/%3B/g, ';')
    .replace(/%7C/g, '|')
    .replace(/%25/g, '%');
}

function ibdResolverCaixaPdf(nomeCaixa) {
  if (typeof PDFBoxType === 'undefined') throw Error('PDFBoxType indisponível neste host.');
  if (nomeCaixa === 'TrimBox') return PDFBoxType.PDFTRIMBOX;
  if (nomeCaixa === 'BleedBox') return PDFBoxType.PDFBLEEDBOX;
  if (nomeCaixa === 'CropBox') return PDFBoxType.PDFCROPBOX;
  if (nomeCaixa === 'MediaBox') return PDFBoxType.PDFMEDIABOX;
  if (nomeCaixa === 'ArtBox') return PDFBoxType.PDFARTBOX;
  throw Error('Caixa PDF não suportada: ' + nomeCaixa);
}

/* Coloca uma página específica de um PDF/AI vinculado sem diálogo e restaura preferências ao sair. */
function ibdColocarPaginaPdf(doc, destino, arquivo, pagina, nomeCaixa) {
  var prefs = null, caixaAnterior, paginaAnterior, nivelAnterior, alterouNivel = false;
  try {
    if (!arquivo || !arquivo.exists) throw Error('Arquivo de origem não encontrado: ' + (arquivo ? arquivo.fsName : ''));
    if (typeof app !== 'undefined' && typeof UserInteractionLevel !== 'undefined' && app.userInteractionLevel !== undefined) {
      nivelAnterior = app.userInteractionLevel;
      app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
      alterouNivel = true;
    }
    if (/\.(pdf|ai)$/i.test(arquivo.name)) {
      var pg = Number(pagina);
      if (!(pg >= 1 && pg % 1 === 0)) throw Error('Número de página PDF inválido: ' + pagina);
      prefs = app.preferences.PDFFileOptions;
      caixaAnterior = prefs.pDFCropToBox;
      paginaAnterior = prefs.pageToOpen;
      prefs.pDFCropToBox = ibdResolverCaixaPdf(nomeCaixa || 'TrimBox');
      prefs.pageToOpen = pg;
    }
    var colocado = destino.placedItems ? destino.placedItems.add() : doc.placedItems.add();
    colocado.file = arquivo;
    return colocado;
  } finally {
    if (prefs) {
      try {
        prefs.pDFCropToBox = caixaAnterior;
        prefs.pageToOpen = paginaAnterior;
      } catch (_) {}
    }
    if (alterouNivel) {
      try { app.userInteractionLevel = nivelAnterior; } catch (_) {}
    }
  }
}

function ibdLerPlanoFolhaV2(texto) {
  if (typeof texto !== 'string' || !texto.length || texto.length > 900000) {
    throw Error('Payload Folha v2 inválido.');
  }
  function numero(campo, rotulo) {
    if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(campo)) throw Error('Medida inválida em ' + rotulo + '.');
    var n = Number(campo);
    if (!isFinite(n)) throw Error('Medida fora da faixa em ' + rotulo + '.');
    return n;
  }
  var linhas = texto.replace(/\r\n/g, '\n').split('\n');
  var cab = null, opcoes = { presetPdf: '', dividirPorFace: false, arteSangrada: true };
  var fontes = {}, faces = [], faceAtual = null, i, c;
  for (i = 0; i < linhas.length; i++) {
    if (!linhas[i]) continue;
    c = linhas[i].split('|');
    if (c[0] === 'H') {
      if (cab || c.length !== 12) throw Error('Cabeçalho Folha v2 inválido.');
      if (numero(c[1], 'versao') !== 2) throw Error('Versão do payload v2 incompatível.');
      var sw = numero(c[4], 'sw'), sh = numero(c[5], 'sh'), stroke = numero(c[8], 'stroke');
      if (sw <= 0 || sh <= 0 || sw > 5000 || sh > 5000 || stroke < 0.25 || stroke > 1) {
        throw Error('Dimensões ou traço fora da faixa no cabeçalho v2.');
      }
      cab = {
        os: ibdDesescaparCampoV2(c[2]),
        formaId: ibdDesescaparCampoV2(c[3]),
        sw: sw,
        sh: sh,
        estilo: ibdDesescaparCampoV2(c[6]),
        eixo: ibdDesescaparCampoV2(c[7]),
        stroke: stroke,
        incluirGuias: numero(c[9], 'guias') === 1,
        incluirMarcas: numero(c[10], 'marcas') === 1,
        incluirBarra: numero(c[11], 'barra') === 1
      };
    } else if (c[0] === 'O') {
      if (c.length !== 4) throw Error('Registro de opções v2 inválido.');
      opcoes.presetPdf = ibdDesescaparCampoV2(c[1]);
      opcoes.dividirPorFace = numero(c[2], 'dividirPorFace') === 1;
      opcoes.arteSangrada = numero(c[3], 'arteSangrada') === 1;
    } else if (c[0] === 'S') {
      if (c.length !== 3) throw Error('Registro de fonte v2 inválido.');
      fontes[ibdDesescaparCampoV2(c[1])] = ibdDesescaparCampoV2(c[2]);
    } else if (c[0] === 'F') {
      if (c.length !== 4) throw Error('Registro de face v2 inválido.');
      if (faces.length >= 16) throw Error('Limite de faces por documento excedido.');
      faceAtual = {
        id: ibdDesescaparCampoV2(c[1]),
        lado: ibdDesescaparCampoV2(c[2]),
        nome: ibdDesescaparCampoV2(c[3]),
        posicoes: [],
        compensacoes: {},
        marcasLinhas: [],
        marcasDobra: [],
        alceamento: null,
        zonasSeguranca: [],
        miras: [],
        escala: [],
        slug: null,
        eixoCentral: null
      };
      faces.push(faceAtual);
    } else if (c[0] === 'P') {
      if (!faceAtual || !cab || c.length !== 15) throw Error('Registro de posição v2 inválido.');
      if (faceAtual.posicoes.length >= 1400) throw Error('Limite de posições por face excedido.');
      var pg = numero(c[3], 'paginaFonte');
      var x = numero(c[6], 'x'), y = numero(c[7], 'y'), w = numero(c[8], 'w'), h = numero(c[9], 'h');
      var ang = numero(c[10], 'angulo');
      var mx = numero(c[11], 'mx'), my = numero(c[12], 'my'), mw = numero(c[13], 'mw'), mh = numero(c[14], 'mh');
      var caixa = ibdDesescaparCampoV2(c[4]);
      if (w <= 0 || h <= 0 || mw <= 0 || mh <= 0 || ang % 90 !== 0 || Math.abs(ang) > 360 ||
          mx < -0.05 || my < -0.05 || mx + mw > cab.sw + 0.05 || my + mh > cab.sh + 0.05) {
        throw Error('Geometria de posição v2 fora dos limites da folha.');
      }
      if (caixa !== 'TrimBox' && caixa !== 'BleedBox' && caixa !== 'CropBox' && caixa !== 'MediaBox' && caixa !== 'ArtBox') {
        throw Error('Caixa PDF inválida: ' + caixa);
      }
      faceAtual.posicoes.push({
        id: ibdDesescaparCampoV2(c[1]),
        fonteId: ibdDesescaparCampoV2(c[2]),
        paginaFonte: pg,
        caixaUtil: caixa,
        tipo: ibdDesescaparCampoV2(c[5]),
        x: x, y: y, w: w, h: h, ang: ang,
        mx: mx, my: my, mw: mw, mh: mh
      });
    } else if (c[0] === 'C') {
      if (!faceAtual || c.length !== 7) throw Error('Registro de compensação F2 inválido.');
      faceAtual.compensacoes[ibdDesescaparCampoV2(c[1])] = {
        bottlingDeg: numero(c[2], 'bottlingDeg'),
        pivoX: numero(c[3], 'pivoX'),
        pivoY: numero(c[4], 'pivoY'),
        creepX: numero(c[5], 'creepX'),
        creepY: numero(c[6], 'creepY')
      };
    } else if (c[0] === 'D') {
      if (!faceAtual || c.length !== 6) throw Error('Registro de dobra F2 inválido.');
      faceAtual.marcasDobra.push({
        x1: numero(c[1], 'dx1'), y1: numero(c[2], 'dy1'),
        x2: numero(c[3], 'dx2'), y2: numero(c[4], 'dy2'),
        rotulo: ibdDesescaparCampoV2(c[5])
      });
    } else if (c[0] === 'K') {
      if (!faceAtual || c.length !== 6) throw Error('Registro de alceamento F2 inválido.');
      faceAtual.alceamento = {
        x: numero(c[1], 'kx'), y: numero(c[2], 'ky'),
        w: numero(c[3], 'kw'), h: numero(c[4], 'kh'),
        texto: ibdDesescaparCampoV2(c[5])
      };
    } else if (c[0] === 'G') {
      if (!faceAtual || c.length !== 6) throw Error('Registro de zona de segurança F2 inválido.');
      faceAtual.zonasSeguranca.push({
        x: numero(c[1], 'gx'), y: numero(c[2], 'gy'),
        w: numero(c[3], 'gw'), h: numero(c[4], 'gh'),
        rotulo: ibdDesescaparCampoV2(c[5])
      });
    } else if (c[0] === 'M') {
      if (!faceAtual || c.length !== 5) throw Error('Registro de marca v2 inválido.');
      faceAtual.marcasLinhas.push([numero(c[1], 'mx1'), numero(c[2], 'my1'), numero(c[3], 'mx2'), numero(c[4], 'my2')]);
    } else if (c[0] === 'R') {
      if (!faceAtual || c.length !== 4) throw Error('Registro de mira v2 inválido.');
      faceAtual.miras.push([numero(c[1], 'rx'), numero(c[2], 'ry'), numero(c[3], 'rr')]);
    } else if (c[0] === 'B') {
      if (!faceAtual || c.length !== 9) throw Error('Registro de patch CMYK v2 inválido.');
      faceAtual.escala.push([
        numero(c[1], 'bx'), numero(c[2], 'by'), numero(c[3], 'bw'), numero(c[4], 'bh'),
        numero(c[5], 'bc'), numero(c[6], 'bm'), numero(c[7], 'byk'), numero(c[8], 'bk')
      ]);
    } else if (c[0] === 'T') {
      if (!faceAtual || c.length !== 6) throw Error('Registro de slug v2 inválido.');
      faceAtual.slug = {
        x1: numero(c[1], 'tx1'), y1: numero(c[2], 'ty1'), x2: numero(c[3], 'tx2'), y2: numero(c[4], 'ty2'),
        texto: ibdDesescaparCampoV2(c[5])
      };
    } else if (c[0] === 'E') {
      if (!faceAtual || c.length !== 6) throw Error('Registro de eixo v2 inválido.');
      faceAtual.eixoCentral = {
        tipo: ibdDesescaparCampoV2(c[1]),
        x1: numero(c[2], 'ex1'), y1: numero(c[3], 'ey1'), x2: numero(c[4], 'ex2'), y2: numero(c[5], 'ey2')
      };
    } else {
      throw Error('Registro desconhecido no payload v2: ' + c[0]);
    }
  }
  if (!cab || !faces.length) throw Error('Plano Folha v2 sem cabeçalho ou sem faces.');
  return { cab: cab, opcoes: opcoes, fontes: fontes, faces: faces };
}

function ibdGerarFolhaV2(payload, caminhoAi, caminhoPdf, caminhoRelatorio, htmlRelatorio) {
  var doc, sistema, mestres = [];
  try {
    var plano = ibdLerPlanoFolhaV2(payload);
    var cab = plano.cab, op = plano.opcoes, pt = 72 / 25.4, i, f, j;
    sistema = app.coordinateSystem;
    app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM;

    doc = app.documents.add(DocumentColorSpace.CMYK, cab.sw * pt, cab.sh * pt);
    var baseRect = doc.artboards[0].artboardRect;
    doc.artboards[0].name = plano.faces[0].nome;
    for (f = 1; f < plano.faces.length; f++) {
      var dxAb = f * (cab.sw + 20) * pt;
      var novaAba = doc.artboards.add([baseRect[0] + dxAb, baseRect[1], baseRect[2] + dxAb, baseRect[3]]);
      novaAba.name = plano.faces[f].nome;
    }

    var camadaArte = doc.layers[0];
    camadaArte.name = 'Imposição · Arte';
    var camadaGuias = null;
    if (cab.incluirGuias) {
      camadaGuias = doc.layers.add();
      camadaGuias.name = 'Imposição · Guias';
      camadaGuias.printable = false;
    }
    var camadaMarcas = null;
    var registro = null;
    if (cab.incluirMarcas) {
      camadaMarcas = doc.layers.add();
      camadaMarcas.name = 'Imposição · Marcas técnicas';
      registro = ibdCorRegistroFolha(doc);
    }

    var corCorte = new CMYKColor(); corCorte.magenta = 100;
    var corMascara = new CMYKColor(); corMascara.cyan = 100;
    var corEixo = new CMYKColor(); corEixo.magenta = 80; corEixo.yellow = 80;
    var corZona = new CMYKColor(); corZona.magenta = 90; corZona.yellow = 70;
    var cacheMestres = {};

    function obterMestre(fonteId, paginaFonte, caixaUtil) {
      var caminho = plano.fontes[fonteId];
      if (!caminho) return null;
      var chave = fonteId + '|' + paginaFonte + '|' + caixaUtil;
      if (cacheMestres[chave]) return cacheMestres[chave];
      var arq = new File(caminho);
      var colocado = ibdColocarPaginaPdf(doc, camadaArte, arq, paginaFonte || 1, caixaUtil);
      var ehImagem = /\.(psd|tiff?|jpe?g|png)$/i.test(arq.name);
      var entrada = { item: colocado, ehImagem: ehImagem };
      cacheMestres[chave] = entrada;
      mestres.push(colocado);
      return entrada;
    }

    function adicionarUnico(lista, valor) {
      for (var k = 0; k < lista.length; k++) {
        if (Math.abs(lista[k] - valor) < 0.001) return;
      }
      lista.push(valor);
    }

    for (f = 0; f < plano.faces.length; f++) {
      var face = plano.faces[f];
      var rect = doc.artboards[f].artboardRect;
      var grupoFace = camadaArte.groupItems.add();
      grupoFace.name = face.nome;

      var xs = [], ys = [], minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      var px = function (mm) { return rect[0] + mm * pt; };
      var py = function (mm) { return rect[1] - mm * pt; };

      for (j = 0; j < face.posicoes.length; j++) {
        var pos = face.posicoes[j];
        adicionarUnico(xs, pos.x); adicionarUnico(xs, pos.x + pos.w);
        adicionarUnico(ys, pos.y); adicionarUnico(ys, pos.y + pos.h);
        if (pos.x < minX) minX = pos.x;
        if (pos.y < minY) minY = pos.y;
        if (pos.x + pos.w > maxX) maxX = pos.x + pos.w;
        if (pos.y + pos.h > maxY) maxY = pos.y + pos.h;

        if (pos.tipo === 'conteudo' && pos.fonteId && plano.fontes[pos.fonteId]) {
          var mestre = obterMestre(pos.fonteId, pos.paginaFonte, pos.caixaUtil);
          if (mestre) {
            var grupoPos = grupoFace.groupItems.add();
            grupoPos.name = '[' + pos.id + '] pág. ' + pos.paginaFonte + ' · ' + pos.caixaUtil;
            var copia = mestre.item.duplicate(grupoPos, ElementPlacement.PLACEATEND);
            if (mestre.ehImagem && typeof copia.resize === 'function') {
              var bImg = copia.geometricBounds;
              var lwImg = bImg[2] - bImg[0], lhImg = bImg[1] - bImg[3];
              if (lwImg > 0 && lhImg > 0) {
                var lat = Math.abs(pos.ang % 180) === 90;
                var alvoW = (lat ? pos.mh : pos.mw) * pt;
                var alvoH = (lat ? pos.mw : pos.mh) * pt;
                var escImg = 100 * Math.max(alvoW / lwImg, alvoH / lhImg);
                copia.resize(escImg, escImg);
              }
            }
            var comp = face.compensacoes ? face.compensacoes[pos.id] : null;
            var bottDeg = comp ? comp.bottlingDeg : 0;
            var rotTotal = (pos.ang || 0) + bottDeg;
            if (rotTotal) copia.rotate(-rotTotal, true, true, true, true, Transformation.CENTER);
            var alvoCx = pos.x + pos.w / 2;
            var alvoCy = pos.y + pos.h / 2;
            if (comp && Math.abs(bottDeg) > 1e-6) {
              var radB = (bottDeg * Math.PI) / 180;
              var dxP = alvoCx - comp.pivoX;
              var dyP = alvoCy - comp.pivoY;
              alvoCx = comp.pivoX + dxP * Math.cos(radB) - dyP * Math.sin(radB);
              alvoCy = comp.pivoY + dxP * Math.sin(radB) + dyP * Math.cos(radB);
            }
            var b = copia.geometricBounds;
            copia.translate(px(alvoCx) - (b[0] + b[2]) / 2, py(alvoCy) - (b[1] + b[3]) / 2);
            var masc = grupoPos.pathItems.rectangle(py(pos.my), px(pos.mx), pos.mw * pt, pos.mh * pt);
            masc.filled = false;
            masc.stroked = false;
            masc.clipping = true;
            masc.zOrder(ZOrderMethod.BRINGTOFRONT);
            grupoPos.clipped = true;
          }
        }

        if (camadaGuias) {
          var gCorte = camadaGuias.pathItems.rectangle(py(pos.y), px(pos.x), pos.w * pt, pos.h * pt);
          gCorte.name = '[' + pos.id + '] corte';
          gCorte.filled = false;
          gCorte.stroked = true;
          gCorte.strokeColor = corCorte;
          gCorte.strokeWidth = 0.25;
          if (pos.tipo === 'branco_intencional' || pos.tipo === 'reservado') gCorte.strokeDashes = [4, 2];
          if (Math.abs(pos.mw - pos.w) > 0.001 || Math.abs(pos.mh - pos.h) > 0.001) {
            var gMasc = camadaGuias.pathItems.rectangle(py(pos.my), px(pos.mx), pos.mw * pt, pos.mh * pt);
            gMasc.name = '[' + pos.id + '] sangria';
            gMasc.filled = false;
            gMasc.stroked = true;
            gMasc.strokeColor = corMascara;
            gMasc.strokeWidth = 0.25;
            gMasc.strokeDashes = [2, 2];
          }
        }
      }

      if (camadaGuias && face.eixoCentral) {
        var ec = face.eixoCentral;
        var pEixo = camadaGuias.pathItems.add();
        pEixo.setEntirePath([[px(ec.x1), py(ec.y1)], [px(ec.x2), py(ec.y2)]]);
        pEixo.name = 'Eixo central · ' + face.nome;
        pEixo.filled = false;
        pEixo.stroked = true;
        pEixo.strokeColor = corEixo;
        pEixo.strokeWidth = 0.35;
        pEixo.strokeDashes = [5, 3];
      }

      if (camadaGuias && face.zonasSeguranca && face.zonasSeguranca.length) {
        for (i = 0; i < face.zonasSeguranca.length; i++) {
          var zs = face.zonasSeguranca[i];
          var gZona = camadaGuias.pathItems.rectangle(py(zs.y), px(zs.x), zs.w * pt, zs.h * pt);
          gZona.name = '[zona] ' + zs.rotulo;
          gZona.filled = false;
          gZona.stroked = true;
          gZona.strokeColor = corZona;
          gZona.strokeWidth = 0.4;
          gZona.strokeDashes = [3, 2];
        }
      }

      if (camadaMarcas && registro) {
        var grupoMarcas = camadaMarcas.groupItems.add();
        grupoMarcas.name = 'Marcas · ' + face.nome;
        var desenharFio = function (x1, y1, x2, y2) {
          if (x1 < -0.01 || y1 < -0.01 || x2 < -0.01 || y2 < -0.01 || x1 > cab.sw + 0.01 || y1 > cab.sh + 0.01 || x2 > cab.sw + 0.01 || y2 > cab.sh + 0.01) return;
          var pth = grupoMarcas.pathItems.add();
          pth.setEntirePath([[px(x1), py(y1)], [px(x2), py(y2)]]);
          pth.filled = false;
          pth.stroked = true;
          pth.strokeWidth = cab.stroke;
          pth.strokeColor = registro;
          pth.strokeCap = StrokeCap.BUTTENDCAP;
          return pth;
        };

        var temMarcasExpl = face.marcasLinhas.length || face.miras.length || face.escala.length || face.slug ||
          face.marcasDobra.length || face.alceamento;
        if (temMarcasExpl) {
          for (i = 0; i < face.marcasLinhas.length; i++) {
            var ml = face.marcasLinhas[i];
            desenharFio(ml[0], ml[1], ml[2], ml[3]);
          }
          for (i = 0; i < face.marcasDobra.length; i++) {
            var db = face.marcasDobra[i];
            var pDobra = desenharFio(db.x1, db.y1, db.x2, db.y2);
            if (pDobra) {
              pDobra.name = 'Dobra · ' + db.rotulo;
              pDobra.strokeDashes = [3, 2];
            }
          }
          if (face.alceamento) {
            var al = face.alceamento;
            var retAl = grupoMarcas.pathItems.rectangle(py(al.y), px(al.x), al.w * pt, al.h * pt);
            retAl.name = 'Alceamento · ' + al.texto;
            retAl.stroked = false;
            retAl.filled = true;
            retAl.fillColor = registro;
            if (camadaMarcas.textFrames && al.texto) {
              var txtAl = camadaMarcas.textFrames.add();
              txtAl.contents = al.texto;
              var atAl = txtAl.textRange.characterAttributes;
              atAl.size = 5;
              atAl.fillColor = registro;
              txtAl.left = px(al.x + al.w + 0.6);
              txtAl.top = py(al.y);
            }
          }
          for (i = 0; i < face.miras.length; i++) {
            var mr = face.miras[i], r = mr[2], d = r * 1.6;
            if (grupoMarcas.pathItems.ellipse) {
              var el = grupoMarcas.pathItems.ellipse(py(mr[1] - r), px(mr[0] - r), 2 * r * pt, 2 * r * pt);
              el.filled = false; el.stroked = true; el.strokeWidth = cab.stroke; el.strokeColor = registro;
            }
            desenharFio(mr[0] - d, mr[1], mr[0] + d, mr[1]);
            desenharFio(mr[0], mr[1] - d, mr[0], mr[1] + d);
          }
          if (face.escala.length) {
            var grupoBarra = camadaMarcas.groupItems.add();
            grupoBarra.name = 'Barra CMYK · ' + face.nome;
            for (i = 0; i < face.escala.length; i++) {
              var eb = face.escala[i], corP = new CMYKColor();
              corP.cyan = eb[4]; corP.magenta = eb[5]; corP.yellow = eb[6]; corP.black = eb[7];
              var retP = grupoBarra.pathItems.rectangle(py(eb[1]), px(eb[0]), eb[2] * pt, eb[3] * pt);
              retP.stroked = false;
              retP.filled = true;
              retP.fillColor = corP;
            }
          }
          if (face.slug && camadaMarcas.textFrames) {
            var slg = camadaMarcas.textFrames.add();
            slg.contents = face.slug.texto;
            var at = slg.textRange.characterAttributes;
            at.size = 6.5;
            at.fillColor = registro;
            slg.left = px(face.slug.x1);
            slg.top = py(face.slug.y1);
          }
        } else if (xs.length && ys.length) {
          var afast = 3.2, comp = 4;
          for (i = 0; i < xs.length; i++) {
            desenharFio(xs[i], minY - afast - comp, xs[i], minY - afast);
            desenharFio(xs[i], maxY + afast, xs[i], maxY + afast + comp);
          }
          for (i = 0; i < ys.length; i++) {
            desenharFio(minX - afast - comp, ys[i], minX - afast, ys[i]);
            desenharFio(maxX + afast, ys[i], maxX + afast + comp, ys[i]);
          }
          if (camadaMarcas.textFrames) {
            var slugPad = camadaMarcas.textFrames.add();
            slugPad.contents = cab.os + ' · ' + face.nome + ' · ' + cab.estilo;
            var attrPad = slugPad.textRange.characterAttributes;
            attrPad.size = 6;
            attrPad.fillColor = registro;
            slugPad.left = px(4);
            slugPad.top = py(cab.sh - 4);
          }
        }
      }
    }

    for (i = 0; i < mestres.length; i++) {
      try { mestres[i].remove(); } catch (_) {}
    }
    if (camadaGuias) camadaGuias.locked = true;
    if (camadaMarcas) camadaMarcas.locked = true;

    if (typeof caminhoAi === 'string' && caminhoAi.length) {
      var aiOpts = new IllustratorSaveOptions();
      aiOpts.pdfCompatible = true;
      doc.saveAs(new File(caminhoAi), aiOpts);
    }

    if (typeof caminhoPdf === 'string' && caminhoPdf.length) {
      // Ocultar camada de guias durante exportação PDF para garantir zero vazamento em qualquer preset.
      if (camadaGuias) { camadaGuias.locked = false; camadaGuias.visible = false; }
      try {
        if (op.dividirPorFace && plano.faces.length > 1) {
          var basePdf = caminhoPdf.replace(/\.pdf$/i, '');
          for (f = 0; f < plano.faces.length; f++) {
            var pdfFaceOpts = new PDFSaveOptions();
            if (op.presetPdf) pdfFaceOpts.pDFPreset = op.presetPdf;
            pdfFaceOpts.artboardRange = String(f + 1);
            var sufixoFace = plano.faces[f].id.replace(/[^A-Za-z0-9_-]/g, '_');
            doc.saveAs(new File(basePdf + '_' + sufixoFace + '.pdf'), pdfFaceOpts);
          }
        } else {
          var pdfOpts = new PDFSaveOptions();
          if (op.presetPdf) pdfOpts.pDFPreset = op.presetPdf;
          pdfOpts.artboardRange = plano.faces.length > 1 ? ('1-' + plano.faces.length) : '1';
          doc.saveAs(new File(caminhoPdf), pdfOpts);
        }
      } finally {
        if (camadaGuias) { camadaGuias.visible = true; camadaGuias.locked = true; }
      }
    }

    if (typeof caminhoRelatorio === 'string' && caminhoRelatorio.length && typeof htmlRelatorio === 'string' && htmlRelatorio.length) {
      var arqRel = new File(caminhoRelatorio);
      arqRel.encoding = 'UTF-8';
      if (arqRel.open('w')) {
        arqRel.write(htmlRelatorio);
        arqRel.close();
      }
    }
    return 'OK|' + plano.faces.length;
  } catch (erro) {
    if (doc) try { doc.close(SaveOptions.DONOTSAVECHANGES); } catch (_) {}
    return 'ERRO: ' + erro.message;
  } finally {
    if (sistema !== undefined) app.coordinateSystem = sistema;
  }
}

/* ---------------- Auxiliares F1: Presets PDF, seletores e seleção bidirecional ---------------- */

function ibdListarPresetsPdf() {
  try {
    var lista = app.PDFPresetsList || [];
    var out = [], i;
    for (i = 0; i < lista.length; i++) out.push(String(lista[i]));
    return 'OK|' + out.join('\n');
  } catch (e) {
    return 'ERRO: ' + e.message;
  }
}

function ibdEscolherArquivoFonte(titulo) {
  try {
    var filtro = /windows/i.test($.os) ? 'Artes:*.pdf;*.ai;*.eps;*.psd;*.tif;*.tiff;*.jpg;*.jpeg;*.png' : function (f) {
      return f instanceof Folder || /\.(pdf|ai|eps|psd|tiff?|jpe?g|png)$/i.test(f.name);
    };
    var arq = File.openDialog(titulo || 'Selecione a arte (PDF, AI, EPS, PSD, TIFF, JPEG ou PNG)', filtro, false);
    if (!arq) return 'CANCELADO';
    return 'OK|' + arq.fsName + '|' + arq.name;
  } catch (e) {
    return 'ERRO: ' + e.message;
  }
}

function ibdEscolherPastaSaida(titulo) {
  try {
    var pasta = Folder.selectDialog(titulo || 'Selecione a pasta de saída do pacote de produção');
    if (!pasta) return 'CANCELADO';
    return 'OK|' + pasta.fsName;
  } catch (e) {
    return 'ERRO: ' + e.message;
  }
}

function ibdBuscarItemPorPrefixo(container, prefixo) {
  var i, itens, achado;
  if (container.groupItems) {
    itens = container.groupItems;
    for (i = 0; i < itens.length; i++) {
      if (itens[i].name && itens[i].name.indexOf(prefixo) === 0) return itens[i];
      achado = ibdBuscarItemPorPrefixo(itens[i], prefixo);
      if (achado) return achado;
    }
  }
  if (container.pathItems) {
    itens = container.pathItems;
    for (i = 0; i < itens.length; i++) {
      if (itens[i].name && itens[i].name.indexOf(prefixo) === 0) return itens[i];
    }
  }
  return null;
}

function ibdSelecionarPosicaoFolhaV2(posId) {
  try {
    if (!app.documents.length) return 'ERRO: Nenhum documento aberto no Illustrator.';
    var doc = app.activeDocument;
    var prefixo = '[' + String(posId) + ']';
    var encontrado = null, i;
    for (i = 0; i < doc.layers.length && !encontrado; i++) {
      if (doc.layers[i].locked || doc.layers[i].printable === false) continue;
      encontrado = ibdBuscarItemPorPrefixo(doc.layers[i], prefixo);
    }
    if (!encontrado) return 'ERRO: Posição ' + posId + ' não encontrada em camada editável do documento ativo.';
    doc.selection = null;
    encontrado.selected = true;
    var b = encontrado.geometricBounds;
    var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    var abIdx = -1;
    for (i = 0; i < doc.artboards.length; i++) {
      var r = doc.artboards[i].artboardRect;
      if (cx >= r[0] - 5 && cx <= r[2] + 5 && cy <= r[1] + 5 && cy >= r[3] - 5) {
        abIdx = i;
        doc.artboards.setActiveArtboardIndex(i);
        break;
      }
    }
    return 'OK|' + encontrado.name + '|' + abIdx;
  } catch (e) {
    return 'ERRO: ' + e.message;
  }
}

function ibdInspecionarSelecaoFolhaV2() {
  try {
    if (!app.documents.length) return 'ERRO: Nenhum documento aberto.';
    var doc = app.activeDocument;
    var sel = doc.selection;
    if (!sel || !sel.length) return 'ERRO: Selecione um item gerenciado na prancheta.';
    var atual = sel[0];
    while (atual && atual.typename !== 'Layer' && atual.typename !== 'Document') {
      if (atual.name && /^\[([^\]]+)\]/.test(atual.name)) {
        var m = atual.name.match(/^\[([^\]]+)\]/);
        var abIdx = doc.artboards.getActiveArtboardIndex();
        var abNome = doc.artboards[abIdx] ? doc.artboards[abIdx].name : '';
        return 'OK|' + m[1] + '|' + atual.name + '|' + abNome;
      }
      atual = atual.parent;
    }
    return 'ERRO: O objeto selecionado não pertence a uma posição gerenciada pelo DesignProd.';
  } catch (e) {
    return 'ERRO: ' + e.message;
  }
}


