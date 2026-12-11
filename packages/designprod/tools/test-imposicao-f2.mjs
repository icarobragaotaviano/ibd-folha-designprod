/* Suite automatizada da Fase F2: editorial, dobras, shingling/bottling, Wire-o 14 mm, Cut & Stack, repetição/rótulos, biblioteca versionada, versões/chapas, ponte ES3 e UI CEP. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import '../core/producao/folha/engine.js';
import '../core/producao/folha/operacoes.js';
import '../core/producao/folha/contrato-v2.js';
import '../core/producao/folha/relatorio.js';
import '../core/producao/folha/biblioteca.js';
import '../core/producao/folha/editorial.js';

const RAIZ = path.resolve(import.meta.dirname, '..');

const motor = globalThis.Folha;
const operacoesV1 = globalThis.FolhaOperacoes;
const v2 = globalThis.FolhaContratoV2;
const relatorio = globalThis.FolhaRelatorio;
const biblioteca = globalThis.FolhaBiblioteca;
const editorial = globalThis.FolhaEditorialF2;

let totalTestes = 0;
function testar(nome, fn) {
  totalTestes += 1;
  fn();
  console.log(`  ok · ${nome}`);
}

console.log('Testes da Fase F2 (Imposição Editorial, Padrões e Repetição):');

/* ---------------- 1. Biblioteca e Editor de Padrões de Dobra (R07) ---------------- */

testar('R07 · Todos os 6 padrões de dobra embutidos passam na validação física frente/verso', () => {
  const ids = Object.keys(editorial.PADROES_DOBRA_F2);
  assert.deepEqual(ids, ['F4-1', 'F8-1', 'F8-2', 'F12-1', 'F16-1', 'LOOSE-2']);
  for (const id of ids) {
    const info = editorial.validarPadraoDobra(editorial.PADROES_DOBRA_F2[id]);
    assert.equal(info.paginas, editorial.PADROES_DOBRA_F2[id].paginas);
    assert.ok(info.pares.every(p => p.valido));
  }
});

testar('R07 · Editor rejeita pareamento fisicamente impossível e fólio ausente', () => {
  assert.throws(() => editorial.criarPadraoDobra({
    id: 'INVALIDO-PAR',
    mapaFrente: [[{ slot: 4, angulo: 0 }, { slot: 1, angulo: 0 }]],
    mapaVerso: [[{ slot: 3, angulo: 0 }, { slot: 2, angulo: 0 }]] // 4 contra 2 -> inválido!
  }), /Pareamento frente\/verso inválido/);

  assert.throws(() => editorial.criarPadraoDobra({
    id: 'INVALIDO-FOLIO',
    mapaFrente: [[{ slot: 1, angulo: 0 }, { slot: 1, angulo: 0 }]],
    mapaVerso: [[{ slot: 2, angulo: 0 }, { slot: 2, angulo: 0 }]]
  }), /Fólio 3 ausente/);
});

testar('R07 · Espelhamento RTL e rotação 90°/180° preservam pareamento físico válido', () => {
  const rtlF8 = editorial.espelharPadraoDobra(editorial.PADROES_DOBRA_F2['F8-1'], 'horizontal');
  assert.equal(rtlF8.id, 'F8-1-RTL');
  assert.equal(rtlF8.mapaFrente[1][0].slot, 1);
  assert.equal(rtlF8.mapaFrente[1][1].slot, 8);

  const rot90 = editorial.rotacionarPadraoDobra(editorial.PADROES_DOBRA_F2['F8-1'], 90);
  assert.equal(rot90.id, 'F8-1-R90');
  assert.equal(rot90.rows, 2);
  assert.equal(rot90.cols, 2);
  assert.ok(editorial.validarPadraoDobra(rot90).pares.every(p => p.valido));

  const rotF4 = editorial.rotacionarPadraoDobra(editorial.PADROES_DOBRA_F2['F4-1'], 90);
  assert.equal(rotF4.rows, 2);
  assert.equal(rotF4.cols, 1);
  assert.ok(editorial.validarPadraoDobra(rotF4).pares.every(p => p.valido));
});

/* ---------------- 2. T07 · Livro, Cadernos, Shingling (Creep) e Bottling ---------------- */

testar('T07 · Livreto 8 págs. (F4-1 canoa) gera fólios 8/1, 2/7, 6/3, 4/5 e 6 págs. insere 2 brancos', () => {
  const plano8 = editorial.planejarEditorialF2({
    os: '2026-000701',
    sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3,
    paginas: 8, padraoDobra: 'F4-1', encadernacao: 'saddle', espessuraMm: 0.12
  });
  assert.equal(plano8.materializavel, true);
  assert.equal(plano8.formas.length, 2);
  const f1Frente = plano8.formas[0].faces[0].posicoes.map(p => p.folio);
  const f1Verso = plano8.formas[0].faces[1].posicoes.map(p => p.folio);
  const f2Frente = plano8.formas[1].faces[0].posicoes.map(p => p.folio);
  const f2Verso = plano8.formas[1].faces[1].posicoes.map(p => p.folio);
  assert.deepEqual(f1Frente, [8, 1]);
  assert.deepEqual(f1Verso, [2, 7]);
  assert.deepEqual(f2Frente, [6, 3]);
  assert.deepEqual(f2Verso, [4, 5]);
  assert.equal(v2.validar(plano8).valido, true);

  const plano6 = editorial.planejarEditorialF2({
    os: '2026-000702',
    sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3,
    paginas: 6, padraoDobra: 'F4-1', encadernacao: 'saddle'
  });
  assert.equal(plano6.editorial.brancosAdicionados, 2);
  assert.ok(plano6.diagnosticos.some(d => d.codigo === 'BRANCOS_INTENCIONAIS'));
  const brancos = plano6.formas.flatMap(f => f.faces).flatMap(fc => fc.posicoes).filter(p => p.tipoConteudo === 'branco_intencional');
  assert.equal(brancos.length, 2);
});

