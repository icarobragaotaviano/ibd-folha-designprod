/**
 * @ibd-id illustrator/deslocamento-expandir-contorno
 * @ibd-titulo Deslocar contorno
 * @ibd-descricao Desloque uma cópia atrás do original com preenchimento ou traço e escolha entre efeito editável e vetor expandido.
 * @ibd-icone ai-offset
 * @ibd-app illustrator
 * @ibd-versao 1.2.0
 * @ibd-tags offset, deslocamento, contorno, faca, sangria, expand
 * @ibd-doc docs/ferramentas-vetor.md
 */
#target illustrator

#include "../../../core/extendscript/ibd-ui.jsx"
#include "../../../core/extendscript/ibd-prefs.jsx"
#include "../../../core/extendscript/ibd-contorno-deslocado.jsx"

(function () {
  var ID = 'illustrator/deslocamento-expandir-contorno';
  IBD.exigirHost(['illustrator']);

  if (!app.documents.length) {
    IBD.alerta('Abra um documento e selecione pelo menos um objeto.');
    return;
  }

  var doc = app.activeDocument;
  if (!doc.selection || typeof doc.selection.length !== 'number' || !doc.selection.length || doc.selection.typename === 'TextRange') {
    IBD.alerta('Selecione pelo menos um caminho, forma, texto ou grupo com a ferramenta Selecao (V).');
    return;
  }

  var salvas = IBD.prefs.ler(ID);

  function corRgbaPreview(preset) {
    if (!preset) return [236 / 255, 72 / 255, 153 / 255, 1];
    if (preset.indexOf('Vermelho') === 0) return [235 / 255, 58 / 255, 58 / 255, 1];
    if (preset.indexOf('Ciano') === 0) return [0 / 255, 188 / 255, 242 / 255, 1];
    if (preset.indexOf('Preto') === 0) return [215 / 255, 220 / 255, 230 / 255, 1];
    if (preset.indexOf('Personalizado') === 0) return [240 / 255, 196 / 255, 25 / 255, 1];
    return [236 / 255, 72 / 255, 153 / 255, 1];
  }

  var modos = ['Expandir aparência', 'Manter aparência editável', 'Expandir e unificar contornos'];
  var opcoes = IBD.ui.formulario('Deslocar contorno', [
    {
      id: 'previa',
      tipo: 'preview',
      grupo: 'Prévia do deslocamento',
      largura: 390,
      altura: 122,
      legenda: function (v) {
        var off = Number(v.deslocamentoMm);
        var sinal = (!isNaN(off) && off > 0) ? '+' : '';
        return 'Offset ' + (isNaN(off) ? '?' : sinal + off) + ' mm · ' + (v.cantos || 'Mitra') + (v.pintura === 'Preenchimento' ? ' · preenchimento' : ' · traço ' + (v.espessuraPt || 1) + ' pt');
      },
      desenhar: function (g, w, h, v, d) {
        var bw = 116, bh = 54;
        var bx = (w - bw) / 2, by = (h - bh) / 2;
        var off = Number(v.deslocamentoMm);
        if (isNaN(off)) off = 2;
        var px = Math.max(-18, Math.min(22, off * 4));
        var ew = Math.max(20, bw + 2 * px);
        var eh = Math.max(12, bh + 2 * px);
        var ex = (w - ew) / 2, ey = (h - eh) / 2;
        var esp = Math.max(1, Math.min(4, Number(v.espessuraPt) || 1));
        var col = corRgbaPreview(v.corPreset);
        var preencher = v.pintura === 'Preenchimento';
        d.retangulo(g, ex, ey, ew, eh, preencher ? col : null, preencher ? null : col, esp);
        d.retangulo(g, bx, by, bw, bh, d.cor(38, 44, 56, 1), d.cor(120, 130, 150, 1), 1);
      }
    },
    {
      id: 'deslocamentoMm',
      rotulo: 'Deslocamento (mm)',
      grupo: 'Deslocamento e cantos',
      tipo: 'numero',
      presets: [-3, -2, 2, 3, 5],
      padrao: salvas.deslocamentoMm === undefined ? 2 : salvas.deslocamentoMm,
      ajuda: 'Positivo expande para fora; negativo retrai para dentro.'
    },
    {
      id: 'cantos',
      rotulo: 'Cantos (Join)',
      grupo: 'Deslocamento e cantos',
      tipo: 'escolha',
      opcoes: ['Mitra (reto)', 'Arredondado', 'Chanfrado'],
      presets: ['Mitra (reto)', 'Arredondado', 'Chanfrado'],
      padrao: salvas.cantos || 'Mitra (reto)'
    },
    {
      id: 'limiteMitra',
      rotulo: 'Limite de mitra',
      grupo: 'Deslocamento e cantos',
      tipo: 'numero',
      padrao: salvas.limiteMitra === undefined ? 4 : salvas.limiteMitra
    },
    {
      id: 'pintura',
      rotulo: 'Pintura da cópia',
      grupo: 'Pintura',
      tipo: 'escolha',
      opcoes: ['Traço', 'Preenchimento'],
      padrao: salvas.pintura || 'Traço'
    },
    {
      id: 'espessuraPt',
      rotulo: 'Espessura contorno (pt)',
      grupo: 'Pintura',
      tipo: 'numero',
      presets: [0.5, 1, 1.5, 2],
      padrao: salvas.espessuraPt === undefined ? 1 : salvas.espessuraPt
    },
    {
      id: 'corPreset',
      rotulo: 'Cor da cópia',
      grupo: 'Pintura',
      tipo: 'escolha',
      opcoes: [
        'Magenta corte (0,100,0,0)',
        'Vermelho (0,100,100,0)',
        'Ciano (100,0,0,0)',
        'Preto (0,0,0,100)',
        'Personalizado (CMYK)'
      ],
      cores: [
        { curto: 'Magenta', valor: 'Magenta corte (0,100,0,0)', rgb: [230, 0, 126] },
        { curto: 'Vermelho', valor: 'Vermelho (0,100,100,0)', rgb: [220, 30, 30] },
        { curto: 'Ciano', valor: 'Ciano (100,0,0,0)', rgb: [0, 160, 230] },
        { curto: 'Preto', valor: 'Preto (0,0,0,100)', rgb: [30, 30, 35] }
      ],
      padrao: salvas.corPreset || 'Magenta corte (0,100,0,0)'
    },
    {
      id: 'cmykCustom',
      rotulo: 'CMYK custom (C,M,Y,K)',
      grupo: 'Pintura',
      tipo: 'texto',
      padrao: salvas.cmykCustom || '0, 100, 100, 0'
    },
    {
      id: 'saida',
      rotulo: 'Saída',
      grupo: 'Comportamento',
      tipo: 'escolha',
      opcoes: modos,
      padrao: salvas.saida || (salvas.unificar ? modos[2] : modos[0]),
      ajuda: 'A cópia fica atrás do original no grupo.'
    }
  ], 'Executar', {
    subtitulo: doc.selection.length + ' objeto(s) selecionado(s) · Original na frente, contorno atrás',
    largura: 455,
    aoMudar: function (controles, v) {
      controles.espessuraPt.enabled = v.pintura !== 'Preenchimento';
    }
  });

  if (!opcoes) return;

  var offsetMm = Number(opcoes.deslocamentoMm);
  var limiteMitra = Number(opcoes.limiteMitra);
  var espessuraPt = Number(opcoes.espessuraPt);

  if (!isFinite(offsetMm) || offsetMm === 0) {
    IBD.alerta('Informe um deslocamento diferente de zero (em mm).');
    return;
  }
  if (!isFinite(limiteMitra) || limiteMitra < 1) limiteMitra = 4;
  if (opcoes.pintura !== 'Preenchimento' && (!isFinite(espessuraPt) || espessuraPt <= 0)) {
    IBD.alerta('A espessura do contorno deve ser maior que zero.');
    return;
  }

  var cmyk = resolverCmyk(opcoes.corPreset, opcoes.cmykCustom);
  if (!cmyk) {
    IBD.alerta('Cor CMYK invalida. Use quatro valores entre 0 e 100 separados por virgula.');
    return;
  }

  var originais = [], modo = String(opcoes.saida);
  if (modo !== modos[0] && modo !== modos[1] && modo !== modos[2]) {
    IBD.alerta('Selecione uma saída para o deslocamento.');
    return;
  }
  for (var i = 0; i < doc.selection.length; i++) originais.push(doc.selection[i]);
  try {
    IBDContornoDeslocado.aplicar(doc, originais, {
      deslocamentoMm: offsetMm,
      limiteMitra: limiteMitra,
      espessuraPt: espessuraPt,
      canto: opcoes.cantos === 'Arredondado' ? 0 : (opcoes.cantos === 'Chanfrado' ? 1 : 2),
      cor: criarCorDocumento(doc, cmyk),
      preencher: opcoes.pintura === 'Preenchimento',
      expandir: modo !== modos[1],
      unificar: modo === modos[2]
    });
    opcoes.limiteMitra = limiteMitra;
    IBD.prefs.gravar(ID, opcoes);
  } catch (e) {
    IBD.alerta('Não foi possível criar o contorno.\n' + e.message);
  }

  function resolverCmyk(preset, customStr) {
    if (preset.indexOf('Magenta') === 0) return [0, 100, 0, 0];
    if (preset.indexOf('Vermelho') === 0) return [0, 100, 100, 0];
    if (preset.indexOf('Ciano') === 0) return [100, 0, 0, 0];
    if (preset.indexOf('Preto') === 0) return [0, 0, 0, 100];

    var partes = String(customStr || '').replace(/;/g, ',').split(',');
    if (partes.length !== 4) return null;
    var vals = [];
    for (var p = 0; p < 4; p++) {
      var n = parseFloat(partes[p].replace(/^\s+|\s+$/g, ''));
      if (isNaN(n) || n < 0 || n > 100) return null;
      vals.push(n);
    }
    return vals;
  }

  function criarCorDocumento(documento, cmykArr) {
    var c = cmykArr[0], m = cmykArr[1], y = cmykArr[2], k = cmykArr[3];
    if (typeof DocumentColorSpace !== 'undefined' && documento.documentColorSpace === DocumentColorSpace.RGB) {
      var rgb = new RGBColor();
      rgb.red = Math.round(255 * (1 - c / 100) * (1 - k / 100));
      rgb.green = Math.round(255 * (1 - m / 100) * (1 - k / 100));
      rgb.blue = Math.round(255 * (1 - y / 100) * (1 - k / 100));
      return rgb;
    }
    var col = new CMYKColor();
    col.cyan = c;
    col.magenta = m;
    col.yellow = y;
    col.black = k;
    return col;
  }

})();
