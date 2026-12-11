/** Desloca cópias em grupos de preparação antes de mover a arte original. */
var IBDContornoDeslocado = (function () {
  var pt = 72 / 25.4;

  function selecionar(doc, original) {
    doc.selection = null;
    original.selected = true;
  }

  function itensDiretos(grupo) {
    var itens = [], colecao = grupo.pageItems;
    for (var i = 0; i < colecao.length; i++) {
      if (colecao[i].parent === grupo) itens.push(colecao[i]);
    }
    return itens;
  }

  function prepararTexto(item) {
    if (item.typename === 'TextFrame' || item.typename === 'TextFrameItem') return item.createOutline();
    if (item.typename === 'GroupItem') {
      var filhos = itensDiretos(item);
      for (var i = 0; i < filhos.length; i++) prepararTexto(filhos[i]);
    }
    return item;
  }

  function aplicarPintura(item, o) {
    var quantidade = 0, i;
    if (item.typename === 'PathItem') {
      if (item.guides || item.clipping) return 0;
      if (o.preencher) {
        item.filled = true;
        item.fillColor = o.cor;
        item.stroked = false;
        return 1;
      }
      item.filled = false;
      item.stroked = true;
      item.strokeWidth = o.espessuraPt;
      item.strokeColor = o.cor;
      item.strokeJoin = o.canto === 0 ? StrokeJoin.ROUNDENDJOIN :
        o.canto === 1 ? StrokeJoin.BEVELENDJOIN : StrokeJoin.MITERENDJOIN;
      if (o.canto === 2) item.strokeMiterLimit = o.limiteMitra;
      return 1;
    }
    if (item.typename === 'TextFrame' || item.typename === 'TextFrameItem') {
      var atributos = item.textRange.characterAttributes;
      atributos.fillColor = o.preencher ? o.cor : new NoColor();
      atributos.strokeColor = o.preencher ? new NoColor() : o.cor;
      if (!o.preencher) atributos.strokeWeight = o.espessuraPt;
      return 1;
    }
    if (item.typename === 'CompoundPathItem') {
      for (i = 0; i < item.pathItems.length; i++) quantidade += aplicarPintura(item.pathItems[i], o);
    } else if (item.typename === 'GroupItem') {
      var filhos = itensDiretos(item);
      for (i = 0; i < filhos.length; i++) quantidade += aplicarPintura(filhos[i], o);
    }
    return quantidade;
  }

  function criarGrupo(referencia) {
    var g = referencia.parent.groupItems.add();
    try {
      g.move(referencia, ElementPlacement.PLACEAFTER);
      return g;
    } catch (e) {
      g.remove();
      throw e;
    }
  }

  function expandir(doc, alvos) {
    doc.selection = alvos;
    app.redraw();
    app.executeMenuCommand('expandStyle');
  }

  function criarCopia(doc, par, o, efeito) {
    var destino = par.grupo;
    if (o.expandir) {
      par.contorno = destino.groupItems.add();
      par.contorno.name = 'Contorno expandido';
      destino = par.contorno;
    }
    var copia = par.original.duplicate(destino, ElementPlacement.PLACEATBEGINNING);
    if (o.expandir) copia = prepararTexto(copia);
    else copia.name = 'Deslocamento editável';
    if ((!o.expandir || o.preencher) && !aplicarPintura(copia, o)) {
      throw Error('A cópia precisa ter pelo menos um caminho ou texto editável.');
    }
    selecionar(doc, copia);
    copia.applyEffect(efeito);
    return copia;
  }

  function copiarParaUniao(item, destino) {
    if (item.typename === 'GroupItem' && !item.clipped) {
      var filhos = itensDiretos(item);
      for (var i = filhos.length-1; i >= 0; i--) copiarParaUniao(filhos[i], destino);
    } else {
      item.duplicate(destino, ElementPlacement.PLACEATBEGINNING);
    }
  }

  function unificar(doc, formas) {
    if (formas.length < 2) return;
    // A ação usa o mesmo comando Unir do painel Pathfinder.
    var nome = 'IBDUnir' + new Date().getTime();
    var codificado = '';
    for (var i = 0; i < nome.length; i++) codificado += nome.charCodeAt(i).toString(16);
    var arquivo = new File(Folder.temp.fsName + '/' + nome + '.aia');
    var carregada = false;
    try {
      arquivo.encoding = 'UTF-8';
      if (!arquivo.open('w')) throw Error('Não foi possível preparar a ação Unir do Pathfinder.');
      arquivo.write('/version 3\n/name [ ' + nome.length + ' ' + codificado + ' ]\n' +
        '/isOpen 0\n/actionCount 1\n/action-1 {\n/name [ 4 556e6972 ]\n/keyIndex 0\n/colorIndex 0\n/isOpen 0\n' +
        '/eventCount 1\n/event-1 {\n/useRulersIn1stQuadrant 0\n/internalName (ai_plugin_pathfinder)\n' +
        '/localizedName [ 10 5061746866696e646572 ]\n/isOpen 0\n/isOn 1\n/hasDialog 0\n' +
        '/parameterCount 1\n/parameter-1 {\n/key 1851878757\n/showInPalette 4294967295\n' +
        '/type (enumerated)\n/name [ 4 556e6972 ]\n/value 0\n}\n}\n}\n');
      arquivo.close();
      app.loadAction(arquivo);
      carregada = true;
      doc.selection = formas;
      app.doScript('Unir', nome, false);
    } finally {
      try { if (carregada) app.unloadAction(nome, ''); }
      finally { if (arquivo.exists) arquivo.remove(); }
    }
  }

  function ordenar(doc, pares) {
    var saida = [];
    for (var n = 0; n < doc.pageItems.length; n++) {
      var item = doc.pageItems[n];
      for (var i = 0; i < pares.length; i++) {
        if (pares[i].original === item) {
          saida.push(pares[i]);
          break;
        }
      }
      if (saida.length === pares.length) return saida;
    }
    throw Error('Não foi possível ordenar a seleção. Selecione objetos inteiros com a ferramenta Seleção (V).');
  }

  function aplicar(doc, originais, o) {
    var pares = [], copias = [], resultado = [], unido = null, base = null, i;
    var anterior = doc.selection, camadaAnterior = doc.activeLayer, interacao = app.userInteractionLevel;
    var efeito = '<LiveEffect name="Adobe Offset Path"><Dict data="R mlim ' +
      o.limiteMitra.toFixed(3) + ' R ofst ' + (o.deslocamentoMm * pt).toFixed(4) +
      ' I jntp ' + o.canto + ' "/></LiveEffect>';
    for (i = 0; i < originais.length; i++) {
      var item = originais[i];
      if (!item.parent.groupItems || item.typename === 'PathItem' && (item.clipping || item.guides) ||
          !/^(PathItem|CompoundPathItem|GroupItem|TextFrame|TextFrameItem)$/.test(item.typename)) {
        throw Error('Selecione caminhos, textos ou grupos inteiros com a ferramenta Seleção (V).');
      }
      pares.push({ original: item, grupo: null, destino: null });
    }

    try {
      app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
      for (i = 0; i < pares.length; i++) {
        var par = pares[i];
        par.grupo = criarGrupo(par.original);
        par.destino = par.grupo;
        par.grupo.name = 'Original + contorno';
        copias.push(criarCopia(doc, par, o, efeito));
      }
      if (o.expandir) expandir(doc, copias);

      if (o.unificar && o.expandir && pares.length > 1) {
        pares = ordenar(doc, pares);
        unido = criarGrupo(pares[0].original);
        unido.name = 'Originais + contorno unificado';
        base = doc.layers.add();
        doc.activeLayer = base;
        for (i = pares.length-1; i >= 0; i--) {
          // A cópia temporária mantém o grupo de origem válido para a restauração.
          copiarParaUniao(pares[i].contorno, base);
          pares[i].destino = unido;
        }
        unificar(doc, itensDiretos(base));
        var formas = itensDiretos(base), quantidade = 0;
        var contornoUnido = unido.groupItems.add();
        contornoUnido.name = 'Contorno unificado';
        for (i = formas.length-1; i >= 0; i--) {
          quantidade += aplicarPintura(formas[i], o);
          formas[i].move(contornoUnido, ElementPlacement.PLACEATBEGINNING);
        }
        if (!quantidade) throw Error('O Pathfinder não gerou um contorno vetorial.');
        base.remove();
        base = null;
        resultado = [unido];
      } else {
        for (i = 0; i < pares.length; i++) {
          if (o.expandir && !aplicarPintura(pares[i].contorno, o)) throw Error('O deslocamento não gerou um contorno vetorial.');
          resultado.push(pares[i].grupo);
        }
      }

      for (i = pares.length-1; i >= 0; i--) {
        pares[i].original.move(pares[i].destino, ElementPlacement.PLACEATBEGINNING);
        pares[i].movido = true;
      }
      // O painel Aparência exibe os efeitos do alvo selecionado.
      doc.selection = null;
      doc.selection = o.expandir ? resultado : copias;
    } catch (e) {
      // A camada e o empilhamento originais são recuperados pelas posições dos grupos.
      var preservarUnido = false;
      for (i = pares.length-1; i >= 0; i--) {
        var falha = pares[i];
        if (falha.movido) {
          try { falha.original.move(falha.grupo, ElementPlacement.PLACEBEFORE); }
          catch (_) { if (unido) preservarUnido = true; else continue; }
        }
        if (falha.grupo) falha.grupo.remove();
      }
      if (base) base.remove();
      if (unido && !preservarUnido) unido.remove();
      doc.selection = anterior;
      throw e;
    } finally {
      if (base || unido) doc.activeLayer = camadaAnterior;
      app.userInteractionLevel = interacao;
    }
    if (unido) {
      for (i = 0; i < pares.length; i++) pares[i].grupo.remove();
    }
    return resultado;
  }

  return { aplicar: aplicar };
}());
