import { initPreparation } from './studio.js';
export function formatNblNumber(n, digits = 4, prefix = '', suffix = '') {
  const padded = String(n).padStart(digits, '0');
  return `${prefix || ''}${padded}${suffix || ''}`;
}

export function calculateNbl(rawParams = {}) {
  const workType = ['blocos', 'folhas', 'chapas'].includes(rawParams.workType) ? rawParams.workType : 'blocos';
  const blockUnit = ['folhas', 'jogos'].includes(rawParams.blockUnit) ? rawParams.blockUnit : 'folhas';
  const viaLayout = ['separate', 'same_page'].includes(rawParams.viaLayout) ? rawParams.viaLayout : 'separate';
  const poseOrder = ['cut_stack', 'sheet_seq'].includes(rawParams.poseOrder) ? rawParams.poseOrder : 'cut_stack';
  const mode = ['repeated', 'sequential', 'interleaved'].includes(rawParams.mode) ? rawParams.mode : 'sequential';
  const direction = ['asc', 'desc'].includes(rawParams.direction) ? rawParams.direction : 'asc';

  const nb = Number(rawParams.nb);
  const nf = Number(rawParams.nf);
  const qv = rawParams.qv !== undefined && rawParams.qv !== '' ? Number(rawParams.qv) : 1;
  const poses = rawParams.poses !== undefined && rawParams.poses !== '' ? Number(rawParams.poses) : 1;
  const packSize = rawParams.packSize !== undefined && rawParams.packSize !== '' ? Number(rawParams.packSize) : 50;
  const rawNi = String(rawParams.ni ?? '1').trim();
  const ni = Number(rawNi);
  const digits = rawParams.digits !== undefined && rawParams.digits !== ''
    ? Number(rawParams.digits)
    : Math.max(4, rawNi.length);
  const step = rawParams.step !== undefined && rawParams.step !== '' ? Number(rawParams.step) : 1;
  const prefix = String(rawParams.prefix ?? '');
  const suffix = String(rawParams.suffix ?? '');

  const fmt = n => new Intl.NumberFormat('pt-BR').format(n);
  let err = '';

  if (rawParams.nb === '' || rawParams.nb === null || rawParams.nb === undefined || !Number.isSafeInteger(nb) || nb < 1 || nb > 100000) {
    err = 'Informe um número de blocos entre 1 e 100.000.';
  } else if (rawParams.nf === '' || rawParams.nf === null || rawParams.nf === undefined || !Number.isSafeInteger(nf) || nf < 1 || nf > 100000) {
    err = 'Informe de 1 a 100.000 folhas por bloco.';
  } else if (!Number.isSafeInteger(qv) || qv < 1 || qv > 10) {
    err = 'Escolha uma quantidade válida de vias (1 a 10).';
  } else if (!Number.isSafeInteger(poses) || poses < 1 || poses > 64) {
    err = 'Informe uma quantidade de poses entre 1 e 64.';
  } else if (!/^\d{1,12}$/.test(rawNi) || !Number.isSafeInteger(ni)) {
    err = 'A numeração inicial deve conter apenas algarismos (ex.: 1 ou 0001).';
  } else if (!Number.isSafeInteger(step) || step < 1 || step > 10000) {
    err = 'O passo da numeração deve ser um inteiro entre 1 e 10.000.';
  } else if (workType === 'chapas' && (!Number.isSafeInteger(packSize) || packSize < 1 || packSize > 100000)) {
    err = 'Informe de 1 a 100.000 jogos por bloco.';
  }

  const leavesPerSet = viaLayout === 'same_page' ? 1 : qv;

  let groupsCount = 1;
  let per = 1;
  let leavesPerGroup = 1;
  let all = 1;
  let tf = 1;
  let groupLabel = 'Bloco';
  let groupLabelPlural = 'blocos';

  if (!err) {
    if (workType === 'blocos') {
      groupLabel = 'Bloco';
      groupLabelPlural = 'blocos';
      groupsCount = nb;
      if (blockUnit === 'folhas') {
        if (viaLayout === 'separate' && nf % qv !== 0) {
          err = `As ${fmt(nf)} folhas por bloco não dividem igualmente entre ${qv} vias.`;
        } else {
          leavesPerGroup = nf;
          per = nf / leavesPerSet;
        }
      } else {
        per = nf;
        leavesPerGroup = per * leavesPerSet;
      }
      all = groupsCount * per;
      tf = groupsCount * leavesPerGroup;
    } else if (workType === 'folhas') {
      groupLabel = 'Pacote';
      groupLabelPlural = 'pacotes';
      if (blockUnit === 'jogos') {
        all = nb;
        tf = all * leavesPerSet;
        per = Math.min(nf, all);
        leavesPerGroup = per * leavesPerSet;
        groupsCount = Math.ceil(all / per);
      } else {
        if (viaLayout === 'separate' && nb % qv !== 0) {
          err = `As ${fmt(nb)} folhas não dividem igualmente entre ${qv} vias.`;
        } else if (viaLayout === 'separate' && nf % qv !== 0) {
          err = `O agrupamento de ${fmt(nf)} folhas não divide igualmente entre ${qv} vias.`;
        } else {
          tf = nb;
          all = tf / leavesPerSet;
          leavesPerGroup = Math.min(nf, tf);
          per = leavesPerGroup / leavesPerSet;
          groupsCount = Math.ceil(all / per);
        }
      }
    } else if (workType === 'chapas') {
      groupLabel = 'Bloco';
      groupLabelPlural = 'blocos';
      const totalCutLeaves = nb * nf * poses;
      if (viaLayout === 'separate' && totalCutLeaves % qv !== 0) {
        err = `O total de ${fmt(totalCutLeaves)} lâminas cortadas não divide igualmente entre ${qv} vias.`;
      } else {
        tf = totalCutLeaves;
        all = tf / leavesPerSet;
        per = Math.min(Math.max(1, packSize), all);
        leavesPerGroup = per * leavesPerSet;
        groupsCount = Math.ceil(all / per);
      }
    }
  }

  const tfpv = all;
  const unique = mode === 'repeated' ? all : all * qv;
  const totalImpressions = all * qv;
  const end = ni + (unique - 1) * step;

  if (!err && (!Number.isSafeInteger(end) || end > 999999999999)) {
    err = 'O número final ultrapassa o limite de 12 dígitos. Reduza a quantidade ou a numeração inicial.';
  }

  const machineSheetsPerVia = Math.ceil(all / poses);
  const machineSheets = viaLayout === 'same_page' ? machineSheetsPerVia : machineSheetsPerVia * qv;
  const headsPerSheet = viaLayout === 'same_page' ? poses * qv : poses;
  const sparePosesPerVia = machineSheetsPerVia * poses - all;

  const firstIssued = direction === 'asc' ? ni : end;
  const lastIssued = direction === 'asc' ? end : ni;

  return {
    workType,
    blockUnit,
    viaLayout,
    poseOrder,
    poses,
    packSize,
    nb: groupsCount,
    inputNb: nb,
    nf: leavesPerGroup,
    inputNf: nf,
    qv,
    ni,
    raw: rawNi,
    digits,
    mode,
    direction,
    step,
    prefix,
    suffix,
    tf,
    per,
    all,
    tfpv,
    unique,
    totalImpressions,
    end,
    firstIssued,
    lastIssued,
    machineSheets,
    machineSheetsPerVia,
    headsPerSheet,
    sparePosesPerVia,
    leavesPerSet,
    groupLabel,
    groupLabelPlural,
    error: err
  };
}