testar('T07 · Caderno 16 págs. (F16-1) com shingling horizontal+vertical e bottling em torno do pivô', () => {
  const plano16 = editorial.planejarEditorialF2({
    os: '2026-000703',
    sw: 660, sh: 960, pw: 148, ph: 210, bleed: 3,
    paginas: 32, padraoDobra: 'F16-1', encadernacao: 'saddle', espessuraMm: 0.12,
    creep: { modo: 'auto', incluirVertical: true },
    bottling: { modo: 'progressivo', anguloGraus: 1.5, pivo: 'lombada_pe' }
  });
  assert.equal(plano16.materializavel, true);
  assert.equal(plano16.formas.length, 2);
  assert.ok(plano16.editorial.shingling.totalHorizontalMm > 0);
  assert.ok(plano16.editorial.shingling.totalVerticalMm > 0);

  // Caderno externo (pág. 1) tem creep 0; caderno interno (pág. 16) tem creep máximo
  const todasPos = plano16.formas.flatMap(f => f.faces).flatMap(fc => fc.posicoes);
  const pExt = todasPos.find(p => p.folio === 1);
  const pInt = todasPos.find(p => p.folio === 16);
  assert.equal(Math.abs(pExt.compensacao.creepX), 0);
  assert.equal(Math.abs(pExt.compensacao.creepY), 0);
  assert.ok(Math.abs(pInt.compensacao.creepX) > 0.5);
  assert.ok(Math.abs(pInt.compensacao.creepY) > 0.25);

  // Bottling: pivô em lombada_pe e distância preservada para as 4 cruzes de referência
  assert.equal(pInt.compensacao.tipoPivo, 'lombada_pe');
  assert.ok(Math.abs(pInt.compensacao.bottlingDeg) > 0.1);
  assert.deepEqual(pInt.compensacao.ordemTransformacoes, [
    'escala', 'bottling_rotacao_pivo', 'creep_translacao', 'rotacao_imposicao', 'translacao_folha'
  ]);
  for (let i = 0; i < 4; i++) {
    const a = pInt.compensacao.cruzesReferencia.antes[i];
    const d = pInt.compensacao.cruzesReferencia.depois[i];
    const distA = Math.hypot(a.x - pInt.compensacao.pivoX, a.y - pInt.compensacao.pivoY);
    const distD = Math.hypot(d.x - pInt.compensacao.pivoX, d.y - pInt.compensacao.pivoY);
    assert.ok(Math.abs(distA - distD) < 1e-4, 'Rotação em torno do pivô preserva raio exato');
  }

  // Escada de alceamento progride em Y de F01 para F02
  const esc1 = plano16.editorial.mapaAlceamento[0].escadaAlceamento;
  const esc2 = plano16.editorial.mapaAlceamento[1].escadaAlceamento;
  assert.equal(esc1.texto, 'C01');
  assert.equal(esc2.texto, 'C02');
  assert.ok(esc2.y > esc1.y, 'Degrau de alceamento desce progressivamente na lombada');

  // Marcas de dobra presentes e boneco numerado imprimível gerado
  const mFrente = plano16.marcasPorFace['F01-frente'];
  assert.equal(mFrente.marcasDobra.length, 3);
  const bonecoHtml = editorial.gerarBonecoHtml(plano16);
  assert.ok(bonecoHtml.includes('Boneco Numerado'));
  assert.ok(bonecoHtml.includes('F16-1'));
  assert.ok(bonecoHtml.includes('bott'));
});

testar('T07 · Encadernação à direita (RTL) espelha fólios mantendo frente/verso válido', () => {
  const planoRtl = editorial.planejarEditorialF2({
    os: '2026-000704',
    sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3,
    paginas: 4, padraoDobra: 'F4-1', encadernacao: 'saddle', ladoEncadernacao: 'direita'
  });
  assert.equal(planoRtl.materializavel, true);
  assert.deepEqual(planoRtl.formas[0].faces[0].posicoes.map(p => p.folio), [1, 4]);
  assert.deepEqual(planoRtl.formas[0].faces[1].posicoes.map(p => p.folio), [3, 2]);
});

testar('R08 · Shingling em modo escalar reduz largura preservando a lombada ancorada', () => {
  const planoEsc = editorial.planejarEditorialF2({
    os: '2026-000705',
    sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3,
    paginas: 8, padraoDobra: 'F4-1', encadernacao: 'saddle',
    creep: { modo: 'manual', valorHorizontalMm: 2, modoAplicacao: 'escalar' }
  });
  const extEsq = planoEsc.formas[0].faces[0].posicoes[0]; // col 0 (externa -> creep 0)
  const intEsq = planoEsc.formas[1].faces[0].posicoes[0]; // col 0 (interna -> creep 2 mm)
  assert.equal(extEsq.caixaCorte.w, 148);
  assert.equal(extEsq.compensacao.escalaX, 1);
  assert.equal(intEsq.caixaCorte.w, 146);
  assert.ok(intEsq.compensacao.escalaX < 1);
  // Borda da lombada (x + w na coluna 0) permanece idêntica entre externa e interna
  assert.ok(Math.abs((extEsq.caixaCorte.x + extEsq.caixaCorte.w) - (intEsq.caixaCorte.x + intEsq.caixaCorte.w)) < 1e-4);
});

/* ---------------- 3. T08 · Produtos Mistos e Wire-o 14 mm ---------------- */

