#!/usr/bin/env node
/**
 * Suíte de testes da Fase F4 — DesignProd Imposição para Illustrator
 * Cobre T12 (Rotativa multibobina e reunião de fitas · R16), R17 (Crescimento de banda / web growth),
 * R15 (Mosaico/tiling de mídia e saída PostScript Level 3), R18 (Importadores legados Preps TPL/JOB/SMK/PJTF),
 * R19 (Conector de fluxo JMF 1.5 / Prinergy-compatível), R20 completo (Mapeamento avançado de canais/separações),
 * emissão atômica F4, CLI conectar-f4.mjs, build do bundle e painel CEP F4.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import '../core/producao/folha/engine.js';
import '../core/producao/folha/operacoes.js';
import '../core/producao/folha/contrato-v2.js';
import '../core/producao/folha/relatorio.js';
import '../core/producao/folha/biblioteca.js';
import '../core/producao/folha/editorial.js';
import '../core/producao/folha/gang.js';
import '../core/producao/folha/conectores.js';
import '../core/producao/folha/industrial.js';
import '../core/producao/folha/legado.js';
import {
  criarConectorFluxo,
  criarMensagemJmfQueryQueueStatus,
  parseMensagemJmf,
  consultarEAtualizarStatusFluxo
} from '../core/producao/folha/fluxo.mjs';
import { emitirPacoteF4 } from '../core/producao/folha/emissao.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const v2 = globalThis.FolhaContratoV2;
const biblioteca = globalThis.FolhaBiblioteca;
const industrial = globalThis.FolhaIndustrialF4;
const legado = globalThis.FolhaLegadoF4;
const relatorio = globalThis.FolhaRelatorio;

let passaram = 0;
let falharam = 0;
async function testar(nome, fn) {
  try {
    await fn();
    passaram += 1;
    console.log(`  ok - ${nome}`);
  } catch (err) {
    falharam += 1;
    console.error(`  FALHOU - ${nome}\n    ${err.stack || err.message}`);
  }
}

console.log('Testes da Fase F4 — DesignProd Imposição Industrial (R15–R20 · T12)');

/* ---------------- 1. T12 · R16 + R17: Rotativa Multibobina e Crescimento de Banda ---------------- */

await testar('T12 (R16): Rotativa multibobina 2 bobinas × 2 fitas gera 32 págs., ordem de reunião, revoluções straight vs collect e valida no Contrato v2', () => {
  const planoStraight = industrial.planejarRotativaMultibobina({
    os: '2026-002012',
    cliente: 'Revista Rotativa T12',
    cutoffMm: 578,
    pw: 190,
    ph: 265,
    bleed: 3,
    tiragem: 20000,
    modoDobradeira: 'straight',
    bobinas: [
      { id: 'WEB-1', nome: 'Bobina Externa', larguraBobinaMm: 840, fitas: 2, gramatura: 60 },
      { id: 'WEB-2', nome: 'Bobina Interna', larguraBobinaMm: 840, fitas: 2, gramatura: 60 }
    ]
  });

  assert.equal(planoStraight.versaoContrato, 2);
  assert.equal(planoStraight.versaoEsquema, '2.4.0-f4');
  assert.equal(planoStraight.materializavel, true);
  assert.equal(planoStraight.formas.length, 2);
  assert.equal(planoStraight.rotativa.totalBobinas, 2);
  assert.equal(planoStraight.rotativa.totalFitas, 4);
  assert.equal(planoStraight.rotativa.totalPaginasProduto, 32);
  assert.equal(planoStraight.rotativa.revolucoes, 10000); // 20.000 / 2 cópias por revolução
  assert.ok(planoStraight.rotativa.totalMetrosLineares > 0);
  assert.ok(planoStraight.rotativa.totalPesoKg > 0);

  // Ordem de reunião na dobradeira deve ser sequencial 1..4 cobrindo fólios 1..32
  assert.deepEqual(planoStraight.rotativa.reuniaoDobradeira.map(r => r.ordemReuniao), [1, 2, 3, 4]);
  assert.equal(planoStraight.rotativa.reuniaoDobradeira[0].folioInicio, 1);
  assert.equal(planoStraight.rotativa.reuniaoDobradeira[3].folioFim, 32);
  assert.ok(planoStraight.rotativa.bobinas[0].fitas[1].slitterXMm > 0);

  // Contrato v2 deve validar sem erros
  const val = v2.validar(planoStraight);
  assert.equal(val.valido, true, `Erros inesperados: ${JSON.stringify(val.ocorrencias)}`);

  // Modo collect dobra as revoluções (1 cópia por revolução)
  const planoCollect = industrial.planejarRotativaMultibobina({
    os: '2026-002013',
    cutoffMm: 578,
    pw: 190,
    ph: 265,
    tiragem: 20000,
    modoDobradeira: 'collect'
  });
  assert.equal(planoCollect.rotativa.revolucoes, 20000);
  assert.equal(planoCollect.rotativa.copiasPorRevolucao, 1);
});

