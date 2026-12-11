/* Suite automatizada da Fase F3: Gang Automático guilhotinável (R11/T10), JDF CIP4 & CIP3 PPF & Dobradeira (R13/R14/T11), Hot Folders (R12), Emissão F3, CLIs, Bundle e Painel CEP F3. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

import '../core/producao/folha/engine.js';
import '../core/producao/folha/operacoes.js';
import '../core/producao/folha/contrato-v2.js';
import '../core/producao/folha/relatorio.js';
import '../core/producao/folha/biblioteca.js';
import '../core/producao/folha/editorial.js';
import '../core/producao/folha/gang.js';
import '../core/producao/folha/conectores.js';

import { emitirPacoteF3 } from '../core/producao/folha/emissao.mjs';
import { criarPerfilHotFolder, executarCicloHotFolder } from '../core/producao/folha/hotfolder.mjs';
import { gerarPdfT04Assimetrico, gerarPdfT06Producao } from '../core/producao/pdf/sintetico.mjs';

const RAIZ = path.resolve(import.meta.dirname, '..');

const motor = globalThis.Folha;
const operacoesV1 = globalThis.FolhaOperacoes;
const v2 = globalThis.FolhaContratoV2;
const relatorio = globalThis.FolhaRelatorio;
const biblioteca = globalThis.FolhaBiblioteca;
const editorial = globalThis.FolhaEditorialF2;
const gang = globalThis.FolhaGangF3;
const conectores = globalThis.FolhaConectoresF3;

let totalTestes = 0;
async function testar(nome, fn) {
  totalTestes += 1;
  await fn();
  console.log(`  ok · ${nome}`);
}

console.log('Testes da Fase F3 (Gang Automático, Hot Folders e Conectores JDF/PPF):');

/* ---------------- 1. T10 · Gang Automático Proporcional Multi-SKU ---------------- */

await testar('T10 · Gang automático 1.000/3.000/6.000 em SRA3 aloca proporção 2:6:12 (0% sobra), economiza acerto e é 100% guilhotinável', () => {
  const plano = gang.planejarGangAutomatico({
    os: '2026-001001',
    cliente: 'Gang T10',
    sw: 320, sh: 450, margem: 5, pinca: 12,
    estiloTrabalho: 'sheetwise',
    custoFolha: 1.2, custoAcerto: 80,
    skus: [
      { id: 'SKU-A', pw: 90, ph: 50, bleed: 3, qty: 1000 },
      { id: 'SKU-B', pw: 90, ph: 50, bleed: 3, qty: 3000 },
      { id: 'SKU-C', pw: 90, ph: 50, bleed: 3, qty: 6000 }
    ]
  });

  assert.equal(plano.materializavel, true);
  assert.equal(plano.gang.totalFormas, 1);
  assert.equal(plano.gang.totalFolhas, 500);
  assert.equal(plano.gang.guilhotinavel, true);
  assert.ok(plano.gang.economiaVsSeparado > 100, `Esperava economia relevante vs separado, obteve ${plano.gang.economiaVsSeparado}`);

  const porSku = Object.fromEntries(plano.gang.skus.map(s => [s.skuId, s]));
  assert.equal(porSku['SKU-A'].poses, 2);
  assert.equal(porSku['SKU-B'].poses, 6);
  assert.equal(porSku['SKU-C'].poses, 12);
  assert.equal(porSku['SKU-A'].sobraUnidades, 0);
  assert.equal(porSku['SKU-B'].sobraUnidades, 0);
  assert.equal(porSku['SKU-C'].sobraUnidades, 0);

  // Frente e verso gerados e espelhados
  assert.equal(plano.formas[0].faces.length, 2);
  assert.equal(plano.formas[0].faces[0].posicoes.length, 20);
  assert.equal(plano.formas[0].faces[1].posicoes.length, 20);
  assert.equal(v2.validar(plano).valido, true);
  assert.equal(v2.aprovar(plano, { aprovador: 'Pré-impressão F3' }).trabalho.estado, 'aprovado');
});

