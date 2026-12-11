/**
 * @ibd-id illustrator/imposicao-livretos
 * @ibd-titulo Livretos
 * @ibd-descricao Monte livretos de grampo canoa com páginas em branco e marcas de dobra.
 * @ibd-icone ai-livreto
 * @ibd-app illustrator
 * @ibd-versao 1.0.0
 * @ibd-tags imposição, livreto, frente e verso, dobra, sangria, refilo
 * @ibd-doc docs/folha/README.md
 */
#target illustrator
#include "../../../core/extendscript/ibd-ui.jsx"
#include "../../../core/extendscript/ibd-preimpressao.jsx"
#include "../../../core/extendscript/ibd-editorial.jsx"
#include "../../../nobel/imposicao/grade.js"
#include "../../../core/extendscript/ibd-plano-imposicao.jsx"
#include "../../../core/extendscript/ibd-imposicao-arte.jsx"

IBDPP.executar('Imposição de livretos',function () {
  IBDImposicaoArte.abrir('Imposição de livretos',true);
});
