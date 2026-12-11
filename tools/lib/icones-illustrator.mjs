/** Pictogramas do Illustrator. Traço, proporções e cantos seguem a grade de 24 px. */
const azul = '#68a8e8';
const violeta = '#a78bfa';
const verde = '#78c9a1';
const rosa = '#ee8abc';

const ret = (x, y, w, h, rx = 1, dash) => ({ tipo: 'rect', x, y, w, h, rx, dash, stroke: true });
const ponto = (cx, cy, r = 1) => ({ tipo: 'circle', cx, cy, r, fill: true });
const circulo = (cx, cy, r) => ({ tipo: 'circle', cx, cy, r, stroke: true });
const traco = (...vertices) => vertices.slice(1).map(([x2, y2], i) => ({
  tipo: 'line', x1: vertices[i][0], y1: vertices[i][1], x2, y2
}));
const icone = (rotulo, cor, ...partes) => ({ rotulo, cor, paths: partes.flat() });

export const iconesIllustrator = {
  'ibd-estudio': icone('IBD Estúdio', azul,
    traco([3, 8], [3, 3], [8, 3]), traco([16, 21], [21, 21], [21, 16]),
    traco([6, 17], [13.5, 9.5], [17, 13], [9.5, 20.5], [6, 21], [6, 17]),
    traco([13.5, 9.5], [16.5, 6.5], [20, 10], [17, 13])),
  'ibd-producao': icone('IBD Produção', verde,
    ret(3, 4, 18, 16, 1.5), ret(6.5, 7.5, 4.5, 4.5, 0.7),
    traco([13.5, 13], [15.5, 15], [19, 11]), traco([6.5, 16], [10.5, 16])),

  'ai-papel': icone('Papel padrão', azul,
    traco([17, 21], [6, 21], [6, 3], [14, 3], [18, 7], [18, 10]),
    traco([14, 3], [14, 7], [18, 7]),
    traco([14, 15.5], [21, 15.5]), traco([17.5, 12], [17.5, 19])),
  'ai-peca': icone('Peças padrão', azul,
    ret(3, 6, 18, 12, 2), circulo(8, 12, 1.7),
    traco([12.5, 10], [17.5, 10]), traco([12.5, 14], [16, 14])),
  'ai-retangulo': icone('Retângulo da prancheta', azul,
    ret(7, 7.5, 10, 9), traco([3, 7], [3, 3], [7, 3]), traco([17, 3], [21, 3], [21, 7]),
    traco([3, 17], [3, 21], [7, 21]), traco([17, 21], [21, 21], [21, 17])),
  'ai-mascara-prancheta': icone('Máscara da prancheta', azul,
    ret(5, 5, 14, 14, 1), traco([5, 14], [10, 9], [16, 15], [19, 12]),
    traco([2.5, 7.5], [2.5, 2.5], [7.5, 2.5]), traco([16.5, 21.5], [21.5, 21.5], [21.5, 16.5])),
  'ai-mascara-objeto': icone('Máscara do objeto', azul,
    ret(5, 5, 14, 14, 1), circulo(12, 12, 4),
    ponto(5, 5, 1.3), ponto(19, 5, 1.3), ponto(5, 19, 1.3), ponto(19, 19, 1.3)),
  'ai-camadas': icone('Organizar documento', azul,
    traco([3, 8], [12, 3.5], [21, 8], [12, 12.5], [3, 8]),
    traco([3, 12.5], [12, 17], [21, 12.5]), traco([3, 17], [12, 21.5], [21, 17])),

  'ai-margem': icone('Margem de segurança', azul,
    ret(3.5, 3.5, 17, 17, 1.5), ret(7.5, 7.5, 9, 9, 0.5, '2 1.8')),
  'ai-guias-selecao': icone('Guias da seleção', azul,
    ret(8.5, 8.5, 7, 7), traco([5, 3], [5, 7]), traco([3, 5], [7, 5]),
    traco([19, 3], [19, 7]), traco([17, 5], [21, 5]), traco([5, 17], [5, 21]),
    traco([3, 19], [7, 19]), traco([19, 17], [19, 21]), traco([17, 19], [21, 19])),
  'ai-cotas': icone('Cotar seleção', azul,
    ret(6, 4, 12, 8, 1.2), traco([4, 19], [20, 19]),
    traco([7, 16], [4, 19], [7, 22]), traco([17, 16], [20, 19], [17, 22])),
  'ai-gabaritos': icone('Gabaritos', azul,
    ret(3.5, 4, 17, 16, 1.5), traco([3.5, 9], [20.5, 9]), traco([10, 9], [10, 20]),
    traco([13.4, 13], [17, 13]), traco([13.4, 16.4], [17, 16.4])),

  'ai-caderno': icone('Cadernos', violeta,
    ret(5, 3.5, 14, 17, 1.5), traco([3, 7.5], [6.5, 7.5]), traco([3, 12], [6.5, 12]),
    traco([3, 16.5], [6.5, 16.5]), traco([9, 9], [15.5, 9]), traco([9, 13], [15.5, 13]),
    traco([9, 17], [13.5, 17])),
  'ai-calendario': icone('Calendários', violeta,
    ret(4, 5, 16, 15.5, 2), traco([4, 10], [20, 10]), traco([8, 3], [8, 6.7]), traco([16, 3], [16, 6.7]),
    ponto(8, 13.5), ponto(12, 13.5), ponto(16, 13.5), ponto(8, 17), ponto(12, 17)),
  'ai-estruturas': icone('Estruturas de calendário', violeta,
    traco([3, 19], [8, 5], [18, 5], [21, 19], [3, 19]),
    traco([16, 5], [13, 19]), traco([8, 11], [12, 11]), traco([7.2, 14], [11.4, 14])),

  'ai-duplex': icone('Frente e verso', verde,
    traco([5, 15], [3, 15], [3, 4], [13, 4], [13, 7]), ret(11, 9, 10, 11, 1.2),
    traco([7, 6.8], [15.5, 6.8]), traco([13.5, 4.8], [15.5, 6.8], [13.5, 8.8]),
    traco([14, 17], [5.5, 17]), traco([7.6, 14.9], [5.5, 17], [7.6, 19.1])),
  'ai-livreto': icone('Livretos', verde,
    traco([12, 6], [8, 4], [3, 4], [3, 18], [8, 18], [12, 20], [16, 18], [21, 18], [21, 4], [16, 4], [12, 6], [12, 20]),
    traco([6, 9], [9, 9.7]), traco([6, 13], [9, 13.7]),
    traco([15, 9.7], [18, 9]), traco([15, 13.7], [18, 13])),
  'ai-folha': icone('Folha', verde,
    ret(3, 4, 18, 16, 1.5), ret(6, 7, 4.5, 4, 0.6), ret(13.5, 7, 4.5, 4, 0.6),
    ret(6, 13, 4.5, 4, 0.6), ret(13.5, 13, 4.5, 4, 0.6)),

  'ai-corte-vinco': icone('Corte e vinco', rosa,
    traco([3, 7], [3, 3], [7, 3]), traco([17, 3], [21, 3], [21, 7]),
    traco([3, 17], [3, 21], [7, 21]), traco([17, 21], [21, 21], [21, 17]),
    traco([12, 4.5], [12, 7.5]), traco([12, 10.5], [12, 13.5]), traco([12, 16.5], [12, 19.5])),
  'ai-offset': icone('Deslocar contorno', rosa,
    traco([12, 3], [21, 12], [12, 21], [3, 12], [12, 3]),
    traco([12, 7.5], [16.5, 12], [12, 16.5], [7.5, 12], [12, 7.5])),
  'ai-impressao-corte': icone('Impressão e corte', rosa,
    ret(3, 7.5, 18, 11.5, 1.5), traco([7, 7.5], [7, 3.5], [17, 3.5], [17, 7.5]),
    traco([7, 16], [7, 21], [17, 21], [17, 16], [7, 16]), ponto(17.7, 11.6),
    traco([9.5, 11.5], [13, 11.5])),
  'ai-verniz': icone('Verniz e hot stamping', rosa,
    traco([10, 4], [14, 10], [15, 13], [14, 16.5], [11, 19], [7.5, 19], [4.5, 16.5], [3.5, 13], [4.5, 10.5], [10, 4]),
    traco([18.5, 3], [18.5, 9]), traco([15.5, 6], [21.5, 6])),

  'ai-preflight-rapido': icone('Preflight rápido', verde,
    circulo(10, 10, 6.2), traco([6.8, 10], [9.1, 12.3], [13.3, 7.8]), traco([14.5, 14.5], [21, 21])),
  'ai-preflight-digital': icone('Preflight digital', verde,
    ret(4, 4.5, 16, 12, 1.5), traco([12, 16.5], [12, 20]), traco([8, 20], [16, 20]),
    traco([7, 11.5], [9.5, 11.5], [11, 8], [13, 14], [14.8, 10.5], [17, 10.5])),
  'ai-exportar': icone('Exportar pranchetas', verde,
    traco([6, 16], [6, 3.5], [14, 3.5], [18, 7.5], [18, 16]), traco([14, 3.5], [14, 7.5], [18, 7.5]),
    traco([12, 10.5], [12, 18]), traco([8.5, 14.5], [12, 18], [15.5, 14.5]),
    traco([7, 21], [17, 21]))
};