testar('T08 · Produto misto (capa 300g + miolo 115g + encarte) calcula lombada e separa formas por papel', () => {
  const misto = editorial.planejarProdutoMistoF2({
    os: '2026-000801',
    cliente: 'Editora F2',
    tiragem: 500,
    encadernacao: 'perfect',
    partes: [
      { id: 'capa', nome: 'Capa 300g', papelTipo: 'capa', papelId: 'PAP-CAPA-300', gsm: 300, sw: 450, sh: 320, pw: 148, ph: 210, orelhaMm: 40 },
      { id: 'miolo', nome: 'Miolo 32p', papelTipo: 'miolo', papelId: 'PAP-MIOLO-115', gsm: 115, espessuraMm: 0.1, sw: 660, sh: 960, pw: 148, ph: 210, paginas: 32, padraoDobra: 'F16-1' },
      { id: 'encarte', nome: 'Encarte 4p', papelTipo: 'encarte', papelId: 'PAP-ENCARTE-170', gsm: 170, espessuraMm: 0.15, sw: 328, sh: 478, pw: 148, ph: 210, paginas: 4, padraoDobra: 'F4-1' }
    ]
  });
  assert.equal(misto.materializavel, true);
  assert.equal(misto.papeisDistintos.length, 3);
  assert.equal(misto.lombadaMiolo.valorMm, 2.1); // 16 folhas * 0.1 + 0.5 cola
  const parteCapa = misto.partes.find(p => p.id === 'capa');
  assert.equal(parteCapa.lombadaMm, 2.1);
  // Largura aberta da capa = 2*148 + 2.1 + 2*40 = 378.1 mm
  const posCapa = parteCapa.plano.formas[0].faces[0].posicoes[0];
  assert.ok(Math.abs(posCapa.caixaCorte.w - 378.1) < 0.05 || Math.abs(posCapa.caixaCorte.h - 378.1) < 0.05);
  assert.equal(misto.formas.length, 4); // 1 capa + 2 miolo + 1 encarte
});

testar('T08 · Wire-o 11+3 = 14 mm espelha zona de furação no verso e bloqueia arte crítica invasora', () => {
  const wireoOk = editorial.planejarEditorialF2({
    os: '2026-000802',
    sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3,
    paginas: 4, encadernacao: 'wireo', padraoDobra: 'LOOSE-2',
    furoMm: 11, segurancaFuroMm: 3,
    paginasEntrada: [
      { indiceLeitura: 1, caixaArteCritica: { x: 16, y: 15, w: 118, h: 180 } }, // frente: >= 14 mm à esquerda
      { indiceLeitura: 2, caixaArteCritica: { x: 12, y: 15, w: 120, h: 180 } }  // verso: 12+120=132 <= 148-14=134 OK!
    ]
  });
  assert.equal(wireoOk.materializavel, true);
  assert.equal(wireoOk.editorial.zonaFuracaoMm, 14);
  assert.equal(wireoOk.zonasSegurancaPorFace['F01-frente'][0].borda, 'esquerda');
  assert.equal(wireoOk.zonasSegurancaPorFace['F01-verso'][0].borda, 'direita');
  assert.equal(wireoOk.diagnosticos.filter(d => d.codigo === 'CONFLITO_ZONA_FURACAO').length, 0);

  const wireoErro = editorial.planejarEditorialF2({
    os: '2026-000803',
    sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3,
    paginas: 4, encadernacao: 'wireo', padraoDobra: 'LOOSE-2',
    furoMm: 11, segurancaFuroMm: 3,
    paginasEntrada: [
      { indiceLeitura: 1, caixaArteCritica: { x: 8, y: 15, w: 120, h: 180 } },  // invade < 14 mm na frente!
      { indiceLeitura: 2, caixaArteCritica: { x: 20, y: 15, w: 122, h: 180 } }  // 142 > 134: invade zona espelhada no verso!
    ]
  });
  assert.equal(wireoErro.materializavel, false);
  const conflitos = wireoErro.diagnosticos.filter(d => d.codigo === 'CONFLITO_ZONA_FURACAO');
  assert.equal(conflitos.length, 2);
});

/* ---------------- 4. Come and Go Misto ---------------- */

testar('R06 · Come and Go combina 2 produtos compatíveis na mesma forma e bloqueia incompatíveis', () => {
  const ok = editorial.planejarComeAndGoMisto({
    os: '2026-000850',
    sw: 660, sh: 480, bleed: 3,
    produtoA: { id: 'PRD-A', nome: 'Guia A', pw: 148, ph: 210, papelId: 'PAP-115', paginas: 8 },
    produtoB: { id: 'PRD-B', nome: 'Guia B', pw: 148, ph: 210, papelId: 'PAP-115', paginas: 8 }
  });
  assert.equal(ok.compativel, true);
  assert.equal(ok.plano.formas[0].modoComeAndGo, true);
  const posFrente = ok.plano.formas[0].faces[0].posicoes;
  assert.equal(posFrente.filter(p => p.produtoId === 'PRD-A').length, 2);
  assert.equal(posFrente.filter(p => p.produtoId === 'PRD-B' && p.angulo === 180).length, 2);

  const incomp = editorial.planejarComeAndGoMisto({
    sw: 660, sh: 480,
    produtoA: { id: 'PRD-A', pw: 148, ph: 210, papelId: 'PAP-115', paginas: 8 },
    produtoB: { id: 'PRD-B', pw: 105, ph: 148, papelId: 'PAP-170', paginas: 12 }
  });
  assert.equal(incomp.compativel, false);
  assert.ok(incomp.incompatibilidades.length >= 3);
});

/* ---------------- 5. T09 · Corte e Empilhamento (Cut & Stack) ---------------- */

