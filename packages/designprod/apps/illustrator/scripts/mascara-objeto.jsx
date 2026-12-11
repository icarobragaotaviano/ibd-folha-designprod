/**
 * @ibd-id illustrator/mascara-objeto
 * @ibd-titulo Máscara do objeto
 * @ibd-descricao Envolva o objeto ou grupo selecionado em uma máscara de corte nos limites visíveis dele.
 * @ibd-icone ai-mascara-objeto
 * @ibd-app illustrator
 * @ibd-versao 1.0.0
 * @ibd-tags máscara, clipping mask, recorte, objeto, seleção, agrupar, arte-final
 * @ibd-doc docs/folha/README.md
 */
#target illustrator

// Com a ferramenta Seleção (V), selecione um objeto ou grupo inteiro.
(function () {
    function ehRecorte(item) {
        if (item.typename === "PathItem") return item.clipping;
        if (item.typename === "CompoundPathItem") {
            for (var i = 0; i < item.pathItems.length; i++) {
                if (item.pathItems[i].clipping) return true;
            }
        }
        return false;
    }

    function limitesDoObjeto(item) {
        // O Illustrator pode incluir arte escondida nos limites de um grupo recortado.
        if (item.typename === "GroupItem" && item.clipped) {
            for (var i = 0; i < item.pageItems.length; i++) {
                var filho = item.pageItems[i];
                if (filho.parent === item && ehRecorte(filho)) return filho.geometricBounds;
            }
        }
        return item.visibleBounds;
    }

    if (!app.documents.length) {
        alert("Abra um documento para criar a máscara.");
        return;
    }
    var doc = app.activeDocument;
    var selecao = doc.selection;
    if (!selecao || selecao.typename === "TextRange" || selecao.length !== 1) {
        alert("Selecione um único objeto ou grupo inteiro com a ferramenta Seleção (V).");
        return;
    }

    var objeto = selecao[0], grupo = null;
    try {
        var pai = objeto.parent;
        if ((pai.typename !== "Layer" && pai.typename !== "GroupItem") ||
            !objeto.editable || ehRecorte(objeto) || (objeto.typename === "PathItem" && objeto.guides)) {
            throw Error("Selecione o objeto inteiro, fora da edição de texto ou de uma máscara existente.");
        }
        var b = limitesDoObjeto(objeto);
        if (!b || !isFinite(b[0]) || !isFinite(b[1]) || !isFinite(b[2]) || !isFinite(b[3]) ||
            b[0] === b[2] || b[1] === b[3]) {
            throw Error("O objeto precisa ter largura e altura visíveis maiores que zero.");
        }

        grupo = pai.groupItems.add();
        grupo.move(objeto, ElementPlacement.PLACEBEFORE);
        grupo.name = objeto.name ? "Recorte · " + objeto.name : "Recorte do objeto";

        var mascara = grupo.pathItems.add();
        mascara.name = "Limite do objeto";
        mascara.setEntirePath([[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]);
        mascara.closed = true;
        mascara.filled = false;
        mascara.stroked = false;

        objeto.move(grupo, ElementPlacement.PLACEATEND);
        mascara.clipping = true;
        grupo.clipped = true;
        doc.selection = [grupo];
    } catch (erro) {
        try {
            if (grupo) {
                if (objeto.parent === grupo) objeto.move(grupo, ElementPlacement.PLACEAFTER);
                grupo.remove();
            }
            doc.selection = [objeto];
        } catch (erroRestauracao) {
            alert("A criação foi interrompida. Confira a seleção no painel Camadas.\n" + erroRestauracao.message);
            return;
        }
        alert("Máscara do objeto\n" + erro.message);
    }
}());