export function valueAtLogicalIndex(k, c) {
  if (c.direction === 'desc') {
    return c.end - k * c.step;
  }
  return c.ni + k * c.step;
}

export function viaInterval(via, c) {
  if (c.mode === 'repeated') {
    return [valueAtLogicalIndex(0, c), valueAtLogicalIndex(c.all - 1, c)];
  }
  if (c.mode === 'interleaved') {
    const firstBlockGames = Math.min(c.per, c.all);
    const firstIdx = via * firstBlockGames;
    const lastBlockIdx = c.nb - 1;
    const lastBlockStart = lastBlockIdx * c.per;
    const lastBlockGames = c.all - lastBlockStart;
    const lastIdx = lastBlockStart * c.qv + via * lastBlockGames + (lastBlockGames - 1);
    return [valueAtLogicalIndex(firstIdx, c), valueAtLogicalIndex(lastIdx, c)];
  }
  const startIdx = via * c.all;
  const endIdx = startIdx + c.all - 1;
  return [valueAtLogicalIndex(startIdx, c), valueAtLogicalIndex(endIdx, c)];
}

export function interval(row, via, c) {
  const rowStartGame = row * c.per;
  const rowEndGame = Math.min((row + 1) * c.per, c.all) - 1;
  const rowGames = Math.max(1, rowEndGame - rowStartGame + 1);

  let startIdx = 0;
  if (c.mode === 'repeated') {
    startIdx = rowStartGame;
  } else if (c.mode === 'interleaved') {
    startIdx = rowStartGame * c.qv + via * rowGames;
  } else {
    startIdx = via * c.all + rowStartGame;
  }
  const endIdx = startIdx + rowGames - 1;
  return [valueAtLogicalIndex(startIdx, c), valueAtLogicalIndex(endIdx, c)];
}

