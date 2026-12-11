#!/usr/bin/env node
/**
 * Pacote de testes da Fase F0 (DesignProd Imposição para Illustrator).
 *
 * Cobre:
 *  - T01: T4 (328 × 478 mm), 9 peças 3×3, corte seco fracionário exato (107⅓ × 157⅓ mm)
 *  - T02: Marcas confinadas à faixa de 3 mm vs conflito com pinça de 12 mm / marcas fora da sangria
 *  - T03: SRA3 (320 × 450 mm), 90 × 50 mm, corte duplo, 21 poses (3×7), intervalos de 6 mm
 *  - T04: Orientação real do verso e 5 estilos de virada em T8 (238 × 328 mm) + ida/volta mm↔pt
 *  - T07 (base): Livreto de 8 páginas (8/1, 2/7, 6/3, 4/5) e 6 páginas com 2 brancos
 *  - Contrato Folha v2: entidades, hash determinístico, rastreamento de impacto, revisão otimista,
 *    idempotência por chaveEmissao, montagem sem máquina e migração v1 → v2 com comparação geométrica
 *  - Módulo local PDF (zero dependências): T04, T05 (caixas deslocadas/herdadas/rotação),
 *    T06 (CMYK + spot + sobreimpressão + transparência + Registro + guias + PDF/X plugável),
 *    casos negativos (PDF protegido, RGB, fonte não embutida, guias imprimíveis, dimensão divergente)
 *  - Ponte Illustrator ES3 v2 (`runner.jsx`) e validação ES3 de `tools/f0-prova-illustrator.jsx`
 */
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import '../core/producao/folha/engine.js';
import '../core/producao/folha/operacoes.js';
import '../core/producao/folha/contrato-v2.js';
import '../plugins/adobe-cep/js/folha-producao.js';
import { inspecionarPdf, verificarPdfProducao } from '../core/producao/pdf/inspecionar.mjs';
import { gerarPdfT04Assimetrico, gerarPdfT05Multipagina, gerarPdfT06Producao } from '../core/producao/pdf/sintetico.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const v1 = globalThis.FolhaOperacoes;
const v2 = globalThis.FolhaContratoV2;
const producao = globalThis.IBDFolhaProducao;

function aprox(a, b, tol = 1e-9, msg = '') {
  assert.ok(Math.abs(a - b) <= tol, `${msg} esperado ${b}, obtido ${a} (desvio ${Math.abs(a - b)})`);
}

/* ---------------- 1. T01 e T02: T4 9 peças corte seco fracionário e faixa de marcas ---------------- */

{
  const planoT01 = v2.planejar({
    versaoContrato: 2,
    os: '2026-000001',
    operacao: 'montar-grade-fracionaria',
    parametros: { sw: 328, sh: 478, colunas: 3, linhas: 3, perimetro: 3 },
    entradas: { maquina: { id: 'MAQ-T4-ZERO', nome: 'T4 sem pinça', pinca: 0 } },
    opcoes: { marcas: { exigirForaDaSangria: false, comprimentoMm: 2.8, tracoPt: 0.35 } }
  });

  assert.equal(planoT01.materializavel, true);
  assert.equal(planoT01.gradeFracionaria.bloco.w, 322);
  assert.equal(planoT01.gradeFracionaria.bloco.h, 472);
  aprox(planoT01.gradeFracionaria.pecaNominal.w, 322 / 3, 1e-12, 'largura peça T01');
  aprox(planoT01.gradeFracionaria.pecaNominal.h, 472 / 3, 1e-12, 'altura peça T01');

  const esperadoX = [3, 3 + 322 / 3, 3 + (2 * 322) / 3, 325];
  const esperadoY = [3, 3 + 472 / 3, 3 + (2 * 472) / 3, 475];
  assert.equal(planoT01.gradeFracionaria.linhasCorte.x.length, 4);
  assert.equal(planoT01.gradeFracionaria.linhasCorte.y.length, 4);
  for (let i = 0; i < 4; i++) {
    aprox(planoT01.gradeFracionaria.linhasCorte.x[i], esperadoX[i], 1e-12, `X[${i}]`);
    aprox(planoT01.gradeFracionaria.linhasCorte.y[i], esperadoY[i], 1e-12, `Y[${i}]`);
  }

  const pos = planoT01.formas[0].faces[0].posicoes;
  assert.equal(pos.length, 9);
  const ultima = pos[8];
  aprox(ultima.caixaCorte.x + ultima.caixaCorte.w, 325, 1e-12, 'fechamento X=325');
  aprox(ultima.caixaCorte.y + ultima.caixaCorte.h, 475, 1e-12, 'fechamento Y=475');
  // Sangria apenas nas bordas externas do bloco 3x3
  assert.deepEqual(pos[0].sangriaEfetiva, { left: 3, right: 0, top: 3, bottom: 0 });
  assert.deepEqual(pos[4].sangriaEfetiva, { left: 0, right: 0, top: 0, bottom: 0 });
  assert.deepEqual(pos[8].sangriaEfetiva, { left: 0, right: 3, top: 0, bottom: 3 });

  // T02a: marcas confinadas nos 3 mm externos sem invadir corte final
  assert.equal(planoT01.avaliacaoMarcas.viavel, true);
  assert.equal(planoT01.avaliacaoMarcas.marcas.length, 16);
  for (const m of planoT01.avaliacaoMarcas.marcas) {
    if (m.borda === 'top') assert.ok(m.y1 >= 0 && m.y2 <= 3 + 1e-9);
    if (m.borda === 'bottom') assert.ok(m.y1 >= 475 - 1e-9 && m.y2 <= 478);
    if (m.borda === 'left') assert.ok(m.x1 >= 0 && m.x2 <= 3 + 1e-9);
    if (m.borda === 'right') assert.ok(m.x1 >= 325 - 1e-9 && m.x2 <= 328);
  }

  // T02b: perfil com pinça de 12 mm acusa conflito e informa medidas necessárias
  const conflitoPinca = v2.planejar({
    versaoContrato: 2,
    os: '2026-000002',
    operacao: 'montar-grade-fracionaria',
    parametros: { sw: 328, sh: 478, colunas: 3, linhas: 3, perimetro: 3 },
    entradas: { maquina: { id: 'MAQ-OFFSET', nome: 'Offset pinça 12mm', pinca: 12, pincaLado: 'bottom' } },
    opcoes: { marcas: { exigirForaDaSangria: false, comprimentoMm: 2.8, tracoPt: 0.35 } }
  });
  assert.equal(conflitoPinca.materializavel, false);
  assert.ok(conflitoPinca.avaliacaoMarcas.conflitos.some(c => c.codigo === 'CONFLITO_PINCA_BASE' && c.faltaMm === 12));
  assert.ok(conflitoPinca.avaliacaoMarcas.papelMinimoMm.sh > 478);

  // T02c: marcas exigidas fora da sangria tornam 328×478 inviável e calculam papel mínimo
  const conflitoFora = v2.planejar({
    versaoContrato: 2,
    os: '2026-000003',
    operacao: 'montar-grade-fracionaria',
    parametros: { sw: 328, sh: 478, colunas: 3, linhas: 3, perimetro: 3 },
    entradas: { maquina: { id: 'MAQ-DIG', pinca: 0 } },
    opcoes: { marcas: { exigirForaDaSangria: true, afastamentoMm: 1, comprimentoMm: 4, tracoPt: 0.35 } }
  });
  assert.equal(conflitoFora.materializavel, false);
  assert.ok(conflitoFora.avaliacaoMarcas.conflitos.some(c => c.codigo === 'FAIXA_MARCAS_INSUFICIENTE'));
  assert.ok(conflitoFora.avaliacaoMarcas.papelMinimoMm.sw > 336);
}
console.log('ok  T01 e T02: T4 9 peças corte seco fracionário (107⅓ × 157⅓ mm) e faixa de marcas/pinça.');