testar('T09 · Cut & Stack 500 registros em 4 pilhas × 125 folhas reconstrói 00001..00500 exatos', () => {
  const cs = editorial.planejarCorteEmpilhamento({
    os: '2026-000901',
    totalRegistros: 500, inicioNumero: 1, digitos: 5,
    colunas: 4, linhas: 1, sw: 328, sh: 478, pw: 70, ph: 100, bleed: 2,
    frenteEVerso: true
  });
  assert.equal(cs.totalFolhas, 125);
  assert.equal(cs.brancosFinais, 0);
  assert.deepEqual(cs.primeiraFolha.frente.map(p => p.registroTexto), ['00001', '00126', '00251', '00376']);
  assert.deepEqual(cs.ultimaFolha.frente.map(p => p.registroTexto), ['00125', '00250', '00375', '00500']);
  // Conferir espelhamento X do verso na primeira folha
  const pF0 = cs.primeiraFolha.frente[0].caixaCorte;
  const pV0 = cs.primeiraFolha.verso[0].caixaCorte;
  assert.ok(Math.abs((pF0.x + pV0.x + pV0.w) - 328) < 1e-3);

  const seq = editorial.reconstruirSequenciaEmpilhamento(cs);
  assert.equal(seq.length, 500);
  assert.equal(seq[0], '00001');
  assert.equal(seq[124], '00125');
  assert.equal(seq[125], '00126');
  assert.equal(seq[499], '00500');
  for (let i = 0; i < 500; i++) {
    assert.equal(seq[i], String(i + 1).padStart(5, '0'));
  }

  // Também testar sentido base_para_topo e brancos em contagem não múltipla
  const csBase = editorial.planejarCorteEmpilhamento({
    totalRegistros: 498, colunas: 4, linhas: 1, sentidoEmpilhamento: 'base_para_topo'
  });
  assert.equal(csBase.brancosFinais, 2);
  const seqBase = editorial.reconstruirSequenciaEmpilhamento(csBase);
  assert.equal(seqBase.length, 498);
  assert.equal(seqBase[0], '00001');
  assert.equal(seqBase[497], '00498');
});

/* ---------------- 6. R09 · Repetição, Rótulos e Embalagens ---------------- */

testar('R09 · Repetição alterna SKUs por coluna, escalona linhas, evita obstáculo e checa gap da faca', () => {
  const rep = editorial.planejarRepeticaoEmbalagem({
    os: '2026-000950',
    sw: 320, sh: 450, pw: 60, ph: 40, bleed: 2,
    colunas: 4, linhas: 4, passoX: 66, passoY: 46,
    margemEsquerda: 10, margemTopo: 10,
    escalonamento: { eixo: 'linha', deslocamentoMm: 15, alternarSinal: true },
    rotacaoAlternada: true,
    preenchimento: { modo: 'por_coluna' },
    skus: [{ id: 'SKU-A', paginaFonte: 1 }, { id: 'SKU-B', paginaFonte: 2 }],
    obstaculos: [{ id: 'OBS-SENSOR', x: 74, y: 8, w: 64, h: 44 }], // bloqueia (r=0,c=1)
    faca: { id: 'FACA-ROT', spot: 'CutContour', gapMinimoMm: 8 }     // gap efetivo = 6 mm < 8 mm -> aviso!
  });
  assert.equal(rep.materializavel, true);
  assert.equal(rep.repeticao.bloqueadas.length, 1);
  assert.ok(rep.repeticao.bloqueadas[0].motivo.includes('OBS-SENSOR'));
  assert.ok(rep.diagnosticos.some(d => d.codigo === 'GAP_FACA_INSUFICIENTE'));
  assert.equal(rep.repeticao.contagemPorSku['SKU-A'], 8);
  assert.equal(rep.repeticao.contagemPorSku['SKU-B'], 7);

  // Conferir escalonamento de +15 mm na linha ímpar e rotação alternada 180°
  const posR0C0 = rep.formas[0].faces[0].posicoes.find(p => p.id === 'F01-frente-r0c0');
  const posR1C0 = rep.formas[0].faces[0].posicoes.find(p => p.id === 'F01-frente-r1c0');
  assert.equal(posR1C0.caixaCorte.x - posR0C0.caixaCorte.x, 15);
  assert.equal(posR0C0.angulo, 0);
  assert.equal(posR1C0.angulo, 180);

  // Validação e aprovação pelo Contrato v2
  assert.equal(v2.validar(rep).valido, true);
  const aprov = v2.aprovar(rep, { aprovador: 'Pré-impressão F2' });
  assert.equal(aprov.trabalho.estado, 'aprovado');
});

/* ---------------- 7. R05 Avançado + Biblioteca Versionada ---------------- */

