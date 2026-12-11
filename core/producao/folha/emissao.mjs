/**
 * Pipeline local de emissão atômica do Piloto F1 (Node.js puro, zero dependências).
 *
 * Orquestra:
 *  - validação pré-montagem do plano v2
 *  - verificação do PDF exportado (quando presente) via core/producao/pdf/inspecionar.mjs
 *  - geração do relatório técnico HTML/SVG e do manifesto JSON com checksums SHA-256
 *  - publicação atômica em pasta de saída (gravação temporária + renomeação + marcador de conclusão)
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import './engine.js';
import './operacoes.js';
import './contrato-v2.js';
import './relatorio.js';
import './editorial.js';
import './conectores.js';
import './industrial.js';
import { verificarPdfProducao } from '../pdf/inspecionar.mjs';
import { submeterTrabalhoFluxo } from './fluxo.mjs';

const v2 = globalThis.FolhaContratoV2;
const relatorioMod = globalThis.FolhaRelatorio;
const editorialMod = globalThis.FolhaEditorialF2;
const conectoresMod = globalThis.FolhaConectoresF3;
const industrialMod = globalThis.FolhaIndustrialF4;

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

async function gravarAtomico(caminhoFinal, dados) {
  const tmp = `${caminhoFinal}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  await writeFile(tmp, dados);
  await rename(tmp, caminhoFinal);
}

/**
 * Emite o pacote F1 em `pastaSaida` com escrita atômica e marcador `EMISSAO_CONCLUIDA.json`.
 * Se `opcoes.pdfExportado` for fornecido, verifica o PDF contra as expectativas do plano v2
 * antes de publicar a liberação final.
 */