/* ---------------- 2. T03: SRA3 corte duplo (referência DesignProd) e conservação v1 ---------------- */

{
  const sra3Prod = producao.calcular(
    { sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, qty: 1000 },
    { margem: 5, pinca: 12, pincaLado: 'bottom', compartilhado: false, barra: false, patchH: 5 }
  );
  assert.equal(sra3Prod.plano.resultado.count, 21);
  assert.equal(sra3Prod.plano.resultado.layoutNote, '3 col × 7 lin (0°)');

  const sra3V2 = v2.planejar({
    versaoContrato: 2,
    os: '2026-000004',
    operacao: 'montar-pecas',
    parametros: { sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, left: 5, right: 5, tail: 5, grip: 17, gapX: 0, gapY: 0, qty: 1000 }
  });
  const pos = sra3V2.formas[0].faces[0].posicoes;
  assert.equal(pos.length, 21);
  // Intervalo de 6 mm entre linhas de corte (3 mm sangria + 3 mm sangria)
  aprox(pos[1].caixaCorte.x - (pos[0].caixaCorte.x + pos[0].caixaCorte.w), 6, 1e-9, 'gap X = 6 mm');
  aprox(pos[3].caixaCorte.y - (pos[0].caixaCorte.y + pos[0].caixaCorte.h), 6, 1e-9, 'gap Y = 6 mm');
  aprox(sra3V2.resultadoMotor.usage, 65.625, 1e-6, 'uso folha 65,625%');

  // Conservação de avaliar-orientacoes e sugerir-folhas
  const av1 = v1.executar({ versaoContrato: 1, operacao: 'avaliar-orientacoes', parametros: { sw: 320, sh: 450, pw: 90, ph: 50 } });
  const av2 = v2.planejar({ versaoContrato: 2, os: '2026-000004', operacao: 'avaliar-orientacoes', parametros: { sw: 320, sh: 450, pw: 90, ph: 50 } });
  assert.deepEqual(av2.resultadoMotor.freeComparison, av1.resultado.freeComparison);

  const sug1 = v1.executar({ versaoContrato: 1, operacao: 'sugerir-folhas', parametros: { pw: 90, ph: 50 } });
  const sug2 = v2.planejar({ versaoContrato: 2, os: '2026-000004', operacao: 'sugerir-folhas', parametros: { pw: 90, ph: 50 } });
  assert.deepEqual(
    sug2.resultadoMotor.suggestInfo.suggestions.map(s => [s.id, s.count, s.sheetUsagePct]),
    sug1.resultado.suggestInfo.suggestions.map(s => [s.id, s.count, s.sheetUsagePct])
  );
}
console.log('ok  T03: SRA3 21 poses (3×7, intervalos 6 mm) e conservação de avaliar-orientacoes/sugerir-folhas.');

/* ---------------- 3. T04: 5 estilos de virada em T8 + 4 cantos + ida e volta mm↔pt ---------------- */

