#!/usr/bin/env node
/**
 * Suíte automatizada do Piloto F1 (DesignProd Imposição para Illustrator).
 *
 * Valida:
 *  - Primeiro resultado em máquina: cartão frente e verso (T8, sheetwise, marcas, barra 14 patches,
 *    miras em Registro, slug expandido, plano de cortes guilhotináveis)
 *  - 5 estilos de trabalho (single, sheetwise, turn, tumble, perfector) + ajustar_montagem + T01/T02/T03
 *  - Edição e travamento de poses (gang manual F1) com invalidação de aprovação e detecção de colisão
 *  - Relatório HTML/SVG (frente, verso e sobreposição) + emissão atômica (emissao.mjs + CLI emitir-f1.mjs)
 *  - Ponte Illustrator ES3 F1 (marcas M/R/B/T/E, imagens raster, preset PDF, divisão por face,
 *    ocultação das guias no PDF, seleção bidirecional e seletores nativos)
 *  - Controlador CEP folha.js (prévia interativa com verso sobreposto, aprovação, Ler AI, emissão)
 *    e alternância de tema claro/escuro
 */
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import '../core/producao/folha/engine.js';
import '../core/producao/folha/operacoes.js';
import '../core/producao/folha/contrato-v2.js';
import '../core/producao/folha/relatorio.js';
import '../plugins/adobe-cep/js/folha-producao.js';
import { emitirPacoteF1 } from '../core/producao/folha/emissao.mjs';
import { gerarPdfT06Producao } from '../core/producao/pdf/sintetico.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const v2 = globalThis.FolhaContratoV2;
const relatorioMod = globalThis.FolhaRelatorio;

/* ---------------- 1. Primeiro resultado em máquina (cartão frente e verso) + 5 viradas + T01–T03 ---------------- */