await testar('R11 · Gang misto (dimensões distintas), rejeição de pinwheel, poses travadas e separação por papel', () => {
  const misto = gang.planejarGangAutomatico({
    os: '2026-001002',
    sw: 328, sh: 478, margem: 5, pinca: 12,
    custoFolha: 1.5, custoAcerto: 90,
    skus: [
      { id: 'CARTAO', pw: 90, ph: 50, bleed: 3, qty: 2000, posesTravadas: 2 },
      { id: 'POSTAL', pw: 148, ph: 105, bleed: 3, qty: 1000 },
      { id: 'FLYER', pw: 210, ph: 99, bleed: 3, qty: 1000 }
    ]
  });
  assert.equal(misto.materializavel, true);
  assert.equal(misto.gang.guilhotinavel, true);
  const cartao = misto.gang.skus.find(s => s.skuId === 'CARTAO');
  assert.ok(cartao.poses >= 2, 'Deve respeitar posesTravadas >= 2');
  for (const fm of misto.formas) {
    const check = gang.verificarGuilhotinabilidade(fm.faces[0].posicoes.map(p => ({ id: p.id, ...p.caixaCorte })));
    assert.equal(check.semSobreposicao, true);
    assert.equal(check.guilhotinavel, true);
  }

  // Verificar que pinwheel clássico (4 retângulos 2×1 ao redor de um miolo 1×1) é detectado como NÃO guilhotinável
  const pinwheel = [
    { id: 'P1', x: 0, y: 0, w: 20, h: 10 },
    { id: 'P2', x: 20, y: 0, w: 10, h: 20 },
    { id: 'P3', x: 10, y: 20, w: 20, h: 10 },
    { id: 'P4', x: 0, y: 10, w: 10, h: 20 }
  ];
  const checkPin = gang.verificarGuilhotinabilidade(pinwheel);
  assert.equal(checkPin.semSobreposicao, true);
  assert.equal(checkPin.guilhotinavel, false);

  // Separação obrigatória por papéis distintos
  const sep = gang.planejarGangAutomatico({
    os: '2026-001003', sw: 320, sh: 450,
    skus: [
      { id: 'A-300G', pw: 90, ph: 50, qty: 1000, papelId: 'PAP-300' },
      { id: 'B-150G', pw: 90, ph: 50, qty: 1000, papelId: 'PAP-150' }
    ]
  });
  assert.equal(sep.formas.length, 2);
  assert.ok(sep.diagnosticos.some(d => d.codigo === 'SEPARACAO_POR_COMPATIBILIDADE'));
});

/* ---------------- 2. R13 · T11 · Conectores JDF CIP4 (Ida e Volta + Segurança XXE) ---------------- */

