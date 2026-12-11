/**
 * Fase F4 · Conector de Fluxo de Pré-impressão / JMF 1.5 / Prinergy-compatível (R19).
 * Node.js puro, zero dependências externas, reusa parser XML seguro sem XXE de conectores.js.
 */
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import './engine.js';
import './operacoes.js';
import './contrato-v2.js';
import './conectores.js';

const conectoresMod = globalThis.FolhaConectoresF3;

function escXml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buscarNos(no, tag, acc = []) {
  if (!no) return acc;
  if (no.tag === tag) acc.push(no);
  for (const ch of no.children || []) buscarNos(ch, tag, acc);
  return acc;
}

export function criarMensagemJmfSubmitQueueEntry({
  idMensagem,
  os,
  urlJdf,
  prioridade = 50,
  remetente = 'DesignProd_Folha',
  agora
}) {
  const ts = agora || new Date().toISOString();
  const cmdId = idMensagem || `CMD_${String(os || 'JOB').replace(/[^A-Za-z0-9_]/g, '_')}_${Date.now()}`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<JMF xmlns="http://www.CIP4.org/JDFSchema_1_1" SenderID="${escXml(remetente)}" TimeStamp="${escXml(ts)}" Version="1.5">`,
    `  <Command ID="${escXml(cmdId)}" Type="SubmitQueueEntry" xsi:type="CommandSubmitQueueEntry" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`,
    `    <QueueSubmissionParams URL="${escXml(urlJdf)}" Priority="${Math.max(1, Math.min(100, Number(prioridade) || 50))}" ReturnJMF="file://respostas-jmf" />`,
    '  </Command>',
    '</JMF>',
    ''
  ].join('\n');
}

export function criarMensagemJmfQueryQueueStatus({ idMensagem, queueEntryId = null, remetente = 'DesignProd_Folha', agora } = {}) {
  const ts = agora || new Date().toISOString();
  const qId = idMensagem || `QRY_${Date.now()}`;
  const filtro = queueEntryId ? `<QueueFilter QueueEntryID="${escXml(queueEntryId)}" />` : '<QueueFilter />';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<JMF xmlns="http://www.CIP4.org/JDFSchema_1_1" SenderID="${escXml(remetente)}" TimeStamp="${escXml(ts)}" Version="1.5">`,
    `  <Query ID="${escXml(qId)}" Type="QueueStatus">`,
    `    ${filtro}`,
    '  </Query>',
    '</JMF>',
    ''
  ].join('\n');
}

export function parseMensagemJmf(xmlJmf) {
  const raiz = conectoresMod.parseXmlSeguro(xmlJmf);
  if (raiz.tag !== 'JMF') {
    throw new Error(`Mensagem JMF inválida: raiz esperada <JMF>, recebida <${raiz.tag}>.`);
  }
  const respostas = buscarNos(raiz, 'Response');
  const sinais = buscarNos(raiz, 'Signal');
  const entradas = buscarNos(raiz, 'QueueEntry').map(qe => ({
    queueEntryId: qe.attrs.QueueEntryID || null,
    jobId: qe.attrs.JobID || null,
    status: qe.attrs.Status || 'Unknown',
    prioridade: qe.attrs.Priority ? Number(qe.attrs.Priority) : null,
    url: qe.attrs.URL || null
  }));
  const comentarios = buscarNos(raiz, 'Comment').map(c => c.text).filter(Boolean);
  const notificacoes = buscarNos(raiz, 'Notification').map(n => ({
    classe: n.attrs.Class || 'Information',
    tipo: n.attrs.Type || '',
    texto: buscarNos(n, 'Comment').map(c => c.text).join(' ').trim() || n.text
  }));

  const primeiraResp = respostas[0] || sinais[0] || null;
  return {
    senderId: raiz.attrs.SenderID || null,
    timeStamp: raiz.attrs.TimeStamp || null,
    version: raiz.attrs.Version || '1.5',
    tipoMensagem: respostas.length ? 'Response' : (sinais.length ? 'Signal' : 'Command'),
    returnCode: primeiraResp?.attrs?.ReturnCode !== undefined ? Number(primeiraResp.attrs.ReturnCode) : 0,
    refId: primeiraResp?.attrs?.refID || null,
    entradas,
    notificacoes,
    comentarios
  };
}

export function criarConectorFluxo(config = {}) {
  const pastaBase = path.resolve(config.pastaBase || '.');
  return {
    id: String(config.id || 'FLUXO-PRINERGY'),
    nome: String(config.nome || 'Fluxo JMF / Prinergy-compatível'),
    pastaEntradaJmf: path.resolve(config.pastaEntradaJmf || path.join(pastaBase, 'jmf-entrada')),
    pastaRespostasJmf: path.resolve(config.pastaRespostasJmf || path.join(pastaBase, 'jmf-respostas')),
    pastaEstado: path.resolve(config.pastaEstado || path.join(pastaBase, 'estado-fluxo')),
    remetente: String(config.remetente || 'DesignProd_Folha'),
    transporteHttp: typeof config.transporteHttp === 'function' ? config.transporteHttp : null,
    homologacaoFluxo: config.servidorHomologado ? 'homologado' : 'pendente_servidor_grafica'
  };
}

