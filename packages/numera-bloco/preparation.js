// All geometry is in millimetres, clockwise rotations, top-left bounding boxes.
export function numbering({blocks, leaves, numbersPerBlock, vias = 1, start, split = false, columns = 1, digits = 1, zeros = true}) {
  const perBlock = numbersPerBlock ?? leaves;
  for (const [name, value, min] of [
    ['Blocos', blocks, 1],
    ['Quantidade de números por bloco', perBlock, 1],
    ['Quantidade de vias', vias, 1],
    ['Início', start, 0],
    ['Dígitos', digits, 1]
  ]) {
    if (!Number.isSafeInteger(value) || value < min) throw Error(`${name}: informe um inteiro válido.`);
  }
  if (vias > 10) throw Error('Quantidade de vias: informe um inteiro entre 1 e 10.');
  if (digits > 16) throw Error('Use até 16 dígitos.');
  const count = split ? columns : 1;
  if (blocks > 100000) throw Error('Use até 100.000 blocos por lote.');
  const total = blocks * perBlock, end = start + total - 1;
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(end + 1)) throw Error('A sequência ultrapassa a precisão inteira suportada.');
  if (!Number.isSafeInteger(count) || count < 1 || count > Math.min(total,100000)) throw Error('Informe uma quantidade inteira de colunas entre 1 e o total de números (até 100.000 colunas).');
  if (total % count !== 0) throw Error(`Os ${total} números não podem ser divididos igualmente em ${count} colunas. Ajuste o total ou a quantidade de colunas; nenhuma coluna pode ter números a mais ou a menos.`);
  const perColumn = total / count;
  const sheetsPerBlock = perBlock * vias;
  const totalSheetsWithVias = total * vias;
  const sheetsPerColumnWithVias = perColumn * vias;
  const format = n => zeros ? String(n).padStart(digits, '0') : String(n);
  const ranges = Array.from({length: count}, (_, i) => ({
    column: i + 1, start: start + i * perColumn,
    end: start + (i + 1) * perColumn - 1, count: perColumn
  }));
  return {
    total,
    numbersPerBlock: perBlock,
    vias,
    sheetsPerBlock,
    totalSheetsWithVias,
    sheetsPerColumnWithVias,
    end,
    next: end + 1,
    ranges,
    format,
    block: i => ({start: start + i * perBlock, end: start + (i + 1) * perBlock - 1})
  };
}
const finite = (n, label, min = 0) => {
  if (!Number.isFinite(n) || n < min) throw Error(`${label}: valor inválido.`);
};
const overlap = (a, b) => a.x < b.x + b.w - 1e-7 && b.x < a.x + a.w - 1e-7 && a.y < b.y + b.h - 1e-7 && b.y < a.y + a.h - 1e-7;
const inside = (a, b, inset = 0) => a.x >= b.x + inset - 1e-7 && a.y >= b.y + inset - 1e-7 && a.x + a.w <= b.x + b.w - inset + 1e-7 && a.y + a.h <= b.y + b.h - inset + 1e-7;
export function rotateBox(box, width, height, angle) {
  const {x, y, w, h} = box;
  if (angle === 0) return {...box};
  if (angle === 90) return {x: height - y - h, y: x, w: h, h: w};
  if (angle === 180) return {x: width - x - w, y: height - y - h, w, h};
  if (angle === 270) return {x: y, y: width - x - w, w: h, h: w};
  throw Error('Rotação deve ser 0°, 90°, 180° ou 270°.');
}
export function suggestGrid(c) {
  const pw = c.rotation % 180 ? c.pageH : c.pageW, ph = c.rotation % 180 ? c.pageW : c.pageH;
  const maxCols = Math.floor((c.sheetW - c.left - c.right + c.gapX) / (pw + c.gapX));
  const maxRows = Math.floor((c.sheetH - c.top - c.bottom + c.gapY) / (ph + c.gapY));
  if (maxCols < 1 || maxRows < 1 || maxCols * maxRows < c.pages) throw Error('As páginas não cabem nesta folha com as margens e orientação escolhidas.');
  const cols = Math.min(c.pages, maxCols);
  return {cols, rows: Math.ceil(c.pages / cols)};
}
export function geometry(c) {
  for (const key of ['sheetW','sheetH','pageW','pageH']) finite(c[key], key, 0.001);
  for (const key of ['left','right','top','bottom','gapX','gapY','safety']) finite(c[key], key);
  for (const key of ['globalX','globalY']) finite(c[key], key, -Infinity);
  for (const key of ['cols','rows','pages']) if (!Number.isInteger(c[key]) || c[key] < 1 || c[key] > 1000) throw Error('Grade e páginas: use inteiros entre 1 e 1.000.');
  if (!Array.isArray(c.points) || !c.points.length || c.points.length > 50) throw Error('Use de 1 a 50 pontos de numeração.');
  if (c.pages * c.points.length > 2000) throw Error('Use até 2.000 numeradores por montagem.');
  if (c.left + c.right >= c.sheetW || c.top + c.bottom >= c.sheetH) throw Error('As margens consomem toda a folha.');
  const warnings = [], errors = [];
  if (c.pages > c.cols * c.rows) errors.push('Quantidade de páginas excede a capacidade da grade.');
  else if (c.pages < c.cols * c.rows) warnings.push('A última linha da grade possui posições vazias.');
  const rotations = Array.from({length: c.pages}, (_, i) => c.placements?.[i]?.rotation ?? c.rotation);
  rotations.forEach(r => { if (![0,90,180,270].includes(r)) throw Error('Rotação inválida.'); });
  const colWidths = Array(c.cols).fill(0), rowHeights = Array(Math.max(c.rows, Math.ceil(c.pages / c.cols))).fill(0);
  rotations.forEach((r,i) => { colWidths[i % c.cols] = Math.max(colWidths[i % c.cols], r % 180 ? c.pageH : c.pageW); rowHeights[Math.floor(i/c.cols)] = Math.max(rowHeights[Math.floor(i/c.cols)], r % 180 ? c.pageW : c.pageH); });
  const pages = rotations.map((rotation, i) => {
    const col = i % c.cols, row = Math.floor(i / c.cols), edit = c.placements?.[i] || {};
    const x = edit.x ?? c.left + colWidths.slice(0,col).reduce((a,b)=>a+b,0) + col*c.gapX;
    const y = edit.y ?? c.top + rowHeights.slice(0,row).reduce((a,b)=>a+b,0) + row*c.gapY;
    finite(x, 'X da página', -Infinity); finite(y, 'Y da página', -Infinity);
    return {index:i, x,y,w:rotation%180?c.pageH:c.pageW,h:rotation%180?c.pageW:c.pageH,rotation};
  });
  const usable = {x:c.left,y:c.top,w:c.sheetW-c.left-c.right,h:c.sheetH-c.top-c.bottom};
  pages.forEach((p,i) => {
    if (!inside(p, usable)) errors.push(`Página ${i+1}: fora da folha ou das margens.`);
    pages.slice(0,i).forEach(q => {
      if (overlap(p,q)) errors.push(`Páginas ${q.index+1} e ${i+1}: sobreposição.`);
      else if (overlap({...p,x:p.x-c.gapX/2,y:p.y-c.gapY/2,w:p.w+c.gapX,h:p.h+c.gapY}, {...q,x:q.x-c.gapX/2,y:q.y-c.gapY/2,w:q.w+c.gapX,h:q.h+c.gapY})) warnings.push(`Páginas ${q.index+1} e ${i+1}: espaçamento menor que o configurado.`);
    });
  });
  const items = pages.flatMap(p => c.points.map((point,j) => {
    for (const k of ['x','y']) finite(point[k], 'Deslocamento do ponto', -Infinity);
    for (const k of ['w','h']) finite(point[k], 'Dimensão do numerador', .001);
    const local = rotateBox(point,c.pageW,c.pageH,p.rotation), edit = c.overrides?.[`${p.index}:${j}`] || {};
    const item = {...local,x:(edit.x ?? p.x+local.x)+c.globalX,y:(edit.y ?? p.y+local.y)+c.globalY,page:p.index,point:j,rotation:p.rotation,sequence: point.sequence === null ? (c.mapping?.[p.index] ?? p.index+1) : point.sequence};
    finite(item.x,'X do numerador',-Infinity); finite(item.y,'Y do numerador',-Infinity);
    item.invalid = !inside(item,p);
    if (item.invalid) errors.push(`Página ${p.index+1}, ponto ${j+1}: numerador fora da página.`);
    else if (!inside(item,p,c.safety)) warnings.push(`Página ${p.index+1}, ponto ${j+1}: numerador na margem de segurança.`);
    return item;
  }));
  items.forEach((p,i)=>items.slice(0,i).forEach(q=>{if(overlap(p,q)) errors.push(`Numeradores ${q.page+1}.${q.point+1} e ${p.page+1}.${p.point+1}: sobreposição.`);}));
  return {pages,items,errors:[...new Set(errors)],warnings:[...new Set(warnings)]};
}
export function convertCoordinates(box, c) {
  for (const k of ['anchorX','anchorY']) { finite(c[k], 'Referência do objeto'); if(c[k]>1) throw Error('Referência do objeto deve estar entre 0 e 1.'); }
  if(c.origin==='custom')for(const k of ['originX','originY'])finite(c[k],'Origem personalizada',-Infinity);
  const x = box.x + box.w*c.anchorX, y = box.y + box.h*c.anchorY;
  const ox = c.origin === 'bottom' ? 0 : c.origin === 'center' ? c.sheetW/2 : c.origin === 'custom' ? c.originX : 0;
  const oy = c.origin === 'bottom' ? c.sheetH : c.origin === 'center' ? c.sheetH/2 : c.origin === 'custom' ? c.originY : 0;
  return {x:x-ox,y:(y-oy)*(c.yUp?-1:1)};
}
export function delimited(rows, separator=';') {
  return rows.map(row => row.map(v => `"${String(v ?? '').replaceAll('"','""')}"`).join(separator)).join('\r\n');
}