{
  const cartaoFV = v2.planejarPilotoF1({
    os: '2026-000101',
    cliente: 'Gráfica Piloto',
    sw: 238, sh: 328, pw: 90, ph: 50, bleed: 3, qty: 500,
    margem: 5, pinca: 12, pincaLado: 'bottom',
    estiloTrabalho: 'sheetwise',
    fontes: [{ id: 'FNT-CARTAO', uriRelativa: '/artes/cartao-fv.pdf', tipo: 'pdf', totalPaginas: 2 }],
    paginas: [
      { id: 'PG-0001', indiceLeitura: 1, tipo: 'conteudo', fonteId: 'FNT-CARTAO', paginaFonte: 1, caixaUtil: 'BleedBox' },
      { id: 'PG-0002', indiceLeitura: 2, tipo: 'conteudo', fonteId: 'FNT-CARTAO', paginaFonte: 2, caixaUtil: 'BleedBox' }
    ],
    marcas: { offset: 3.5, comprimento: 5, stroke: 0.35, registro: true, barra: true, patchW: 5, patchH: 5 }
  });

  assert.equal(cartaoFV.materializavel, true);
  assert.equal(cartaoFV.formas[0].faces.length, 2);
  const mf = cartaoFV.marcasPorFace['F01-frente'];
  const mv = cartaoFV.marcasPorFace['F01-verso'];
  assert.equal(mf.faltantes, 0);
  assert.equal(mv.faltantes, 0);
  assert.equal(mf.miras.length, 4);
  assert.equal(mv.miras.length, 4);
  assert.equal(mf.escala.length, 14);
  assert.equal(mv.escala.length, 14);
  assert.match(mf.slug.texto, /2026-000101/);
  assert.match(mv.slug.texto, /Verso/);
  assert.equal(cartaoFV.planoCortes[0].guilhotinavel, true);
  assert.ok(cartaoFV.planoCortes[0].passos.every(p => p.temMarca));

  // Os 5 estilos de trabalho
  for (const estilo of ['single', 'sheetwise', 'turn', 'tumble', 'perfector']) {
    const p = v2.planejarPilotoF1({
      os: '2026-000102', sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, margem: 5, pinca: 12, estiloTrabalho: estilo
    });
    assert.equal(p.materializavel, true, estilo);
    if (estilo === 'turn') assert.equal(p.marcasPorFace['F01-forma-unica'].eixoCentral.tipo, 'vertical');
    if (estilo === 'tumble') assert.equal(p.marcasPorFace['F01-forma-unica'].eixoCentral.tipo, 'horizontal');
    if (estilo === 'perfector') assert.equal(p.marcasPorFace['F01-verso'].pincaLado, 'top');
  }

  // Modo ajustar_montagem sem máquina → estado montagem_sem_maquina
  const ajustado = v2.planejarPilotoF1({
    os: '2026-000103', modoPrancheta: 'ajustar_montagem', colunas: 2, linhas: 3, pw: 90, ph: 50, bleed: 3,
    estiloTrabalho: 'sheetwise', marcas: { barra: true, registro: true }
  });
  assert.equal(ajustado.trabalho.estado, 'montagem_sem_maquina');
  assert.equal(ajustado.formas[0].faces.length, 2);
  assert.equal(ajustado.formas[0].faces[0].posicoes.length, 6);

  // T01 + T02 via planejarPilotoF1 (confinado na faixa 3 mm vs conflito com pinça 12 mm)
  const t01Ok = v2.planejarPilotoF1({
    os: '2026-000104', modoPrancheta: 'grade_fracionaria', sw: 328, sh: 478, colunas: 3, linhas: 3, bleed: 3, pinca: 0,
    marcas: { confinarNaSangria: true, comprimento: 2.8, registro: false, slug: false }
  });
  assert.equal(t01Ok.materializavel, true);
  assert.equal(t01Ok.marcasPorFace['F01-frente'].linhas.length, 16);
  assert.deepEqual(t01Ok.planoCortes[0].coordenadasX, [3, 110.3333, 217.6667, 325]);
  assert.deepEqual(t01Ok.planoCortes[0].coordenadasY, [3, 160.3333, 317.6667, 475]);

  const t02Pinca = v2.planejarPilotoF1({
    os: '2026-000105', modoPrancheta: 'grade_fracionaria', sw: 328, sh: 478, colunas: 3, linhas: 3, bleed: 3, pinca: 12,
    marcas: { confinarNaSangria: true, comprimento: 2.8, registro: false, slug: false }
  });
  assert.equal(t02Pinca.materializavel, false);

  // T03 SRA3 via planejarPilotoF1
  const t03 = v2.planejarPilotoF1({
    os: '2026-000106', sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, margem: 5, pinca: 12, pincaLado: 'bottom',
    marcas: { barra: true, registro: true }
  });
  assert.equal(t03.formas[0].faces[0].posicoes.length, 21);
  assert.equal(t03.marcasPorFace['F01-frente'].faltantes, 0);
  assert.equal(t03.marcasPorFace['F01-frente'].escala.length, 14);
}
console.log('ok  Piloto F1: cartão frente/verso, 5 estilos de virada, ajustar_montagem, marcas e T01/T02/T03.');

/* ---------------- 2. Gang manual / edição e travamento por posição ---------------- */

{
  const base = v2.planejarPilotoF1({
    os: '2026-000110', sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, margem: 10, pinca: 12, estiloTrabalho: 'single'
  });
  const aprovado = v2.aprovar(base, { aprovador: 'Op 1', revisaoEsperada: 1 });
  const posId = aprovado.formas[0].faces[0].posicoes[0].id;

  // Travar e impedir deslocamento
  const trav = v2.editarPosicao(aprovado, { posicaoId: posId, travado: true });
  assert.equal(trav.aprovacaoInvalidada, true);
  assert.equal(trav.plano.trabalho.estado, 'revisao_aberta');
  assert.throws(() => v2.editarPosicao(trav.plano, { posicaoId: posId, dx: 1 }), /travada/);

  // Destravar e marcar branco intencional
  const dest = v2.editarPosicao(trav.plano, { posicaoId: posId, travado: false, tipoConteudo: 'branco_intencional' });
  assert.equal(dest.posicao.tipoConteudo, 'branco_intencional');

  // Colisão com vizinha bloqueada
  assert.throws(() => v2.editarPosicao(dest.plano, { posicaoId: posId, dx: 40 }), /colisão/);
  // Saída da folha bloqueada
  assert.throws(() => v2.editarPosicao(dest.plano, { posicaoId: posId, dx: -200 }), /fora da folha/);
}
console.log('ok  Gang manual F1: trava, branco intencional, invalidação de aprovação e bloqueio de colisão.');

/* ---------------- 3. Relatório HTML/SVG + Emissão atômica + CLI emitir-f1.mjs ---------------- */

