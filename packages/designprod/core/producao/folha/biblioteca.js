/* Biblioteca versionada de recursos de imposição (papéis, mídias, dispositivos, dobras, marcas, templates e padrões de repetição). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FolhaBiblioteca = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CATEGORIAS = Object.freeze([
    'papeis',
    'midias',
    'dispositivos',
    'dobras',
    'templates',
    'conjuntosMarcas',
    'padroesRepeticao',
    'hotFolders'
  ]);

  function clonar(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function incrementarVersaoSemver(versao) {
    const m = String(versao || '1.0.0').match(/^(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return '1.0.1';
    return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
  }

  function criarBibliotecaPadrao(agora = '2026-12-01T00:00:00.000Z') {
    return {
      versaoEsquema: '1.0.0',
      unidadePadrao: 'mm',
      atualizadoEm: agora,
      papeis: [
        { id: 'PAP-T4-COUCH150', versao: '1.0.0', unidade: 'mm', nome: 'T4 Couché 150 g/m²', largura: 328, altura: 478, gramatura: 150, espessuraMm: 0.11, fibra: 'y', atualizadoEm: agora },
        { id: 'PAP-T8-SUP300', versao: '1.0.0', unidade: 'mm', nome: 'T8 Supremo 300 g/m²', largura: 238, altura: 328, gramatura: 300, espessuraMm: 0.34, fibra: 'y', atualizadoEm: agora },
        { id: 'PAP-SRA3-OFF90', versao: '1.0.0', unidade: 'mm', nome: 'SRA3 Offset 90 g/m²', largura: 320, altura: 450, gramatura: 90, espessuraMm: 0.10, fibra: 'y', atualizadoEm: agora },
        { id: 'PAP-BB-COUCH115', versao: '1.0.0', unidade: 'mm', nome: 'BB 660×960 Couché 115 g/m²', largura: 660, altura: 960, gramatura: 115, espessuraMm: 0.085, fibra: 'y', atualizadoEm: agora }
      ],
      midias: [
        { id: 'MID-CTP-4UP', versao: '1.0.0', unidade: 'mm', nome: 'Chapa CTP 4-up (745×605)', largura: 745, altura: 605, pincaChapa: 35, puncao: 'bacher', areaImagem: { x: 10, y: 10, w: 725, h: 560 }, atualizadoEm: agora },
        { id: 'MID-DIG-SRA3', versao: '1.0.0', unidade: 'mm', nome: 'Mídia Digital SRA3+', largura: 330, altura: 487, pincaChapa: 0, puncao: 'nenhuma', areaImagem: { x: 4, y: 4, w: 322, h: 479 }, atualizadoEm: agora }
      ],
      dispositivos: [
        { id: 'DEV-DIG-T4', versao: '1.0.0', unidade: 'mm', nome: 'Impressora Digital T4/SRA3', processo: 'digital', pinca: 5, contrapinca: 5, pincaLado: 'bottom', estilosSuportados: ['single', 'sheetwise'], atualizadoEm: agora },
        { id: 'DEV-OFF-4UP', versao: '1.0.0', unidade: 'mm', nome: 'Offset Plana 4-up', processo: 'offset', pinca: 12, contrapinca: 10, pincaLado: 'bottom', estilosSuportados: ['single', 'sheetwise', 'turn', 'tumble', 'perfector'], atualizadoEm: agora }
      ],
      dobras: [],
      templates: [],
      conjuntosMarcas: [
        {
          id: 'MRC-PADRAO-F1',
          versao: '1.0.0',
          unidade: 'mm',
          nome: 'Padrão Produção (corte + miras + slug)',
          corte: true,
          offset: 3.5,
          comprimento: 5,
          stroke: 0.35,
          registro: true,
          barra: true,
          alceamento: false,
          dobra: false,
          personalizadas: [],
          atualizadoEm: agora
        },
        {
          id: 'MRC-EDITORIAL-F2',
          versao: '1.0.0',
          unidade: 'mm',
          nome: 'Editorial Completo (corte + dobra + escada de alceamento + miras + barra)',
          corte: true,
          offset: 3.5,
          comprimento: 5,
          stroke: 0.35,
          registro: true,
          barra: true,
          alceamento: true,
          dobra: true,
          personalizadas: [],
          atualizadoEm: agora
        }
      ],
      padroesRepeticao: [],
      hotFolders: []
    };
  }

  function validarCategoria(categoria) {
    if (!CATEGORIAS.includes(categoria)) {
      throw new TypeError(`Categoria de recurso inválida: "${categoria}".`);
    }
  }

  function obterRecurso(biblioteca, categoria, id) {
    validarCategoria(categoria);
    return (biblioteca[categoria] || []).find(item => item.id === id) || null;
  }

  function salvarRecurso(biblioteca, categoria, recurso, opcoes = {}) {
    validarCategoria(categoria);
    if (!recurso || !recurso.id) throw new TypeError('Recurso precisa de um campo "id" estável.');
    const nova = clonar(biblioteca);
    const lista = nova[categoria] || (nova[categoria] = []);
    const agora = opcoes.agora || new Date().toISOString();
    const idx = lista.findIndex(item => item.id === recurso.id);

    const registro = clonar(recurso);
    registro.unidade = registro.unidade || nova.unidadePadrao || 'mm';
    registro.atualizadoEm = agora;

    let versaoAnterior = null;
    if (idx >= 0) {
      versaoAnterior = lista[idx].versao || '1.0.0';
      registro.versao = opcoes.manterVersao ? versaoAnterior : incrementarVersaoSemver(versaoAnterior);
      lista[idx] = registro;
    } else {
      registro.versao = registro.versao || '1.0.0';
      lista.push(registro);
    }
    nova.atualizadoEm = agora;

    return { biblioteca: nova, recurso: registro, versaoAnterior };
  }

  /**
   * Congela uma cópia imutável dos recursos usados por uma OS liberada,
   * garantindo reprodutibilidade mesmo após alterações futuras nos perfis compartilhados.
   */
  function congelarSnapshotRecursos(biblioteca, referencias = {}) {
    const snapshot = {
      congeladoEm: referencias.agora || new Date().toISOString(),
      itens: {}
    };
    for (const categoria of CATEGORIAS) {
      const ids = referencias[categoria];
      if (!ids) continue;
      const listaIds = Array.isArray(ids) ? ids : [ids];
      snapshot.itens[categoria] = [];
      for (const id of listaIds) {
        const encontrado = obterRecurso(biblioteca, categoria, id);
        if (!encontrado) throw new Error(`Recurso ${categoria}/${id} não encontrado na biblioteca.`);
        snapshot.itens[categoria].push(clonar(encontrado));
      }
    }
    return snapshot;
  }

  /**
   * Atualiza um recurso compartilhado e lista todas as OS registradas que o referenciam
   * e poderão adotar a nova versão do perfil.
   */
  function atualizarRecursoEListarImpacto(biblioteca, categoria, recursoAtualizado, trabalhosRegistrados = [], opcoes = {}) {
    const res = salvarRecurso(biblioteca, categoria, recursoAtualizado, opcoes);
    const osImpactadas = [];

    for (const trab of trabalhosRegistrados || []) {
      const osId = trab?.trabalho?.os || trab?.os || null;
      if (!osId) continue;
      const snapItens = trab?.snapshotRecursos?.itens?.[categoria] || [];
      const refDireta = (
        (categoria === 'papeis' && trab?.papel?.id === res.recurso.id) ||
        (categoria === 'dispositivos' && trab?.maquina?.id === res.recurso.id) ||
        (categoria === 'dobras' && trab?.recursos?.dobra?.id === res.recurso.id) ||
        (categoria === 'conjuntosMarcas' && trab?.recursos?.marcas?.id === res.recurso.id) ||
        (categoria === 'templates' && trab?.recursos?.template?.id === res.recurso.id)
      );
      const itemSnap = snapItens.find(it => it.id === res.recurso.id);
      if (refDireta || itemSnap) {
        osImpactadas.push({
          os: osId,
          estado: trab?.trabalho?.estado || trab?.estado || 'desconhecido',
          revisaoTrabalho: trab?.trabalho?.revisao || trab?.revisao || 1,
          versaoEmUso: itemSnap?.versao || trab?.papel?.versaoPerfil || trab?.maquina?.versaoPerfil || res.versaoAnterior,
          novaVersaoDisponivel: res.recurso.versao,
          podeAdotar: (trab?.trabalho?.estado || trab?.estado) !== 'emitido'
        });
      }
    }

    return {
      biblioteca: res.biblioteca,
      recurso: res.recurso,
      versaoAnterior: res.versaoAnterior,
      osImpactadas
    };
  }

  return {
    CATEGORIAS,
    criarBibliotecaPadrao,
    obterRecurso,
    salvarRecurso,
    congelarSnapshotRecursos,
    atualizarRecursoEListarImpacto
  };
});