await testar('R16 validação física: bloqueia largura de bobina insuficiente (BOBINA_LARGURA_EXCEDIDA) e cutoff excedido (CUTOFF_EXCEDIDO)', () => {
  const planoErro = industrial.planejarRotativaMultibobina({
    os: '2026-002014',
    cutoffMm: 400, // 2 × 265 mm não cabe
    pw: 190,
    ph: 265,
    bobinas: [{ id: 'WEB-ESTREITA', larguraBobinaMm: 600, fitas: 2 }] // 4 × 190 mm não cabe
  });
  assert.equal(planoErro.materializavel, false);
  assert.equal(planoErro.trabalho.estado, 'rascunho');
  assert.ok(planoErro.diagnosticos.some(d => d.codigo === 'BOBINA_LARGURA_EXCEDIDA' && d.gravidade === 'erro'));
  assert.ok(planoErro.diagnosticos.some(d => d.codigo === 'CUTOFF_EXCEDIDO' && d.gravidade === 'erro'));
});

await testar('R17: Crescimento de banda (web growth) reduz escalaXSeparacao progressivamente C→M→Y→K e emite aviso quando RIP não homologado', () => {
  const wgPendente = industrial.calcularCrescimentoBanda({
    larguraBobinaMm: 840,
    crescimentoPorUnidadeMm: 0.15,
    ripSuportaEscalaPorSeparacao: false
  });
  assert.equal(wgPendente.perfilPorSeparacao.length, 4);
  assert.equal(wgPendente.perfilPorSeparacao[0].escalaXSeparacao, 1);
  assert.ok(wgPendente.perfilPorSeparacao[1].escalaXSeparacao < wgPendente.perfilPorSeparacao[0].escalaXSeparacao);
  assert.ok(wgPendente.perfilPorSeparacao[2].escalaXSeparacao < wgPendente.perfilPorSeparacao[1].escalaXSeparacao);
  assert.ok(wgPendente.perfilPorSeparacao[3].escalaXSeparacao < wgPendente.perfilPorSeparacao[2].escalaXSeparacao);
  assert.equal(wgPendente.homologacaoPerfil, 'pendente_medicao_rotativa');
  assert.ok(wgPendente.diagnosticos.some(d => d.codigo === 'WEB_GROWTH_DEPENDE_RIP'));

  const wgRipOk = industrial.calcularCrescimentoBanda({
    larguraBobinaMm: 840,
    crescimentoPorUnidadeMm: 0.15,
    ripSuportaEscalaPorSeparacao: true,
    perfilMedidoId: 'ROT-MAN-LWC60-2026'
  });
  assert.equal(wgRipOk.diagnosticos.length, 0);
  assert.equal(wgRipOk.homologacaoPerfil, 'perfil_informado');
});

/* ---------------- 2. R15: Mosaico / Tiling de Mídia e PostScript Level 3 ---------------- */