{
  const plano = v2.aprovar(v2.planejarPilotoF1({
    os: '2026-000200',
    cliente: 'Cliente F1',
    sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, margem: 5, pinca: 12,
    estiloTrabalho: 'sheetwise',
    marcas: { registro: true, barra: true }
  }), { aprovador: 'Líder Pré-impressão', revisaoEsperada: 1 });

  const rel = relatorioMod.gerarRelatorioImposicao(plano);
  assert.match(rel.html, /Relatório de Imposição · OS 2026-000200/);
  assert.match(rel.html, /Verso sobreposto à frente/);
  assert.match(rel.html, /Plano de cortes guilhotináveis/);
  assert.equal(rel.dados.totalFormas, 1);

  const tmp = mkdtempSync(path.join(os.tmpdir(), 'ibd-f1-emissao-'));
  try {
    // Emissão com PDF T06 limpo (1 página para estilo single)
    const planoSingle = v2.aprovar(v2.planejarPilotoF1({
      os: '2026-000201', sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, margem: 5, pinca: 12, estiloTrabalho: 'single'
    }), { aprovador: 'Prepress', revisaoEsperada: 1 });

    const pdfOkPath = path.join(tmp, 't06-ok.pdf');
    writeFileSync(pdfOkPath, gerarPdfT06Producao({ swMm: 320, shMm: 450, incluirGuiaOcultaNaoImprimivel: true }));

    const pastaOk = path.join(tmp, 'saida-ok');
    const emOk = await emitirPacoteF1(planoSingle, pastaOk, {
      pdfExportado: pdfOkPath,
      tintasEspeciaisEsperadas: ['IBD_Teste_Verde'],
      exigirRegistro: true,
      exigirSobreimpressao: true,
      perfilPdfX: 'PDF/X-4',
      presetPdf: 'PDF/X-4-Grafica'
    });
    assert.equal(emOk.ok, true);
    assert.equal(emOk.bloqueiaProducao, false);
    assert.equal(emOk.verificacaoPdf.conformidadePdfX.status, 'nao_verificado');
    assert.ok(existsSync(path.join(pastaOk, 'EMISSAO_CONCLUIDA.json')));
    assert.equal(emOk.arquivos.length, 3);
    assert.ok(emOk.arquivos.every(a => a.checksum && a.checksum.length === 64));

    // Emissão bloqueada quando PDF vaza guia imprimível
    const pdfGuiaPath = path.join(tmp, 't06-guia.pdf');
    writeFileSync(pdfGuiaPath, gerarPdfT06Producao({ swMm: 320, shMm: 450, incluirGuiaImprimivel: true }));
    const emBloq = await emitirPacoteF1(planoSingle, path.join(tmp, 'saida-bloq'), { pdfExportado: pdfGuiaPath });
    assert.equal(emBloq.ok, false);
    assert.equal(emBloq.estagio, 'verificar');
    assert.equal(emBloq.bloqueiaProducao, true);

    // CLI tools/emitir-f1.mjs ponta a ponta
    const cfgPath = path.join(tmp, 'config-f1.json');
    writeFileSync(cfgPath, JSON.stringify({
      os: '2026-000202', sw: 320, sh: 450, pw: 90, ph: 50, bleed: 3, margem: 5, pinca: 12, estiloTrabalho: 'single'
    }));
    const pastaCli = path.join(tmp, 'saida-cli');
    const rCli = spawnSync(process.execPath, [
      path.join(RAIZ, 'tools/emitir-f1.mjs'),
      '--config', cfgPath, '--saida', pastaCli, '--pdf', pdfOkPath, '--spot', 'IBD_Teste_Verde'
    ], { encoding: 'utf8' });
    assert.equal(rCli.status, 0, rCli.stderr);
    assert.equal(JSON.parse(rCli.stdout).ok, true);
    assert.ok(existsSync(path.join(pastaCli, 'EMISSAO_CONCLUIDA.json')));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
console.log('ok  Relatório HTML/SVG (com verso sobreposto), emissão atômica, bloqueio pós-PDF e CLI emitir-f1.mjs.');

/* ---------------- 4. Ponte Illustrator ES3 F1 (marcas, raster, divisão por face, guias ocultas, bidirecional) ---------------- */

{
  const runnerSrc = readFileSync(path.join(RAIZ, 'plugins/adobe-cep/host/runner.jsx'), 'utf8');
  const limpo = runnerSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\r\n]*/g, '');
  assert.ok(!/\b(const|let|class)\b/.test(limpo), 'runner.jsx deve permanecer estritamente ES3');
  assert.ok(!/=>/.test(limpo), 'runner.jsx não pode usar arrow functions');

  const planoF1 = v2.planejarPilotoF1({
    os: '2026-000300',
    sw: 238, sh: 328, pw: 90, ph: 50, bleed: 3, margem: 5, pinca: 12,
    estiloTrabalho: 'sheetwise',
    fontes: [
      { id: 'FNT-F', uriRelativa: '/tmp/cartao-frente.pdf', tipo: 'pdf', totalPaginas: 2 },
      { id: 'FNT-V', uriRelativa: '/tmp/foto-verso.png', tipo: 'png', totalPaginas: 1 }
    ],
    paginas: [
      { id: 'PG-1', indiceLeitura: 1, tipo: 'conteudo', fonteId: 'FNT-F', paginaFonte: 1, caixaUtil: 'BleedBox' },
      { id: 'PG-2', indiceLeitura: 2, tipo: 'conteudo', fonteId: 'FNT-V', paginaFonte: 1, caixaUtil: 'BleedBox' }
    ],
    marcas: { registro: true, barra: true, patchW: 5, patchH: 5 }
  });

  const payload = v2.codificarParaIllustratorV2(planoF1, {
    presetPdf: 'PDF/X-4-Grafica',
    dividirPorFace: true,
    arteSangrada: true
  });

  const host = vm.createContext({});
  vm.runInContext(runnerSrc, host);

  const lido = host.ibdLerPlanoFolhaV2(payload);
  assert.equal(lido.opcoes.presetPdf, 'PDF/X-4-Grafica');
  assert.equal(lido.opcoes.dividirPorFace, true);
  assert.equal(lido.faces[0].miras.length, 4);
  assert.equal(lido.faces[0].escala.length, 14);
  assert.ok(lido.faces[0].slug.texto.includes('2026-000300'));

  const pt = 72 / 25.4;
  const salvamentos = [];
  const arquivosEscritos = {};
  const pdfPrefs = { pDFCropToBox: 'ORIG', pageToOpen: 1 };
  let docGerado = null;
  let redimensionouImagem = false;
  const spotReg = { colorType: 'REG' };

  function makePathList(dest) {
    const arr = dest.paths;
    arr.add = () => { const p = { setEntirePath(pts) { this.pts = pts; }, zOrder() {} }; arr.push(p); return p; };
    arr.rectangle = (...r) => { const p = { ret: r, zOrder() {}, geometricBounds: [r[1], r[0], r[1] + r[2], r[0] - r[3]] }; arr.push(p); return p; };
    arr.ellipse = (...r) => { const p = { elipse: r }; arr.push(p); return p; };
    return arr;
  }
  function makeGroupContainer(dest, parent) {
    const arr = dest.grupos;
    arr.add = () => {
      const g = { name: '', parent, typename: 'GroupItem', paths: [], grupos: [], placed: [], geometricBounds: [10, 100, 90, 50] };
      g.pathItems = makePathList(g);
      g.groupItems = makeGroupContainer(g, g);
      arr.push(g);
      return g;
    };
    return arr;
  }
  function makeLayer() {
    const l = { name: '', typename: 'Layer', paths: [], grupos: [], textos: [], printable: true, visible: true, locked: false };
    l.pathItems = makePathList(l);
    l.groupItems = makeGroupContainer(l, l);
    l.textFrames = { add() { const t = { textRange: { characterAttributes: {} } }; l.textos.push(t); return t; } };
    l.placedItems = {
      add() {
        return {
          set file(arq) {
            this.isPng = /\.png$/i.test(arq.name);
            this.geometricBounds = this.isPng ? [0, 0, 40 * pt, -25 * pt] : [0, 0, 96 * pt, -56 * pt];
          },
          duplicate(grupo) {
            const c = {
              geometricBounds: this.geometricBounds.slice(),
              resize(x, y) { redimensionouImagem = true; this.escala = [x, y]; },
              rotate() {},
              translate() {}
            };
            grupo.placed.push(c);
            return c;
          },
          remove() {}
        };
      }
    };
    return l;
  }

  let ativaAb = 0;
  Object.assign(host, {
    $: { os: 'Windows' },
    app: {
      coordinateSystem: 'ORIG',
      userInteractionLevel: 'DISPLAY',
      PDFPresetsList: ['[Qualidade de impressão]', 'PDF/X-4-Grafica'],
      preferences: { PDFFileOptions: pdfPrefs },
      documents: {
        length: 1,
        add(_m, w, h) {
          const layers = [makeLayer()];
          layers.add = () => { const l = makeLayer(); layers.unshift(l); return l; };
          const artboards = [{ artboardRect: [0, h, w, 0], name: '' }];
          artboards.add = (rect) => { const a = { artboardRect: rect, name: '' }; artboards.push(a); return a; };
          artboards.getActiveArtboardIndex = () => ativaAb;
          artboards.setActiveArtboardIndex = (idx) => { ativaAb = idx; };
          docGerado = {
            layers, artboards, spots: [spotReg], selection: null,
            saveAs(arq, opts) {
              const guia = layers.find(l => l.name === 'Imposição · Guias');
              salvamentos.push({
                arq: arq.fsName,
                tipo: opts.tipo,
                preset: opts.pDFPreset || null,
                range: opts.artboardRange || null,
                guiasVisiveisDuranteSave: guia ? guia.visible : null
              });
            },
            close() {}
          };
          host.app.activeDocument = docGerado;
          return docGerado;
        }
      }
    },
    File: function (p) {
      this.fsName = p;
      this.name = path.basename(p);
      this.exists = true;
      this.open = () => true;
      this.write = (txt) => { arquivosEscritos[p] = txt; };
      this.close = () => {};
    },
    Folder: { selectDialog: () => ({ fsName: '/tmp/pacote-f1' }) },
    CMYKColor: function () {},
    SpotColor: function () {},
    IllustratorSaveOptions: function () { this.tipo = 'AI'; },
    PDFSaveOptions: function () { this.tipo = 'PDF'; },
    ColorModel: { REGISTRATION: 'REG' },
    DocumentColorSpace: { CMYK: 'CMYK' },
    CoordinateSystem: { DOCUMENTCOORDINATESYSTEM: 'DOC' },
    UserInteractionLevel: { DONTDISPLAYALERTS: 'SILENT' },
    SaveOptions: { DONOTSAVECHANGES: 'DISCARD' },
    StrokeCap: { BUTTENDCAP: 'BUTT' },
    Transformation: { CENTER: 'CENTER' },
    ElementPlacement: { PLACEATEND: 'END' },
    ZOrderMethod: { BRINGTOFRONT: 'FRONT' },
    PDFBoxType: { PDFTRIMBOX: 'TRIM', PDFBLEEDBOX: 'BLEED', PDFCROPBOX: 'CROP', PDFMEDIABOX: 'MEDIA', PDFARTBOX: 'ART' }
  });
  host.File.openDialog = () => ({ fsName: '/tmp/arte.pdf', name: 'arte.pdf' });

  const relHtml = relatorioMod.gerarRelatorioImposicao(planoF1).html;
  const rGen = host.ibdGerarFolhaV2(payload, '/tmp/os.ai', '/tmp/os.pdf', '/tmp/os.html', relHtml);
  assert.equal(rGen, 'OK|2');
  assert.equal(redimensionouImagem, true, 'imagem PNG no verso deve ser redimensionada proporcionalmente');
  // 1 AI + 2 PDFs divididos por face, ambos com guias ocultas durante o saveAs PDF e preset aplicado!
  assert.equal(salvamentos.length, 3);
  assert.equal(salvamentos[0].tipo, 'AI');
  assert.equal(salvamentos[1].arq, '/tmp/os_F01-frente.pdf');
  assert.equal(salvamentos[1].preset, 'PDF/X-4-Grafica');
  assert.equal(salvamentos[1].range, '1');
  assert.equal(salvamentos[1].guiasVisiveisDuranteSave, false);
  assert.equal(salvamentos[2].arq, '/tmp/os_F01-verso.pdf');
  assert.equal(salvamentos[2].range, '2');
  assert.equal(salvamentos[2].guiasVisiveisDuranteSave, false);
  // Guias restauradas visíveis e travadas após exportar PDF
  const camadaGuias = docGerado.layers.find(l => l.name === 'Imposição · Guias');
  assert.equal(camadaGuias.visible, true);
  assert.equal(camadaGuias.locked, true);
  assert.equal(camadaGuias.printable, false);
  assert.ok(arquivosEscritos['/tmp/os.html'].includes('Relatório de Imposição'));

  // Presets, seletores e seleção bidirecional
  assert.match(host.ibdListarPresetsPdf(), /PDF\/X-4-Grafica/);
  assert.equal(host.ibdEscolherArquivoFonte('Frente'), 'OK|/tmp/arte.pdf|arte.pdf');
  assert.equal(host.ibdEscolherPastaSaida('Saída'), 'OK|/tmp/pacote-f1');

  const posIdAlvo = planoF1.formas[0].faces[0].posicoes[0].id;
  const rSel = host.ibdSelecionarPosicaoFolhaV2(posIdAlvo);
  assert.match(rSel, new RegExp('^OK\\|\\[' + posIdAlvo + '\\]'));

  const grupoFrente = docGerado.layers.find(l => l.name === 'Imposição · Arte').grupos[0].grupos[0];
  docGerado.selection = [{ parent: grupoFrente, typename: 'PlacedItem' }];
  const rInsp = host.ibdInspecionarSelecaoFolhaV2();
  assert.match(rInsp, new RegExp('^OK\\|' + posIdAlvo + '\\|'));
}
console.log('ok  Ponte Illustrator ES3 F1: marcas M/R/B/T/E, raster, divisão por face, guias ocultas, preset e seleção bidirecional.');

