/**
 * @ibd-id illustrator/mascara-prancheta
 * @ibd-titulo Máscara da prancheta
 * @ibd-descricao Agrupe a arte editável da prancheta ativa em uma máscara de corte no tamanho exato dela.
 * @ibd-icone ai-mascara-prancheta
 * @ibd-app illustrator
 * @ibd-versao 1.0.0
 * @ibd-tags máscara, clipping mask, recorte, prancheta, agrupar, arte-final
 * @ibd-doc docs/folha/README.md
 */
#target illustrator
#include "../../../core/extendscript/ibd-preimpressao.jsx"
#include "../../../core/extendscript/ibd-mascara-prancheta.jsx"

IBDPP.executar('Máscara da prancheta', function () {
  IBDMascaraPrancheta.aplicar(IBDPP.doc(false));
});
