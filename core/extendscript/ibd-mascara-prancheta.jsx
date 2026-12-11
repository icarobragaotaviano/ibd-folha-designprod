/** Máscara vetorial no formato da prancheta ativa. */
var IBDMascaraPrancheta = (function (p) {
  function aplicar(doc) {
    var anterior = doc.selection, camadaAnterior = doc.activeLayer, camada = null, mascara = null;
    if (anterior && anterior.typename === 'TextRange') {
      throw Error('Saia da edição de texto para aplicar a máscara da prancheta.');
    }

    try {
      var a = doc.artboards[doc.artboards.getActiveArtboardIndex()], b = a.artboardRect;
      doc.selection = null;
      doc.selectObjectsOnActiveArtboard();

      var objetos = [], selecionados = doc.selection || [];
      for (var i = 0; i < selecionados.length; i++) {
        var item = selecionados[i];
        if (item.typename === 'PathItem' && item.guides) continue;
        if (p.editavel(item)) objetos.push(item);
      }
      if (!objetos.length) throw Error('A prancheta ativa está sem objetos visíveis e editáveis.');

      camada = doc.layers.add();
      camada.name = 'Recorte · ' + a.name;
      mascara = p.ret(camada, b, 0, 0, (b[2]-b[0])/p.pt, (b[1]-b[3])/p.pt, null, 0);
      mascara.name = 'Limite da prancheta';
      objetos.push(mascara);
      doc.selection = objetos;

      // Usa o comando nativo, que conserva a ordem dos objetos e os grupos internos.
      app.executeMenuCommand('makeMask');
      var grupo = mascara.parent;
      if (grupo.typename !== 'GroupItem' || !grupo.clipped || !mascara.clipping) {
        throw Error('O Illustrator não conseguiu concluir a máscara de corte.');
      }
      grupo.name = camada.name;
      doc.selection = [grupo];
      return grupo;
    } catch (e) {
      // A camada nova pode conter arte original se o comando nativo já a moveu.
      if (camada && (!camada.pageItems.length || camada.pageItems.length === 1 && camada.pageItems[0] === mascara)) {
        camada.remove();
      }
      doc.activeLayer = camadaAnterior;
      doc.selection = anterior;
      throw e;
    }
  }

  return { aplicar: aplicar };
}(IBDPP));