export function gameNumber(gameIdx, via, c) {
  if (gameIdx < 0 || gameIdx >= c.all) return null;
  let k = 0;
  if (c.mode === 'repeated') {
    k = gameIdx;
  } else if (c.mode === 'interleaved') {
    const b = Math.floor(gameIdx / c.per);
    const inBlock = gameIdx % c.per;
    const blockStart = b * c.per;
    const blockGames = Math.min(c.per, c.all - blockStart);
    k = blockStart * c.qv + via * blockGames + inBlock;
  } else {
    k = via * c.all + gameIdx;
  }
  return valueAtLogicalIndex(k, c);
}

export function sheetPoseGameIndex(sheetIdx, poseIdx, c) {
  if (c.poseOrder === 'sheet_seq') {
    const g = sheetIdx * c.poses + poseIdx;
    return g < c.all ? g : null;
  }
  const g = poseIdx * c.machineSheetsPerVia + sheetIdx;
  return g < c.all ? g : null;
}

export function poseSummary(poseIdx, c) {
  if (c.poseOrder === 'cut_stack') {
    const startGame = poseIdx * c.machineSheetsPerVia;
    const endGame = Math.min((poseIdx + 1) * c.machineSheetsPerVia, c.all) - 1;
    if (startGame >= c.all || endGame < startGame) {
      return {
        pose: poseIdx + 1,
        empty: true,
        gamesCount: 0,
        startGame: null,
        endGame: null,
        startGroup: null,
        endGroup: null,
        vias: []
      };
    }
    const startGroup = Math.floor(startGame / c.per) + 1;
    const endGroup = Math.floor(endGame / c.per) + 1;
    const vias = Array.from({ length: c.qv }, (_, v) => [
      gameNumber(startGame, v, c),
      gameNumber(endGame, v, c)
    ]);
    return {
      pose: poseIdx + 1,
      empty: false,
      gamesCount: endGame - startGame + 1,
      startGame,
      endGame,
      startGroup,
      endGroup,
      vias
    };
  }
  const firstGame = poseIdx;
  if (firstGame >= c.all) {
    return {
      pose: poseIdx + 1,
      empty: true,
      gamesCount: 0,
      startGame: null,
      endGame: null,
      startGroup: null,
      endGroup: null,
      vias: []
    };
  }
  const count = Math.floor((c.all - 1 - firstGame) / c.poses) + 1;
  const lastGame = firstGame + (count - 1) * c.poses;
  const vias = Array.from({ length: c.qv }, (_, v) => [
    gameNumber(firstGame, v, c),
    gameNumber(lastGame, v, c)
  ]);
  return {
    pose: poseIdx + 1,
    empty: false,
    gamesCount: count,
    startGame: firstGame,
    endGame: lastGame,
    startGroup: 1,
    endGroup: c.nb,
    vias
  };
}