testar('R05 + Biblioteca · Validação de código de barras e versionamento/snapshot com rastreio de impacto', () => {
  const bcOk = editorial.validarCodigoBarras(
    { id: 'BC-01', conteudo: '2026-000701-F01', x: 15, y: 15, larguraMm: 30, alturaMm: 10, zonaLivreMm: 2.5 },
    null, [10, 10, 318, 468]
  );
  assert.equal(bcOk.valido, true);

  const bcFora = editorial.validarCodigoBarras(
    { id: 'BC-02', conteudo: '2026-000701-F01', x: 11, y: 11, larguraMm: 30, alturaMm: 10, zonaLivreMm: 2.5 },
    null, [10, 10, 318, 468]
  );
  assert.equal(bcFora.valido, false);

  // Biblioteca versionada + snapshot congelado em OS emitida + rastreio de impacto
  const bib0 = biblioteca.criarBibliotecaPadrao('2026-12-01T10:00:00.000Z');
  const snapEmitida = biblioteca.congelarSnapshotRecursos(bib0, { papeis: 'PAP-T4-COUCH150', dispositivos: 'DEV-DIG-T4' });
  const osEmitida = { trabalho: { os: '2026-000100', estado: 'emitido', revisao: 2 }, papel: { id: 'PAP-T4-COUCH150', versaoPerfil: '1.0.0' }, snapshotRecursos: snapEmitida };
  const osPlanejada = { trabalho: { os: '2026-000200', estado: 'planejado', revisao: 1 }, papel: { id: 'PAP-T4-COUCH150', versaoPerfil: '1.0.0' } };

  const papelAtualizado = { ...biblioteca.obterRecurso(bib0, 'papeis', 'PAP-T4-COUCH150'), espessuraMm: 0.125 };
  const upd = biblioteca.atualizarRecursoEListarImpacto(bib0, 'papeis', papelAtualizado, [osEmitida, osPlanejada], { agora: '2026-12-02T09:00:00.000Z' });
  assert.equal(upd.versaoAnterior, '1.0.0');
  assert.equal(upd.recurso.versao, '1.0.1');
  assert.equal(upd.osImpactadas.length, 2);
  assert.equal(upd.osImpactadas.find(o => o.os === '2026-000100').podeAdotar, false);
  assert.equal(upd.osImpactadas.find(o => o.os === '2026-000200').podeAdotar, true);
  // Snapshot congelado da OS emitida permanece imutável na versão 1.0.0
  assert.equal(osEmitida.snapshotRecursos.itens.papeis[0].versao, '1.0.0');
  assert.equal(osEmitida.snapshotRecursos.itens.papeis[0].espessuraMm, 0.11);
});

/* ---------------- 8. R20 Base · Versões de Conteúdo e Matriz de Chapas ---------------- */

testar('R20 · Versões compartilham base C/M/Y com troca apenas de preto/idioma e calculam economia de chapas', () => {
  const planoLivro = editorial.planejarEditorialF2({
    os: '2026-001000', sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3, paginas: 8, padraoDobra: 'F4-1'
  });
  const matriz = editorial.planejarVersoesChapas(planoLivro, {
    canaisBaseComum: ['Cyan', 'Magenta', 'Yellow'],
    mapeamentoCores: { TextoIdioma: 'Black' },
    versoes: [
      { id: 'PT', nome: 'Edição Português', tiragem: 2000, canaisEspecificos: ['TextoIdioma'] },
      { id: 'ES', nome: 'Edição Espanhol', tiragem: 1500, canaisEspecificos: ['TextoIdioma'] },
      { id: 'EN', nome: 'Edição Inglês', tiragem: 1000, canaisEspecificos: ['TextoIdioma'] }
    ]
  });
  // 2 formas × 2 faces = 4 lados: base CMY = 12 chapas; troca K para 3 versões = 12 chapas; total = 24 (vs 48 sem compartilhamento -> 24 economizadas!)
  assert.equal(matriz.chapasBaseComum, 12);
  assert.equal(matriz.totalChapasTroca, 12);
  assert.equal(matriz.totalChapasEfetivas, 24);
  assert.equal(matriz.chapasEconomizadas, 24);
  assert.deepEqual(matriz.versoes[0].canaisEspecificos, ['Black']);
});

/* ---------------- 9. Ponte ES3 F2 (runner.jsx) + C/D/K/G ---------------- */