async function lerEstadoFluxo(conector) {
  const arq = path.join(conector.pastaEstado, 'fluxo-estado.json');
  try {
    return JSON.parse(await readFile(arq, 'utf8'));
  } catch {
    return { versao: 1, submissoes: {} };
  }
}

async function salvarEstadoFluxo(conector, estado) {
  await mkdir(conector.pastaEstado, { recursive: true });
  const arq = path.join(conector.pastaEstado, 'fluxo-estado.json');
  const tmp = `${arq}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tmp, JSON.stringify(estado, null, 2) + '\n', 'utf8');
  await rename(tmp, arq);
}

export async function submeterTrabalhoFluxo(conector, { os, caminhoJdf, prioridade = 50, agora }) {
  const ts = agora || new Date().toISOString();
  const queueEntryId = `QE_${String(os || 'JOB').replace(/[^A-Za-z0-9_]/g, '_')}_${Date.now()}`;
  const urlJdf = `file://${path.resolve(caminhoJdf)}`;
  const xmlSubmit = criarMensagemJmfSubmitQueueEntry({
    idMensagem: queueEntryId,
    os,
    urlJdf,
    prioridade,
    remetente: conector.remetente,
    agora: ts
  });

  await mkdir(conector.pastaEntradaJmf, { recursive: true });
  await mkdir(conector.pastaRespostasJmf, { recursive: true });
  const arqJmf = path.join(conector.pastaEntradaJmf, `${queueEntryId}_submit.jmf`);
  await writeFile(arqJmf, xmlSubmit, 'utf8');

  let respostaImediata = null;
  if (conector.transporteHttp) {
    const rawResp = await conector.transporteHttp(xmlSubmit, { tipo: 'SubmitQueueEntry', queueEntryId });
    if (typeof rawResp === 'string' && rawResp.trim()) respostaImediata = parseMensagemJmf(rawResp);
  }

  const estado = await lerEstadoFluxo(conector);
  const registro = {
    queueEntryId,
    os,
    caminhoJdf: path.resolve(caminhoJdf),
    arquivoSubmitJmf: arqJmf,
    statusAtual: respostaImediata?.entradas?.[0]?.status || 'Submitted',
    homologacaoFluxo: conector.homologacaoFluxo,
    historico: [{ status: 'Submitted', em: ts, detalhe: 'Mensagem JMF SubmitQueueEntry gravada.' }]
  };
  if (respostaImediata?.entradas?.[0]) {
    registro.historico.push({ status: respostaImediata.entradas[0].status, em: ts, detalhe: 'Resposta imediata do transporte.' });
  }
  estado.submissoes[queueEntryId] = registro;
  await salvarEstadoFluxo(conector, estado);
  return registro;
}

export async function consultarEAtualizarStatusFluxo(conector, queueEntryId) {
  const estado = await lerEstadoFluxo(conector);
  const reg = estado.submissoes[queueEntryId];
  if (!reg) throw new Error(`Submissão ${queueEntryId} não encontrada no estado do fluxo.`);

  const arquivosResp = await readdir(conector.pastaRespostasJmf).catch(() => []);
  const eventosLidos = [];
  for (const nome of arquivosResp.sort()) {
    if (!/\.(jmf|xml)$/i.test(nome)) continue;
    const raw = await readFile(path.join(conector.pastaRespostasJmf, nome), 'utf8');
    const parsed = parseMensagemJmf(raw);
    const bateRef = parsed.refId === queueEntryId;
    const entradas = parsed.entradas.filter(e => e.queueEntryId === queueEntryId || e.jobId === reg.os || bateRef);
    for (const ent of entradas) {
      eventosLidos.push({
        arquivo: nome,
        status: ent.status,
        returnCode: parsed.returnCode,
        notificacoes: parsed.notificacoes,
        em: parsed.timeStamp || new Date().toISOString()
      });
    }
  }

  if (eventosLidos.length) {
    for (const ev of eventosLidos) {
      const jaRegistrado = reg.historico.some(h => h.arquivo === ev.arquivo && h.status === ev.status);
      if (!jaRegistrado) {
        reg.historico.push({
          status: ev.status,
          em: ev.em,
          arquivo: ev.arquivo,
          returnCode: ev.returnCode,
          detalhe: ev.notificacoes.map(n => n.texto).filter(Boolean).join('; ') || `Retorno JMF (${ev.status})`
        });
      }
      reg.statusAtual = ev.status;
    }
    await salvarEstadoFluxo(conector, estado);
  }
  return reg;
}