// Preserved solely for backwards compatibility with existing unit test imports
export function calculatePositionGrid({
  sourceX = 197,
  sourceY = 71.7,
  offsetX = 216,
  offsetY = 0,
  cols = 2,
  rows = 1,
  subCount = 1,
  subOffsetX = 0,
  subOffsetY = 0
} = {}) {
  const safeCols = Math.max(1, Math.min(20, Math.round(Number(cols) || 1)));
  const safeRows = Math.max(1, Math.min(30, Math.round(Number(rows) || 1)));
  const safeSub = Math.max(1, Math.min(10, Math.round(Number(subCount) || 1)));
  const items = [];
  let index = 1;
  for (let r = 0; r < safeRows; r++) {
    for (let col = 0; col < safeCols; col++) {
      const baseX = sourceX + col * offsetX;
      const baseY = sourceY + r * offsetY;
      const subItems = [];
      for (let s = 0; s < safeSub; s++) {
        subItems.push({
          subIndex: s + 1,
          x: Number((baseX + s * subOffsetX).toFixed(6)),
          y: Number((baseY + s * subOffsetY).toFixed(6))
        });
      }
      items.push({
        index: index++,
        row: r + 1,
        col: col + 1,
        x: Number(baseX.toFixed(6)),
        y: Number(baseY.toFixed(6)),
        subItems
      });
    }
  }
  return {
    cols: safeCols,
    rows: safeRows,
    subCount: safeSub,
    totalPoses: safeCols * safeRows,
    totalHeads: safeCols * safeRows * safeSub,
    items
  };
}

export function initNblCalculator(options = {}) {
  return initPreparation(options.root || document.getElementById('nbl-app'));
}