export async function emitirPacoteF1(planoV2, pastaSaida, opcoes = {}) {
  if (!planoV2 || planoV2.versaoContrato !== 2) {
    throw new TypeError('Informe um plano Folha v2 válido.');
  }
  const validacao = v2.validar(planoV2, opcoes);
  if (validacao.bloqueiaProducao && !opcoes.permitirProvaIdentificada) {
    return {
      ok: false,
      estagio: 'validar',
      bloqueiaProducao: true,
      validacao,
      arquivos: []
    };
  }

  let verificacaoPdf = null;
  if (opcoes.pdfExportado) {
    const forma = planoV2.formas?.[0];
    verificacaoPdf = await verificarPdfProducao(opcoes.pdfExportado, {
      paginasEsperadas: opcoes.paginasEsperadas ?? (forma?.faces?.length || undefined),
      dimensoesEsperadasMm: forma ? { w: forma.dimensoes.sw, h: forma.dimensoes.sh } : undefined,
      tintasEspeciaisEsperadas: opcoes.tintasEspeciaisEsperadas || [],
      exigirRegistro: opcoes.exigirRegistro ?? Boolean(planoV2.opcoesMarcas?.registro),
      exigirSobreimpressao: Boolean(opcoes.exigirSobreimpressao),
      esperarTransparenciaViva: Boolean(opcoes.esperarTransparenciaViva),
      perfilPdfX: opcoes.perfilPdfX || null,
      validadorExterno: opcoes.validadorExterno || null
    });
    if (verificacaoPdf.bloqueiaProducao && !opcoes.permitirProvaIdentificada) {
      return {
        ok: false,
        estagio: 'verificar',
        bloqueiaProducao: true,
        validacao,
        verificacaoPdf,
        arquivos: []
      };
    }
  }

  const dir = path.resolve(pastaSaida);
  await mkdir(dir, { recursive: true });

  const osLimpa = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_');
  const prefixo = `${osLimpa}_rev${planoV2.trabalho.revisao}`;
  const arquivos = [];

  // 1. Plano v2 JSON
  const planoJson = Buffer.from(JSON.stringify(planoV2, null, 2) + '\n', 'utf8');
  const arqPlano = path.join(dir, `${prefixo}_plano-v2.json`);
  await gravarAtomico(arqPlano, planoJson);
  arquivos.push({ papel: 'plano_v2', caminho: arqPlano, checksum: sha256Buffer(planoJson), tamanhoBytes: planoJson.length });

  // 2. Relatório técnico HTML com miniaturas SVG
  const rel = relatorioMod.gerarRelatorioImposicao(planoV2, { verificacaoPdf });
  const relBuf = Buffer.from(rel.html, 'utf8');
  const arqRel = path.join(dir, `${prefixo}_relatorio.html`);
  await gravarAtomico(arqRel, relBuf);
  arquivos.push({ papel: 'relatorio_html', caminho: arqRel, checksum: sha256Buffer(relBuf), tamanhoBytes: relBuf.length });

  // 3. Cópia/registro do PDF e AI se fornecidos como caminhos
  if (typeof opcoes.pdfExportado === 'string') {
    const destPdf = path.join(dir, `${prefixo}_producao.pdf`);
    if (path.resolve(opcoes.pdfExportado) !== destPdf) await copyFile(opcoes.pdfExportado, destPdf);
    const pdfBuf = await readFile(destPdf);
    arquivos.push({ papel: 'pdf_producao', caminho: destPdf, checksum: sha256Buffer(pdfBuf), tamanhoBytes: pdfBuf.length });
  }
  if (typeof opcoes.aiMestre === 'string') {
    const destAi = path.join(dir, `${prefixo}_mestre.ai`);
    if (path.resolve(opcoes.aiMestre) !== destAi) await copyFile(opcoes.aiMestre, destAi);
    const aiBuf = await readFile(destAi);
    arquivos.push({ papel: 'ai_mestre', caminho: destAi, checksum: sha256Buffer(aiBuf), tamanhoBytes: aiBuf.length });
  }

  // 4. Manifesto JSON e marcador atômico de conclusão
  const manifesto = relatorioMod.gerarManifestoEmissao(planoV2, {
    arquivos,
    presetPdf: opcoes.presetPdf || null,
    operador: opcoes.operador || 'operador',
    avisosAceitos: opcoes.avisosAceitos || [],
    verificacaoPdf,
    agora: opcoes.agora
  });
  const manBuf = Buffer.from(JSON.stringify(manifesto, null, 2) + '\n', 'utf8');
  const arqMan = path.join(dir, `${prefixo}_manifesto.json`);
  await gravarAtomico(arqMan, manBuf);

  const marcador = Buffer.from(JSON.stringify({
    concluido: true,
    os: planoV2.trabalho.os,
    revisao: planoV2.trabalho.revisao,
    hashPlano: planoV2.trabalho.hashPlano,
    manifesto: path.basename(arqMan),
    emitidoEm: manifesto.emitidoEm
  }, null, 2) + '\n', 'utf8');
  const arqMarcador = path.join(dir, 'EMISSAO_CONCLUIDA.json');
  await gravarAtomico(arqMarcador, marcador);

  const registroCmd = v2.executarComando({
    comando: 'exportar',
    os: planoV2.trabalho.os,
    revisaoEsperada: planoV2.trabalho.revisao,
    chaveEmissao: opcoes.chaveEmissao || `${planoV2.trabalho.os}:${planoV2.trabalho.revisao}:${planoV2.trabalho.hashPlano.slice(0, 12)}`,
    opcoes: {
      presetPdf: opcoes.presetPdf || null,
      operador: opcoes.operador || 'operador',
      avisosAceitos: opcoes.avisosAceitos || [],
      arquivos,
      verificacao: verificacaoPdf ? {
        bloqueiaProducao: verificacaoPdf.bloqueiaProducao,
        conformidadePdfX: verificacaoPdf.conformidadePdfX
      } : null,
      agora: manifesto.emitidoEm
    }
  }, planoV2);

  return {
    ok: true,
    estagio: 'emitido',
    bloqueiaProducao: Boolean(verificacaoPdf?.bloqueiaProducao),
    pastaSaida: dir,
    arquivos,
    manifesto,
    verificacaoPdf,
    planoAtualizado: registroCmd.planoAtualizado || planoV2
  };
}