{
  const baseT8 = { sw: 238, sh: 328, pw: 90, ph: 50, bleed: 3, left: 8, right: 8, tail: 8, grip: 12, qty: 500 };

  const pSingle = v2.planejar({ versaoContrato: 2, os: '2026-000010', operacao: 'montar-pecas', parametros: { ...baseT8, style: 'single' } });
  assert.equal(pSingle.formas[0].faces.length, 1);
  assert.equal(pSingle.formas[0].conjuntosChapas, 1);
  assert.equal(pSingle.formas[0].passagens, 1);

  const pSheet = v2.planejar({ versaoContrato: 2, os: '2026-000011', operacao: 'montar-pecas', parametros: { ...baseT8, style: 'sheetwise' } });
  assert.equal(pSheet.formas[0].faces.length, 2);
  assert.equal(pSheet.formas[0].conjuntosChapas, 2);
  const f0 = pSheet.formas[0].faces[0].posicoes[0];
  const v0 = pSheet.formas[0].faces[1].posicoes[0];
  aprox(v0.caixaCorte.x, 238 - f0.caixaCorte.x - f0.caixaCorte.w, 1e-9, 'sheetwise x\'=W-x-w');
  aprox(v0.caixaCorte.y, f0.caixaCorte.y, 1e-9, 'sheetwise y\'=y');
  assert.equal(v0.angulo, f0.angulo);

  const pTurn = v2.planejar({ versaoContrato: 2, os: '2026-000012', operacao: 'montar-pecas', parametros: { ...baseT8, style: 'turn' } });
  assert.equal(pTurn.formas[0].faces.length, 1);
  assert.equal(pTurn.formas[0].faces[0].lado, 'forma-unica');
  assert.equal(pTurn.formas[0].conjuntosChapas, 1);
  assert.equal(pTurn.formas[0].passagens, 2);
  const fTurn = pTurn.formas[0].faces[0].posicoes.find(p => p.ladoLogico === 'frente');
  const vTurn = pTurn.formas[0].faces[0].posicoes.find(p => p.ladoLogico === 'verso' && p.origemPosicaoId === fTurn.itemV1Id);
  aprox(vTurn.caixaCorte.x, 238 - fTurn.caixaCorte.x - fTurn.caixaCorte.w, 1e-9, 'work-and-turn lateral');

  const pTumble = v2.planejar({ versaoContrato: 2, os: '2026-000013', operacao: 'montar-pecas', parametros: { ...baseT8, style: 'tumble' } });
  assert.equal(pTumble.formas[0].faces.length, 1);
  assert.equal(pTumble.formas[0].conjuntosChapas, 1);
  assert.equal(pTumble.resultadoMotor.area.y, 12); // duas áreas de pega reservadas (max(8, 12) = 12)
  const fTumble = pTumble.formas[0].faces[0].posicoes.find(p => p.ladoLogico === 'frente');
  const vTumble = pTumble.formas[0].faces[0].posicoes.find(p => p.ladoLogico === 'verso' && p.origemPosicaoId === fTumble.itemV1Id);
  aprox(vTumble.caixaCorte.y, 328 - fTumble.caixaCorte.y - fTumble.caixaCorte.h, 1e-9, 'work-and-tumble y\'=H-y-h');
  assert.equal(vTumble.angulo, (fTumble.angulo + 180) % 360);

  const pPerf = v2.planejar({ versaoContrato: 2, os: '2026-000014', operacao: 'montar-pecas', parametros: { ...baseT8, style: 'perfector' } });
  assert.equal(pPerf.formas[0].faces.length, 2);
  assert.equal(pPerf.formas[0].passagens, 1);
  const fPerf = pPerf.formas[0].faces[0].posicoes[0];
  const vPerf = pPerf.formas[0].faces[1].posicoes[0];
  aprox(vPerf.caixaCorte.y, 328 - fPerf.caixaCorte.y - fPerf.caixaCorte.h, 1e-9, 'perfector topo/pé');
  assert.equal(vPerf.angulo, (fPerf.angulo + 180) % 360);

  // Transformação de 4 cantos com peça rotacionada e folha deslocada na chapa
  const desloc = v2.transformarQuatroCantos({ x: 50, y: 60, w: 50, h: 90 }, 238, 328, 'lateral', { x: 40, y: 35 });
  aprox(desloc.caixa.x, 40 + (238 - (50 - 40) - 50), 1e-9, 'folha deslocada x\'');
  aprox(desloc.caixa.y, 60, 1e-9, 'folha deslocada y\'');
  aprox(desloc.caixa.w, 50, 1e-9);
  aprox(desloc.caixa.h, 90, 1e-9);

  // Ida e volta folha (mm) <-> prancheta Illustrator (pt) com origem deslocada
  const artboardRect = [123.45, 789.12, 123.45 + 238 * v2.PT_POR_MM, 789.12 - 328 * v2.PT_POR_MM];
  const ptDoc = v2.folhaParaPrancheta(107 + 1 / 3, 157 + 1 / 3, artboardRect);
  const volta = v2.pranchetaParaFolha(ptDoc.x, ptDoc.y, artboardRect);
  aprox(volta.x, 107 + 1 / 3, 1e-9, 'round-trip X');
  aprox(volta.y, 157 + 1 / 3, 1e-9, 'round-trip Y');
}
console.log('ok  T04: 5 estilos de virada em T8, 4 cantos deslocados e ida/volta mm↔pt.');

/* ---------------- 4. Livreto de 8 páginas e 6 páginas com 2 brancos (T07 base) ---------------- */