await testar('R15: Mosaico de mídia divide arte 1800×1200 mm em painéis com emenda de 15 mm e exporta PostScript Level 3 válido', () => {
  const mosaico = industrial.planejarMosaicoMidia({
    larguraTotalMm: 1800,
    alturaTotalMm: 1200,
    larguraMidiaMm: 610,
    alturaMidiaMm: 900,
    margemMidiaMm: 10,
    sobreposicaoMm: 15
  });
  // utilW = 590, passoW = 575 -> ceil((1800-590)/575)+1 = 4 colunas
  // utilH = 880, passoH = 865 -> ceil((1200-880)/865)+1 = 2 linhas -> 8 painéis
  assert.equal(mosaico.grade.colunas, 4);
  assert.equal(mosaico.grade.linhas, 2);
  assert.equal(mosaico.grade.totalPaineis, 8);
  assert.ok(mosaico.areaTotalMidiaM2 > 4);
  assert.equal(mosaico.paineis[0].sobreposicaoMm.esquerda, 0);
  assert.equal(mosaico.paineis[0].sobreposicaoMm.direita, 15);
  assert.equal(mosaico.paineis[0].sobreposicaoMm.base, 15);
  assert.equal(mosaico.paineis[mosaico.paineis.length - 1].sobreposicaoMm.direita, 0);

  // PostScript Level 3 de um plano v2 frente e verso
  const planoF1 = v2.planejarPilotoF1({
    os: '2026-002020', sw: 328, sh: 478, pw: 90, ph: 50, bleed: 3, qty: 1000, estiloTrabalho: 'sheetwise'
  });
  const resPs = industrial.exportarPostScriptResumo(planoF1);
  assert.ok(resPs.postscript.startsWith('%!PS-Adobe-3.0\n'));
  assert.ok(resPs.postscript.includes('%%LanguageLevel: 3'));
  assert.ok(resPs.postscript.includes('%%Pages: 2'));
  assert.ok(resPs.postscript.includes('setpagedevice'));
  assert.ok(resPs.postscript.includes('rectStroke'));
  assert.ok(resPs.postscript.includes('1 1 1 1 setcmykcolor'));
  assert.ok(resPs.postscript.trim().endsWith('%%EOF'));
  assert.equal(resPs.metadados.totalPaginas, 2);
  assert.equal(resPs.metadados.homologacaoDriver, 'pendente_rip_ps');
});

/* ---------------- 3. R20 Completo: Mapeamento Avançado de Canais e Separações ---------------- */

await testar('R20 completo: Mapeia CMYK, spot mantida, spot convertida, troca de versão, faca não-imprimível e alerta spot sem regra', () => {
  const mapa = industrial.mapearCanaisProducao({
    canaisFonte: ['Cyan', 'Magenta', 'Yellow', 'Black', 'Pantone 485 C', 'Pantone 300 C', 'CutContour', 'Texto_PT', 'Texto_ES', 'SpotDesconhecida'],
    regras: {
      'Pantone 485 C': { acao: 'manter_spot', destino: 'Pantone 485 C' },
      'Pantone 300 C': { acao: 'converter_cmyk' },
      Texto_PT: { acao: 'troca_versao', versaoId: 'PT-BR', destino: 'Black_PT' },
      Texto_ES: { acao: 'troca_versao', versaoId: 'ES-AR', destino: 'Black_ES' }
    }
  });

  assert.equal(mapa.totalCanaisFonte, 10);
  assert.ok(mapa.chapasBase.includes('Pantone 485 C'));
  assert.ok(!mapa.chapasBase.includes('Pantone 300 C'));
  assert.ok(!mapa.chapasBase.includes('CutContour'));
  assert.deepEqual(mapa.naoImprimiveis, ['CutContour']);
  assert.deepEqual(mapa.chapasPorVersao['PT-BR'], ['Black_PT']);
  assert.deepEqual(mapa.chapasPorVersao['ES-AR'], ['Black_ES']);
  assert.ok(mapa.diagnosticos.some(d => d.codigo === 'SPOT_NAO_MAPEADA' && d.canal === 'SpotDesconhecida'));
  assert.ok(mapa.diagnosticos.some(d => d.codigo === 'SPOT_CONVERTIDA_CMYK' && d.canal === 'Pantone 300 C'));
});

