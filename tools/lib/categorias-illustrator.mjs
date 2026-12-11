/** Ordem de trabalho no Illustrator e categoria principal de cada script. */
export const categoriasIllustrator = [
  {
    id: 'documento',
    titulo: 'Documento e pranchetas',
    scripts: [
      'criar-papel-padrao',
      'criar-peca-padrao',
      'retangulo-prancheta',
      'mascara-prancheta',
      'mascara-objeto',
      'organizacao-documento'
    ]
  },
  {
    id: 'guias',
    titulo: 'Guias, cotas e gabaritos',
    scripts: [
      'margem-seguranca-guias',
      'guias-selecao-margem',
      'texto-dimensoes-objeto',
      'gabaritos-pre-impressao'
    ]
  },
  {
    id: 'editorial',
    titulo: 'Editorial e calendários',
    scripts: ['caderno-parametrico', 'calendario-anual', 'estruturas-calendario']
  },
  {
    id: 'imposicao',
    titulo: 'Imposição',
    scripts: ['imposicao-frente-verso', 'imposicao-livretos']
  },
  {
    id: 'acabamento',
    titulo: 'Corte e acabamento',
    scripts: [
      'marcas-corte-vinco',
      'deslocamento-expandir-contorno',
      'impressao-e-corte',
      'enobrecimento'
    ]
  },
  {
    id: 'preflight',
    titulo: 'Preflight e exportação',
    scripts: ['preflight-express', 'preflight-digital', 'exportar-pranchetas']
  }
];