{
  const livreto8 = v2.planejar({
    versaoContrato: 2,
    os: '2026-000020',
    operacao: 'planejar-cadernos',
    parametros: { sw: 328, sh: 478, pw: 148, ph: 210, pages: 8, foldPattern: 'F4-1', binding: 'saddle', bleed: 3, creepMode: 'auto', caliper: 0.1 }
  });
  assert.equal(livreto8.formas.length, 2);
  const folios8 = livreto8.formas.map(fm => fm.faces.map(fc => fc.posicoes.map(p => p.folio)));
  assert.deepEqual(folios8, [
    [[8, 1], [2, 7]],
    [[6, 3], [4, 5]]
  ]);
  for (const fm of livreto8.formas) {
    for (const fc of fm.faces) {
      assert.equal(fc.posicoes[0].folio + fc.posicoes[1].folio, 9);
    }
  }
  // Progressão do creep: folha externa (F01) deslocamento 0, folha interna (F02) deslocamento > 0
  assert.equal(livreto8.formas[0].faces[0].posicoes[0].compensacao.creepX, 0);
  assert.ok(Math.abs(livreto8.formas[1].faces[0].posicoes[0].compensacao.creepX) > 0);

  // 6 páginas com 2 brancos intencionais
  const livreto6 = v2.planejar({
    versaoContrato: 2,
    os: '2026-000021',
    operacao: 'planejar-cadernos',
    parametros: { sw: 328, sh: 478, pw: 148, ph: 210, pages: 6, foldPattern: 'F4-1', binding: 'saddle', bleed: 3 }
  });
  const folios6 = livreto6.formas.map(fm => fm.faces.map(fc => fc.posicoes.map(p => p.folio)));
  assert.deepEqual(folios6, [
    [[null, 1], [2, null]],
    [[6, 3], [4, 5]]
  ]);
  assert.equal(livreto6.formas[0].faces[0].posicoes[0].tipoConteudo, 'branco_intencional');
  assert.equal(livreto6.formas[0].faces[1].posicoes[1].tipoConteudo, 'branco_intencional');
  // Branco intencional não bloqueia validação
  assert.equal(v2.validar(livreto6).valido, true);
}
console.log('ok  Livreto 8 páginas (8/1, 2/7, 6/3, 4/5), 6 páginas com 2 brancos e progressão de creep.');

/* ---------------- 5. Contrato v2: rastreamento OS 1234-000125, revisão, idempotência e migração v1 ---------------- */

{
  // Exemplo da especificação: OS 1234-000125, página 8 do miolo na posição esquerda da frente da forma F01
  const livretoOS = v2.planejar({
    versaoContrato: 2,
    os: '1234-000125',
    operacao: 'planejar-cadernos',
    parametros: { sw: 328, sh: 478, pw: 148, ph: 210, pages: 8, foldPattern: 'F4-1', binding: 'saddle', bleed: 3 },
    entradas: {
      cliente: 'Cliente Exemplo',
      fontes: [{ id: 'FNT-MIOLO', uriRelativa: 'arte/miolo.pdf', tipo: 'pdf', totalPaginas: 8, estadoVinculo: 'ok' }],
      paginas: Array.from({ length: 8 }, (_, i) => ({
        id: `MIOLO-P${i + 1}`,
        indiceLeitura: i + 1,
        tipo: 'conteudo',
        fonteId: 'FNT-MIOLO',
        paginaFonte: i + 1,
        caixaUtil: 'TrimBox'
      }))
    }
  });
  const posEsquerdaF01 = livretoOS.formas[0].faces[0].posicoes[0];
  assert.equal(posEsquerdaF01.formaId, 'F01');
  assert.equal(posEsquerdaF01.paginaFonte, 8);
  assert.equal(posEsquerdaF01.caixaUtil, 'TrimBox');

  const aprovado = v2.aprovar(livretoOS, { aprovador: 'Prepress 01', revisaoEsperada: 1 });
  assert.equal(aprovado.trabalho.estado, 'aprovado');
  assert.equal(aprovado.trabalho.aprovacao.revisao, 1);

  // Trocar página 8 invalida aprovação de F01 e relaciona formas afetadas
  const troca = v2.substituirPagina(aprovado, {
    revisaoEsperada: 1,
    fonteId: 'FNT-MIOLO',
    paginaFonte: 8,
    novaPaginaFonte: 8,
    novaCaixaUtil: 'BleedBox'
  });
  assert.equal(troca.aprovacaoInvalidada, true);
  assert.deepEqual(troca.formasAfetadas, ['F01']);
  assert.equal(troca.plano.trabalho.aprovacao, null);
  assert.equal(troca.plano.trabalho.revisao, 2);
  assert.equal(troca.plano.trabalho.estado, 'revisao_aberta');
  assert.notEqual(troca.plano.trabalho.hashPlano, aprovado.trabalho.hashPlano);

  // Revisão concorrente é rejeitada
  const conflitoRev = v2.executarComando({ comando: 'validar', os: '1234-000125', revisaoEsperada: 1 }, troca.plano);
  assert.equal(conflitoRev.ok, false);
  assert.equal(conflitoRev.diagnosticos[0].codigo, 'CONFLITO_REVISAO');

  // Idempotência por chaveEmissao
  const em1 = v2.executarComando({
    comando: 'exportar',
    os: '1234-000125',
    revisaoEsperada: 2,
    chaveEmissao: 'EMI-CHAVE-001',
    opcoes: { presetPdf: 'PDF/X-4', arquivos: [{ papel: 'pdf', caminho: 'saida/1234-000125.pdf', checksum: 'abc' }] }
  }, troca.plano);
  assert.equal(em1.ok, true);
  assert.equal(em1.recuperado, false);
  const em2 = v2.executarComando({
    comando: 'exportar',
    os: '1234-000125',
    revisaoEsperada: 2,
    chaveEmissao: 'EMI-CHAVE-001'
  }, em1.planoAtualizado);
  assert.equal(em2.ok, true);
  assert.equal(em2.recuperado, true);
  assert.equal(em1.planoAtualizado.emissoes.length, 1);

  // Modo ajustar_montagem sem máquina definida
  const semMaquina = v2.planejar({
    versaoContrato: 2,
    os: '1234-000126',
    operacao: 'montar-pecas',
    parametros: { sw: 200, sh: 200, pw: 90, ph: 50, bleed: 3, left: 5, right: 5, tail: 5, grip: 5 },
    entradas: { modoPrancheta: 'ajustar_montagem' }
  });
  assert.equal(semMaquina.trabalho.estado, 'montagem_sem_maquina');
  assert.ok(semMaquina.diagnosticos.some(d => d.codigo === 'MONTAGEM_SEM_MAQUINA'));

  // Validação de vínculo offline e página reservada
  const comFalhas = v2.planejar({
    versaoContrato: 2,
    os: '1234-000127',
    operacao: 'montar-pecas',
    parametros: { sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3 },
    entradas: {
      fontes: [{ id: 'FNT-OFF', uriRelativa: 'sumiu.pdf', estadoVinculo: 'offline', totalPaginas: 1 }],
      paginas: [{ id: 'PG-RES', indiceLeitura: 1, tipo: 'reservado' }]
    }
  });
  const valFalhas = v2.validar(comFalhas);
  assert.equal(valFalhas.valido, false);
  assert.ok(valFalhas.ocorrencias.some(o => o.codigo === 'VINCULO_OFFLINE'));
  assert.ok(valFalhas.ocorrencias.some(o => o.codigo === 'PAGINA_RESERVADA'));

  // Migração de plano Folha v1 -> v2 (fiel e divergente)
  const planoV1Original = v1.executar({
    versaoContrato: 1,
    operacao: 'montar-pecas',
    parametros: { sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, style: 'sheetwise' }
  });
  const migOk = v2.migrarPlanoV1(planoV1Original, { os: '1234-000200' });
  assert.equal(migOk.compatibilidadeGeometrica, true);
  assert.equal(migOk.revisaoAberta, false);
  assert.equal(migOk.desvioMaximoMm, 0);
  assert.equal(migOk.plano.unidade, 'mm');
  assert.equal(migOk.plano.origem, 'superior_esquerdo');
  assert.equal(migOk.plano.formas[0].faces.length, 2);

  // Simula prova anterior v1 com desvio de 0.2 mm (> 0.05 mm)
  const planoV1Desviado = JSON.parse(JSON.stringify(planoV1Original));
  planoV1Desviado.faces[0].items[0].x += 0.2;
  const migDiv = v2.migrarPlanoV1(planoV1Desviado, { os: '1234-000201' });
  assert.equal(migDiv.compatibilidadeGeometrica, false);
  assert.equal(migDiv.revisaoAberta, true);
  assert.equal(migDiv.plano.trabalho.estado, 'revisao_aberta');
  assert.ok(migDiv.desvioMaximoMm >= 0.199);
  assert.ok(migDiv.divergencias.some(d => d.tipo === 'GEOMETRIA_POSICAO'));
}
console.log('ok  Contrato v2: rastreamento OS 1234-000125, revisão otimista, idempotência e migração v1→v2.');

