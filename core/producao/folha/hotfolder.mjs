/**
 * Fase F3 · Pastas Monitoradas / Hot Folders (R12) — Node.js puro, zero dependências.
 *
 * Recursos:
 *  - Perfis versionáveis de hot folder (entrada, saída, sucesso, quarentena, fila RIP opcional)
 *  - Espera de estabilidade de escrita (tamanho + mtime constantes por `estabilidadeMs`)
 *  - Idempotência e deduplicação por `chaveEmissao` (SHA-256 do arquivo de entrada + perfil)
 *  - Roteamento automático por regras (JDF, JSON v1/v2 ou PDF multipágina / frente e verso / editorial)
 *  - Quarentena isolada com relatório JSON de causa raiz sem interromper os próximos arquivos da fila
 */
import { createHash } from 'node:crypto';
import { appendFile, copyFile, mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import './engine.js';
import './operacoes.js';
import './contrato-v2.js';
import './editorial.js';
import './gang.js';
import './conectores.js';
import { inspecionarPdf } from '../pdf/inspecionar.mjs';
import { emitirPacoteF3 } from './emissao.mjs';

const v2 = globalThis.FolhaContratoV2;
const editorialMod = globalThis.FolhaEditorialF2;
const conectoresMod = globalThis.FolhaConectoresF3;

export function criarPerfilHotFolder(config = {}) {
  const base = path.resolve(config.pastaBase || config.pastaEntrada || '.');
  const pastaEntrada = path.resolve(config.pastaEntrada || path.join(base, 'entrada'));
  const pastaSaida = path.resolve(config.pastaSaida || path.join(base, 'saida'));
  return {
    id: String(config.id || 'HF-PADRAO'),
    versao: String(config.versao || '1.0.0'),
    nome: String(config.nome || 'Hot Folder Padrão'),
    pastaEntrada,
    pastaSaida,
    pastaSucesso: path.resolve(config.pastaSucesso || path.join(pastaSaida, '_processados')),
    pastaQuarentena: path.resolve(config.pastaQuarentena || path.join(pastaSaida, '_quarentena')),
    pastaFilaRip: config.pastaFilaRip ? path.resolve(config.pastaFilaRip) : null,
    estabilidadeMs: Math.max(0, Number(config.estabilidadeMs ?? 1500)),
    moverEntrada: config.moverEntrada !== false,
    gerarJdf: config.gerarJdf !== false,
    gerarPpf: config.gerarPpf !== false,
    operador: String(config.operador || 'hotfolder'),
    regras: Array.isArray(config.regras) ? config.regras : [],
    opcoesPadrao: {
      sw: Number(config.opcoesPadrao?.sw ?? 328),
      sh: Number(config.opcoesPadrao?.sh ?? 478),
      bleed: Number(config.opcoesPadrao?.bleed ?? 3),
      margem: Number(config.opcoesPadrao?.margem ?? 5),
      pinca: Number(config.opcoesPadrao?.pinca ?? 12),
      pincaLado: config.opcoesPadrao?.pincaLado || 'bottom',
      qty: Number(config.opcoesPadrao?.qty ?? 500),
      padraoDobraEditorial: config.opcoesPadrao?.padraoDobraEditorial || 'F4-1'
    }
  };
}

export function avaliarEstabilidadeArquivo(infoStat, registroAnterior, agoraMs, estabilidadeMs) {
  const tamanho = Number(infoStat.size);
  const mtimeMs = Number(infoStat.mtimeMs);
  if (estabilidadeMs <= 0) {
    return { pronto: true, proximoRegistro: { tamanho, mtimeMs, estavelDesdeMs: agoraMs } };
  }
  if (!registroAnterior || registroAnterior.tamanho !== tamanho || registroAnterior.mtimeMs !== mtimeMs) {
    return { pronto: false, proximoRegistro: { tamanho, mtimeMs, estavelDesdeMs: agoraMs } };
  }
  const decorrido = agoraMs - registroAnterior.estavelDesdeMs;
  return {
    pronto: decorrido >= estabilidadeMs,
    proximoRegistro: registroAnterior
  };
}

export function extrairOsDoNome(nomeArquivo) {
  const m = String(nomeArquivo || '').match(/(\d{4}-\d{6})/);
  return m ? m[1] : null;
}

export function selecionarRegraHotFolder(perfil, contextoArquivo) {
  for (const regra of perfil.regras || []) {
    if (regra.extensao && regra.extensao.toLowerCase() !== contextoArquivo.extensao.toLowerCase()) continue;
    if (regra.padraoNome && !new RegExp(regra.padraoNome, 'i').test(contextoArquivo.nome)) continue;
    if (regra.minPaginas != null && (contextoArquivo.totalPaginas || 0) < regra.minPaginas) continue;
    if (regra.maxPaginas != null && (contextoArquivo.totalPaginas || 0) > regra.maxPaginas) continue;
    return regra;
  }
  return null;
}

async function lerLedger(pastaSaida) {
  const arq = path.join(pastaSaida, 'hotfolder-ledger.json');
  try {
    const raw = await readFile(arq, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { versao: 1, registros: {} };
  }
}

async function salvarLedger(pastaSaida, ledger) {
  await mkdir(pastaSaida, { recursive: true });
  const arq = path.join(pastaSaida, 'hotfolder-ledger.json');
  const tmp = `${arq}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tmp, JSON.stringify(ledger, null, 2) + '\n', 'utf8');
  await rename(tmp, arq);
}

async function registrarHistorico(pastaSaida, evento) {
  await mkdir(pastaSaida, { recursive: true });
  const arq = path.join(pastaSaida, 'historico-hotfolder.jsonl');
  await appendFile(arq, JSON.stringify(evento) + '\n', 'utf8');
}

async function arquivarEntrada(origem, pastaDestino, mover) {
  await mkdir(pastaDestino, { recursive: true });
  const base = path.basename(origem);
  const destino = path.join(pastaDestino, base);
  if (mover) {
    try {
      await rename(origem, destino);
    } catch {
      await copyFile(origem, destino);
    }
  } else {
    await copyFile(origem, destino);
  }
  return destino;
}

async function enviarParaQuarentena(perfil, caminhoArquivo, motivo, detalhes = {}) {
  const agora = new Date().toISOString();
  const destino = await arquivarEntrada(caminhoArquivo, perfil.pastaQuarentena, perfil.moverEntrada);
  const relErro = path.join(perfil.pastaQuarentena, `${path.basename(caminhoArquivo)}.erro.json`);
  const payload = {
    quarentena: true,
    perfilId: perfil.id,
    arquivo: path.basename(caminhoArquivo),
    caminhoQuarentena: destino,
    motivo,
    detalhes,
    registradoEm: agora
  };
  await writeFile(relErro, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  await registrarHistorico(perfil.pastaSaida, { tipo: 'quarentena', ...payload });
  return { status: 'quarentena', motivo, arquivo: path.basename(caminhoArquivo), relatorioErro: relErro };
}

function construirPlanoDePdf(perfil, caminhoPdf, inspecao, regra) {
  if (inspecao.protegido || inspecao.criptografado) {
    throw new Error('PDF protegido por senha/criptografia (/Encrypt); processamento bloqueado.');
  }
  if (!inspecao.paginas || !inspecao.paginas.length) {
    throw new Error('PDF sem páginas válidas para imposição.');
  }

  const p0 = inspecao.paginas[0];
  const caixaObj = p0.caixas?.trimBox || p0.caixas?.cropBox || p0.caixas?.mediaBox;
  const pw = Number((p0.dimensoesEfetivasMm?.w ?? caixaObj?.wMm ?? 0).toFixed(2));
  const ph = Number((p0.dimensoesEfetivasMm?.h ?? caixaObj?.hMm ?? 0).toFixed(2));
  if (!(pw > 0 && ph > 0)) throw new Error('PDF sem MediaBox/TrimBox legível.');
  const totalPaginas = inspecao.paginas.length;

  const nome = path.basename(caminhoPdf);
  const os = extrairOsDoNome(nome) || `2026-${String(Date.now()).slice(-6)}`;
  const op = { ...perfil.opcoesPadrao, ...(regra?.opcoes || {}) };
  const modo = regra?.modo || (totalPaginas >= 4 ? 'editorial' : 'avulsas');
  const fonte = {
    id: 'FNT-HF-01',
    uriRelativa: caminhoPdf,
    tipo: 'pdf',
    totalPaginas,
    estadoVinculo: 'ok'
  };

  if (modo === 'editorial') {
    return editorialMod.planejarEditorialF2({
      os,
      cliente: regra?.nome || perfil.nome,
      sw: op.sw,
      sh: op.sh,
      pw,
      ph,
      bleed: op.bleed,
      qty: op.qty,
      paginas: totalPaginas,
      padraoDobra: op.padraoDobraEditorial || 'F4-1',
      encadernacao: op.encadernacao || 'saddle',
      margem: op.margem,
      pinca: op.pinca,
      pincaLado: op.pincaLado,
      fontes: [fonte]
    });
  }

  const estilo = op.estiloTrabalho || (totalPaginas >= 2 ? 'sheetwise' : 'single');
  const paginas = [{ id: 'PG-0001', indiceLeitura: 1, tipo: 'conteudo', fonteId: fonte.id, paginaFonte: 1, caixaUtil: 'TrimBox' }];
  if (estilo !== 'single' && totalPaginas >= 2) {
    paginas.push({ id: 'PG-0002', indiceLeitura: 2, tipo: 'conteudo', fonteId: fonte.id, paginaFonte: 2, caixaUtil: 'TrimBox' });
  }
  return v2.planejarPilotoF1({
    os,
    cliente: regra?.nome || perfil.nome,
    sw: op.sw,
    sh: op.sh,
    pw,
    ph,
    bleed: op.bleed,
    qty: op.qty,
    estiloTrabalho: estilo,
    margem: op.margem,
    pinca: op.pinca,
    pincaLado: op.pincaLado,
    fontes: [fonte],
    paginas,
    marcas: { registro: true, barra: Boolean(op.barra) }
  });
}

export async function processarArquivoHotFolder(perfil, caminhoArquivo, opcoes = {}) {
  const nome = path.basename(caminhoArquivo);
  const ext = path.extname(nome).toLowerCase();
  const buf = await readFile(caminhoArquivo);
  const hashEntrada = createHash('sha256').update(buf).digest('hex');
  const chaveEmissao = `${perfil.id}:${perfil.versao}:${hashEntrada.slice(0, 16)}`;

  const ledger = await lerLedger(perfil.pastaSaida);
  if (!opcoes.forcarReprocessamento && ledger.registros[chaveEmissao]) {
    const destinoDup = await arquivarEntrada(caminhoArquivo, perfil.pastaSucesso, perfil.moverEntrada);
    const eventoDup = {
      tipo: 'duplicado_idempotente',
      perfilId: perfil.id,
      arquivo: nome,
      chaveEmissao,
      registroAnterior: ledger.registros[chaveEmissao],
      arquivadoEm: destinoDup,
      registradoEm: new Date().toISOString()
    };
    await registrarHistorico(perfil.pastaSaida, eventoDup);
    return { status: 'duplicado_idempotente', chaveEmissao, registroAnterior: ledger.registros[chaveEmissao] };
  }

  let planoV2;
  let regraAplicada = null;
  try {
    if (ext === '.jdf' || ext === '.xml') {
      regraAplicada = selecionarRegraHotFolder(perfil, { nome, extensao: ext, totalPaginas: 0 });
      planoV2 = conectoresMod.importarJdf(buf.toString('utf8'), { osPadrao: extrairOsDoNome(nome) || undefined });
    } else if (ext === '.json') {
      regraAplicada = selecionarRegraHotFolder(perfil, { nome, extensao: ext, totalPaginas: 0 });
      const dados = JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, ''));
      if (dados.versaoContrato === 2) planoV2 = dados;
      else if (dados.versaoContrato === 1) planoV2 = v2.migrarPlanoV1(dados, { os: extrairOsDoNome(nome) || '2026-000001' }).plano;
      else throw new Error('JSON sem contrato Folha v1/v2 reconhecido.');
    } else if (ext === '.pdf') {
      const insp = await inspecionarPdf(buf);
      regraAplicada = selecionarRegraHotFolder(perfil, { nome, extensao: ext, totalPaginas: insp.paginas?.length || 0 });
      planoV2 = construirPlanoDePdf(perfil, caminhoArquivo, insp, regraAplicada);
    } else {
      return enviarParaQuarentena(perfil, caminhoArquivo, `Extensão não suportada na pasta monitorada: ${ext || '(sem extensão)'}`);
    }
  } catch (erro) {
    return enviarParaQuarentena(perfil, caminhoArquivo, erro.message || String(erro), { estagio: 'leitura_ou_planejamento' });
  }

  if (!planoV2 || !planoV2.materializavel) {
    return enviarParaQuarentena(perfil, caminhoArquivo, 'Plano calculado não materializável ou bloqueado por diagnóstico crítico.', {
      diagnosticos: planoV2?.diagnosticos || []
    });
  }

  const osLimpa = planoV2.trabalho.os.replace(/[^A-Za-z0-9_-]/g, '_');
  const pastaJob = path.join(perfil.pastaSaida, `${osLimpa}_${hashEntrada.slice(0, 8)}`);
  const resEmissao = await emitirPacoteF3(planoV2, pastaJob, {
    chaveEmissao,
    operador: perfil.operador,
    gerarJdf: perfil.gerarJdf,
    gerarPpf: perfil.gerarPpf,
    pastaFilaRip: perfil.pastaFilaRip,
    permitirProvaIdentificada: Boolean(opcoes.permitirProvaIdentificada)
  });

  if (!resEmissao.ok) {
    return enviarParaQuarentena(perfil, caminhoArquivo, `Falha na emissão no estágio ${resEmissao.estagio}.`, {
      validacao: resEmissao.validacao,
      verificacaoPdf: resEmissao.verificacaoPdf
    });
  }

  const destinoOk = await arquivarEntrada(caminhoArquivo, perfil.pastaSucesso, perfil.moverEntrada);
  const registro = {
    chaveEmissao,
    os: planoV2.trabalho.os,
    revisao: planoV2.trabalho.revisao,
    hashEntrada,
    hashPlano: planoV2.trabalho.hashPlano,
    regra: regraAplicada?.id || null,
    pastaJob,
    arquivadoEm: destinoOk,
    totalArquivosGerados: resEmissao.arquivos.length,
    emitidoEm: resEmissao.manifesto.emitidoEm
  };
  ledger.registros[chaveEmissao] = registro;
  await salvarLedger(perfil.pastaSaida, ledger);
  await registrarHistorico(perfil.pastaSaida, { tipo: 'processado', perfilId: perfil.id, arquivo: nome, ...registro });

  return { status: 'processado', registro, emissao: resEmissao };
}

export async function executarCicloHotFolder(perfil, estadoMemoria = new Map(), opcoes = {}) {
  await mkdir(perfil.pastaEntrada, { recursive: true });
  await mkdir(perfil.pastaSaida, { recursive: true });
  const agoraMs = opcoes.agoraMs ?? Date.now();
  const entradas = await readdir(perfil.pastaEntrada, { withFileTypes: true });

  const resultado = {
    processados: [],
    duplicados: [],
    quarentena: [],
    aguardandoEstabilidade: []
  };
  const presentes = new Set();

  for (const ent of entradas) {
    if (!ent.isFile()) continue;
    if (ent.name.startsWith('.') || ent.name.includes('.tmp-')) continue;
    const caminho = path.join(perfil.pastaEntrada, ent.name);
    presentes.add(caminho);

    let st;
    try { st = await stat(caminho); } catch { continue; }
    const est = avaliarEstabilidadeArquivo(st, estadoMemoria.get(caminho), agoraMs, perfil.estabilidadeMs);
    estadoMemoria.set(caminho, est.proximoRegistro);
    if (!est.pronto) {
      resultado.aguardandoEstabilidade.push(ent.name);
      continue;
    }

    const r = await processarArquivoHotFolder(perfil, caminho, opcoes);
    estadoMemoria.delete(caminho);
    if (r.status === 'processado') resultado.processados.push(r);
    else if (r.status === 'duplicado_idempotente') resultado.duplicados.push(r);
    else resultado.quarentena.push(r);
  }

  for (const chave of Array.from(estadoMemoria.keys())) {
    if (!presentes.has(chave)) estadoMemoria.delete(chave);
  }
  return resultado;
}

export function iniciarMonitoramentoHotFolder(perfil, opcoes = {}) {
  const intervaloMs = Math.max(200, Number(opcoes.intervaloMs ?? 1000));
  const estado = new Map();
  let rodando = false;
  const timer = setInterval(async () => {
    if (rodando) return;
    rodando = true;
    try {
      const ciclo = await executarCicloHotFolder(perfil, estado, opcoes);
      if (typeof opcoes.aoCiclo === 'function') opcoes.aoCiclo(ciclo);
    } catch (erro) {
      if (typeof opcoes.aoErro === 'function') opcoes.aoErro(erro);
    } finally {
      rodando = false;
    }
  }, intervaloMs);
  if (typeof timer.unref === 'function') timer.unref();
  return {
    estado,
    parar() { clearInterval(timer); }
  };
}