/**
 * Emite o pacote industrial F3 (plano v2 + relatório HTML/SVG + JDF CIP4 + CIP3 PPF por forma
 * + ticket de dobradeira + boneco numerado quando editorial + entrega opcional em fila RIP).
 */
export async function emitirPacoteF3(planoV2, pastaSaida, opcoes = {}) {
  const base = await emitirPacoteF1(planoV2, pastaSaida, opcoes);
  if (!base.ok) return base;

  const dir = base.pastaSaida;
  const osLimpa = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_');
  const prefixo = `${osLimpa}_rev${planoV2.trabalho.revisao}`;
  const arquivos = base.arquivos.slice();
  const conectoresGerados = [];

  // 1. Ticket JDF CIP4
  let arqJdf = null;
  if (opcoes.gerarJdf !== false) {
    const resJdf = conectoresMod.exportarJdf(planoV2, { agora: opcoes.agora });
    const jdfBuf = Buffer.from(resJdf.jdf, 'utf8');
    arqJdf = path.join(dir, `${prefixo}_imposicao.jdf`);
    await gravarAtomico(arqJdf, jdfBuf);
    arquivos.push({ papel: 'jdf_imposicao', caminho: arqJdf, checksum: sha256Buffer(jdfBuf), tamanhoBytes: jdfBuf.length });
    conectoresGerados.push({ tipo: 'JDF 1.5 (CIP4)', arquivo: path.basename(arqJdf), status: resJdf.metadados.homologacaoRip });
  }

  // 2. CIP3 PPF 3.0 por forma (guilhotina)
  if (opcoes.gerarPpf !== false) {
    for (const fm of planoV2.formas || []) {
      const resPpf = conectoresMod.exportarPpf(planoV2, { formaId: fm.id, agora: opcoes.agora });
      const ppfBuf = Buffer.from(resPpf.ppf, 'utf8');
      const arqPpf = path.join(dir, `${prefixo}_${fm.id}_guilhotina.ppf`);
      await gravarAtomico(arqPpf, ppfBuf);
      arquivos.push({ papel: `ppf_guilhotina_${fm.id}`, caminho: arqPpf, checksum: sha256Buffer(ppfBuf), tamanhoBytes: ppfBuf.length });
      conectoresGerados.push({ tipo: `CIP3 PPF (${fm.id})`, arquivo: path.basename(arqPpf), status: resPpf.metadados.homologacaoControlador });
    }
  }

  // 3. Ticket de dobradeira + boneco numerado quando plano editorial
  if (planoV2.editorial?.padraoDobra) {
    const ticketDob = conectoresMod.exportarTicketDobradeira(planoV2, { agora: opcoes.agora });
    const dobBuf = Buffer.from(JSON.stringify(ticketDob, null, 2) + '\n', 'utf8');
    const arqDob = path.join(dir, `${prefixo}_dobradeira.json`);
    await gravarAtomico(arqDob, dobBuf);
    arquivos.push({ papel: 'ticket_dobradeira', caminho: arqDob, checksum: sha256Buffer(dobBuf), tamanhoBytes: dobBuf.length });
    conectoresGerados.push({ tipo: 'Dobradeira (JSON)', arquivo: path.basename(arqDob), status: ticketDob.homologacaoEquipamento });

    if (opcoes.gerarBoneco !== false && editorialMod) {
      const htmlBoneco = editorialMod.gerarBonecoHtml(planoV2);
      const bonBuf = Buffer.from(htmlBoneco, 'utf8');
      const arqBon = path.join(dir, `${prefixo}_boneco.html`);
      await gravarAtomico(arqBon, bonBuf);
      arquivos.push({ papel: 'boneco_numerado', caminho: arqBon, checksum: sha256Buffer(bonBuf), tamanhoBytes: bonBuf.length });
    }
  }

  // 4. Regravar relatório HTML incluindo a tabela de conectores industriais gerados
  const relAtual = relatorioMod.gerarRelatorioImposicao(planoV2, {
    verificacaoPdf: base.verificacaoPdf,
    conectoresGerados,
    matrizChapas: opcoes.matrizChapas || null,
    corteEmpilhamento: opcoes.corteEmpilhamento || null
  });
  const relBuf = Buffer.from(relAtual.html, 'utf8');
  const arqRel = path.join(dir, `${prefixo}_relatorio.html`);
  await gravarAtomico(arqRel, relBuf);
  const idxRel = arquivos.findIndex(a => a.papel === 'relatorio_html');
  if (idxRel >= 0) arquivos[idxRel] = { papel: 'relatorio_html', caminho: arqRel, checksum: sha256Buffer(relBuf), tamanhoBytes: relBuf.length };

  // 5. Entrega opcional na pasta/fila de RIP configurada
  let filaRip = null;
  if (opcoes.pastaFilaRip) {
    const dirRip = path.resolve(opcoes.pastaFilaRip);
    await mkdir(dirRip, { recursive: true });
    const enviados = [];
    if (arqJdf) {
      const destJdf = path.join(dirRip, path.basename(arqJdf));
      await copyFile(arqJdf, destJdf);
      enviados.push(destJdf);
    }
    const itemPdf = arquivos.find(a => a.papel === 'pdf_producao');
    if (itemPdf) {
      const destPdf = path.join(dirRip, path.basename(itemPdf.caminho));
      await copyFile(itemPdf.caminho, destPdf);
      enviados.push(destPdf);
    }
    filaRip = { pastaFilaRip: dirRip, enviados, entregueEm: opcoes.agora || new Date().toISOString() };
  }

  // 6. Atualizar manifesto e marcador atômico com todos os artefatos F3
  const manifesto = {
    ...relatorioMod.gerarManifestoEmissao(planoV2, {
      arquivos,
      presetPdf: opcoes.presetPdf || null,
      operador: opcoes.operador || 'operador',
      avisosAceitos: opcoes.avisosAceitos || [],
      verificacaoPdf: base.verificacaoPdf,
      agora: opcoes.agora
    }),
    conectores: conectoresGerados,
    filaRip
  };
  const manBuf = Buffer.from(JSON.stringify(manifesto, null, 2) + '\n', 'utf8');
  const arqMan = path.join(dir, `${prefixo}_manifesto.json`);
  await gravarAtomico(arqMan, manBuf);

  const marcador = Buffer.from(JSON.stringify({
    concluido: true,
    fase: 'F3',
    os: planoV2.trabalho.os,
    revisao: planoV2.trabalho.revisao,
    hashPlano: planoV2.trabalho.hashPlano,
    manifesto: path.basename(arqMan),
    conectores: conectoresGerados.map(c => c.arquivo),
    emitidoEm: manifesto.emitidoEm
  }, null, 2) + '\n', 'utf8');
  await gravarAtomico(path.join(dir, 'EMISSAO_CONCLUIDA.json'), marcador);

  return {
    ...base,
    arquivos,
    conectoresGerados,
    filaRip,
    manifesto
  };
}