/* ---------------- 4. R18: Importadores Legados Kodak Preps (TPL/JOB, SMK e PJTF) ---------------- */

await testar('R18: Importa Preps .tpl/.job com auditoria de diretivas não suportadas, .smk para biblioteca e .pjtf com conversão pt→mm', () => {
  const tplAmostra = [
    '%% Preps Template Export',
    '%SSiTemplateName: Cartao_T4_FrenteVerso',
    '%SSiJobName: 2026-003100',
    '%SSiSheetSize: 328 478 mm',
    '%SSiWorkStyle: Sheetwise',
    '%SSiGripper: 12 mm',
    '%SSiRunListFile: artes/cartao_cliente.pdf',
    '%SSiPage F 1 20 30 90 50 0 3 mm',
    '%SSiPage F 2 120 30 90 50 0 3 mm',
    '%SSiPage B 3 218 30 90 50 0 3 mm',
    '%SSiCustomLegacyRule: ignore_me'
  ].join('\n');

  const resTpl = legado.detectarEImportarLegado('cartao.tpl', tplAmostra);
  assert.equal(resTpl.tipo, 'plano_v2');
  assert.equal(resTpl.plano.trabalho.os, '2026-003100');
  assert.equal(resTpl.plano.trabalho.estado, 'revisao_aberta');
  assert.equal(resTpl.plano.formas[0].faces.length, 2);
  assert.equal(resTpl.plano.formas[0].faces[0].posicoes.length, 2);
  assert.equal(resTpl.plano.formas[0].faces[1].posicoes.length, 1);
  assert.deepEqual(resTpl.auditoria.camposNaoSuportados, ['%SSiCustomLegacyRule']);
  assert.equal(resTpl.auditoria.homologacaoLegado, 'pendente_amostra_preps');
  assert.equal(v2.validar(resTpl.plano).valido, true);

  // SmartMarks .smk -> Biblioteca versionada
  const smkAmostra = [
    'Name = Padrao Grafica Preps',
    'Mark = CropMark; offset=3.5; length=5; stroke=0.35',
    'Mark = RegistrationMark',
    'Mark = ColorBar',
    'Mark = CollationMark',
    'Mark = FoldMark',
    'Mark = TextMark; anchor=sheet_bottom; text=OS $JobName',
    'Mark = UnsupportedExoticMark'
  ].join('\n');

  const resSmk = legado.detectarEImportarLegado('padrao.smk', smkAmostra, { id: 'MRC-PREPS-SMK' });
  assert.equal(resSmk.tipo, 'conjunto_marcas');
  assert.equal(resSmk.conjuntoMarcas.corte, true);
  assert.equal(resSmk.conjuntoMarcas.registro, true);
  assert.equal(resSmk.conjuntoMarcas.barra, true);
  assert.equal(resSmk.conjuntoMarcas.alceamento, true);
  assert.equal(resSmk.conjuntoMarcas.dobra, true);
  assert.equal(resSmk.conjuntoMarcas.origemLegado.regrasConvertidas, 6);
  assert.deepEqual(resSmk.conjuntoMarcas.origemLegado.regrasIgnoradas, ['UnsupportedExoticMark']);

  // Salvar na biblioteca de recursos sem erro
  const bibBase = biblioteca.criarBibliotecaPadrao();
  const salvo = biblioteca.salvarRecurso(bibBase, 'conjuntosMarcas', resSmk.conjuntoMarcas);
  assert.ok(biblioteca.obterRecurso(salvo.biblioteca, 'conjuntosMarcas', 'MRC-PREPS-SMK'));

  // PJTF (coordenadas em pt: 72 pt = 25.4 mm; 283.4646 pt ≈ 100 mm)
  const pjtfAmostra = [
    '%!PJTF-1.1',
    '/PJTF <<',
    '  /JobName (2026-003200)',
    '  /WorkStyle /WorkAndTurn',
    '  /MediaBox [0 0 929.7638 1354.9606]',
    '  /Placement << /Side /Front /Page 1 /Rect [56.6929 56.6929 311.811 198.4252] /Rotate 0 >>',
    '  /Placement << /Side /Back /Page 2 /Rect [56.6929 56.6929 311.811 198.4252] /Rotate 180 >>',
    '>>'
  ].join('\n');

  const resPjtf = legado.detectarEImportarLegado('legado.pjtf', pjtfAmostra);
  assert.equal(resPjtf.tipo, 'plano_v2');
  assert.equal(resPjtf.plano.trabalho.os, '2026-003200');
  assert.equal(resPjtf.plano.formas[0].estiloTrabalho, 'turn');
  assert.ok(Math.abs(resPjtf.plano.formas[0].dimensoes.sw - 328) < 0.1);
  assert.ok(Math.abs(resPjtf.plano.formas[0].faces[0].posicoes[0].caixaCorte.w - 90) < 0.1);
  assert.ok(Math.abs(resPjtf.plano.formas[0].faces[0].posicoes[0].caixaCorte.h - 50) < 0.1);
  assert.equal(v2.validar(resPjtf.plano).valido, true);
});