await testar('R13 / T11 · JDF CIP4 ida e volta conserva F1 sheetwise, F2 editorial F16-1 e F3 Gang com desvio <= 0.05 mm', () => {
  // 1) F1 sheetwise
  const planoF1 = v2.planejarPilotoF1({
    os: '2026-001101', cliente: 'Teste JDF', sw: 238, sh: 328, pw: 90, ph: 50, bleed: 3, qty: 1000,
    estiloTrabalho: 'sheetwise', pinca: 12, margem: 5,
    fontes: [{ id: 'FNT-CARD', uriRelativa: 'cartao.pdf', tipo: 'pdf', totalPaginas: 2, estadoVinculo: 'ok' }],
    paginas: [
      { id: 'PG-1', indiceLeitura: 1, tipo: 'conteudo', fonteId: 'FNT-CARD', paginaFonte: 1, caixaUtil: 'BleedBox' },
      { id: 'PG-2', indiceLeitura: 2, tipo: 'conteudo', fonteId: 'FNT-CARD', paginaFonte: 2, caixaUtil: 'BleedBox' }
    ]
  });
  const expF1 = conectores.exportarJdf(planoF1);
  assert.ok(expF1.jdf.includes('WorkStyle="WorkAndBack"'));
  assert.equal(expF1.metadados.homologacaoRip, 'pendente_amostra_grafica');

  const impF1 = conectores.importarJdf(expF1.jdf);
  assert.equal(impF1.trabalho.os, '2026-001101');
  assert.equal(impF1.maquina.estiloTrabalho, 'sheetwise');
  assert.equal(impF1.formas[0].faces.length, 2);
  assert.equal(impF1.formas[0].faces[0].posicoes.length, planoF1.formas[0].faces[0].posicoes.length);

  for (let f = 0; f < 2; f++) {
    const origPos = planoF1.formas[0].faces[f].posicoes;
    const impPos = impF1.formas[0].faces[f].posicoes;
    for (let i = 0; i < origPos.length; i++) {
      assert.ok(Math.abs(origPos[i].caixaCorte.x - impPos[i].caixaCorte.x) <= 0.05);
      assert.ok(Math.abs(origPos[i].caixaCorte.y - impPos[i].caixaCorte.y) <= 0.05);
      assert.ok(Math.abs(origPos[i].caixaCorte.w - impPos[i].caixaCorte.w) <= 0.05);
      assert.ok(Math.abs(origPos[i].caixaCorte.h - impPos[i].caixaCorte.h) <= 0.05);
      assert.equal(origPos[i].angulo, impPos[i].angulo);
    }
  }
  assert.equal(v2.validar(impF1).valido, true);

  // 2) F2 editorial F16-1
  const planoEd = editorial.planejarEditorialF2({
    os: '2026-001102', sw: 660, sh: 960, pw: 148, ph: 210, bleed: 3, paginas: 32, padraoDobra: 'F16-1'
  });
  const expEd = conectores.exportarJdf(planoEd);
  assert.ok(expEd.jdf.includes('FoldCatalog="F16-1"'));
  const impEd = conectores.importarJdf(expEd.jdf);
  assert.equal(impEd.formas.length, 2);
  assert.equal(impEd.origemJdf.foldCatalog, 'F16-1');

  // 3) Segurança XML: bloqueio XXE / DOCTYPE / ENTITY e tag não fechada
  assert.throws(() => conectores.importarJdf('<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><JDF/>'), /DOCTYPE\/ENTITY/);
  assert.throws(() => conectores.importarJdf('<JDF><ResourcePool></JDF>'), /inesperada|não fechada/);
});

/* ---------------- 3. R14 · T11 · CIP3 PPF 3.0 (Guilhotina) e Dobradeira ---------------- */

await testar('R14 / T11 · CIP3 PPF 3.0 preserva folha, blocos frente/verso (<= 0.05 mm) e passos de corte; ticket de dobradeira', () => {
  const planoGang = gang.planejarGangAutomatico({
    os: '2026-001150', sw: 320, sh: 450, estiloTrabalho: 'sheetwise',
    skus: [
      { id: 'SKU-A', pw: 90, ph: 50, bleed: 3, qty: 1000 },
      { id: 'SKU-B', pw: 90, ph: 50, bleed: 3, qty: 3000 }
    ]
  });
  const expPpf = conectores.exportarPpf(planoGang, { formaId: 'F01' });
  const insp = conectores.inspecionarPpf(expPpf.ppf);
  assert.equal(insp.valido, true);
  assert.equal(insp.os, '2026-001150');
  assert.ok(Math.abs(insp.folhaMm.sw - 320) <= 0.05);
  assert.ok(Math.abs(insp.folhaMm.sh - 450) <= 0.05);
  assert.equal(insp.temFrente, true);
  assert.equal(insp.temVerso, true);
  assert.equal(insp.blocosFrente.length, planoGang.formas[0].faces[0].posicoes.length);
  assert.ok(insp.passosCorte.length >= 4);

  const p0Orig = planoGang.formas[0].faces[0].posicoes[0].caixaCorte;
  const p0Ppf = insp.blocosFrente[0].caixaCorteMm;
  assert.ok(Math.abs(p0Orig.x - p0Ppf.x) <= 0.05);
  assert.ok(Math.abs(p0Orig.y - p0Ppf.y) <= 0.05);
  assert.ok(Math.abs(p0Orig.w - p0Ppf.w) <= 0.05);
  assert.ok(Math.abs(p0Orig.h - p0Ppf.h) <= 0.05);

  // Ticket de dobradeira para F16-1
  const planoEd = editorial.planejarEditorialF2({
    os: '2026-001151', sw: 660, sh: 960, pw: 148, ph: 210, bleed: 3, paginas: 32, padraoDobra: 'F16-1'
  });
  const dob = conectores.exportarTicketDobradeira(planoEd);
  assert.equal(dob.padraoDobra.id, 'F16-1');
  assert.equal(dob.estacoesDobra.length, 3);
  assert.equal(dob.cadernos.length, 2);
  assert.equal(dob.homologacaoEquipamento, 'pendente_amostra_dobradeira');
});