/* ---------------- 6. Módulo local PDF (zero dependências): T04, T05, T06 e casos negativos ---------------- */

{
  // T05: 3 páginas, caixas deslocadas, MediaBox herdada, rotação 90°, caixa ambígua na pág 2
  const pdfT05 = gerarPdfT05Multipagina();
  const inspT05 = await inspecionarPdf(pdfT05);
  assert.equal(inspT05.protegido, false);
  assert.equal(inspT05.totalPaginas, 3);
  assert.equal(inspT05.paginas[0].origemCaixas.trimBox, 'explicita');
  assert.equal(inspT05.paginas[0].caixas.trimBox.origemDeslocada, true);
  aprox(inspT05.paginas[0].caixas.trimBox.wMm, 90, 0.02);
  aprox(inspT05.paginas[0].caixas.trimBox.hMm, 50, 0.02);

  assert.equal(inspT05.paginas[1].origemCaixas.mediaBox, 'herdada');
  assert.equal(inspT05.paginas[1].rotacao, 90);
  assert.equal(inspT05.paginas[1].caixaUtilAmbigua, true);
  aprox(inspT05.paginas[1].dimensoesEfetivasMm.w, 50, 0.02);
  aprox(inspT05.paginas[1].dimensoesEfetivasMm.h, 90, 0.02);

  assert.equal(inspT05.paginas[2].origemCaixas.trimBox, 'explicita');
  assert.equal(inspT05.paginas[2].origemCaixas.bleedBox, 'explicita');
  assert.equal(inspT05.paginas[2].caixas.bleedBox.origemDeslocada, true);
  aprox(inspT05.paginas[2].caixas.bleedBox.mm[0], 10, 0.02, 'T05 p3 bleed x0 = 10 mm');
  aprox(inspT05.paginas[2].caixas.bleedBox.mm[1], 15, 0.02, 'T05 p3 bleed y0 = 15 mm');
  aprox(inspT05.paginas[2].caixas.bleedBox.wMm, 96, 0.02);
  aprox(inspT05.paginas[2].caixas.bleedBox.hMm, 56, 0.02);

  // T04 assimétrico
  const inspT04 = await inspecionarPdf(gerarPdfT04Assimetrico());
  assert.equal(inspT04.totalPaginas, 2);
  aprox(inspT04.paginas[0].caixas.trimBox.wMm, 90, 0.02);
  aprox(inspT04.paginas[1].caixas.bleedBox.wMm, 96, 0.02);

  // T06 limpo (com guia oculta não imprimível permitida)
  const pdfT06Limpo = gerarPdfT06Producao({ incluirGuiaOcultaNaoImprimivel: true });
  const verT06 = await verificarPdfProducao(pdfT06Limpo, {
    paginasEsperadas: 1,
    dimensoesEsperadasMm: { w: 320, h: 450 },
    tintasEspeciaisEsperadas: ['IBD_Teste_Verde'],
    exigirRegistro: true,
    exigirSobreimpressao: true,
    esperarTransparenciaViva: true,
    perfilPdfX: 'PDF/X-4'
  });
  assert.equal(verT06.bloqueiaProducao, false);
  assert.equal(verT06.conformidadePdfX.status, 'nao_verificado');
  assert.equal(verT06.conformidadePdfX.declarado, 'PDF/X-4');
  assert.equal(verT06.inspecao.temRegistro, true);
  assert.deepEqual(verT06.inspecao.tintasEspeciais, ['IBD_Teste_Verde']);
  assert.equal(verT06.inspecao.sobreimpressao.ativa, true);
  assert.equal(verT06.inspecao.transparencia.presente, true);
  assert.ok(verT06.ocorrencias.some(o => o.codigo === 'CONFORMIDADE_PDFX_NAO_VERIFICADA' && o.gravidade === 'nao_verificado'));

  // T06 com validador externo plugável (aprovando e reprovando)
  const verPlugOk = await verificarPdfProducao(pdfT06Limpo, {
    perfilPdfX: 'PDF/X-4',
    validadorExterno: { nome: 'veraPDF-mock', validar: async () => ({ conforme: true }) }
  });
  assert.equal(verPlugOk.conformidadePdfX.status, 'aprovado');
  assert.equal(verPlugOk.bloqueiaProducao, false);

  const verPlugErr = await verificarPdfProducao(pdfT06Limpo, {
    perfilPdfX: 'PDF/X-4',
    validadorExterno: { nome: 'veraPDF-mock', validar: async () => ({ conforme: false, mensagem: 'Regra ISO falhou.' }) }
  });
  assert.equal(verPlugErr.conformidadePdfX.status, 'reprovado');
  assert.equal(verPlugErr.bloqueiaProducao, true);

  // Casos negativos: guia imprimível, PDF protegido, RGB, fonte não incorporada, dimensão divergente
  const verGuia = await verificarPdfProducao(gerarPdfT06Producao({ incluirGuiaImprimivel: true }));
  assert.equal(verGuia.bloqueiaProducao, true);
  assert.ok(verGuia.ocorrencias.some(o => o.codigo === 'GUIAS_NO_PDF_PRODUCAO'));

  const verProt = await verificarPdfProducao(gerarPdfT06Producao({ protegido: true }));
  assert.equal(verProt.bloqueiaProducao, true);
  assert.ok(verProt.ocorrencias.some(o => o.codigo === 'PDF_PROTEGIDO'));

  const verRgb = await verificarPdfProducao(gerarPdfT06Producao({ incluirRgb: true }));
  assert.equal(verRgb.bloqueiaProducao, true);
  assert.ok(verRgb.ocorrencias.some(o => o.codigo === 'RGB_ENCONTRADO'));

  const verFonte = await verificarPdfProducao(gerarPdfT06Producao({ fonteNaoIncorporada: true }));
  assert.equal(verFonte.bloqueiaProducao, true);
  assert.ok(verFonte.ocorrencias.some(o => o.codigo === 'FONTE_NAO_INCORPORADA'));

  const verDim = await verificarPdfProducao(pdfT06Limpo, { dimensoesEsperadasMm: { w: 321, h: 450 } });
  assert.equal(verDim.bloqueiaProducao, true);
  assert.ok(verDim.ocorrencias.some(o => o.codigo === 'DIMENSAO_PAGINA_DIVERGENTE'));

  // CLI tools/verificar-pdf.mjs ponta a ponta
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'ibd-f0-pdf-'));
  try {
    const cli = path.join(RAIZ, 'tools', 'verificar-pdf.mjs');
    const rGer = spawnSync(process.execPath, [cli, '--gerar-amostras', tmpDir], { encoding: 'utf8' });
    assert.equal(rGer.status, 0, rGer.stderr);
    const rInsp = spawnSync(process.execPath, [cli, '--inspecionar', path.join(tmpDir, 'T05-multipagina-caixas-deslocadas.pdf')], { encoding: 'utf8' });
    assert.equal(rInsp.status, 0, rInsp.stderr);
    assert.equal(JSON.parse(rInsp.stdout).totalPaginas, 3);
    const rVer = spawnSync(process.execPath, [
      cli, '--verificar', path.join(tmpDir, 'T06-producao-cmyk-spot-overprint.pdf'),
      '--spot', 'IBD_Teste_Verde', '--exigir-registro', '--exigir-sobreimpressao', '--perfil-pdfx', 'PDF/X-4'
    ], { encoding: 'utf8' });
    assert.equal(rVer.status, 0, rVer.stderr);
    assert.equal(JSON.parse(rVer.stdout).bloqueiaProducao, false);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
console.log('ok  Inspetor e verificador local PDF (zero dependências): T04, T05, T06, validador plugável e casos negativos.');

/* ---------------- 7. Ponte Illustrator ES3 v2 (runner.jsx) e f0-prova-illustrator.jsx ---------------- */

{
  const runnerSrc = readFileSync(path.join(RAIZ, 'plugins/adobe-cep/host/runner.jsx'), 'utf8');
  const provaSrc = readFileSync(path.join(RAIZ, 'tools/f0-prova-illustrator.jsx'), 'utf8');

  // Conferir compatibilidade ES3 em ambos os arquivos JSX
  for (const [nome, src] of [['runner.jsx', runnerSrc], ['f0-prova-illustrator.jsx', provaSrc]]) {
    const limpo = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\r\n]*/g, '');
    assert.ok(!/\b(const|let|class)\b/.test(limpo), `${nome} deve ser ES3`);
    assert.ok(!/=>/.test(limpo), `${nome} não pode usar arrow functions`);
    new vm.Script(src.replace(/^[ \t]*#target[^\r\n]*$/gm, ''));
  }

  // Testar ibdGerarFolhaV2 com frente e verso + página 3 BleedBox e página 2 TrimBox
  const planoFv = v2.planejar({
    versaoContrato: 2,
    os: '2026-000500',
    operacao: 'montar-pecas',
    parametros: { sw: 238, sh: 328, pw: 90, ph: 50, bleed: 3, left: 10, right: 10, tail: 10, grip: 12, style: 'sheetwise' },
    entradas: {
      fontes: [{ id: 'FNT-T05', uriRelativa: '/tmp/T05-multipagina.pdf', tipo: 'pdf', totalPaginas: 3 }],
      paginas: [
        { id: 'PG-F', indiceLeitura: 1, tipo: 'conteudo', fonteId: 'FNT-T05', paginaFonte: 3, caixaUtil: 'BleedBox' },
        { id: 'PG-V', indiceLeitura: 2, tipo: 'conteudo', fonteId: 'FNT-T05', paginaFonte: 2, caixaUtil: 'TrimBox' }
      ]
    }
  });
  const payloadV2 = v2.codificarParaIllustratorV2(planoFv);

  const host = vm.createContext({});
  vm.runInContext(runnerSrc, host);

  const lido = host.ibdLerPlanoFolhaV2(payloadV2);
  assert.equal(lido.faces.length, 2);
  assert.equal(lido.faces[0].posicoes[0].paginaFonte, 3);
  assert.equal(lido.faces[0].posicoes[0].caixaUtil, 'BleedBox');
  assert.equal(lido.faces[1].posicoes[0].paginaFonte, 2);
  assert.equal(lido.faces[1].posicoes[0].caixaUtil, 'TrimBox');

  const pt = 72 / 25.4;
  const pdfPrefs = { pDFCropToBox: 'ORIGINAL_BOX', pageToOpen: 9 };
  const chamadasPdf = [];
  const salvamentos = [];
  let docGerado = null;
  let falharColocacao = false;
  const spotReg = { colorType: 'REG' };

  function makePathList(dest) {
    return {
      add() { const p = { setEntirePath(pts) { this.pts = pts; }, zOrder() {} }; dest.paths.push(p); return p; },
      rectangle(...r) { const p = { ret: r, zOrder() {} }; dest.paths.push(p); return p; }
    };
  }
  function makeGroupContainer(dest) {
    return {
      add() {
        const g = { paths: [], grupos: [], placed: [] };
        g.pathItems = makePathList(g);
        g.groupItems = makeGroupContainer(g);
        dest.grupos.push(g);
        return g;
      }
    };
  }
  function makeLayer() {
    const l = { paths: [], grupos: [], textos: [], printable: true, locked: false };
    l.pathItems = makePathList(l);
    l.groupItems = makeGroupContainer(l);
    l.textFrames = { add() { const t = { textRange: { characterAttributes: {} } }; l.textos.push(t); return t; } };
    l.placedItems = {
      add() {
        return {
          set file(arq) {
            if (falharColocacao) throw Error('Falha simulada de PDF');
            chamadasPdf.push({
              arquivo: arq.fsName,
              pagina: pdfPrefs.pageToOpen,
              caixa: pdfPrefs.pDFCropToBox,
              interacao: host.app.userInteractionLevel
            });
            this.geometricBounds = [0, 0, 96 * pt, -56 * pt];
          },
          duplicate(grupo) {
            const c = {
              geometricBounds: this.geometricBounds.slice(),
              rotate(g) { this.rot = g; },
              translate(dx, dy) { this.tr = [dx, dy]; }
            };
            grupo.placed.push(c);
            return c;
          },
          remove() { this.removido = true; }
        };
      }
    };
    return l;
  }

  Object.assign(host, {
    app: {
      coordinateSystem: 'ORIG_COORD',
      userInteractionLevel: 'DISPLAY_ALERTS',
      preferences: { PDFFileOptions: pdfPrefs },
      documents: {
        add(_modo, w, h) {
          const layers = [makeLayer()];
          layers.add = () => { const l = makeLayer(); layers.unshift(l); return l; };
          const artboards = [{ artboardRect: [0, h, w, 0], name: '' }];
          artboards.add = (rect) => { const a = { artboardRect: rect, name: '' }; artboards.push(a); return a; };
          docGerado = {
            layers,
            artboards,
            spots: [spotReg],
            saveAs(arq, opts) { salvamentos.push({ arq: arq.fsName, tipo: opts.tipo, range: opts.artboardRange || null }); },
            close(opt) { this.fechado = opt; }
          };
          return docGerado;
        }
      }
    },
    File: function (p) { this.fsName = p; this.name = path.basename(p); this.exists = true; },
    CMYKColor: function () {},
    SpotColor: function () {},
    IllustratorSaveOptions: function () { this.tipo = 'AI'; },
    PDFSaveOptions: function () { this.tipo = 'PDF'; },
    ColorModel: { REGISTRATION: 'REG' },
    DocumentColorSpace: { CMYK: 'CMYK' },
    CoordinateSystem: { DOCUMENTCOORDINATESYSTEM: 'DOC_COORD' },
    UserInteractionLevel: { DONTDISPLAYALERTS: 'NO_ALERTS' },
    SaveOptions: { DONOTSAVECHANGES: 'DISCARD' },
    StrokeCap: { BUTTENDCAP: 'BUTT' },
    Transformation: { CENTER: 'CENTER' },
    ElementPlacement: { PLACEATEND: 'END' },
    ZOrderMethod: { BRINGTOFRONT: 'FRONT' },
    PDFBoxType: {
      PDFTRIMBOX: 'TRIM',
      PDFBLEEDBOX: 'BLEED',
      PDFCROPBOX: 'CROP',
      PDFMEDIABOX: 'MEDIA',
      PDFARTBOX: 'ART'
    }
  });

  const resp = host.ibdGerarFolhaV2(payloadV2, '/tmp/saida.ai', '/tmp/saida.pdf');
  assert.equal(resp, 'OK|2');
  assert.equal(docGerado.artboards.length, 2);
  assert.equal(docGerado.artboards[0].name, 'F01 · Frente');
  assert.equal(docGerado.artboards[1].name, 'F01 · Verso');
  // Colocou página 3 (BleedBox) e página 2 (TrimBox) sem diálogo e restaurou preferências
  assert.equal(chamadasPdf.length, 2);
  assert.deepEqual(chamadasPdf[0], { arquivo: '/tmp/T05-multipagina.pdf', pagina: 3, caixa: 'BLEED', interacao: 'NO_ALERTS' });
  assert.deepEqual(chamadasPdf[1], { arquivo: '/tmp/T05-multipagina.pdf', pagina: 2, caixa: 'TRIM', interacao: 'NO_ALERTS' });
  assert.deepEqual(pdfPrefs, { pDFCropToBox: 'ORIGINAL_BOX', pageToOpen: 9 });
  assert.equal(host.app.userInteractionLevel, 'DISPLAY_ALERTS');
  assert.equal(host.app.coordinateSystem, 'ORIG_COORD');
  // Camada de guias não imprimível e travada
  const camadaGuias = docGerado.layers.find(l => l.name === 'Imposição · Guias');
  assert.equal(camadaGuias.printable, false);
  assert.equal(camadaGuias.locked, true);
  // Salvamentos AI e PDF 1-2
  assert.deepEqual(salvamentos, [
    { arq: '/tmp/saida.ai', tipo: 'AI', range: null },
    { arq: '/tmp/saida.pdf', tipo: 'PDF', range: '1-2' }
  ]);

  // Falha parcial: fecha documento de trabalho e restaura todas as preferências
  falharColocacao = true;
  const respErro = host.ibdGerarFolhaV2(payloadV2, '', '');
  assert.match(respErro, /^ERRO: Falha simulada de PDF/);
  assert.equal(docGerado.fechado, 'DISCARD');
  assert.deepEqual(pdfPrefs, { pDFCropToBox: 'ORIGINAL_BOX', pageToOpen: 9 });
  assert.equal(host.app.userInteractionLevel, 'DISPLAY_ALERTS');
  assert.equal(host.app.coordinateSystem, 'ORIG_COORD');
}
console.log('ok  Ponte Illustrator ES3 v2 (multiface, página 3/caixa, restauração de preferências, rollback) e f0-prova-illustrator.jsx.');

/* ---------------- 8. PDF avançado (Form XObject + FlateDecode + DeviceN + UserUnit) e meta 1.000 posições ---------------- */

{
  const { deflateSync } = await import('node:zlib');
  const streamComprimido = deflateSync(Buffer.from('q /GS1 gs /CS_DN cs 1 1 scn 0 0 100 100 re f Q', 'latin1'));
  const objForm = Buffer.concat([
    Buffer.from(
      `5 0 obj\n<< /Type /XObject /Subtype /Form /BBox [0 0 100 100] /Filter /FlateDecode /Length ${streamComprimido.length}` +
      ` /Group << /S /Transparency >> /Resources << /ColorSpace << /CS_DN [/DeviceN [/Cyan /Verniz_UV] /DeviceCMYK 6 0 R] >>` +
      ` /ExtGState << /GS1 << /OP true /op true /OPM 1 /ca 0.5 >> >> >> >>\nstream\n`,
      'latin1'
    ),
    streamComprimido,
    Buffer.from('\nendstream\nendobj\n', 'latin1')
  ]);
  const pdfAvancado = Buffer.concat([
    Buffer.from('%PDF-1.6\n', 'latin1'),
    Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'),
    Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'latin1'),
    Buffer.from('3 0 obj\n<< /Type /Page /Parent 2 0 R /UserUnit 2 /MediaBox [0 0 141.7323 141.7323] /TrimBox [0 0 141.7323 141.7323] /Resources << /XObject << /Fm1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n', 'latin1'),
    Buffer.from('4 0 obj\n<< /Length 14 >>\nstream\nq /Fm1 Do Q\nendstream\nendobj\n', 'latin1'),
    objForm,
    Buffer.from('6 0 obj\n<< /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [1 0 0 0] /N 1 >>\nendobj\n', 'latin1'),
    Buffer.from('trailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1')
  ]);

  const insp = await inspecionarPdf(pdfAvancado);
  assert.equal(insp.totalPaginas, 1);
  assert.equal(insp.paginas[0].userUnit, 2);
  // 141.7323 pt * UserUnit 2 * (25.4/72) = 100 mm exatos
  aprox(insp.paginas[0].caixas.trimBox.wMm, 100, 0.02, 'UserUnit 2 -> 100 mm');
  assert.ok(insp.tintasEspeciais.includes('Verniz_UV'), 'DeviceN spot dentro de Form XObject');
  assert.equal(insp.sobreimpressao.ativa, true);
  assert.equal(insp.transparencia.presente, true);

  // Meta F0: 1.000 posições (25 × 40) em 20 execuções aquecidas com p95 < 3.000 ms
  for (let w = 0; w < 3; w++) {
    v2.planejar({
      versaoContrato: 2,
      os: '2026-001000',
      operacao: 'montar-grade-fracionaria',
      parametros: { sw: 1000, sh: 1000, colunas: 25, linhas: 40, perimetro: 3 }
    });
  }
  const tempos = [];
  for (let r = 0; r < 20; r++) {
    const t0 = performance.now();
    const p1000 = v2.planejar({
      versaoContrato: 2,
      os: '2026-001000',
      operacao: 'montar-grade-fracionaria',
      parametros: { sw: 1000, sh: 1000, colunas: 25, linhas: 40, perimetro: 3 }
    });
    assert.equal(p1000.formas[0].faces[0].posicoes.length, 1000);
    tempos.push(performance.now() - t0);
  }
  tempos.sort((a, b) => a - b);
  const p95 = tempos[Math.floor(tempos.length * 0.95) - 1];
  assert.ok(p95 < 3000, `p95 para 1.000 posições excedeu 3.000 ms: ${p95.toFixed(1)} ms`);
  console.log(`ok  PDF avançado (Form XObject + FlateDecode + DeviceN + UserUnit) e meta 1.000 posições (p95 = ${p95.toFixed(1)} ms).`);
}
console.log('\nTodos os testes da Fase F0 passaram.');