export function initLegacyNblCalculator(options = {}) {
  const prefix = options.prefix || '';
  const $ = id => document.getElementById(prefix + id);
  if (!$('nb') || !$('nf') || !$('ni')) return null;

  let page = 0;
  let current = null;

  const fmt = n => new Intl.NumberFormat('pt-BR').format(n);
  const padded = (n, c) => formatNblNumber(n, c.digits, c.prefix, c.suffix);
  const pageSize = 25;

  function readParams() {
    return {
      nb: $('nb').value,
      nf: $('nf').value,
      ni: $('ni').value,
      qv: 1
    };
  }

  function paint() {
    const c = calculateNbl(readParams());
    current = c;

    if ($('error')) {
      $('error').style.display = c.error ? 'block' : 'none';
      $('error').textContent = c.error;
    }
    if ($('results')) $('results').classList.toggle('hidden', !!c.error);
    if ($('tableBox')) $('tableBox').classList.toggle('hidden', !!c.error);
    if ($('csv')) $('csv').disabled = !!c.error;
    if ($('copyReport')) $('copyReport').disabled = !!c.error;
    if (c.error) return;

    if ($('rTF')) $('rTF').textContent = fmt(c.tf);
    if ($('rNB')) $('rNB').textContent = fmt(c.nb);
    if ($('rNF')) $('rNF').textContent = fmt(c.nf);
    if ($('rRange')) $('rRange').textContent = `${padded(c.firstIssued, c)} → ${padded(c.lastIssued, c)}`;
    if ($('rRangeInfo')) {
      $('rRangeInfo').textContent = `${fmt(c.nb)} ${c.nb === 1 ? 'bloco' : 'blocos'} × ${fmt(c.per)} números/bloco = ${fmt(c.all)} números · ${fmt(c.tf)} folhas físicas (${c.qv} ${c.qv === 1 ? 'via' : 'vias'})`;
    }

    renderTable(c);
  }

  function renderTable(c) {
    if (!$('thead') || !$('tbody')) return;
    const maxPage = Math.max(0, Math.ceil(c.nb / pageSize) - 1);
    page = Math.min(page, maxPage);

    $('thead').innerHTML = '<tr><th>Bloco</th><th>Número inicial</th><th>Número final</th><th>Intervalo</th><th>Números/bloco</th><th>Folhas c/ vias</th></tr>';

    let rows = '';
    const start = page * pageSize;
    const stop = Math.min(start + pageSize, c.nb);
    for (let i = start; i < stop; i++) {
      const [ini, fim] = interval(i, 0, c);
      rows += `<tr>` +
        `<td class="row-label">Bloco ${String(i + 1).padStart(2, '0')}</td>` +
        `<td>${padded(ini, c)}</td>` +
        `<td>${padded(fim, c)}</td>` +
        `<td>${padded(ini, c)} – ${padded(fim, c)}</td>` +
        `<td>${fmt(c.per)}</td>` +
        `<td>${fmt(c.nf)}</td>` +
        `</tr>`;
    }
    $('tbody').innerHTML = rows;
    if ($('pagingText')) {
      $('pagingText').textContent = `Mostrando ${fmt(start + 1)}–${fmt(stop)} de ${fmt(c.nb)} ${c.nb === 1 ? 'bloco' : 'blocos'}`;
    }
    if ($('prev')) $('prev').disabled = page === 0;
    if ($('next')) $('next').disabled = page === maxPage;
  }

  function report(c) {
    const lines = [
      'NBL | RESUMO DE NUMERAÇÃO DE BLOCOS',
      `Quantidade de números por bloco: ${fmt(c.per)}`,
      `Quantidade de vias: ${fmt(c.qv)}`,
      `Folhas por bloco (com vias): ${fmt(c.nf)}`,
      `Número de blocos: ${fmt(c.nb)}`,
      `Numeração inicial: ${padded(c.ni, c)}`,
      `Numeração final: ${padded(c.end, c)}`,
      `Total de números: ${fmt(c.all)}`,
      `Total de folhas (com vias): ${fmt(c.tf)}`,
      '',
      'MAPA POR BLOCO'
    ];
    for (let i = 0; i < c.nb; i++) {
      const [ini, fim] = interval(i, 0, c);
      lines.push(`Bloco ${String(i + 1).padStart(2, '0')}: ${padded(ini, c)} a ${padded(fim, c)} (${fmt(c.per)} números · ${fmt(c.nf)} folhas c/ vias)`);
    }
    return lines.join('\n');
  }

  function csv(c) {
    const quote = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [
      ['Bloco', 'Numero Inicial', 'Numero Final', 'Numeros por Bloco', 'Folhas com Vias']
    ];
    for (let i = 0; i < c.nb; i++) {
      const [ini, fim] = interval(i, 0, c);
      rows.push([`Bloco ${String(i + 1).padStart(2, '0')}`, padded(ini, c), padded(fim, c), c.per, c.nf]);
    }
    const data = '\ufeff' + rows.map(row => row.map(quote).join(';')).join('\r\n');
    const blob = new Blob([data], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'numeracao_blocos.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function toast(text) {
    const el = $('toast');
    if (!el) return;
    el.textContent = text;
    el.style.display = 'block';
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (el.style.display = 'none'), 2400);
  }

  for (const id of ['nf', 'nb', 'ni']) {
    const el = $(id);
    if (!el) continue;
    el.addEventListener('input', () => {
      page = 0;
      paint();
    });
    el.addEventListener('change', () => {
      page = 0;
      paint();
    });
  }

  if ($('prev')) {
    $('prev').addEventListener('click', () => {
      page--;
      paint();
    });
  }
  if ($('next')) {
    $('next').addEventListener('click', () => {
      page++;
      paint();
    });
  }
  if ($('csv')) {
    $('csv').addEventListener('click', () => {
      if (current && !current.error) {
        csv(current);
        toast('Planilha CSV gerada.');
      }
    });
  }
  if ($('copyReport')) {
    $('copyReport').addEventListener('click', async () => {
      if (!current || current.error) return;
      const content = report(current);
      try {
        await navigator.clipboard.writeText(content);
        toast('Resumo copiado!');
      } catch {
        toast('Não foi possível copiar automaticamente.');
      }
    });
  }
  if ($('reset')) {
    $('reset').addEventListener('click', () => {
      $('nf').value = '50';
      $('nb').value = '100';
      $('ni').value = '1001';
      page = 0;
      paint();
      toast('Valores padrão restaurados.');
    });
  }

  paint();

  return {
    paint,
    setOs: () => {},
    applyImposition: () => {}
  };
}


if (typeof document !== 'undefined' && document.getElementById('nbl-app')) {
  initNblCalculator();
}