/* ---------------- 5. R19: Conector de Fluxo JMF 1.5 + Emissão Atômica F4 + CLI ---------------- */

await testar('R19 + Emissão F4: emitirPacoteF4 publica PS, canais, mosaico, JMF SubmitQueueEntry e acompanha retorno Running→Completed bloqueando XXE', async () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'ibd-f4-fluxo-'));
  try {
    const planoRot = industrial.planejarRotativaMultibobina({
      os: '2026-002400',
      cliente: 'Fluxo Prinergy Mock',
      cutoffMm: 578,
      pw: 190,
      ph: 265,
      tiragem: 20000
    });
    const mapaCanais = industrial.mapearCanaisProducao({
      canaisFonte: ['Cyan', 'Magenta', 'Yellow', 'Black', 'Pantone 485 C', 'CutContour'],
      regras: { 'Pantone 485 C': { acao: 'manter_spot' } }
    });
    const mosaico = industrial.planejarMosaicoMidia({ larguraTotalMm: 1200, alturaTotalMm: 800 });

    const conector = criarConectorFluxo({ pastaBase: path.join(tmp, 'fluxo') });
    const dirPacote = path.join(tmp, 'pacote-f4');

    const res = await emitirPacoteF4(planoRot, dirPacote, {
      mapeamentoCanais: mapaCanais,
      mosaicoMidia: mosaico,
      conectorFluxo: conector
    });

    assert.equal(res.ok, true);
    assert.ok(res.arquivos.some(a => a.papel === 'postscript_midia'));
    assert.ok(res.arquivos.some(a => a.papel === 'mapeamento_canais'));
    assert.ok(res.arquivos.some(a => a.papel === 'mosaico_midia'));
    assert.ok(res.submissaoFluxo && res.submissaoFluxo.statusAtual === 'Submitted');
    assert.ok(existsSync(res.submissaoFluxo.arquivoSubmitJmf));

    const marcador = JSON.parse(readFileSync(path.join(dirPacote, 'EMISSAO_CONCLUIDA.json'), 'utf8'));
    assert.equal(marcador.fase, 'F4');
    assert.equal(marcador.queueEntryId, res.submissaoFluxo.queueEntryId);

    // Relatório HTML contém os novos blocos F4 (Rotativa, Mosaico, Canais e Conector JMF Fluxo)
    const htmlRel = readFileSync(path.join(dirPacote, '2026-002400_rev1_relatorio.html'), 'utf8');
    assert.ok(htmlRel.includes('Rotativa multibobina e crescimento de banda'));
    assert.ok(htmlRel.includes('Mosaico / Tiling de mídia'));
    assert.ok(htmlRel.includes('Mapeamento de canais e separações'));
    assert.ok(htmlRel.includes('JMF Fluxo (R19)'));

    // Mensagem QueryQueueStatus válida
    const qryXml = criarMensagemJmfQueryQueueStatus({ queueEntryId: res.submissaoFluxo.queueEntryId });
    assert.ok(qryXml.includes('Type="QueueStatus"'));

    // Simular retorno do servidor JMF/Prinergy: 01_running.jmf e 02_completed.jmf
    const qeId = res.submissaoFluxo.queueEntryId;
    writeFileSync(path.join(conector.pastaRespostasJmf, '01_running.jmf'), [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<JMF SenderID="PrinergyMock" TimeStamp="2026-12-01T14:00:00Z" Version="1.5">',
      `  <Response ID="R1" refID="${qeId}" Type="SubmitQueueEntry" ReturnCode="0">`,
      `    <QueueEntry QueueEntryID="${qeId}" JobID="2026-002400" Status="Running" />`,
      '  </Response>',
      '</JMF>'
    ].join('\n'));
    writeFileSync(path.join(conector.pastaRespostasJmf, '02_completed.jmf'), [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<JMF SenderID="PrinergyMock" TimeStamp="2026-12-01T14:05:00Z" Version="1.5">',
      '  <Signal ID="S1" Type="QueueStatus">',
      `    <QueueEntry QueueEntryID="${qeId}" JobID="2026-002400" Status="Completed" />`,
      '    <Notification Class="Information" Type="JobCompleted"><Comment>Chapas gravadas com sucesso</Comment></Notification>',
      '  </Signal>',
      '</JMF>'
    ].join('\n'));

    const statusAtual = await consultarEAtualizarStatusFluxo(conector, qeId);
    assert.equal(statusAtual.statusAtual, 'Completed');
    assert.equal(statusAtual.historico.length, 3); // Submitted -> Running -> Completed
    assert.ok(statusAtual.historico[2].detalhe.includes('Chapas gravadas'));

    // Bloqueio XXE no parser JMF
    assert.throws(() => parseMensagemJmf('<!DOCTYPE jmf [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><JMF/>'), /DOCTYPE|ENTITY/i);

    // Testar CLI conectar-f4.mjs (--importar-legado e --emitir-f4)
    const arqTpl = path.join(tmp, 'amostra.tpl');
    writeFileSync(arqTpl, '%SSiTemplateName: CLI_Test\n%SSiJobName: 2026-003999\n%SSiSheetSize: 328 478 mm\n%SSiPage F 1 10 10 90 50 0 3 mm\n');
    const outLegado = path.join(tmp, 'migrado.json');
    execFileSync(process.execPath, [path.join(RAIZ, 'tools/conectar-f4.mjs'), '--importar-legado', arqTpl, '--saida-json', outLegado], { cwd: RAIZ, stdio: 'pipe' });
    const migJson = JSON.parse(readFileSync(outLegado, 'utf8'));
    assert.equal(migJson.tipo, 'plano_v2');
    assert.equal(migJson.plano.trabalho.os, '2026-003999');

    const planoCliPath = path.join(tmp, 'plano-cli.json');
    writeFileSync(planoCliPath, JSON.stringify(migJson.plano, null, 2));
    const dirCliOut = path.join(tmp, 'cli-emitido');
    execFileSync(process.execPath, [path.join(RAIZ, 'tools/conectar-f4.mjs'), '--emitir-f4', planoCliPath, '--saida', dirCliOut], { cwd: RAIZ, stdio: 'pipe' });
    assert.ok(existsSync(path.join(dirCliOut, '2026-003999_rev1_imposicao.ps')));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

/* ---------------- 6. Build CEP + Painel CEP F4 (Rotativa, Exportar PS e Importar Legado) ---------------- */

await testar('Build adobe-cep empacota industrial.js e legado.js no bundle', () => {
  execFileSync(process.execPath, [path.join(RAIZ, 'tools/build-plugin.mjs'), 'adobe-cep'], { cwd: RAIZ, stdio: 'pipe' });
  assert.ok(existsSync(path.join(RAIZ, 'plugins/adobe-cep/bundle/folha/industrial.js')));
  assert.ok(existsSync(path.join(RAIZ, 'plugins/adobe-cep/bundle/folha/legado.js')));
});

await testar('Painel CEP F4 alterna para Rotativa/Bobinas, exporta PostScript (.ps) e importa Preps .tpl/.smk/.pjtf', () => {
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
    os: Object.assign(obter('folha-os', 'input'), { value: '2026-002500' }),
    cliente: Object.assign(obter('folha-cliente', 'input'), { value: 'CEP Rotativa F4' }),
    sw: Object.assign(criarNo('input'), { name: 'sw', value: '328' }),
    sh: Object.assign(criarNo('input'), { name: 'sh', value: '478' }),
    pw: Object.assign(criarNo('input'), { name: 'pw', value: '190' }),
    ph: Object.assign(criarNo('input'), { name: 'ph', value: '265' }),
    bleed: Object.assign(criarNo('input'), { name: 'bleed', value: '3' }),
    qty: Object.assign(criarNo('input'), { name: 'qty', value: '20000' }),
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
  obter('folha-seletor-forma', 'select');
  Object.assign(obter('folha-rot-bobinas', 'input'), { value: '2' });
  Object.assign(obter('folha-rot-largura', 'input'), { value: '840' });
  Object.assign(obter('folha-rot-cutoff', 'input'), { value: '578' });
  Object.assign(obter('folha-rot-fitas', 'input'), { value: '2' });
  Object.assign(obter('folha-rot-growth', 'input'), { value: '0.12' });
  Object.assign(obter('folha-rot-modo', 'select'), { value: 'straight' });

  let ultimoBlobTexto = '';
  const bodyMock = criarNo('body');
  const documentMock = {
    body: bodyMock,
    getElementById(idAttr) { return obter(idAttr); },
    createElement(tag) {
      const el = criarNo(tag);
      if (tag === 'a') el._blobText = ultimoBlobTexto;
      return el;
    },
    createElementNS(_ns, tag) { return criarNo(tag); }
  };

  class MockBlob { constructor(partes) { this._texto = partes.join(''); } }
  class MockFileReader {
    readAsText(file) {
      this.result = file._conteudo;
      if (typeof this.onload === 'function') this.onload();
    }
  }

  const sandbox = {
    window: null,
    document: documentMock,
    Blob: MockBlob,
    FileReader: MockFileReader,
    URL: {
      createObjectURL(b) { ultimoBlobTexto = b._texto; return 'blob:mock'; },
      revokeObjectURL() {}
    },
    setTimeout(fn) { fn(); },
    Folha: globalThis.Folha,
    FolhaOperacoes: globalThis.FolhaOperacoes,
    FolhaContratoV2: v2,
    FolhaRelatorio: relatorio,
    FolhaEditorialF2: globalThis.FolhaEditorialF2,
    FolhaGangF3: globalThis.FolhaGangF3,
    FolhaConectoresF3: globalThis.FolhaConectoresF3,
    FolhaIndustrialF4: industrial,
    FolhaLegadoF4: legado,
    console
  };
  sandbox.window = sandbox;

  const prodJs = readFileSync(path.join(RAIZ, 'plugins/adobe-cep/js/folha-producao.js'), 'utf8');
  const folhaJs = readFileSync(path.join(RAIZ, 'plugins/adobe-cep/js/folha.js'), 'utf8');
  vm.runInNewContext(prodJs, sandbox);
  vm.runInNewContext(folhaJs, sandbox);

  sandbox.IBDIniciarFolha({ evalScript(_s, cb) { if (cb) cb('OK|'); } });

  // 1. Alternar para Rotativa / Bobinas
  obter('folha-modo-rotativa').dispatch('click');
  assert.equal(obter('folha-bloco-rotativa').hidden, false);
  assert.equal(obter('folha-seletor-forma').hidden, false);
  assert.equal(obter('folha-seletor-forma').options.length, 2); // WEB-1 e WEB-2
  assert.ok(obter('folha-previa').textContent.includes('Rotativa 2 bob. / 4 fitas'));
  assert.ok(obter('folha-total').textContent.includes('rev.'));
  assert.equal(obter('folha-exportar-ps').disabled, false);

  // 2. Exportar PostScript Level 3
  obter('folha-exportar-ps').dispatch('click');
  const dlPs = downloads.find(d => d.nome.endsWith('.ps'));
  assert.ok(dlPs && dlPs.conteudo.startsWith('%!PS-Adobe-3.0'));

  // 3. Importar SmartMarks (.smk) sem destruir o plano ativo
  const arqInput = obter('folha-arquivo');
  arqInput.files = [{
    name: 'marcas.smk',
    size: 120,
    _conteudo: 'Name = SmartMarks Teste\nMark = CropMark; offset=3.5; length=5\nMark = RegistrationMark\n'
  }];
  arqInput.dispatch('change');
  assert.ok(obter('folha-status').textContent.includes('SmartMarks (.smk) importado'));

  // 4. Importar Template legado Preps (.tpl)
  arqInput.files = [{
    name: 'legado_preps.tpl',
    size: 250,
    _conteudo: '%SSiTemplateName: Import_CEP\n%SSiJobName: 2026-004111\n%SSiSheetSize: 328 478 mm\n%SSiPage F 1 10 10 90 50 0 3 mm\n'
  }];
  arqInput.dispatch('change');
  assert.ok(obter('folha-status').textContent.includes('2026-004111'));
  assert.ok(obter('folha-estado-badge').textContent.includes('Revisão aberta'));

  // 5. Importar ticket legado PJTF (.pjtf)
  arqInput.files = [{
    name: 'ticket.pjtf',
    size: 280,
    _conteudo: '%!PJTF-1.1\n/PJTF << /JobName (2026-004222) /WorkStyle /Sheetwise /MediaBox [0 0 929.7638 1354.9606] /Placement << /Side /Front /Page 1 /Rect [56.6929 56.6929 311.811 198.4252] /Rotate 0 >> >>'
  }];
  arqInput.dispatch('change');
  assert.ok(obter('folha-status').textContent.includes('2026-004222'));
  assert.ok(obter('folha-status').textContent.includes('pjtf'));

  // 6. Garantir clamp de máscara na borda da folha ao importar .tpl com x=0, y=0 e sangria
  const bordaRes = legado.importarTemplatePrepsTpl('%SSiSheetSize: 328 478 mm\n%SSiPage F 1 0 0 90 50 0 3 mm\n');
  const posBorda = bordaRes.plano.formas[0].faces[0].posicoes[0];
  assert.ok(posBorda.mascara.x >= 0 && posBorda.mascara.y >= 0);
  assert.ok(posBorda.mascara.x + posBorda.mascara.w <= 328 + 1e-3);
  assert.ok(posBorda.mascara.y + posBorda.mascara.h <= 478 + 1e-3);

  // 7. CSInterface.js expõe addEventListener/removeEventListener para tema dinâmico CEP
  const csEventos = [];
  const csSandbox = {
    window: null,
    __adobe_cep__: {
      addEventListener(tipo, fn) { csEventos.push(['add', tipo, typeof fn]); },
      removeEventListener(tipo, fn) { csEventos.push(['remove', tipo, typeof fn]); }
    }
  };
  csSandbox.window = csSandbox;
  vm.runInNewContext(readFileSync(path.join(RAIZ, 'plugins/adobe-cep/js/CSInterface.js'), 'utf8'), csSandbox);
  const csInst = new csSandbox.CSInterface();
  const noop = () => {};
  csInst.addEventListener('com.adobe.csxs.events.ThemeColorChanged', noop);
  csInst.removeEventListener('com.adobe.csxs.events.ThemeColorChanged', noop);
  assert.deepEqual(csEventos, [
    ['add', 'com.adobe.csxs.events.ThemeColorChanged', 'function'],
    ['remove', 'com.adobe.csxs.events.ThemeColorChanged', 'function']
  ]);
});

console.log(`\nResumo Fase F4: ${passaram} passaram, ${falharam} falharam.`);
if (falharam > 0) process.exit(1);