/**
 * Emite o pacote industrial F4 completo (F3 + PostScript Level 3 + mapeamento de canais/mosaico
 * + submissão opcional JMF via conector de fluxo R19).
 */
export async function emitirPacoteF4(planoV2, pastaSaida, opcoes = {}) {
  const f3 = await emitirPacoteF3(planoV2, pastaSaida, opcoes);
  if (!f3.ok) return f3;

  const dir = f3.pastaSaida;
  const osLimpa = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_');
  const prefixo = `${osLimpa}_rev${planoV2.trabalho.revisao}`;
  const arquivos = f3.arquivos.slice();
  const conectoresGerados = f3.conectoresGerados.slice();

  // 1. Saída PostScript Level 3 (R15)
  if (opcoes.gerarPostScript !== false && industrialMod) {
    const resPs = industrialMod.exportarPostScriptResumo(planoV2);
    const psBuf = Buffer.from(resPs.postscript, 'utf8');
    const arqPs = path.join(dir, `${prefixo}_imposicao.ps`);
    await gravarAtomico(arqPs, psBuf);
    arquivos.push({ papel: 'postscript_midia', caminho: arqPs, checksum: sha256Buffer(psBuf), tamanhoBytes: psBuf.length });
    conectoresGerados.push({ tipo: 'PostScript Level 3 (R15)', arquivo: path.basename(arqPs), status: resPs.metadados.homologacaoDriver });
  }

  // 2. Mapeamento de canais (R20) ou mosaico (R15) quando fornecidos
  if (opcoes.mapeamentoCanais) {
    const mcBuf = Buffer.from(JSON.stringify(opcoes.mapeamentoCanais, null, 2) + '\n', 'utf8');
    const arqMc = path.join(dir, `${prefixo}_canais.json`);
    await gravarAtomico(arqMc, mcBuf);
    arquivos.push({ papel: 'mapeamento_canais', caminho: arqMc, checksum: sha256Buffer(mcBuf), tamanhoBytes: mcBuf.length });
  }
  if (opcoes.mosaicoMidia) {
    const mosBuf = Buffer.from(JSON.stringify(opcoes.mosaicoMidia, null, 2) + '\n', 'utf8');
    const arqMos = path.join(dir, `${prefixo}_mosaico.json`);
    await gravarAtomico(arqMos, mosBuf);
    arquivos.push({ papel: 'mosaico_midia', caminho: arqMos, checksum: sha256Buffer(mosBuf), tamanhoBytes: mosBuf.length });
  }

  // 3. Submissão JMF opcional ao conector de fluxo (R19) antes do relatório para constar na tabela
  let submissaoFluxo = null;
  const itemJdf = arquivos.find(a => a.papel === 'jdf_imposicao');
  if (opcoes.conectorFluxo && itemJdf) {
    submissaoFluxo = await submeterTrabalhoFluxo(opcoes.conectorFluxo, {
      os: planoV2.trabalho.os,
      caminhoJdf: itemJdf.caminho,
      prioridade: opcoes.prioridadeFluxo ?? 50,
      agora: opcoes.agora
    });
    conectoresGerados.push({ tipo: 'JMF Fluxo (R19)', arquivo: path.basename(submissaoFluxo.arquivoSubmitJmf), status: submissaoFluxo.homologacaoFluxo });
  }

  // 4. Regravar relatório HTML com todos os blocos F4 e conectores completos
  const relF4 = relatorioMod.gerarRelatorioImposicao(planoV2, {
    verificacaoPdf: f3.verificacaoPdf,
    conectoresGerados,
    matrizChapas: opcoes.matrizChapas || null,
    corteEmpilhamento: opcoes.corteEmpilhamento || null,
    mosaicoMidia: opcoes.mosaicoMidia || null,
    mapeamentoCanais: opcoes.mapeamentoCanais || null
  });
  const relBuf = Buffer.from(relF4.html, 'utf8');
  const arqRel = path.join(dir, `${prefixo}_relatorio.html`);
  await gravarAtomico(arqRel, relBuf);
  const idxRel = arquivos.findIndex(a => a.papel === 'relatorio_html');
  if (idxRel >= 0) arquivos[idxRel] = { papel: 'relatorio_html', caminho: arqRel, checksum: sha256Buffer(relBuf), tamanhoBytes: relBuf.length };

  const manifesto = {
    ...f3.manifesto,
    arquivos,
    conectores: conectoresGerados,
    submissaoFluxo
  };
  await gravarAtomico(path.join(dir, `${prefixo}_manifesto.json`), Buffer.from(JSON.stringify(manifesto, null, 2) + '\n', 'utf8'));
  await gravarAtomico(path.join(dir, 'EMISSAO_CONCLUIDA.json'), Buffer.from(JSON.stringify({
    concluido: true,
    fase: 'F4',
    os: planoV2.trabalho.os,
    revisao: planoV2.trabalho.revisao,
    hashPlano: planoV2.trabalho.hashPlano,
    conectores: conectoresGerados.map(c => c.arquivo),
    queueEntryId: submissaoFluxo?.queueEntryId || null,
    emitidoEm: manifesto.emitidoEm
  }, null, 2) + '\n', 'utf8'));

  return {
    ...f3,
    arquivos,
    conectoresGerados,
    submissaoFluxo,
    manifesto
  };
}