testar('Ponte ES3 F2 · runner.jsx aplica bottling (C), testemunhas de dobra (D), alceamento (K) e zonas Wire-o (G)', () => {
  const runnerSrc = readFileSync(path.join(RAIZ, 'plugins/adobe-cep/host/runner.jsx'), 'utf8');
  assert.ok(!/\b(const|let|class)\s+/.test(runnerSrc), 'runner.jsx deve permanecer estritamente ES3');
  assert.ok(!/=>/.test(runnerSrc), 'runner.jsx não pode usar arrow functions');

  // Combinar editorial com bottling + dobra + alceamento e injetar uma zona de segurança para validar C/D/K/G de uma vez
  const plano = editorial.planejarEditorialF2({
    os: '2026-000777',
    sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3,
    paginas: 4, padraoDobra: 'F4-1', encadernacao: 'saddle',
    bottling: { modo: 'manual', anguloGraus: 1.2, pivo: 'lombada_centro' },
    fontes: [{ id: 'FNT-1', uriRelativa: '/tmp/livro.pdf', tipo: 'pdf', totalPaginas: 4, estadoVinculo: 'ok' }]
  });
  plano.marcasPorFace['F01-frente'].zonasSeguranca = [{ x: 10, y: 20, w: 14, h: 210, rotulo: 'Zona furação 14 mm' }];
  const payload = v2.codificarParaIllustratorV2(plano, { formaId: 'F01' });

  assert.ok(payload.includes('\nC|'), 'Payload v2 deve emitir registros C de bottling');
  assert.ok(payload.includes('\nD|'), 'Payload v2 deve emitir registros D de dobra');
  assert.ok(payload.includes('\nK|'), 'Payload v2 deve emitir registro K de alceamento');
  assert.ok(payload.includes('\nG|'), 'Payload v2 deve emitir registro G de zona de segurança');

  // Mock ExtendScript para executar ibdGerarFolhaV2
  const rotacoesChamadas = [];
  const nomesMarcas = [];
  const nomesGuias = [];
  function criarColecao(factory) {
    const arr = [];
    arr.add = function (...args) { const it = factory(...args); arr.push(it); return it; };
    return arr;
  }
  function criarPathItem(alvoLista) {
    const p = {
      name: '', filled: false, stroked: false, strokeWidth: 0, strokeColor: null, fillColor: null,
      strokeDashes: null, strokeCap: null, clipping: false,
      setEntirePath(pts) { this.pts = pts; },
      zOrder() {}
    };
    if (alvoLista) alvoLista.push(p);
    return p;
  }
  function criarCamada(nomeIni) {
    const paths = criarColecao(() => criarPathItem());
    paths.rectangle = function (top, left, w, h) {
      const r = criarPathItem();
      r.rect = [top, left, w, h];
      paths.push(r);
      return r;
    };
    paths.ellipse = function (top, left, w, h) {
      const e = criarPathItem();
      e.ellipse = [top, left, w, h];
      paths.push(e);
      return e;
    };
    const texts = criarColecao(() => ({ contents: '', left: 0, top: 0, textRange: { characterAttributes: {} } }));
    const groups = criarColecao(() => {
      const gp = criarCamada('grupo');
      return gp;
    });
    const placed = criarColecao(() => ({
      file: null,
      geometricBounds: [0, 500, 300, 0],
      duplicate(dest) {
        const dup = {
          geometricBounds: [0, 500, 300, 0],
          rotate(ang) { rotacoesChamadas.push(ang); },
          translate(dx, dy) {
            this.geometricBounds = [
              this.geometricBounds[0] + dx, this.geometricBounds[1] + dy,
              this.geometricBounds[2] + dx, this.geometricBounds[3] + dy
            ];
          },
          resize() {}
        };
        if (dest && dest.placedItems) dest.placedItems.push(dup);
        return dup;
      },
      remove() {}
    }));
    return { name: nomeIni || '', printable: true, locked: false, visible: true, pathItems: paths, textFrames: texts, groupItems: groups, placedItems: placed };
  }

  let docCriado = null;
  const ctx = {
    CoordinateSystem: { DOCUMENTCOORDINATESYSTEM: 1 },
    DocumentColorSpace: { CMYK: 1 },
    ElementPlacement: { PLACEATEND: 1 },
    Transformation: { CENTER: 1 },
    ZOrderMethod: { BRINGTOFRONT: 1 },
    StrokeCap: { BUTTENDCAP: 1 },
    ColorModel: { REGISTRATION: 'REG' },
    SpotColor: function () { this.spot = null; this.tint = 100; },
    PDFBoxType: { PDFTRIMBOX: 1, PDFBLEEDBOX: 2, PDFCROPBOX: 3, PDFMEDIABOX: 4, PDFARTBOX: 5 },
    CMYKColor: function () { this.cyan = 0; this.magenta = 0; this.yellow = 0; this.black = 0; },
    File: function (p) { this.fsName = p; this.name = path.basename(p); this.exists = true; },
    app: {
      coordinateSystem: 0,
      preferences: { PDFFileOptions: { pageToOpen: 1, pDFCropToBox: 1 } },
      documents: {
        add(_cs, wPt, hPt) {
          const artboards = [{ name: '', artboardRect: [0, hPt, wPt, 0] }];
          artboards.add = function (r) { const a = { name: '', artboardRect: r }; artboards.push(a); return a; };
          const layers = criarColecao(() => criarCamada('nova'));
          layers.push(criarCamada('Layer 1'));
          docCriado = {
            artboards,
            layers,
            spots: [{ name: '[Registration]', colorType: 'REG' }]
          };
          return docCriado;
        }
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(runnerSrc, ctx);
  const res = ctx.ibdGerarFolhaV2(payload, '', '', '', '');
  assert.equal(res, 'OK|2');

  // Conferir bottling aplicado com ângulo fracionário (1.2° ou -1.2°)
  assert.ok(rotacoesChamadas.some(a => Math.abs(Math.abs(a) - 1.2) < 1e-4), 'Bottling deve rotacionar cópia no Illustrator');

  // Conferir testemunhas de dobra e escada de alceamento em Marcas técnicas
  const camMarcas = docCriado.layers.find(l => l.name === 'Imposição · Marcas técnicas');
  for (const g of camMarcas.groupItems) {
    for (const p of g.pathItems) if (p.name) nomesMarcas.push(p.name);
  }
  assert.ok(nomesMarcas.some(n => n.startsWith('Dobra ·')), 'Testemunha de dobra desenhada em Marcas técnicas');
  assert.ok(nomesMarcas.some(n => n.startsWith('Alceamento · C01')), 'Escada de alceamento desenhada em Marcas técnicas');

  // Conferir zona de segurança em Guias (não imprimível)
  const camGuias = docCriado.layers.find(l => l.name === 'Imposição · Guias');
  assert.equal(camGuias.printable, false);
  for (const p of camGuias.pathItems) if (p.name) nomesGuias.push(p.name);
  assert.ok(nomesGuias.some(n => n.includes('[zona] Zona furação 14 mm')), 'Zona de segurança desenhada em Imposição · Guias');
});

/* ---------------- 10. Relatório F2 + Bundle CEP + UI CEP 3 Modos ---------------- */

testar('Relatório HTML/SVG F2 renderiza blocos editorial, repetição, matriz de chapas e Cut & Stack', () => {
  const planoEd = editorial.planejarEditorialF2({
    os: '2026-001100', sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3, paginas: 8, padraoDobra: 'F4-1'
  });
  const matriz = editorial.planejarVersoesChapas(planoEd, {
    versoes: [
      { id: 'V1', nome: 'Sul', tiragem: 500, canaisEspecificos: ['Black'] },
      { id: 'V2', nome: 'Norte', tiragem: 500, canaisEspecificos: ['Black'] }
    ]
  });
  const cs = editorial.planejarCorteEmpilhamento({ totalRegistros: 40, colunas: 4, linhas: 1 });
  const rel = relatorio.gerarRelatorioImposicao(planoEd, { matrizChapas: matriz, corteEmpilhamento: cs });
  assert.ok(rel.html.includes('Plano editorial e cadernos (Fase F2)'));
  assert.ok(rel.html.includes('Versões de conteúdo e matriz de chapas (R20)'));
  assert.ok(rel.html.includes('Corte e empilhamento'));
  assert.ok(rel.html.includes('#1f66b0')); // cor de linha de dobra
  assert.equal(rel.dados.editorial.padraoDobra, 'F4-1');
  assert.equal(rel.dados.matrizChapas.chapasEconomizadas, 12);
});

testar('Build adobe-cep empacota biblioteca.js e editorial.js no bundle', () => {
  execFileSync(process.execPath, [path.join(RAIZ, 'tools/build-plugin.mjs'), 'adobe-cep'], { cwd: RAIZ, stdio: 'pipe' });
  assert.ok(existsSync(path.join(RAIZ, 'plugins/adobe-cep/bundle/folha/biblioteca.js')));
  assert.ok(existsSync(path.join(RAIZ, 'plugins/adobe-cep/bundle/folha/editorial.js')));
});

testar('Painel CEP F2 alterna entre Peças avulsas, Editorial (multi-forma + boneco) e Repetição/Rótulos', () => {
  const elementos = new Map();
  function criarNo(tag, idAttr) {
    const no = {
      tagName: tag.toUpperCase(),
      id: idAttr || '',
      value: '',
      checked: false,
      disabled: false,
      hidden: false,
      textContent: '',
      style: {},
      children: [],
      options: [],
      selectedOptions: [],
      attributes: {},
      listeners: {},
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        toggle(c, f) { if (f) this._set.add(c); else this._set.delete(c); },
        contains(c) { return this._set.has(c); }
      },
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k]; },
      appendChild(ch) {
        this.children.push(ch);
        if (this.tagName === 'SELECT' && ch.tagName === 'OPTION') {
          this.options.push(ch);
          if (!this.value) this.value = ch.value;
          this.selectedOptions = [this.options.find(o => o.value === this.value) || ch];
        }
        return ch;
      },
      removeChild(ch) { const i = this.children.indexOf(ch); if (i >= 0) this.children.splice(i, 1); },
      addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
      dispatch(ev, payload = {}) { (this.listeners[ev] || []).forEach(fn => fn({ target: this, preventDefault() {}, ...payload })); },
      checkValidity() { return true; },
      focus() {},
      querySelector(sel) {
        if (sel === '.folha-saida') return obter('folha-saida-box', 'section');
        return null;
      }
    };
    if (idAttr) elementos.set(idAttr, no);
    return no;
  }
  function obter(idAttr, tag = 'div') {
    if (!elementos.has(idAttr)) criarNo(tag, idAttr);
    return elementos.get(idAttr);
  }

  const camposForm = {
    os: Object.assign(obter('folha-os', 'input'), { value: '2026-001200' }),
    cliente: Object.assign(obter('folha-cliente', 'input'), { value: 'Gráfica F2' }),
    sw: Object.assign(criarNo('input'), { name: 'sw', value: '328' }),
    sh: Object.assign(criarNo('input'), { name: 'sh', value: '478' }),
    pw: Object.assign(criarNo('input'), { name: 'pw', value: '148' }),
    ph: Object.assign(criarNo('input'), { name: 'ph', value: '210' }),
    bleed: Object.assign(criarNo('input'), { name: 'bleed', value: '3' }),
    qty: Object.assign(criarNo('input'), { name: 'qty', value: '500' }),
    colunas: Object.assign(criarNo('input'), { name: 'colunas', value: '3' }),
    linhas: Object.assign(criarNo('input'), { name: 'linhas', value: '3' }),
    corte: Object.assign(criarNo('select'), { name: 'corte', value: 'duplo' }),
    folga: Object.assign(criarNo('input'), { name: 'folga', value: '0' }),
    orientation: Object.assign(criarNo('select'), { name: 'orientation', value: 'auto' }),
    margem: Object.assign(criarNo('input'), { name: 'margem', value: '5' }),
    pinca: Object.assign(criarNo('input'), { name: 'pinca', value: '12' }),
    pincaLado: Object.assign(criarNo('select'), { name: 'pincaLado', value: 'bottom' }),
    grain: Object.assign(criarNo('select'), { name: 'grain', value: 'none' }),
    pieceGrain: Object.assign(criarNo('select'), { name: 'pieceGrain', value: 'free' })
  };

  obter('folha-painel', 'section');
  const formEl = obter('folha-form', 'form');
  formEl.elements = camposForm;
  Object.assign(obter('folha-dimensoes', 'select'), { value: 'folha' });
  obter('folha-formato', 'select');
  Object.assign(obter('folha-estilo', 'select'), { value: 'sheetwise' });
  Object.assign(obter('folha-eixo', 'select'), { value: '' });
  Object.assign(obter('folha-tipo-frente', 'select'), { value: 'conteudo' });
  Object.assign(obter('folha-pag-frente', 'input'), { value: '1' });
  Object.assign(obter('folha-caixa-frente', 'select'), { value: 'BleedBox' });
  Object.assign(obter('folha-tipo-verso', 'select'), { value: 'conteudo' });
  Object.assign(obter('folha-pag-verso', 'input'), { value: '2' });
  Object.assign(obter('folha-caixa-verso', 'select'), { value: 'BleedBox' });
  Object.assign(obter('folha-saida', 'select'), { value: 'pacote-v2' });
  Object.assign(obter('folha-offset', 'input'), { value: '3.5' });
  Object.assign(obter('folha-comprimento', 'input'), { value: '5' });
  Object.assign(obter('folha-stroke', 'input'), { value: '0.35' });
  Object.assign(obter('folha-confinar-sangria', 'input'), { checked: false });
  Object.assign(obter('folha-registro', 'input'), { checked: true });
  Object.assign(obter('folha-barra', 'input'), { checked: false });
  Object.assign(obter('folha-sangrada', 'input'), { checked: true });
  Object.assign(obter('folha-salvar-ai', 'input'), { checked: false });
  Object.assign(obter('folha-salvar', 'input'), { checked: false });
  Object.assign(obter('folha-salvar-relatorio', 'input'), { checked: false });
  Object.assign(obter('folha-dividir-pdf', 'input'), { checked: false });
  Object.assign(obter('folha-preset-pdf', 'select'), { value: '' });
  // Campos F2
  Object.assign(obter('folha-padrao-dobra', 'select'), { value: 'F4-1' });
  Object.assign(obter('folha-encadernacao', 'select'), { value: 'saddle' });
  Object.assign(obter('folha-paginas', 'input'), { value: '8' });
  Object.assign(obter('folha-espessura', 'input'), { value: '0.12' });
  Object.assign(obter('folha-lado-enc', 'select'), { value: 'esquerda' });
  Object.assign(obter('folha-creep-modo', 'select'), { value: 'auto' });
  Object.assign(obter('folha-creep-mm', 'input'), { value: '0' });
  Object.assign(obter('folha-bottling-modo', 'select'), { value: 'manual' });
  Object.assign(obter('folha-bottling-deg', 'input'), { value: '0.5' });
  Object.assign(obter('folha-bottling-pivo', 'select'), { value: 'lombada_centro' });
  Object.assign(obter('folha-furo-mm', 'input'), { value: '11' });
  Object.assign(obter('folha-seguranca-furo-mm', 'input'), { value: '3' });
  Object.assign(obter('folha-marca-dobra', 'input'), { checked: true });
  Object.assign(obter('folha-marca-alceamento', 'input'), { checked: true });
  Object.assign(obter('folha-rep-cols', 'input'), { value: '3' });
  Object.assign(obter('folha-rep-rows', 'input'), { value: '4' });
  Object.assign(obter('folha-rep-passo-x', 'input'), { value: '98' });
  Object.assign(obter('folha-rep-passo-y', 'input'), { value: '58' });
  Object.assign(obter('folha-rep-esc-eixo', 'select'), { value: 'linha' });
  Object.assign(obter('folha-rep-esc-mm', 'input'), { value: '12' });
  Object.assign(obter('folha-rep-preench', 'select'), { value: 'por_coluna' });
  Object.assign(obter('folha-rep-skus', 'input'), { value: 'SKU-A, SKU-B' });
  Object.assign(obter('folha-rep-gap-faca', 'input'), { value: '3' });
  Object.assign(obter('folha-rep-rot-alt', 'input'), { checked: true });
  obter('folha-seletor-forma', 'select');

  const comandosEval = [];
  const csMock = {
    evalScript(cmd, cb) {
      comandosEval.push(cmd);
      if (cmd === 'ibdListarPresetsPdf()') return cb && cb('OK|[Qualidade de impressão]');
      if (cmd.startsWith('ibdGerarFolhaV2(')) return cb && cb('OK|2|F02');
      return cb && cb('OK|');
    }
  };
  const ctx = {
    window: null,
    document: {
      documentElement: criarNo('html'),
      body: criarNo('body'),
      getElementById(i) { return obter(i); },
      createElement(tag) { return criarNo(tag); },
      createElementNS(_ns, tag) { return criarNo(tag); }
    },
    Folha: motor,
    FolhaOperacoes: operacoesV1,
    FolhaContratoV2: v2,
    FolhaRelatorio: relatorio,
    FolhaBiblioteca: biblioteca,
    FolhaEditorialF2: editorial,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    Blob: function (parts) { this.parts = parts; },
    setTimeout: () => {}
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(RAIZ, 'plugins/adobe-cep/js/folha-producao.js'), 'utf8'), ctx);
  vm.runInContext(readFileSync(path.join(RAIZ, 'plugins/adobe-cep/js/folha.js'), 'utf8'), ctx);
  ctx.IBDIniciarFolha(csMock);

  // 1) Modo padrão: Peças avulsas
  assert.equal(obter('folha-modo-avulsas').getAttribute('aria-pressed'), 'true');
  assert.equal(obter('folha-baixar-boneco').hidden, true);

  // 2) Alternar para Editorial / Cadernos (8 págs. F4-1 -> 2 formas: F01 e F02)
  obter('folha-modo-editorial').dispatch('click');
  assert.equal(obter('folha-modo-editorial').getAttribute('aria-pressed'), 'true');
  assert.equal(obter('folha-baixar-boneco').hidden, false);
  assert.equal(obter('folha-seletor-forma').hidden, false);
  assert.equal(obter('folha-seletor-forma').options.length, 2);
  assert.ok(obter('folha-previa').textContent.includes('F4-1'));

  // Trocar para a Forma F02 e gerar no Illustrator -> payload deve conter H|2|...|F02|
  obter('folha-seletor-forma').value = '1';
  obter('folha-seletor-forma').dispatch('change');
  obter('folha-aplicar').dispatch('click');
  const cmdGerarEd = comandosEval.find(c => c.startsWith('ibdGerarFolhaV2('));
  assert.ok(cmdGerarEd && cmdGerarEd.includes('|F02|'), 'Deve enviar a forma ativa F02 para o Illustrator');

  // 3) Alternar para Repetição / Rótulos (peça 90×50, 3×4, passo 98×58, escalonamento 12 mm, 2 SKUs)
  camposForm.pw.value = '90';
  camposForm.ph.value = '50';
  obter('folha-modo-repeticao').dispatch('click');
  assert.equal(obter('folha-modo-repeticao').getAttribute('aria-pressed'), 'true');
  assert.equal(obter('folha-baixar-boneco').hidden, true);
  assert.ok(obter('folha-previa').textContent.includes('SKU-A=8, SKU-B=4'));
});

console.log(`Concluído: ${totalTestes} verificações da Fase F2 aprovadas.`);
