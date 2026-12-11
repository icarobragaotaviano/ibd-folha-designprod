import {numbering, geometry, suggestGrid, convertCoordinates, delimited} from './preparation.js';
const defaults = () => ({version:1, blocks:50, leaves:50, vias:1, start:15001, digits:5, zeros:true, split:true, columns:4,
  sheetW:320,sheetH:440,pageW:150,pageH:210,pages:4,cols:2,rows:2,rotation:0,
  left:10,right:10,top:10,bottom:10,gapX:0,gapY:0,safety:3,globalX:0,globalY:0,
  points:[{x:12,y:15,w:25,h:5,sequence:null}],placements:{},overrides:{},mapping:{},
  origin:'top',originX:0,originY:0,yUp:false,anchorX:0,anchorY:0,os:''});
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mm = v => Number(v.toFixed(4));
export function initPreparation(root) {
  if (!root) return null;
  if (root.preparation) return root.preparation;
  let state=defaults(), selectedPage=0, selectedPoint=0, offset=0, blockOffset=0, rangeOffset=0, result=null, drag=null, zoom=100;
  let savedProjects=[], applyingRemoteState=false, cloudSyncTimer=null;
  const cloudHooks={onSaveWorkspace:null,onSaveProjects:null};
  const key='nbl-preparation-v1';
  const projectsKey='nbl-projects-v1';
  function validateState(s) {
    if (!s || s.version!==1) throw Error('Formato de projeto não reconhecido.');
    const candidate={...defaults(),...s};
    if (!Number.isSafeInteger(candidate.vias)) candidate.vias=1;
    numbering(candidate); geometry(candidate);
    for (const k of ['anchorX','anchorY','originX','originY']) if (!Number.isFinite(candidate[k])) throw Error('Conversão de coordenadas inválida.');
    if (!['top','bottom','center','custom'].includes(candidate.origin)) throw Error('Origem inválida.');
    if (candidate.anchorX<0 || candidate.anchorX>1 || candidate.anchorY<0 || candidate.anchorY>1) throw Error('Referência do objeto inválida.');
    for (const seq of [...Object.values(candidate.mapping),...candidate.points.map(p=>p.sequence).filter(v=>v!==null)]) if (!Number.isInteger(seq)||seq<1) throw Error('Associação de sequência inválida.');
    candidate.os=String(candidate.os||'').slice(0,300);
    return candidate;
  }
  function sanitizeProjects(list) {
    if (!Array.isArray(list)) return [];
    const seen=new Set();
    const out=[];
    for (const item of list) {
      if (!item || typeof item!=='object') continue;
      const name=String(item.name||'').trim().slice(0,120);
      if (!name || !item.state || typeof item.state!=='object') continue;
      try {
        const cleanState=validateState(item.state);
        const id=String(item.id||`nbl_${name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}`).slice(0,80);
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({id,name,state:cleanState,updated:String(item.updated||new Date().toISOString())});
        if (out.length>=60) break;
      } catch {}
    }
    return out;
  }
  try { const saved=localStorage.getItem(key); if(saved) state=validateState(JSON.parse(saved)); } catch { /* A damaged draft must not prevent opening the calculator. */ }
  try { const savedList=localStorage.getItem(projectsKey); if(savedList) savedProjects=sanitizeProjects(JSON.parse(savedList)); } catch {}
  if (!document.querySelector('link[data-nbl-studio]')) {
    const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./studio.css',import.meta.url);link.dataset.nblStudio='';document.head.append(link);
  }
  root.innerHTML='<div class="np"><header class="np-heading"><div><p class="np-kicker">NUMERA BLOCO · PREPARAÇÃO DE PRODUÇÃO</p><h1>Da sequência à folha<span>.</span></h1><p>Colunas com quantidades iguais, contagem de números por bloco e folhas físicas com vias.</p><p data-os></p></div><div class="np-actions"><div class="np-cloud-presets"><select data-cloud-projects aria-label="Projetos salvos do Numera Bloco"><option value="">Presets salvos…</option></select><button data-action="save-preset" title="Salvar configuração atual na nuvem/navegador">Salvar preset</button><button data-action="del-preset" title="Remover preset selecionado" disabled>Excluir</button></div><button data-action="save">Exportar JSON</button><button data-action="load">Abrir JSON</button><button data-action="reset">Restaurar exemplo</button><input data-file type="file" accept=".json,application/json" hidden></div></header><div class="np-work"><div class="np-controls" data-controls></div><main class="np-results"><section class="np-card"><h2>05 · Visualizar resultados</h2><div data-summary class="np-summary"></div><div data-notices aria-live="polite"></div><div class="np-zoom" role="group" aria-label="Controles da visualização"><button data-action="zoom-out" aria-label="Diminuir zoom">−</button><input data-zoom type="range" min="50" max="400" step="25" value="100" aria-label="Zoom das folhas"><output data-zoom-value>100%</output><button data-action="zoom-in" aria-label="Aumentar zoom">+</button><button data-action="zoom-fit">Ajustar à janela</button><button data-action="focus" aria-pressed="false">Ampliar área de visualização</button></div><div class="np-preview-pair"><section class="np-preview"><h3>Primeira folha</h3><p class="np-note" data-first-caption></p><div class="np-viewport" tabindex="0" aria-label="Primeira folha, área com rolagem"><svg data-preview role="img" aria-label="Primeira folha: números iniciais de cada posição" preserveAspectRatio="xMidYMid meet"></svg></div></section><section class="np-preview"><h3>Última folha</h3><p class="np-note" data-last-caption></p><div class="np-viewport" tabindex="0" aria-label="Última folha, área com rolagem"><svg data-preview-last role="img" aria-label="Última folha: números finais de cada posição" preserveAspectRatio="xMidYMid meet"></svg></div></section></div><div class="np-scroll" data-preview-check></div><p class="np-note">Arraste uma caixa amarela na primeira folha para ajustar esse numerador nas duas prévias. Os rótulos destacados facilitam a leitura e não representam o tamanho de impressão. O contorno tracejado indica a caixa técnica; o ponto marca o X/Y exato. Use as barras de rolagem no zoom ou Ctrl + roda do mouse.</p><div class="np-actions"><button data-action="copy">Copiar tabela</button><button data-action="csv">CSV de posições</button><button data-action="ranges">CSV de colunas</button><button data-action="blocks">CSV de blocos</button></div><p data-status role="status"></p></section><section class="np-card"><h2>Posições e sequências</h2><div class="np-scroll" data-table></div><div class="np-actions"><button data-action="prev">←</button><span data-paging></span><button data-action="next">→</button></div></section><section class="np-card"><h2>Início de cada coluna de numeração</h2><div class="np-scroll" data-ranges></div><div class="np-actions"><button data-action="range-prev">←</button><span data-range-paging></span><button data-action="range-next">→</button></div></section><section class="np-card"><h2>Conferência por bloco</h2><div class="np-scroll" data-blocks></div><div class="np-actions"><button data-action="block-prev">←</button><span data-block-paging></span><button data-action="block-next">→</button></div></section></main></div></div>';
  const $=s=>root.querySelector(s);
  function renderProjectPicker() {
    const sel=$('[data-cloud-projects]');
    if (!sel) return;
    const prev=sel.value;
    sel.innerHTML='<option value="">Presets salvos ('+savedProjects.length+')…</option>'+savedProjects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    if (savedProjects.some(p=>p.id===prev)) sel.value=prev;
    const delBtn=$('[data-action="del-preset"]');
    if (delBtn) delBtn.disabled=!sel.value;
  }
  function saveProjectsLocal(syncCloud=true) {
    try {localStorage.setItem(projectsKey,JSON.stringify(savedProjects));} catch {}
    renderProjectPicker();
    if (syncCloud && !applyingRemoteState && typeof cloudHooks.onSaveProjects==='function') {
      Promise.resolve(cloudHooks.onSaveProjects(savedProjects)).catch(()=>{});
    }
  }
  function field(label,name,value,step='any',scope='field') {
    return `<label>${label}<input type="number" step="${step}" data-${scope}="${name}" value="${esc(value)}"></label>`;
  }
  const select=(label,name,value,choices,scope='field')=>`<label>${label}<select data-${scope}="${name}">${choices.map(([v,t])=>`<option value="${v}" ${String(v)===String(value)?'selected':''}>${t}</option>`).join('')}</select></label>`;
  const check=(label,name)=>`<label class="np-check"><input type="checkbox" data-field="${name}" ${state[name]?'checked':''}>${label}</label>`;
  const help=(text)=>`<details class="np-help"><summary>ⓘ Como funciona</summary><p>${text}</p></details>`;
  function controls() {
    const s=state;
    $('[data-controls]').innerHTML=`
    <section class="np-card"><h2>01 · Configurar numeração</h2><div class="np-fields">${field('Quantidade de blocos','blocks',s.blocks,1)}${field('Quantidade de números por bloco','leaves',s.leaves,1)}${field('Quantidade de vias','vias',s.vias,1)}${field('Numeração inicial','start',s.start,1)}${field('Quantidade de dígitos','digits',s.digits,1)}</div>${check('Preencher com zeros à esquerda','zeros')}${help('As vias apenas repetem a mesma numeração em cada jogo e não alteram o cálculo da sequência. O final é início + blocos × números por bloco − 1. A contagem física de folhas multiplica os números pela quantidade de vias.')}</section>
    <section class="np-card"><h2>02 · Definir divisão</h2>${check('Dividir numeração em colunas','split')}${field('Colunas de numeração','columns',s.columns,1)}${help('Cada coluna recebe total de números ÷ quantidade de colunas, mesmo que divida um bloco. A divisão precisa ser exata. Exemplo: 500 números em 4 colunas = 125 por coluna; iniciando em 00001, os inícios são 00001, 00126, 00251 e 00376. Colunas numéricas são independentes da grade física.')}</section>
    <section class="np-card"><h2>03 · Folha e páginas</h2><div class="np-fields">${field('Largura da folha (mm)','sheetW',s.sheetW)}${field('Altura da folha (mm)','sheetH',s.sheetH)}</div><button data-action="sheet-turn">Alternar horizontal / vertical</button><div class="np-fields">${field('Largura da página (mm)','pageW',s.pageW)}${field('Altura da página (mm)','pageH',s.pageH)}${field('Páginas na folha','pages',s.pages,1)}${select('Orientação padrão','rotation',s.rotation,[[0,'0° · Retrato original'],[90,'90° · Paisagem'],[180,'180°'],[270,'270°']])}${field('Colunas físicas','cols',s.cols,1)}${field('Linhas físicas','rows',s.rows,1)}${field('Espaço horizontal (mm)','gapX',s.gapX)}${field('Espaço vertical (mm)','gapY',s.gapY)}${field('Margem esquerda','left',s.left)}${field('Margem superior','top',s.top)}${field('Margem direita','right',s.right)}${field('Margem inferior','bottom',s.bottom)}</div><button data-action="auto">Calcular grade automaticamente</button>${help('A grade considera a caixa da página após o giro. Páginas com giros diferentes usam a maior largura da coluna e a maior altura da linha. Ajustes individuais permitem montagem irregular.')}</section>
    <section class="np-card"><h2>04 · Posicionar numeradores</h2><div class="np-fields">${field('Deslocamento global X','globalX',s.globalX)}${field('Deslocamento global Y','globalY',s.globalY)}${field('Segurança do corte (mm)','safety',s.safety)}</div><div data-editor></div><div class="np-actions"><button data-action="point-add">+ Numerador</button><button data-action="point-remove">Remover numerador</button><button data-action="restore">Restaurar montagem automática</button></div>${help('X cresce para a direita e Y para baixo, a partir do canto superior esquerdo da folha. A posição usa sempre o canto superior esquerdo da caixa do número após a rotação. Deslocamentos internos se replicam em todas as páginas; ajustes individuais são absolutos, somados ao deslocamento global.')}</section>
    <section class="np-card"><h2>Converter para o documento de destino</h2>${select('Origem do documento','origin',s.origin,[['top','Superior esquerda'],['bottom','Inferior esquerda'],['center','Centro da folha'],['custom','Personalizada']])}<div class="np-fields">${field('Origem personalizada X','originX',s.originX)}${field('Origem personalizada Y','originY',s.originY)}${select('Referência horizontal do objeto','anchorX',s.anchorX,[[0,'Esquerda'],[.5,'Centro'],[1,'Direita']])}${select('Referência vertical do objeto','anchorY',s.anchorY,[[0,'Topo'],[.5,'Centro'],[1,'Base']])}</div>${check('Eixo Y positivo para cima','yUp')}${help('A tabela mostra tanto X/Y do aplicativo quanto X/Y convertido. Configure a origem, o sentido do eixo Y e a referência realmente usados no CorelDRAW ou Illustrator. A origem personalizada é medida no sistema original da folha.')}</section>`;
    $('[data-field="columns"]').disabled=!s.split;
    editor();
  }
  function editor() {
    selectedPage=Math.max(0,Math.min(selectedPage,(Number.isInteger(state.pages)?state.pages:1)-1));
    selectedPoint=Math.max(0,Math.min(selectedPoint,state.points.length-1));
    const point=state.points[selectedPoint], placement=state.placements[selectedPage]||{};
    const g=result?.g, page=g?.pages[selectedPage], item=g?.items.find(p=>p.page===selectedPage&&p.point===selectedPoint);
    $('[data-editor]').innerHTML=`${select('Ponto de numeração','point',selectedPoint,state.points.map((_,i)=>[i,`Ponto ${i+1}`]),'select')}
    <div class="np-fields">${field('X interno (mm)','x',point.x,'any','point')}${field('Y interno (mm)','y',point.y,'any','point')}${field('Largura da caixa (mm)','w',point.w,'any','point')}${field('Altura da caixa (mm)','h',point.h,'any','point')}</div>
    ${select('Sequência deste ponto','sequence',point.sequence===null?'page':'fixed',[['page','Mesma sequência da página'],['fixed','Outra sequência (escolher abaixo)']],'point-mode')}
    ${point.sequence!==null?field('Número da sequência','sequence',point.sequence,1,'point'):''}
    ${select('Página para ajuste individual','page',selectedPage,Array.from({length:Math.min(1000,Math.max(1,state.pages||1))},(_,i)=>[i,`Página ${i+1}`]),'select')}
    <div class="np-fields">${field('Sequência associada à página','sequence',state.mapping[selectedPage]??result?.g.items.find(p=>p.page===selectedPage&&p.point===0)?.sequence??selectedPage+1,1,'mapping')}${select('Giro desta página','rotation',placement.rotation??state.rotation,[[0,'0°'],[90,'90°'],[180,'180°'],[270,'270°']],'placement')}${field('X da página na folha','x',placement.x??page?.x??0,'any','placement')}${field('Y da página na folha','y',placement.y??page?.y??0,'any','placement')}${field('X individual do numerador','x',item?mm(item.x):0,'any','override')}${field('Y individual do numerador','y',item?mm(item.y):0,'any','override')}</div><button data-action="clear-one">Restaurar este numerador</button>`;
  }
  function saveLocal() {
    try {localStorage.setItem(key,JSON.stringify(state));}catch {status('Não foi possível salvar neste navegador. Use Exportar JSON.');}
    if (!applyingRemoteState && typeof cloudHooks.onSaveWorkspace==='function') {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer=setTimeout(()=>{
        if (applyingRemoteState || typeof cloudHooks.onSaveWorkspace!=='function') return;
        Promise.resolve(cloudHooks.onSaveWorkspace(structuredClone(state))).catch(()=>{});
      },1100);
    }
  }
  function status(text) { $('[data-status]').textContent=text; }
  function seqRange(item,n) {return n.ranges[item.sequence-1];}
  function exportRows() {
    const {g,n}=result;
    return [['Página','Ponto','Sequência','Início','Fim','X superior esquerdo mm','Y superior esquerdo mm','Largura caixa mm','Altura caixa mm','Rotação graus','X destino mm','Y destino mm','Origem destino','Y positivo para cima','Referência X (0-1)','Referência Y (0-1)','Origem personalizada X','Origem personalizada Y'],...g.items.map(p=>{const range=seqRange(p,n),dest=convertCoordinates(p,state);return [p.page+1,p.point+1,p.sequence,range?n.format(range.start):'',range?n.format(range.end):'',mm(p.x),mm(p.y),mm(p.w),mm(p.h),p.rotation,mm(dest.x),mm(dest.y),state.origin,state.yUp,state.anchorX,state.anchorY,state.originX,state.originY];})];
  }
  function table(headers,rows) { return `<table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
  function render(persist=true) {
    try {
      const n=numbering(state);
      if(!Number.isInteger(state.pages)||state.pages<1||state.pages>1000)throw Error('Informe de 1 a 1.000 páginas.');
      const mapping=Object.fromEntries(Array.from({length:state.pages},(_,i)=>[i,state.mapping[i]??(i%n.ranges.length)+1]));
      const g=geometry({...state,mapping});
      const used=new Set(g.items.map(p=>p.sequence));
      const missing=n.ranges.filter(r=>!used.has(r.column));
      if(missing.length)g.warnings.push(`${missing.length} sequência(s) sem posição nesta folha. Ajuste as associações ou prepare outra montagem para as faixas restantes.`);
      if(g.pages.length>n.ranges.length)g.warnings.push('Há mais páginas que faixas: as associações automáticas repetem as sequências. Confira se as repetições são intencionais.');
      const errors=[...g.errors];
      for(const p of g.items) if (!Number.isInteger(p.sequence)||!seqRange(p,n)) errors.push(`Página ${p.page+1}, ponto ${p.point+1}: sequência ${p.sequence} não existe. Associe uma coluna válida.`);
      result={n,g,errors};
      $('[data-os]').textContent=state.os;
      $('[data-summary]').innerHTML=`<div><small>Intervalo geral</small><strong>${n.format(state.start)} → ${n.format(n.end)}</strong></div><div><small>Próximo número</small><strong>${n.format(n.next)}</strong></div><div><small>Números no lote</small><strong>${n.total.toLocaleString('pt-BR')} números · ${n.numbersPerBlock.toLocaleString('pt-BR')}/bloco · ${n.ranges.length} col. (${n.ranges[0].count.toLocaleString('pt-BR')}/col)</strong></div><div><small>Folhas físicas (${n.vias} ${n.vias===1?'via':'vias'})</small><strong>${n.totalSheetsWithVias.toLocaleString('pt-BR')} folhas · ${n.sheetsPerBlock.toLocaleString('pt-BR')} fls/bloco · ${n.sheetsPerColumnWithVias.toLocaleString('pt-BR')} fls/col</strong></div>`;
      const notes=[...errors.map(t=>['np-error',t]),...g.warnings.map(t=>['np-warning',t])];
      $('[data-notices]').innerHTML=notes.length?notes.slice(0,30).map(([cls,t])=>`<p class="${cls}">${esc(t)}</p>`).join('')+(notes.length>30?`<p>Mais ${notes.length-30} avisos. Corrija a configuração antes de exportar.</p>`:''):'<p class="np-ok">✓ Geometria e associações válidas.</p>';
      for(const action of ['copy','csv']) $(`[data-action="${action}"]`).disabled=!!errors.length;
      for(const action of ['ranges','blocks']) $(`[data-action="${action}"]`).disabled=false;
      draw();
      const rows=exportRows();offset=Math.max(0,Math.min(offset,Math.floor((g.items.length-1)/25)*25));
      $('[data-table]').innerHTML=table(['Página','Ponto','Sequência','Início','Fim','X (mm)','Y (mm)','Largura','Altura','Giro','X destino','Y destino'],rows.slice(1+offset,1+offset+25).map(r=>r.slice(0,12)));
      $('[data-paging]').textContent=`${offset+1}–${Math.min(offset+25,g.items.length)} de ${g.items.length}`;
      $('[data-action="prev"]').disabled=offset===0;$('[data-action="next"]').disabled=offset+25>=g.items.length;
      rangeOffset=Math.max(0,Math.min(rangeOffset,Math.floor((n.ranges.length-1)/25)*25));
      $('[data-ranges]').innerHTML=table(['Coluna','Número inicial','Quantidade de números'],n.ranges.slice(rangeOffset,rangeOffset+25).map(r=>[r.column,n.format(r.start),r.count]));
      $('[data-range-paging]').textContent=`${rangeOffset+1}–${Math.min(rangeOffset+25,n.ranges.length)} de ${n.ranges.length}`;
      $('[data-action="range-prev"]').disabled=rangeOffset===0;$('[data-action="range-next"]').disabled=rangeOffset+25>=n.ranges.length;
      blockOffset=Math.max(0,Math.min(blockOffset,Math.floor((state.blocks-1)/25)*25));
      $('[data-blocks]').innerHTML=table(['Bloco','Início','Fim','Números/bloco',`Folhas (${n.vias} ${n.vias===1?'via':'vias'})`],Array.from({length:Math.min(25,state.blocks-blockOffset)},(_,j)=>{const i=blockOffset+j,b=n.block(i);return [i+1,n.format(b.start),n.format(b.end),n.numbersPerBlock,n.sheetsPerBlock];}));
      $('[data-block-paging]').textContent=`${blockOffset+1}–${Math.min(blockOffset+25,state.blocks)} de ${state.blocks}`;
      $('[data-action="block-prev"]').disabled=blockOffset===0;$('[data-action="block-next"]').disabled=blockOffset+25>=state.blocks;
      if(persist)saveLocal();
    } catch(e) {
      result=null;
      $('[data-notices]').innerHTML=`<p class="np-error">${esc(e.message)}</p>`;
      $('[data-ranges]').replaceChildren();$('[data-range-paging]').textContent='';
      $('[data-summary]').textContent='Corrija os dados para recalcular.';
      for(const selector of ['[data-preview]','[data-preview-last]','[data-preview-check]','[data-first-caption]','[data-last-caption]'])$(selector).replaceChildren();$('[data-table]').replaceChildren();$('[data-blocks]').replaceChildren();
      $('[data-paging]').textContent='';$('[data-block-paging]').textContent='';
      for(const action of ['copy','csv','ranges','blocks','prev','next','block-prev','block-next','range-prev','range-next']) $(`[data-action="${action}"]`).disabled=true;
    }
  }
  function draw() {
    const {g,n}=result;
    const sheets=n.ranges[0].count;
    const viasNote=n.vias>1?` · ${n.vias} vias (${n.sheetsPerColumnWithVias.toLocaleString('pt-BR')} folhas físicas/col)`:'';
    $('[data-first-caption]').textContent=`Sequência 1 de ${sheets.toLocaleString('pt-BR')} · início das colunas${viasNote}`;
    $('[data-last-caption]').textContent=`Sequência ${sheets.toLocaleString('pt-BR')} de ${sheets.toLocaleString('pt-BR')} · fim das colunas${viasNote}`;
    $('[data-preview-check]').innerHTML=table(['Posição / ponto','Coluna','Primeira folha','Última folha'],g.items.slice(0,25).map(p=>{const range=seqRange(p,n);return [`${p.page+1} / ${p.point+1}`,p.sequence,range?n.format(range.start):'—',range?n.format(range.end):'—'];}));
    if(g.items.length>25)$('[data-preview-check]').insertAdjacentHTML('beforeend','<p class="np-note">Primeiras 25 posições. Confira as demais na tabela paginada abaixo.</p>');
    for(const last of [false,true]){
    const svg=$(last?'[data-preview-last]':'[data-preview]');
    const viewport=svg.parentElement;
    const scale=Math.max(.01,Math.min((viewport.clientWidth-24)/(state.sheetW+10),(viewport.clientHeight-24)/(state.sheetH+10)));
    svg.style.width=`${(state.sheetW+10)*scale*zoom/100}px`;
    svg.style.height=`${(state.sheetH+10)*scale*zoom/100}px`;
    svg.style.flexShrink='0';
    svg.setAttribute('viewBox',`-5 -5 ${state.sheetW+10} ${state.sheetH+10}`);
    svg.innerHTML=`<rect x="0" y="0" width="${state.sheetW}" height="${state.sheetH}" fill="#fff" stroke="#8693a1" stroke-width=".5"/><rect x="${state.left}" y="${state.top}" width="${state.sheetW-state.left-state.right}" height="${state.sheetH-state.top-state.bottom}" fill="none" stroke="#9ba7b5" stroke-dasharray="2 2" stroke-width=".4"/>`+
    g.pages.map(p=>`<g><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="#eff2f5" stroke="${p.index===selectedPage?'#4175a4':'#97a6b7'}" stroke-width=".5"/><text x="${p.x+2}" y="${p.y+p.h-2}" font-size="3" fill="#536374">Página ${p.index+1} · ${p.rotation}°</text></g>`).join('')+
    g.items.map(p=>{const range=seqRange(p,n), label=range?n.format(last?range.end:range.start):'—', chosen=p.page===selectedPage&&p.point===selectedPoint;
      const fontSize=15/scale, pad=5/scale, badgeW=(label.length*9.1+10)/scale, badgeH=26/scale;
      return `<g ${last?'data-last-number':'data-drag'}="${p.page}:${p.point}" style="cursor:${last?'default':'move'}"><title>Página ${p.page+1}, ponto ${p.point+1} · ${esc(label)} · giro ${p.rotation}° · X ${mm(p.x)}, Y ${mm(p.y)} mm</title><rect data-technical-box x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="none" stroke="${p.invalid?'#c63047':'#a07800'}" stroke-dasharray="2 1" stroke-width="${.8/scale}"/><rect data-number-badge x="${p.x}" y="${p.y}" width="${badgeW}" height="${badgeH}" rx="${3/scale}" fill="${p.invalid?'#ffc1c1':'#ffdd52'}" stroke="${chosen?'#131a24':'#b68a00'}" stroke-width="${1/scale}"/><text pointer-events="none" x="${p.x+pad}" y="${p.y+18/scale}" font-family="monospace" font-weight="700" font-size="${fontSize}" fill="#18202b">${esc(label)}</text><circle cx="${p.x}" cy="${p.y}" r="${2.5/scale}" fill="#1768ad"/></g>`;
    }).join('');
    }
  }
  root.addEventListener('input', e=> {
    if(e.target.matches('[data-zoom]')){setZoom(Number(e.target.value));return;}
    const el=e.target, value=el.type==='checkbox'?el.checked:el.value===''?NaN:Number(el.value);
    if(el.dataset.field) {
      const k=el.dataset.field;state[k]=k==='origin'?el.value:value;
      if(k==='origin'){state.yUp=['bottom','center'].includes(el.value);$('[data-field="yUp"]').checked=state.yUp;}
      if(k==='split')$('[data-field="columns"]').disabled=!state.split;
    } else if(el.dataset.point)state.points[selectedPoint][el.dataset.point]=value;
    else if(el.dataset.placement){state.placements[selectedPage]??={};state.placements[selectedPage][el.dataset.placement]=value;}
    else if(el.dataset.mapping)state.mapping[selectedPage]=value;
    else if(el.dataset.override){const k=`${selectedPage}:${selectedPoint}`;state.overrides[k]??={};state.overrides[k][el.dataset.override]=value-(el.dataset.override==='x'?state.globalX:state.globalY);}
    else return;
    render();
    const pg=result?.g.pages[selectedPage];
    if(pg)for(const k of ['x','y']){const input=$(`[data-placement="${k}"]`);if(input!==el)input.value=mm(pg[k]);}
    // Keep absolute coordinate fields in sync without replacing the actively edited input.
    const p=result?.g.items.find(p=>p.page===selectedPage&&p.point===selectedPoint);
    if(p) for(const k of ['x','y']) { const input=$(`[data-override="${k}"]`); if(input!==el)input.value=mm(p[k]); }
  });
  root.addEventListener('change', e=> {
    const el=e.target;
    if(el.matches('[data-cloud-projects]')) {
      const delBtn=$('[data-action="del-preset"]');
      if (delBtn) delBtn.disabled=!el.value;
      const picked=savedProjects.find(p=>p.id===el.value);
      if (picked) {
        try {
          state=validateState(picked.state);
          offset=blockOffset=rangeOffset=selectedPage=selectedPoint=0;
          controls(); render(); editor();
          status(`Preset "${picked.name}" carregado.`);
        } catch(err) { status(err.message); }
      }
      return;
    }
    if(el.dataset.select){if(el.dataset.select==='page')selectedPage=Number(el.value);else selectedPoint=Number(el.value);editor();if(result)draw();}
    else if(el.dataset.pointMode){state.points[selectedPoint].sequence=el.value==='page'?null:1;render();editor();}
    else if(el.dataset.field==='pages'||el.dataset.field==='rotation')editor();
  });
  function download(name,content,type) {const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  root.addEventListener('click',async e=> {
    const action=e.target.closest('[data-action]')?.dataset.action;if(!action)return;
    try {
      if(action==='zoom-in'){setZoom(zoom+25);return;}
      if(action==='zoom-out'){setZoom(zoom-25);return;}
      if(action==='zoom-fit'){setZoom(100);root.querySelectorAll('.np-viewport').forEach(v=>v.scrollTo(0,0));return;}
      if(action==='focus'){const focused=$('.np').classList.toggle('np-focus');const button=$('[data-action="focus"]');button.setAttribute('aria-pressed',String(focused));button.textContent=focused?'Mostrar configurações':'Ampliar área de visualização';if(result)draw();return;}
      if(action==='auto'){Object.assign(state,suggestGrid(state));state.placements={};state.overrides={};}
      if(action==='sheet-turn'){[state.sheetW,state.sheetH]=[state.sheetH,state.sheetW];}
      if(action==='reset'){state=defaults();offset=0;blockOffset=0;}
      if(action==='restore'){state.placements={};state.overrides={};state.globalX=0;state.globalY=0;}
      if(action==='clear-one')delete state.overrides[`${selectedPage}:${selectedPoint}`];
      if(action==='point-add'){if(state.points.length>=50)throw Error('Use até 50 numeradores por página.');state.points.push({x:12,y:Math.max(0,state.pageH-20),w:25,h:5,sequence:null});selectedPoint=state.points.length-1;}
      if(action==='point-remove'){if(state.points.length===1)throw Error('Mantenha ao menos um numerador.');state.points.splice(selectedPoint,1);state.overrides={};selectedPoint=0;}
      if(action==='range-prev')rangeOffset-=25;if(action==='range-next')rangeOffset+=25;
      if(action==='prev')offset-=25;if(action==='next')offset+=25;if(action==='block-prev')blockOffset-=25;if(action==='block-next')blockOffset+=25;
      if(action==='save-preset'){
        validateState(state);
        const suggested=state.os||`Bloco ${state.blocks}×${state.leaves} (${state.vias}v)`;
        const name=window.prompt('Nome do preset do Numera Bloco (sincronizado no Supabase):',suggested);
        if(!name||!name.trim())return;
        const cleanName=name.trim().slice(0,120);
        const id='nbl_'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
        const existingIdx=savedProjects.findIndex(p=>p.name.toLocaleLowerCase('pt-BR')===cleanName.toLocaleLowerCase('pt-BR'));
        const entry={id:existingIdx>=0?savedProjects[existingIdx].id:id,name:cleanName,state:structuredClone(state),updated:new Date().toISOString()};
        if(existingIdx>=0)savedProjects[existingIdx]=entry;else savedProjects.unshift(entry);
        savedProjects=savedProjects.slice(0,60);
        saveProjectsLocal(true);
        const sel=$('[data-cloud-projects]');if(sel)sel.value=entry.id;
        const delBtn=$('[data-action="del-preset"]');if(delBtn)delBtn.disabled=false;
        status(`Preset "${cleanName}" salvo.`);return;
      }
      if(action==='del-preset'){
        const sel=$('[data-cloud-projects]');
        const targetId=sel?.value||'';
        if(!targetId)return;
        const found=savedProjects.find(p=>p.id===targetId);
        savedProjects=savedProjects.filter(p=>p.id!==targetId);
        saveProjectsLocal(true);
        status(found?`Preset "${found.name}" removido.`:'Preset removido.');return;
      }
      if(action==='save'){validateState(state);download('numeracao-projeto.json',JSON.stringify(state,null,2),'application/json');status('Projeto exportado.');return;}
      if(action==='load'){$('[data-file]').click();return;}
      if(['csv','copy','ranges','blocks'].includes(action)){
        if(!result)throw Error('Corrija os parâmetros antes de exportar.');
        if(['copy','csv'].includes(action)&&result.errors.length)throw Error('Corrija a geometria e as associações antes de exportar posições.');
        const {n}=result;
        const rows=action==='ranges'?[['Coluna','Número inicial','Número final','Quantidade de números',`Folhas (${n.vias} ${n.vias===1?'via':'vias'})`],...n.ranges.map(r=>[r.column,n.format(r.start),n.format(r.end),r.count,r.count*n.vias])]:action==='blocks'?[['Bloco','Início','Fim','Números por bloco',`Folhas (${n.vias} ${n.vias===1?'via':'vias'})`],...Array.from({length:state.blocks},(_,i)=>{const b=n.block(i);return[i+1,n.format(b.start),n.format(b.end),n.numbersPerBlock,n.sheetsPerBlock];})]:exportRows();
        if(action==='copy'){await navigator.clipboard.writeText(delimited(rows,'\t'));status('Tabela de posições copiada.');}
        else {download(`numeracao-${action==='ranges'?'colunas':action==='blocks'?'blocos':'posicoes'}.csv`,'\ufeff'+delimited(rows),'text/csv;charset=utf-8');status('CSV exportado. Ao abrir em planilha, importe os números como texto para preservar zeros.');}return;
      }
      render();controls();
    }catch(e){status(e.message);}
  });
  $('[data-file]').addEventListener('change',async e=>{
    try{const file=e.target.files[0];if(!file)return;if(file.size>2000000)throw Error('O projeto deve ter até 2 MB.');state=validateState(JSON.parse(await file.text()));offset=blockOffset=selectedPage=selectedPoint=0;render();controls();status('Projeto carregado.');}catch(e){status(e.message);}finally{e.target.value='';}
  });
  function setZoom(value){
    zoom=Math.max(50,Math.min(400,value));
    $('[data-zoom]').value=zoom;$('[data-zoom-value]').textContent=`${zoom}%`;
    $('[data-action="zoom-in"]').disabled=zoom===400;$('[data-action="zoom-out"]').disabled=zoom===50;
    if(result)draw();
  }
  root.querySelectorAll('.np-viewport').forEach(viewport=>viewport.addEventListener('wheel',e=>{
    if(!e.ctrlKey)return;e.preventDefault();setZoom(zoom+(e.deltaY<0?25:-25));
  },{passive:false}));
  const resizeObserver=new ResizeObserver(()=>{if(result)draw();});
  root.querySelectorAll('.np-viewport').forEach(viewport=>resizeObserver.observe(viewport));
  const svg=$('[data-preview]');
  function pointer(e){const matrix=svg.getScreenCTM();if(!matrix)return null;return new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());}
  svg.addEventListener('pointerdown',e=>{
    const hit=e.target.closest('[data-drag]');if(!hit||!result)return;
    [selectedPage,selectedPoint]=hit.dataset.drag.split(':').map(Number);
    const item=result.g.items.find(p=>p.page===selectedPage&&p.point===selectedPoint),p=pointer(e);if(!p)return;
    drag={id:e.pointerId,start:p,x:item.x,y:item.y};svg.setPointerCapture(e.pointerId);e.preventDefault();editor();draw();
  });
  svg.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;const p=pointer(e);if(!p)return;
    state.overrides[`${selectedPage}:${selectedPoint}`]={x:drag.x+p.x-drag.start.x-state.globalX,y:drag.y+p.y-drag.start.y-state.globalY};
    render(false);const item=result?.g.items.find(p=>p.page===selectedPage&&p.point===selectedPoint);if(item)for(const k of ['x','y'])$(`[data-override="${k}"]`).value=mm(item[k]);
  });
  const endDrag=()=>{if(drag){drag=null;saveLocal();}};
  svg.addEventListener('pointerup',endDrag);svg.addEventListener('pointercancel',endDrag);svg.addEventListener('lostpointercapture',endDrag);
  renderProjectPicker();controls();render(false);editor();
  const controller={
    paint:()=>render(),
    setOs:os=>{state.os=String(os);render();},
    applyImposition:info=>{state.os=String(info.os||'');render();},
    getState:()=>structuredClone(state),
    applyCloudState:remote=>{
      if(!remote||typeof remote!=='object')return;
      try {
        const clean=validateState(remote);
        if(JSON.stringify(clean)===JSON.stringify(state))return;
        applyingRemoteState=true;
        try {
          state=clean;
          offset=blockOffset=rangeOffset=selectedPage=selectedPoint=0;
          controls();render(false);editor();
          try {localStorage.setItem(key,JSON.stringify(state));} catch {}
        } finally {applyingRemoteState=false;}
      } catch {}
    },
    getProjects:()=>structuredClone(savedProjects),
    applyCloudProjects:(remoteList,{merge=false}={})=>{
      const clean=sanitizeProjects(remoteList);
      let next=clean;
      if(merge){
        const map=new Map();
        for(const item of [...savedProjects,...clean]) if(!map.has(item.id)) map.set(item.id,item);
        next=Array.from(map.values()).slice(0,60);
      }
      if(JSON.stringify(next)===JSON.stringify(savedProjects))return savedProjects;
      applyingRemoteState=true;
      try {savedProjects=next;saveProjectsLocal(false);} finally {applyingRemoteState=false;}
      return savedProjects;
    },
    setCloudHooks:(hooks={})=>{
      if(typeof hooks.onSaveWorkspace==='function'||hooks.onSaveWorkspace===null)cloudHooks.onSaveWorkspace=hooks.onSaveWorkspace;
      if(typeof hooks.onSaveProjects==='function'||hooks.onSaveProjects===null)cloudHooks.onSaveProjects=hooks.onSaveProjects;
    }
  };
  root.preparation=controller;return controller;
}
