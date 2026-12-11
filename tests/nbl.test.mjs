import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNbl,
  viaInterval,
  interval,
  gameNumber,
  sheetPoseGameIndex,
  poseSummary,
  calculatePositionGrid,
  formatNblNumber
} from '../nbl.js';

test('Modo clássico de Blocos: 100 blocos, 50 folhas físicas, 2 vias separadas', () => {
  const c = calculateNbl({
    workType: 'blocos',
    blockUnit: 'folhas',
    nb: 100,
    nf: 50,
    qv: 2,
    viaLayout: 'separate',
    poses: 1,
    ni: '1001',
    digits: 4,
    mode: 'sequential'
  });

  assert.equal(c.error, '');
  assert.equal(c.tf, 5000);
  assert.equal(c.per, 25);
  assert.equal(c.all, 2500);
  assert.equal(c.unique, 5000);
  assert.equal(c.end, 6000);
  assert.equal(c.machineSheets, 5000);
  assert.deepEqual(viaInterval(0, c), [1001, 3500]);
  assert.deepEqual(viaInterval(1, c), [3501, 6000]);
  assert.deepEqual(interval(0, 0, c), [1001, 1025]);
  assert.deepEqual(interval(0, 1, c), [3501, 3525]);
  assert.deepEqual(interval(99, 0, c), [3476, 3500]);
  assert.deepEqual(interval(99, 1, c), [5976, 6000]);
});

test('Blocos por JOGOS: 100 blocos de 50 jogos em 2 vias separadas = 10.000 folhas', () => {
  const c = calculateNbl({
    workType: 'blocos',
    blockUnit: 'jogos',
    nb: 100,
    nf: 50,
    qv: 2,
    viaLayout: 'separate',
    poses: 1,
    ni: '0001',
    digits: 4,
    mode: 'repeated'
  });

  assert.equal(c.error, '');
  assert.equal(c.per, 50);
  assert.equal(c.nf, 100); // 100 folhas físicas por bloco
  assert.equal(c.all, 5000);
  assert.equal(c.tf, 10000);
  assert.equal(c.unique, 5000);
  assert.equal(c.end, 5000);
  assert.deepEqual(viaInterval(0, c), [1, 5000]);
  assert.deepEqual(viaInterval(1, c), [1, 5000]);
});

test('Várias vias na mesma página (same_page): 50 blocos de 50 lâminas, 2 vias na mesma página, 2 poses por folha', () => {
  const c = calculateNbl({
    workType: 'blocos',
    blockUnit: 'folhas',
    nb: 50,
    nf: 50,
    qv: 2,
    viaLayout: 'same_page',
    poses: 2,
    poseOrder: 'cut_stack',
    ni: '0001',
    digits: 4,
    mode: 'repeated'
  });

  assert.equal(c.error, '');
  assert.equal(c.per, 50); // 1 lâmina já contém as 2 vias do jogo
  assert.equal(c.all, 2500);
  assert.equal(c.tf, 2500);
  assert.equal(c.totalImpressions, 5000);
  assert.equal(c.machineSheetsPerVia, 1250);
  assert.equal(c.machineSheets, 1250);
  assert.equal(c.headsPerSheet, 4); // 2 poses × 2 vias na mesma página

  const p1 = poseSummary(0, c);
  const p2 = poseSummary(1, c);
  assert.equal(p1.startGroup, 1);
  assert.equal(p1.endGroup, 25);
  assert.deepEqual(p1.vias[0], [1, 1250]);
  assert.equal(p2.startGroup, 26);
  assert.equal(p2.endGroup, 50);
  assert.deepEqual(p2.vias[0], [1251, 2500]);
});

test('Modo Chapas / Folhas de Máquina: 2 chapas, 500 folhas por chapa, 4 poses, pacotes de 50 jogos', () => {
  const c = calculateNbl({
    workType: 'chapas',
    nb: 2,
    nf: 500,
    packSize: 50,
    qv: 2,
    viaLayout: 'separate',
    poses: 4,
    poseOrder: 'cut_stack',
    ni: '0001',
    digits: 4,
    mode: 'repeated'
  });

  assert.equal(c.error, '');
  // 2 chapas * 500 folhas * 4 poses = 4000 lâminas cortadas
  // Com 2 vias separadas: 4000 / 2 = 2000 jogos completos = 40 blocos de 50 jogos
  assert.equal(c.tf, 4000);
  assert.equal(c.all, 2000);
  assert.equal(c.nb, 40);
  assert.equal(c.per, 50);
  assert.equal(c.machineSheetsPerVia, 500);
  assert.equal(c.machineSheets, 1000);

  // Na folha #1 (idx 0), Cut & Stack com 4 poses: Pose 1=1, Pose 2=501, Pose 3=1001, Pose 4=1501
  assert.equal(gameNumber(sheetPoseGameIndex(0, 0, c), 0, c), 1);
  assert.equal(gameNumber(sheetPoseGameIndex(0, 1, c), 0, c), 501);
  assert.equal(gameNumber(sheetPoseGameIndex(0, 2, c), 0, c), 1001);
  assert.equal(gameNumber(sheetPoseGameIndex(0, 3, c), 0, c), 1501);
});

test('Modo Folhas Soltas / Jogos Avulsos com ordem decrescente, passo e prefixo/sufixo', () => {
  const c = calculateNbl({
    workType: 'folhas',
    blockUnit: 'jogos',
    nb: 1000,
    nf: 100,
    qv: 1,
    viaLayout: 'same_page',
    poses: 4,
    poseOrder: 'sheet_seq',
    ni: '1',
    digits: 4,
    direction: 'desc',
    step: 2,
    prefix: 'Nº ',
    suffix: '/26',
    mode: 'repeated'
  });

  assert.equal(c.error, '');
  assert.equal(c.all, 1000);
  assert.equal(c.nb, 10); // 10 pacotes de 100
  assert.equal(c.end, 1999);
  assert.equal(c.firstIssued, 1999);
  assert.equal(c.lastIssued, 1);
  assert.equal(formatNblNumber(c.firstIssued, c.digits, c.prefix, c.suffix), 'Nº 1999/26');

  // Sequencial na folha (sheet_seq): folha 0 tem jogos 0, 1, 2, 3
  assert.equal(sheetPoseGameIndex(0, 0, c), 0);
  assert.equal(sheetPoseGameIndex(0, 3, c), 3);
  assert.equal(gameNumber(0, 0, c), 1999);
  assert.equal(gameNumber(1, 0, c), 1997);
});

test('Grade de Posição X/Y calcula múltiplas colunas, linhas e sub-caixas', () => {
  const g = calculatePositionGrid({
    sourceX: 10,
    sourceY: 20,
    offsetX: 100,
    offsetY: 50,
    cols: 3,
    rows: 2,
    subCount: 2,
    subOffsetX: 40,
    subOffsetY: 0
  });

  assert.equal(g.totalPoses, 6);
  assert.equal(g.totalHeads, 12);
  assert.equal(g.items[0].x, 10);
  assert.equal(g.items[0].y, 20);
  assert.equal(g.items[0].subItems[1].x, 50);
  assert.equal(g.items[5].col, 3);
  assert.equal(g.items[5].row, 2);
  assert.equal(g.items[5].x, 210);
  assert.equal(g.items[5].y, 70);
});
