/* Gerado automaticamente a partir de tools/lib/icones.mjs — nao edite manualmente. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.IBDIcones = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  var PALETA_ICONES = [
  {
    "nome": "Ouro IBD",
    "hex": "#f0c419",
    "fundo": "#242014"
  },
  {
    "nome": "Azul Técnico",
    "hex": "#68a8e8",
    "fundo": "#142234"
  },
  {
    "nome": "Verde Corte",
    "hex": "#52b788",
    "fundo": "#13281e"
  },
  {
    "nome": "Magenta Faca",
    "hex": "#ec4899",
    "fundo": "#2f1426"
  },
  {
    "nome": "Laranja Vetor",
    "hex": "#f59e0b",
    "fundo": "#2e1f11"
  },
  {
    "nome": "Violeta Layout",
    "hex": "#a78bfa",
    "fundo": "#211b36"
  }
];
  var ICONES = {
  "ibd-estudio": {
    "rotulo": "IBD Estúdio",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "line",
        "x1": 3,
        "y1": 8,
        "x2": 3,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 3,
        "x2": 8,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 16,
        "y1": 21,
        "x2": 21,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 21,
        "x2": 21,
        "y2": 16
      },
      {
        "tipo": "line",
        "x1": 6,
        "y1": 17,
        "x2": 13.5,
        "y2": 9.5
      },
      {
        "tipo": "line",
        "x1": 13.5,
        "y1": 9.5,
        "x2": 17,
        "y2": 13
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 13,
        "x2": 9.5,
        "y2": 20.5
      },
      {
        "tipo": "line",
        "x1": 9.5,
        "y1": 20.5,
        "x2": 6,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 6,
        "y1": 21,
        "x2": 6,
        "y2": 17
      },
      {
        "tipo": "line",
        "x1": 13.5,
        "y1": 9.5,
        "x2": 16.5,
        "y2": 6.5
      },
      {
        "tipo": "line",
        "x1": 16.5,
        "y1": 6.5,
        "x2": 20,
        "y2": 10
      },
      {
        "tipo": "line",
        "x1": 20,
        "y1": 10,
        "x2": 17,
        "y2": 13
      }
    ]
  },
  "ibd-producao": {
    "rotulo": "IBD Produção",
    "cor": "#78c9a1",
    "paths": [
      {
        "tipo": "rect",
        "x": 3,
        "y": 4,
        "w": 18,
        "h": 16,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 6.5,
        "y": 7.5,
        "w": 4.5,
        "h": 4.5,
        "rx": 0.7,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 13.5,
        "y1": 13,
        "x2": 15.5,
        "y2": 15
      },
      {
        "tipo": "line",
        "x1": 15.5,
        "y1": 15,
        "x2": 19,
        "y2": 11
      },
      {
        "tipo": "line",
        "x1": 6.5,
        "y1": 16,
        "x2": 10.5,
        "y2": 16
      }
    ]
  },
  "ai-papel": {
    "rotulo": "Papel padrão",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "line",
        "x1": 17,
        "y1": 21,
        "x2": 6,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 6,
        "y1": 21,
        "x2": 6,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 6,
        "y1": 3,
        "x2": 14,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 3,
        "x2": 18,
        "y2": 7
      },
      {
        "tipo": "line",
        "x1": 18,
        "y1": 7,
        "x2": 18,
        "y2": 10
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 3,
        "x2": 14,
        "y2": 7
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 7,
        "x2": 18,
        "y2": 7
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 15.5,
        "x2": 21,
        "y2": 15.5
      },
      {
        "tipo": "line",
        "x1": 17.5,
        "y1": 12,
        "x2": 17.5,
        "y2": 19
      }
    ]
  },
  "ai-peca": {
    "rotulo": "Peças padrão",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 3,
        "y": 6,
        "w": 18,
        "h": 12,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "circle",
        "cx": 8,
        "cy": 12,
        "r": 1.7,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 12.5,
        "y1": 10,
        "x2": 17.5,
        "y2": 10
      },
      {
        "tipo": "line",
        "x1": 12.5,
        "y1": 14,
        "x2": 16,
        "y2": 14
      }
    ]
  },
  "ai-retangulo": {
    "rotulo": "Retângulo da prancheta",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 7,
        "y": 7.5,
        "w": 10,
        "h": 9,
        "rx": 1,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 7,
        "x2": 3,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 3,
        "x2": 7,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 3,
        "x2": 21,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 3,
        "x2": 21,
        "y2": 7
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 17,
        "x2": 3,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 21,
        "x2": 7,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 21,
        "x2": 21,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 21,
        "x2": 21,
        "y2": 17
      }
    ]
  },
  "ai-mascara-prancheta": {
    "rotulo": "Máscara da prancheta",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 5,
        "y": 5,
        "w": 14,
        "h": 14,
        "rx": 1,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 5,
        "y1": 14,
        "x2": 10,
        "y2": 9
      },
      {
        "tipo": "line",
        "x1": 10,
        "y1": 9,
        "x2": 16,
        "y2": 15
      },
      {
        "tipo": "line",
        "x1": 16,
        "y1": 15,
        "x2": 19,
        "y2": 12
      },
      {
        "tipo": "line",
        "x1": 2.5,
        "y1": 7.5,
        "x2": 2.5,
        "y2": 2.5
      },
      {
        "tipo": "line",
        "x1": 2.5,
        "y1": 2.5,
        "x2": 7.5,
        "y2": 2.5
      },
      {
        "tipo": "line",
        "x1": 16.5,
        "y1": 21.5,
        "x2": 21.5,
        "y2": 21.5
      },
      {
        "tipo": "line",
        "x1": 21.5,
        "y1": 21.5,
        "x2": 21.5,
        "y2": 16.5
      }
    ]
  },
  "ai-mascara-objeto": {
    "rotulo": "Máscara do objeto",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 5,
        "y": 5,
        "w": 14,
        "h": 14,
        "rx": 1,
        "stroke": true
      },
      {
        "tipo": "circle",
        "cx": 12,
        "cy": 12,
        "r": 4,
        "stroke": true
      },
      {
        "tipo": "circle",
        "cx": 5,
        "cy": 5,
        "r": 1.3,
        "fill": true
      },
      {
        "tipo": "circle",
        "cx": 19,
        "cy": 5,
        "r": 1.3,
        "fill": true
      },
      {
        "tipo": "circle",
        "cx": 5,
        "cy": 19,
        "r": 1.3,
        "fill": true
      },
      {
        "tipo": "circle",
        "cx": 19,
        "cy": 19,
        "r": 1.3,
        "fill": true
      }
    ]
  },
  "ai-camadas": {
    "rotulo": "Organizar documento",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "line",
        "x1": 3,
        "y1": 8,
        "x2": 12,
        "y2": 3.5
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 3.5,
        "x2": 21,
        "y2": 8
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 8,
        "x2": 12,
        "y2": 12.5
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 12.5,
        "x2": 3,
        "y2": 8
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 12.5,
        "x2": 12,
        "y2": 17
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 17,
        "x2": 21,
        "y2": 12.5
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 17,
        "x2": 12,
        "y2": 21.5
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 21.5,
        "x2": 21,
        "y2": 17
      }
    ]
  },
  "ai-margem": {
    "rotulo": "Margem de segurança",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 3.5,
        "y": 3.5,
        "w": 17,
        "h": 17,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 7.5,
        "y": 7.5,
        "w": 9,
        "h": 9,
        "rx": 0.5,
        "dash": "2 1.8",
        "stroke": true
      }
    ]
  },
  "ai-guias-selecao": {
    "rotulo": "Guias da seleção",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 8.5,
        "y": 8.5,
        "w": 7,
        "h": 7,
        "rx": 1,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 5,
        "y1": 3,
        "x2": 5,
        "y2": 7
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 5,
        "x2": 7,
        "y2": 5
      },
      {
        "tipo": "line",
        "x1": 19,
        "y1": 3,
        "x2": 19,
        "y2": 7
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 5,
        "x2": 21,
        "y2": 5
      },
      {
        "tipo": "line",
        "x1": 5,
        "y1": 17,
        "x2": 5,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 19,
        "x2": 7,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 19,
        "y1": 17,
        "x2": 19,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 19,
        "x2": 21,
        "y2": 19
      }
    ]
  },
  "ai-cotas": {
    "rotulo": "Cotar seleção",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 6,
        "y": 4,
        "w": 12,
        "h": 8,
        "rx": 1.2,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 4,
        "y1": 19,
        "x2": 20,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 7,
        "y1": 16,
        "x2": 4,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 4,
        "y1": 19,
        "x2": 7,
        "y2": 22
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 16,
        "x2": 20,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 20,
        "y1": 19,
        "x2": 17,
        "y2": 22
      }
    ]
  },
  "ai-gabaritos": {
    "rotulo": "Gabaritos",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 3.5,
        "y": 4,
        "w": 17,
        "h": 16,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 3.5,
        "y1": 9,
        "x2": 20.5,
        "y2": 9
      },
      {
        "tipo": "line",
        "x1": 10,
        "y1": 9,
        "x2": 10,
        "y2": 20
      },
      {
        "tipo": "line",
        "x1": 13.4,
        "y1": 13,
        "x2": 17,
        "y2": 13
      },
      {
        "tipo": "line",
        "x1": 13.4,
        "y1": 16.4,
        "x2": 17,
        "y2": 16.4
      }
    ]
  },
  "ai-caderno": {
    "rotulo": "Cadernos",
    "cor": "#a78bfa",
    "paths": [
      {
        "tipo": "rect",
        "x": 5,
        "y": 3.5,
        "w": 14,
        "h": 17,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 7.5,
        "x2": 6.5,
        "y2": 7.5
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 12,
        "x2": 6.5,
        "y2": 12
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 16.5,
        "x2": 6.5,
        "y2": 16.5
      },
      {
        "tipo": "line",
        "x1": 9,
        "y1": 9,
        "x2": 15.5,
        "y2": 9
      },
      {
        "tipo": "line",
        "x1": 9,
        "y1": 13,
        "x2": 15.5,
        "y2": 13
      },
      {
        "tipo": "line",
        "x1": 9,
        "y1": 17,
        "x2": 13.5,
        "y2": 17
      }
    ]
  },
  "ai-calendario": {
    "rotulo": "Calendários",
    "cor": "#a78bfa",
    "paths": [
      {
        "tipo": "rect",
        "x": 4,
        "y": 5,
        "w": 16,
        "h": 15.5,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 4,
        "y1": 10,
        "x2": 20,
        "y2": 10
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 3,
        "x2": 8,
        "y2": 6.7
      },
      {
        "tipo": "line",
        "x1": 16,
        "y1": 3,
        "x2": 16,
        "y2": 6.7
      },
      {
        "tipo": "circle",
        "cx": 8,
        "cy": 13.5,
        "r": 1,
        "fill": true
      },
      {
        "tipo": "circle",
        "cx": 12,
        "cy": 13.5,
        "r": 1,
        "fill": true
      },
      {
        "tipo": "circle",
        "cx": 16,
        "cy": 13.5,
        "r": 1,
        "fill": true
      },
      {
        "tipo": "circle",
        "cx": 8,
        "cy": 17,
        "r": 1,
        "fill": true
      },
      {
        "tipo": "circle",
        "cx": 12,
        "cy": 17,
        "r": 1,
        "fill": true
      }
    ]
  },
  "ai-estruturas": {
    "rotulo": "Estruturas de calendário",
    "cor": "#a78bfa",
    "paths": [
      {
        "tipo": "line",
        "x1": 3,
        "y1": 19,
        "x2": 8,
        "y2": 5
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 5,
        "x2": 18,
        "y2": 5
      },
      {
        "tipo": "line",
        "x1": 18,
        "y1": 5,
        "x2": 21,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 19,
        "x2": 3,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 16,
        "y1": 5,
        "x2": 13,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 11,
        "x2": 12,
        "y2": 11
      },
      {
        "tipo": "line",
        "x1": 7.2,
        "y1": 14,
        "x2": 11.4,
        "y2": 14
      }
    ]
  },
  "ai-duplex": {
    "rotulo": "Frente e verso",
    "cor": "#78c9a1",
    "paths": [
      {
        "tipo": "line",
        "x1": 5,
        "y1": 15,
        "x2": 3,
        "y2": 15
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 15,
        "x2": 3,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 4,
        "x2": 13,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 13,
        "y1": 4,
        "x2": 13,
        "y2": 7
      },
      {
        "tipo": "rect",
        "x": 11,
        "y": 9,
        "w": 10,
        "h": 11,
        "rx": 1.2,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 7,
        "y1": 6.8,
        "x2": 15.5,
        "y2": 6.8
      },
      {
        "tipo": "line",
        "x1": 13.5,
        "y1": 4.8,
        "x2": 15.5,
        "y2": 6.8
      },
      {
        "tipo": "line",
        "x1": 15.5,
        "y1": 6.8,
        "x2": 13.5,
        "y2": 8.8
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 17,
        "x2": 5.5,
        "y2": 17
      },
      {
        "tipo": "line",
        "x1": 7.6,
        "y1": 14.9,
        "x2": 5.5,
        "y2": 17
      },
      {
        "tipo": "line",
        "x1": 5.5,
        "y1": 17,
        "x2": 7.6,
        "y2": 19.1
      }
    ]
  },
  "ai-livreto": {
    "rotulo": "Livretos",
    "cor": "#78c9a1",
    "paths": [
      {
        "tipo": "line",
        "x1": 12,
        "y1": 6,
        "x2": 8,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 4,
        "x2": 3,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 4,
        "x2": 3,
        "y2": 18
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 18,
        "x2": 8,
        "y2": 18
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 18,
        "x2": 12,
        "y2": 20
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 20,
        "x2": 16,
        "y2": 18
      },
      {
        "tipo": "line",
        "x1": 16,
        "y1": 18,
        "x2": 21,
        "y2": 18
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 18,
        "x2": 21,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 4,
        "x2": 16,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 16,
        "y1": 4,
        "x2": 12,
        "y2": 6
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 6,
        "x2": 12,
        "y2": 20
      },
      {
        "tipo": "line",
        "x1": 6,
        "y1": 9,
        "x2": 9,
        "y2": 9.7
      },
      {
        "tipo": "line",
        "x1": 6,
        "y1": 13,
        "x2": 9,
        "y2": 13.7
      },
      {
        "tipo": "line",
        "x1": 15,
        "y1": 9.7,
        "x2": 18,
        "y2": 9
      },
      {
        "tipo": "line",
        "x1": 15,
        "y1": 13.7,
        "x2": 18,
        "y2": 13
      }
    ]
  },
  "ai-folha": {
    "rotulo": "Folha",
    "cor": "#78c9a1",
    "paths": [
      {
        "tipo": "rect",
        "x": 3,
        "y": 4,
        "w": 18,
        "h": 16,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 6,
        "y": 7,
        "w": 4.5,
        "h": 4,
        "rx": 0.6,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 13.5,
        "y": 7,
        "w": 4.5,
        "h": 4,
        "rx": 0.6,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 6,
        "y": 13,
        "w": 4.5,
        "h": 4,
        "rx": 0.6,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 13.5,
        "y": 13,
        "w": 4.5,
        "h": 4,
        "rx": 0.6,
        "stroke": true
      }
    ]
  },
  "ai-corte-vinco": {
    "rotulo": "Corte e vinco",
    "cor": "#ee8abc",
    "paths": [
      {
        "tipo": "line",
        "x1": 3,
        "y1": 7,
        "x2": 3,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 3,
        "x2": 7,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 3,
        "x2": 21,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 3,
        "x2": 21,
        "y2": 7
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 17,
        "x2": 3,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 21,
        "x2": 7,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 21,
        "x2": 21,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 21,
        "x2": 21,
        "y2": 17
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 4.5,
        "x2": 12,
        "y2": 7.5
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 10.5,
        "x2": 12,
        "y2": 13.5
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 16.5,
        "x2": 12,
        "y2": 19.5
      }
    ]
  },
  "ai-offset": {
    "rotulo": "Deslocar contorno",
    "cor": "#ee8abc",
    "paths": [
      {
        "tipo": "line",
        "x1": 12,
        "y1": 3,
        "x2": 21,
        "y2": 12
      },
      {
        "tipo": "line",
        "x1": 21,
        "y1": 12,
        "x2": 12,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 21,
        "x2": 3,
        "y2": 12
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 12,
        "x2": 12,
        "y2": 3
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 7.5,
        "x2": 16.5,
        "y2": 12
      },
      {
        "tipo": "line",
        "x1": 16.5,
        "y1": 12,
        "x2": 12,
        "y2": 16.5
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 16.5,
        "x2": 7.5,
        "y2": 12
      },
      {
        "tipo": "line",
        "x1": 7.5,
        "y1": 12,
        "x2": 12,
        "y2": 7.5
      }
    ]
  },
  "ai-impressao-corte": {
    "rotulo": "Impressão e corte",
    "cor": "#ee8abc",
    "paths": [
      {
        "tipo": "rect",
        "x": 3,
        "y": 7.5,
        "w": 18,
        "h": 11.5,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 7,
        "y1": 7.5,
        "x2": 7,
        "y2": 3.5
      },
      {
        "tipo": "line",
        "x1": 7,
        "y1": 3.5,
        "x2": 17,
        "y2": 3.5
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 3.5,
        "x2": 17,
        "y2": 7.5
      },
      {
        "tipo": "line",
        "x1": 7,
        "y1": 16,
        "x2": 7,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 7,
        "y1": 21,
        "x2": 17,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 21,
        "x2": 17,
        "y2": 16
      },
      {
        "tipo": "line",
        "x1": 17,
        "y1": 16,
        "x2": 7,
        "y2": 16
      },
      {
        "tipo": "circle",
        "cx": 17.7,
        "cy": 11.6,
        "r": 1,
        "fill": true
      },
      {
        "tipo": "line",
        "x1": 9.5,
        "y1": 11.5,
        "x2": 13,
        "y2": 11.5
      }
    ]
  },
  "ai-verniz": {
    "rotulo": "Verniz e hot stamping",
    "cor": "#ee8abc",
    "paths": [
      {
        "tipo": "line",
        "x1": 10,
        "y1": 4,
        "x2": 14,
        "y2": 10
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 10,
        "x2": 15,
        "y2": 13
      },
      {
        "tipo": "line",
        "x1": 15,
        "y1": 13,
        "x2": 14,
        "y2": 16.5
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 16.5,
        "x2": 11,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 11,
        "y1": 19,
        "x2": 7.5,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 7.5,
        "y1": 19,
        "x2": 4.5,
        "y2": 16.5
      },
      {
        "tipo": "line",
        "x1": 4.5,
        "y1": 16.5,
        "x2": 3.5,
        "y2": 13
      },
      {
        "tipo": "line",
        "x1": 3.5,
        "y1": 13,
        "x2": 4.5,
        "y2": 10.5
      },
      {
        "tipo": "line",
        "x1": 4.5,
        "y1": 10.5,
        "x2": 10,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 18.5,
        "y1": 3,
        "x2": 18.5,
        "y2": 9
      },
      {
        "tipo": "line",
        "x1": 15.5,
        "y1": 6,
        "x2": 21.5,
        "y2": 6
      }
    ]
  },
  "ai-preflight-rapido": {
    "rotulo": "Preflight rápido",
    "cor": "#78c9a1",
    "paths": [
      {
        "tipo": "circle",
        "cx": 10,
        "cy": 10,
        "r": 6.2,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 6.8,
        "y1": 10,
        "x2": 9.1,
        "y2": 12.3
      },
      {
        "tipo": "line",
        "x1": 9.1,
        "y1": 12.3,
        "x2": 13.3,
        "y2": 7.8
      },
      {
        "tipo": "line",
        "x1": 14.5,
        "y1": 14.5,
        "x2": 21,
        "y2": 21
      }
    ]
  },
  "ai-preflight-digital": {
    "rotulo": "Preflight digital",
    "cor": "#78c9a1",
    "paths": [
      {
        "tipo": "rect",
        "x": 4,
        "y": 4.5,
        "w": 16,
        "h": 12,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 16.5,
        "x2": 12,
        "y2": 20
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 20,
        "x2": 16,
        "y2": 20
      },
      {
        "tipo": "line",
        "x1": 7,
        "y1": 11.5,
        "x2": 9.5,
        "y2": 11.5
      },
      {
        "tipo": "line",
        "x1": 9.5,
        "y1": 11.5,
        "x2": 11,
        "y2": 8
      },
      {
        "tipo": "line",
        "x1": 11,
        "y1": 8,
        "x2": 13,
        "y2": 14
      },
      {
        "tipo": "line",
        "x1": 13,
        "y1": 14,
        "x2": 14.8,
        "y2": 10.5
      },
      {
        "tipo": "line",
        "x1": 14.8,
        "y1": 10.5,
        "x2": 17,
        "y2": 10.5
      }
    ]
  },
  "ai-exportar": {
    "rotulo": "Exportar pranchetas",
    "cor": "#78c9a1",
    "paths": [
      {
        "tipo": "line",
        "x1": 6,
        "y1": 16,
        "x2": 6,
        "y2": 3.5
      },
      {
        "tipo": "line",
        "x1": 6,
        "y1": 3.5,
        "x2": 14,
        "y2": 3.5
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 3.5,
        "x2": 18,
        "y2": 7.5
      },
      {
        "tipo": "line",
        "x1": 18,
        "y1": 7.5,
        "x2": 18,
        "y2": 16
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 3.5,
        "x2": 14,
        "y2": 7.5
      },
      {
        "tipo": "line",
        "x1": 14,
        "y1": 7.5,
        "x2": 18,
        "y2": 7.5
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 10.5,
        "x2": 12,
        "y2": 18
      },
      {
        "tipo": "line",
        "x1": 8.5,
        "y1": 14.5,
        "x2": 12,
        "y2": 18
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 18,
        "x2": 15.5,
        "y2": 14.5
      },
      {
        "tipo": "line",
        "x1": 7,
        "y1": 21,
        "x2": 17,
        "y2": 21
      }
    ]
  },
  "guia-interna": {
    "rotulo": "Margem de segurança",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 3,
        "y": 3,
        "w": 18,
        "h": 18,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 7,
        "y": 7,
        "w": 10,
        "h": 10,
        "rx": 1,
        "dash": "2 2",
        "stroke": true
      }
    ]
  },
  "guia-externa": {
    "rotulo": "Guias da seleção",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 7,
        "y": 7,
        "w": 10,
        "h": 10,
        "rx": 1,
        "fill": true
      },
      {
        "tipo": "line",
        "x1": 4,
        "y1": 2,
        "x2": 4,
        "y2": 22
      },
      {
        "tipo": "line",
        "x1": 20,
        "y1": 2,
        "x2": 20,
        "y2": 22
      },
      {
        "tipo": "line",
        "x1": 2,
        "y1": 4,
        "x2": 22,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 2,
        "y1": 20,
        "x2": 22,
        "y2": 20
      }
    ]
  },
  "cotas": {
    "rotulo": "Cotas e dimensões",
    "cor": "#f0c419",
    "paths": [
      {
        "tipo": "rect",
        "x": 5,
        "y": 5,
        "w": 14,
        "h": 10,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 5,
        "y1": 19,
        "x2": 19,
        "y2": 19
      },
      {
        "tipo": "line",
        "x1": 5,
        "y1": 17,
        "x2": 5,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 19,
        "y1": 17,
        "x2": 19,
        "y2": 21
      }
    ]
  },
  "contorno-offset": {
    "rotulo": "Deslocamento e contorno",
    "cor": "#ec4899",
    "paths": [
      {
        "tipo": "rect",
        "x": 3.5,
        "y": 3.5,
        "w": 17,
        "h": 17,
        "rx": 4,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 7.5,
        "y": 7.5,
        "w": 9,
        "h": 9,
        "rx": 2,
        "dash": "2 2",
        "stroke": true
      }
    ]
  },
  "sangria": {
    "rotulo": "Sangria na tela",
    "cor": "#f59e0b",
    "paths": [
      {
        "tipo": "rect",
        "x": 6,
        "y": 6,
        "w": 12,
        "h": 12,
        "rx": 1,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 2,
        "x2": 12,
        "y2": 5
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 19,
        "x2": 12,
        "y2": 22
      },
      {
        "tipo": "line",
        "x1": 2,
        "y1": 12,
        "x2": 5,
        "y2": 12
      },
      {
        "tipo": "line",
        "x1": 19,
        "y1": 12,
        "x2": 22,
        "y2": 12
      }
    ]
  },
  "remendo": {
    "rotulo": "Remendo de adesivo",
    "cor": "#52b788",
    "paths": [
      {
        "tipo": "rect",
        "x": 4,
        "y": 4,
        "w": 16,
        "h": 16,
        "rx": 2,
        "dash": "3 2",
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 8,
        "y": 8,
        "w": 8,
        "h": 8,
        "rx": 1,
        "fill": true
      }
    ]
  },
  "auto-layout": {
    "rotulo": "Auto layout",
    "cor": "#a78bfa",
    "paths": [
      {
        "tipo": "rect",
        "x": 3,
        "y": 4,
        "w": 18,
        "h": 16,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 6,
        "y": 7,
        "w": 4,
        "h": 10,
        "rx": 1,
        "fill": true
      },
      {
        "tipo": "rect",
        "x": 12,
        "y": 7,
        "w": 6,
        "h": 6,
        "rx": 1,
        "fill": true
      }
    ]
  },
  "alinhar": {
    "rotulo": "Alinhar e distribuir",
    "cor": "#a78bfa",
    "paths": [
      {
        "tipo": "line",
        "x1": 4,
        "y1": 3,
        "x2": 4,
        "y2": 21
      },
      {
        "tipo": "rect",
        "x": 7,
        "y": 5,
        "w": 13,
        "h": 5,
        "rx": 1,
        "fill": true
      },
      {
        "tipo": "rect",
        "x": 7,
        "y": 13,
        "w": 8,
        "h": 5,
        "rx": 1,
        "fill": true
      }
    ]
  },
  "exportar": {
    "rotulo": "Exportar arquivos",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 4,
        "y": 8,
        "w": 16,
        "h": 12,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 14,
        "x2": 12,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 8.5,
        "y1": 7.5,
        "x2": 12,
        "y2": 4
      },
      {
        "tipo": "line",
        "x1": 15.5,
        "y1": 7.5,
        "x2": 12,
        "y2": 4
      }
    ]
  },
  "pdf": {
    "rotulo": "Fechamento PDF",
    "cor": "#f29ca6",
    "paths": [
      {
        "tipo": "rect",
        "x": 5,
        "y": 3,
        "w": 14,
        "h": 18,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 8.5,
        "y1": 10,
        "x2": 15.5,
        "y2": 10
      },
      {
        "tipo": "line",
        "x1": 8.5,
        "y1": 14,
        "x2": 15.5,
        "y2": 14
      },
      {
        "tipo": "line",
        "x1": 8.5,
        "y1": 17.5,
        "x2": 13,
        "y2": 17.5
      }
    ]
  },
  "redimensionar": {
    "rotulo": "Redimensionar imagem",
    "cor": "#52b788",
    "paths": [
      {
        "tipo": "rect",
        "x": 4,
        "y": 4,
        "w": 16,
        "h": 16,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 16,
        "x2": 16,
        "y2": 8
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 8,
        "x2": 16,
        "y2": 8
      },
      {
        "tipo": "line",
        "x1": 16,
        "y1": 8,
        "x2": 16,
        "y2": 12
      }
    ]
  },
  "precos": {
    "rotulo": "Textos e preços",
    "cor": "#f0c419",
    "paths": [
      {
        "tipo": "rect",
        "x": 4,
        "y": 5,
        "w": 16,
        "h": 14,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "circle",
        "cx": 8.5,
        "cy": 9.5,
        "r": 1.5,
        "fill": true
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 15,
        "x2": 16,
        "y2": 15
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 10,
        "x2": 16,
        "y2": 10
      }
    ]
  },
  "ofertas": {
    "rotulo": "Cartaz de ofertas",
    "cor": "#f0c419",
    "paths": [
      {
        "tipo": "rect",
        "x": 5,
        "y": 3,
        "w": 14,
        "h": 18,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 8,
        "y": 6.5,
        "w": 8,
        "h": 4,
        "rx": 1,
        "fill": true
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 14,
        "x2": 16,
        "y2": 14
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 17.5,
        "x2": 14,
        "y2": 17.5
      }
    ]
  },
  "organizacao": {
    "rotulo": "Organizar pastas e camadas",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 3,
        "y": 5,
        "w": 18,
        "h": 14,
        "rx": 2,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 3,
        "y1": 9.5,
        "x2": 21,
        "y2": 9.5
      },
      {
        "tipo": "line",
        "x1": 7.5,
        "y1": 14,
        "x2": 16.5,
        "y2": 14
      }
    ]
  },
  "auditoria": {
    "rotulo": "Auditoria e conferência",
    "cor": "#52b788",
    "paths": [
      {
        "tipo": "circle",
        "cx": 10.5,
        "cy": 10.5,
        "r": 6,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 15,
        "y1": 15,
        "x2": 20,
        "y2": 20
      },
      {
        "tipo": "line",
        "x1": 8,
        "y1": 10.5,
        "x2": 13,
        "y2": 10.5
      }
    ]
  },
  "papel": {
    "rotulo": "Papel padrão",
    "cor": "#68a8e8",
    "paths": [
      {
        "tipo": "rect",
        "x": 5,
        "y": 3,
        "w": 14,
        "h": 18,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "line",
        "x1": 8.5,
        "y1": 8,
        "x2": 15.5,
        "y2": 8
      },
      {
        "tipo": "line",
        "x1": 8.5,
        "y1": 12,
        "x2": 15.5,
        "y2": 12
      },
      {
        "tipo": "line",
        "x1": 8.5,
        "y1": 16,
        "x2": 12.5,
        "y2": 16
      }
    ]
  },
  "peca": {
    "rotulo": "Peça gráfica padrão",
    "cor": "#f0c419",
    "paths": [
      {
        "tipo": "rect",
        "x": 3.5,
        "y": 6,
        "w": 17,
        "h": 12,
        "rx": 1.5,
        "stroke": true
      },
      {
        "tipo": "rect",
        "x": 6.5,
        "y": 9,
        "w": 5,
        "h": 6,
        "rx": 0.8,
        "fill": true
      },
      {
        "tipo": "line",
        "x1": 13.5,
        "y1": 10,
        "x2": 17.5,
        "y2": 10
      },
      {
        "tipo": "line",
        "x1": 13.5,
        "y1": 14,
        "x2": 16.5,
        "y2": 14
      }
    ]
  },
  "acao": {
    "rotulo": "Rotina rápida",
    "cor": "#f0c419",
    "paths": [
      {
        "tipo": "line",
        "x1": 13,
        "y1": 3,
        "x2": 6,
        "y2": 13
      },
      {
        "tipo": "line",
        "x1": 6,
        "y1": 13,
        "x2": 12,
        "y2": 13
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 13,
        "x2": 11,
        "y2": 21
      },
      {
        "tipo": "line",
        "x1": 11,
        "y1": 21,
        "x2": 18,
        "y2": 11
      },
      {
        "tipo": "line",
        "x1": 18,
        "y1": 11,
        "x2": 12,
        "y2": 11
      },
      {
        "tipo": "line",
        "x1": 12,
        "y1": 11,
        "x2": 13,
        "y2": 3
      }
    ]
  }
};
  function resolverIconeId(id, tipo) {
    var s = String(id || '').toLowerCase();
    if (s.indexOf('papel-padrao') > -1) return 'papel';
    if (s.indexOf('peca-padrao') > -1) return 'peca';
    if (s.indexOf('margem-seguranca') > -1) return 'guia-interna';
    if (s.indexOf('guias-selecao-margem') > -1 && s.indexOf('illustrator') > -1) return 'guia-externa';
    if (s.indexOf('remendo') > -1 || s.indexOf('guias-selecao-margem') > -1) return 'remendo';
    if (s.indexOf('dimensoes') > -1 || s.indexOf('medida') > -1 || s.indexOf('cotas') > -1) return 'cotas';
    if (s.indexOf('deslocamento') > -1 || s.indexOf('camada-tecnica') > -1 || s.indexOf('exportar-corte') > -1) return 'contorno-offset';
    if (s.indexOf('sangria') > -1) return 'sangria';
    if (s.indexOf('auto-layout') > -1) return 'auto-layout';
    if (s.indexOf('alinhar-distribuir') > -1) return 'alinhar';
    if (s.indexOf('pdf') > -1) return 'pdf';
    if (s.indexOf('exportar') > -1) return 'exportar';
    if (s.indexOf('redimensionar') > -1 || s.indexOf('150-dpi') > -1 || s.indexOf('lote-imagens') > -1) return 'redimensionar';
    if (s.indexOf('ofertas') > -1) return 'ofertas';
    if (s.indexOf('precos') > -1 || s.indexOf('place-holder') > -1) return 'precos';
    if (s.indexOf('organizar') > -1 || s.indexOf('pasta') > -1 || s.indexOf('renomear') > -1 || s.indexOf('limpar') > -1 || s.indexOf('uxp/painel') > -1) return 'organizacao';
    if (s.indexOf('auditar') > -1 || s.indexOf('conferir') > -1 || s.indexOf('preflight') > -1 || s.indexOf('triagem') > -1 || s.indexOf('preto-tac') > -1) return 'auditoria';
    if (tipo === 'action' || s.indexOf('imposicao') > -1) return 'acao';
    return 'acao';
  }
  function iconeSvg(iconeId, corOverride, tamanho) {
    var def = ICONES[iconeId] || ICONES.acao;
    var cor = corOverride || def.cor || '#f0c419';
    var tam = tamanho || 20;
    var partes = [];
    for (var i = 0; i < def.paths.length; i++) {
      var p = def.paths[i];
      if (p.tipo === 'rect') {
        var ra = p.fill
          ? 'fill="' + cor + '" stroke="none"'
          : 'fill="none" stroke="' + cor + '" stroke-width="1.8"' + (p.dash ? ' stroke-dasharray="' + p.dash + '"' : '');
        partes.push('<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" rx="' + (p.rx || 0) + '" ' + ra + '/>');
      } else if (p.tipo === 'circle') {
        var ca = p.fill ? 'fill="' + cor + '" stroke="none"' : 'fill="none" stroke="' + cor + '" stroke-width="1.8"';
        partes.push('<circle cx="' + p.cx + '" cy="' + p.cy + '" r="' + p.r + '" ' + ca + '/>');
      } else if (p.tipo === 'line') {
        partes.push('<line x1="' + p.x1 + '" y1="' + p.y1 + '" x2="' + p.x2 + '" y2="' + p.y2 + '" stroke="' + cor + '" stroke-width="1.8" stroke-linecap="round"/>');
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + tam + '" height="' + tam + '" aria-hidden="true">' + partes.join('') + '</svg>';
  }
  return {
    PALETA_ICONES: PALETA_ICONES,
    ICONES: ICONES,
    resolverIconeId: resolverIconeId,
    iconeSvg: iconeSvg
  };
}));