/* ---------------- 4. R12 · Hot Folders Reais em Disco (Estabilidade, Idempotência e Quarentena) ---------------- */

await testar('R12 · Hot Folder aguarda estabilidade, processa PDF e JDF, deduplica reenvio e isola arquivos bloqueados em quarentena', async () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'ibd-hf-f3-'));
  try {
    const dirIn = path.join(tmp, 'entrada');
    const dirOut = path.join(tmp, 'saida');
    const dirRip = path.join(tmp, 'fila-rip');
    const perfil = criarPerfilHotFolder({
      id: 'HF-LAB',
      nome: 'Hot Folder T4',
      pastaEntrada: dirIn,
      pastaSaida: dirOut,
      pastaFilaRip: dirRip,
      estabilidadeMs: 1000,
      opcoesPadrao: { sw: 328, sh: 478, bleed: 3, pinca: 12, margem: 5 }
    });

    // Preparar entrada: 1 PDF válido T04 + 1 PDF criptografado + 1 JDF válido + 1 XML XXE malicioso
    const pdfValido = gerarPdfT04Assimetrico();
    const pdfCripto = gerarPdfT06Producao({ protegido: true });
    const planoRef = v2.planejarPilotoF1({ os: '2026-001302', sw: 238, sh: 328, pw: 90, ph: 50, bleed: 3, qty: 500, estiloTrabalho: 'sheetwise' });
    const jdfValido = conectores.exportarJdf(planoRef).jdf;

    const estado = new Map();
    await executarCicloHotFolder(perfil, estado, { agoraMs: 1000 }); // cria pastas
    writeFileSync(path.join(dirIn, '2026-001301_cartao.pdf'), pdfValido);
    writeFileSync(path.join(dirIn, '2026-001302_plano.jdf'), jdfValido, 'utf8');
    writeFileSync(path.join(dirIn, '2026-001303_bloqueado.pdf'), pdfCripto);
    writeFileSync(path.join(dirIn, '2026-001304_xxe.jdf'), '<!DOCTYPE x><JDF/>', 'utf8');

    // Ciclo 1 (t=2000ms): todos devem aguardar estabilidade (estabilidadeMs=1000)
    const c1 = await executarCicloHotFolder(perfil, estado, { agoraMs: 2000 });
    assert.equal(c1.aguardandoEstabilidade.length, 4);
    assert.equal(c1.processados.length, 0);

    // Ciclo 2 (t=3500ms >= 2000+1000): 2 processados (PDF + JDF) e 2 em quarentena (cripto + XXE)
    const c2 = await executarCicloHotFolder(perfil, estado, { agoraMs: 3500 });
    assert.equal(c2.processados.length, 2);
    assert.equal(c2.quarentena.length, 2);
    assert.ok(existsSync(path.join(perfil.pastaQuarentena, '2026-001303_bloqueado.pdf.erro.json')));
    assert.ok(existsSync(path.join(perfil.pastaQuarentena, '2026-001304_xxe.jdf.erro.json')));
    // Conferir entrega na fila RIP
    assert.ok(existsSync(path.join(dirRip, '2026-001301_rev1_imposicao.jdf')));
    assert.ok(existsSync(path.join(dirRip, '2026-001302_rev1_imposicao.jdf')));

    // Ciclo 3: reenviar o MESMO PDF -> deve deduplicar por chaveEmissao/SHA-256 sem reemitir!
    writeFileSync(path.join(dirIn, '2026-001301_cartao_copia.pdf'), pdfValido);
    await executarCicloHotFolder(perfil, estado, { agoraMs: 5000 });
    const c3 = await executarCicloHotFolder(perfil, estado, { agoraMs: 6500 });
    assert.equal(c3.duplicados.length, 1);
    assert.equal(c3.processados.length, 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------------- 5. Emissão Atômica F3 + CLIs + Relatório F3 ---------------- */

await testar('Emissão F3 (emitirPacoteF3) + CLIs conectar-f3.mjs e hotfolder.mjs publicam pacote completo com SHA-256', async () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'ibd-emissao-f3-'));
  try {
    const planoEd = editorial.planejarEditorialF2({
      os: '2026-001400', sw: 328, sh: 478, pw: 148, ph: 210, bleed: 3, paginas: 8, padraoDobra: 'F4-1'
    });
    const dirPacote = path.join(tmp, 'pacote');
    const dirRip = path.join(tmp, 'rip');
    const res = await emitirPacoteF3(planoEd, dirPacote, { pastaFilaRip: dirRip });
    assert.equal(res.ok, true);
    assert.ok(res.arquivos.some(a => a.papel === 'jdf_imposicao'));
    assert.ok(res.arquivos.some(a => a.papel === 'ppf_guilhotina_F01'));
    assert.ok(res.arquivos.some(a => a.papel === 'ppf_guilhotina_F02'));
    assert.ok(res.arquivos.some(a => a.papel === 'ticket_dobradeira'));
    assert.ok(res.arquivos.some(a => a.papel === 'boneco_numerado'));
    assert.ok(existsSync(path.join(dirPacote, 'EMISSAO_CONCLUIDA.json')));
    assert.ok(existsSync(path.join(dirRip, '2026-001400_rev1_imposicao.jdf')));

    // Relatório contém a seção Conectores industriais
    const htmlRel = readFileSync(path.join(dirPacote, '2026-001400_rev1_relatorio.html'), 'utf8');
    assert.ok(htmlRel.includes('Conectores industriais (R13 · R14)'));

    // Testar CLI conectar-f3.mjs (--importar-jdf)
    const jdfPath = path.join(dirPacote, '2026-001400_rev1_imposicao.jdf');
    const outCliJson = path.join(tmp, 'reimportado.json');
    execFileSync(process.execPath, [path.join(RAIZ, 'tools/conectar-f3.mjs'), '--importar-jdf', jdfPath, '--saida-json', outCliJson], { cwd: RAIZ, stdio: 'pipe' });
    const reimp = JSON.parse(readFileSync(outCliJson, 'utf8'));
    assert.equal(reimp.trabalho.os, '2026-001400');

    // Testar CLI hotfolder.mjs (--uma-vez)
    const hfIn = path.join(tmp, 'hf-in');
    const hfOut = path.join(tmp, 'hf-out');
    execFileSync(process.execPath, [path.join(RAIZ, 'tools/hotfolder.mjs'), '--entrada', hfIn, '--saida', hfOut, '--uma-vez'], { cwd: RAIZ, stdio: 'pipe' });
    assert.ok(existsSync(hfOut));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------------- 6. Build CEP + Painel CEP F3 (Modo Gang + Export/Import JDF & PPF) ---------------- */

await testar('Build adobe-cep empacota gang.js e conectores.js no bundle', () => {
  execFileSync(process.execPath, [path.join(RAIZ, 'tools/build-plugin.mjs'), 'adobe-cep'], { cwd: RAIZ, stdio: 'pipe' });
  assert.ok(existsSync(path.join(RAIZ, 'plugins/adobe-cep/bundle/folha/gang.js')));
  assert.ok(existsSync(path.join(RAIZ, 'plugins/adobe-cep/bundle/folha/conectores.js')));
});

await testar('Painel CEP F3 alterna para Gang automático, exporta JDF/PPF e reimporta JDF na prévia', () => {
  const elementos = new Map();
  const downloads = [];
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
      files: [],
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
      click() { if (this.download) downloads.push({ nome: this.download, conteudo: this._blobText }); },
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
    os: Object.assign(obter('folha-os', 'input'), { value: '2026-001500' }),
    cliente: Object.assign(obter('folha-cliente', 'input'), { value: 'CEP Gang F3' }),
    sw: Object.assign(criarNo('input'), { name: 'sw', value: '320' }),
    sh: Object.assign(criarNo('input'), { name: 'sh', value: '450' }),
    pw: Object.assign(criarNo('input'), { name: 'pw', value: '90' }),
    ph: Object.assign(criarNo('input'), { name: 'ph', value: '50' }),
    bleed: Object.assign(criarNo('input'), { name: 'bleed', value: '3' }),
    qty: Object.assign(criarNo('input'), { name: 'qty', value: '1000' }),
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
  Object.assign(obter('folha-preset-pdf', 'select'), { value: '' });
  Object.assign(obter('folha-gang-custo-folha', 'input'), { value: '1.2' });
  Object.assign(obter('folha-gang-custo-acerto', 'input'), { value: '80' });
  Object.assign(obter('folha-gang-sobra-max', 'input'), { value: '25' });
  Object.assign(obter('folha-gang-skus', 'textarea'), {
    value: 'SKU-A; 90; 50; 1000; 3\nSKU-B; 90; 50; 3000; 3\nSKU-C; 90; 50; 6000; 3'
  });

  const blobs = new Map();
  let seqBlob = 0;
  const ctx = {
    window: null,
    document: {
      documentElement: criarNo('html'),
      body: criarNo('body'),
      getElementById(i) { return obter(i); },
      createElement(tag) {
        const el = criarNo(tag);
        if (tag === 'a') {
          Object.defineProperty(el, 'href', {
            set(v) { this._href = v; this._blobText = blobs.get(v) || ''; },
            get() { return this._href; }
          });
        }
        return el;
      },
      createElementNS(_ns, tag) { return criarNo(tag); }
    },
    Folha: motor,
    FolhaOperacoes: operacoesV1,
    FolhaContratoV2: v2,
    FolhaRelatorio: relatorio,
    FolhaBiblioteca: biblioteca,
    FolhaEditorialF2: editorial,
    FolhaGangF3: gang,
    FolhaConectoresF3: conectores,
    URL: {
      createObjectURL: (b) => { const u = `blob:${++seqBlob}`; blobs.set(u, b.parts.join('')); return u; },
      revokeObjectURL: () => {}
    },
    Blob: function (parts) { this.parts = parts; },
    FileReader: function () {
      this.readAsText = (f) => { this.result = f._text; if (this.onload) this.onload(); };
    },
    setTimeout: () => {}
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(path.join(RAIZ, 'plugins/adobe-cep/js/folha-producao.js'), 'utf8'), ctx);
  vm.runInContext(readFileSync(path.join(RAIZ, 'plugins/adobe-cep/js/folha.js'), 'utf8'), ctx);
  ctx.IBDIniciarFolha({ evalScript: (_c, cb) => cb && cb('OK|') });

  // 1) Alternar para Gang automático
  obter('folha-modo-gang').dispatch('click');
  assert.equal(obter('folha-modo-gang').getAttribute('aria-pressed'), 'true');
  assert.ok(obter('folha-previa').textContent.includes('Gang 3 SKUs'));
  assert.equal(obter('folha-exportar-jdf').disabled, false);
  assert.equal(obter('folha-exportar-ppf').disabled, false);

  // 2) Exportar JDF e PPF diretamente pelo painel
  obter('folha-exportar-jdf').dispatch('click');
  obter('folha-exportar-ppf').dispatch('click');
  const dlJdf = downloads.find(d => d.nome.endsWith('.jdf'));
  const dlPpf = downloads.find(d => d.nome.endsWith('.ppf'));
  assert.ok(dlJdf && dlJdf.conteudo.includes('<JDF'));
  assert.ok(dlPpf && dlPpf.conteudo.includes('CIP3BeginSheet'));

  // 3) Reimportar o JDF gerado via input #folha-arquivo
  const arqEl = obter('folha-arquivo');
  arqEl.files = [{ name: '2026-001500.jdf', size: dlJdf.conteudo.length, _text: dlJdf.conteudo }];
  arqEl.dispatch('change');
  assert.ok(obter('folha-status').textContent.includes('JDF importado: OS 2026-001500'));
  assert.ok(obter('folha-previa').textContent.includes('Plano importado'));
});

console.log(`Concluído: ${totalTestes} verificações da Fase F3 aprovadas.`);