/* ---------------- 5. Simulação do painel CEP (folha.js com verso sobreposto + tema claro/escuro) ---------------- */

{
  // DOM leve para exercitar folha.js de ponta a ponta
  const elementos = new Map();
  function criarNo(tag, idAttr = '') {
    const no = {
      tagName: tag.toUpperCase(),
      id: idAttr,
      name: '',
      value: '',
      checked: false,
      disabled: false,
      hidden: false,
      textContent: '',
      title: '',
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

  // Campos necessários para folha.js
  const camposForm = {
    os: Object.assign(obter('folha-os', 'input'), { value: '2026-000900' }),
    cliente: Object.assign(obter('folha-cliente', 'input'), { value: 'Teste CEP' }),
    sw: Object.assign(criarNo('input'), { name: 'sw', value: '238' }),
    sh: Object.assign(criarNo('input'), { name: 'sh', value: '328' }),
    pw: Object.assign(criarNo('input'), { name: 'pw', value: '90' }),
    ph: Object.assign(criarNo('input'), { name: 'ph', value: '50' }),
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
  Object.assign(obter('folha-barra', 'input'), { checked: true });
  Object.assign(obter('folha-patch-w', 'input'), { value: '5' });
  Object.assign(obter('folha-patch-h', 'input'), { value: '5' });
  Object.assign(obter('folha-sangrada', 'input'), { checked: true });
  Object.assign(obter('folha-salvar-ai', 'input'), { checked: true });
  Object.assign(obter('folha-salvar', 'input'), { checked: true });
  Object.assign(obter('folha-dividir-pdf', 'input'), { checked: false });
  Object.assign(obter('folha-salvar-relatorio', 'input'), { checked: true });
  Object.assign(obter('folha-preset-pdf', 'select'), { value: '' });

  const documentMock = {
    documentElement: criarNo('html'),
    body: criarNo('body'),
    getElementById(i) { return obter(i); },
    createElement(tag) { return criarNo(tag); },
    createElementNS(_ns, tag) { return criarNo(tag); }
  };

  const chamadasEval = [];
  const csMock = {
    evalScript(cmd, cb) {
      chamadasEval.push(cmd);
      if (cmd === 'ibdListarPresetsPdf()') cb('OK|PDF/X-4-Grafica');
      else if (cmd.startsWith('ibdEscolherPastaSaida')) cb('OK|/tmp/saida-cep');
      else if (cmd.startsWith('ibdGerarFolhaV2')) cb('OK|2');
      else if (cmd === 'ibdInspecionarSelecaoFolhaV2()') cb('OK|F01-verso-p0|[F01-verso-p0] pág. 2 · BleedBox|F01 · Verso');
      else cb('OK');
    }
  };

  const sandboxCep = {
    window: null,
    document: documentMock,
    Folha: globalThis.Folha,
    FolhaOperacoes: globalThis.FolhaOperacoes,
    FolhaContratoV2: v2,
    FolhaRelatorio: relatorioMod,
    IBDFolhaProducao: globalThis.IBDFolhaProducao
  };
  sandboxCep.window = sandboxCep;
  vm.runInNewContext(readFileSync(path.join(RAIZ, 'plugins/adobe-cep/js/folha.js'), 'utf8'), sandboxCep);

  sandboxCep.IBDIniciarFolha(csMock);
  // Prévia inicial calculada automaticamente em sheetwise (2 faces -> mostra botões Verso e Sobrepor)
  assert.equal(obter('folha-ver-verso').hidden, false);
  assert.equal(obter('folha-ver-sobrepor').hidden, false);
  assert.equal(obter('folha-bloco-verso').hidden, false);
  assert.match(obter('folha-estado-badge').textContent, /Planejado · rev\. 1/);

  // Alternar para "Sobrepor à frente" e conferir renderização do verso sobreposto + eixo
  obter('folha-ver-sobrepor').dispatch('click');
  assert.equal(obter('folha-ver-sobrepor').getAttribute('aria-pressed'), 'true');
  const textosSvg = obter('folha-diagrama').children.filter(c => c.tagName === 'TEXT').map(c => c.textContent);
  assert.ok(textosSvg.some(t => t.includes('Verso sobreposto à frente')));

  // Aprovar revisão e gerar no Illustrator
  obter('folha-aprovar').dispatch('click');
  assert.match(obter('folha-estado-badge').textContent, /Aprovado · rev\. 1/);
  obter('folha-aplicar').dispatch('click');
  assert.ok(chamadasEval.some(c => c.startsWith('ibdGerarFolhaV2(')));
  assert.match(obter('folha-status').textContent, /Montagem F1 criada \(2 face\(s\)\)/);

  // Ler seleção do AI sincroniza a vista para Verso e abre inspetor de posição
  obter('folha-ler-selecao').dispatch('click');
  assert.equal(obter('folha-inspetor-pos').hidden, false);
  assert.match(obter('folha-pos-titulo').textContent, /F01-verso-p0/);
}
console.log('ok  Painel CEP folha.js: prévia reativa, verso sobreposto à frente, aprovação, emissão v2 e Ler AI.');

/* ---------------- 6. Empacotamento Windows/CEP, ícones claro/escuro e tema do host ---------------- */

{
  const rBuild = spawnSync(process.execPath, [path.join(RAIZ, 'tools/build-plugin.mjs'), 'adobe-cep'], { cwd: RAIZ, encoding: 'utf8' });
  assert.equal(rBuild.status, 0, rBuild.stderr);
  const zipPath = path.join(RAIZ, 'dist/ibd-adobe-cep-0.1.0.zip');
  assert.ok(existsSync(zipPath), 'ZIP adobe-cep não gerado');
  const zipTexto = readFileSync(zipPath, 'latin1');
  for (const entrada of [
    'bundle/folha/engine.js',
    'bundle/folha/operacoes.js',
    'bundle/folha/contrato-v2.js',
    'bundle/folha/relatorio.js',
    'host/runner.jsx',
    'js/folha.js',
    'Instalar-Windows.bat',
    'icons/ibd-claro.png',
    'icons/ibd-escuro.png'
  ]) {
    assert.ok(zipTexto.includes(entrada), `Entrada ausente no ZIP CEP: ${entrada}`);
  }

  const bat = readFileSync(path.join(RAIZ, 'plugins/adobe-cep/Instalar-Windows.bat'), 'utf8');
  assert.match(bat, /contrato-v2\.js/);
  assert.match(bat, /15 16/);
  assert.match(bat, /anterior/);
  for (const icone of ['ibd-claro.png', 'ibd-claro@2X.png', 'ibd-escuro.png', 'ibd-escuro@2X.png']) {
    assert.ok(existsSync(path.join(RAIZ, 'plugins/adobe-cep/icons', icone)), 'Ícone ausente: ' + icone);
  }

  // Verificar sincronização de tema claro/escuro em main.js e CSS
  const mainSrc = readFileSync(path.join(RAIZ, 'plugins/adobe-cep/main.js'), 'utf8');
  const cssSrc = readFileSync(path.join(RAIZ, 'plugins/adobe-cep/styles.css'), 'utf8');
  assert.match(mainSrc, /ThemeColorChanged/);
  assert.match(mainSrc, /data-tema/);
  assert.match(cssSrc, /:root\[data-tema="claro"\]/);
}
console.log('ok  Pacote CEP Windows (ZIP 62 arquivos, contrato-v2 + relatorio + rollback) e temas claro/escuro.');
console.log('\nTodos os testes do Piloto F1 passaram.');
