#!/usr/bin/env node
/**
 * CLI de conectores industriais Fase F3 (JDF CIP4, CIP3 PPF 3.0, dobradeira e pacote completo F3).
 *
 * Uso:
 *   node tools/conectar-f3.mjs --plano plano-v2.json --saida ./pacote-f3 [--fila-rip ./rip]
 *   node tools/conectar-f3.mjs --importar-jdf entrada.jdf --saida-json plano-v2.json
 */
import { readFile, writeFile } from 'node:fs/promises';
import '../core/producao/folha/engine.js';
import '../core/producao/folha/operacoes.js';
import '../core/producao/folha/contrato-v2.js';
import '../core/producao/folha/conectores.js';
import { emitirPacoteF3 } from '../core/producao/folha/emissao.mjs';

const args = process.argv.slice(2);
function flag(nome, padrao = null) {
  const i = args.indexOf(nome);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : padrao;
}

const jdfEntrada = flag('--importar-jdf');
if (jdfEntrada) {
  const xml = await readFile(jdfEntrada, 'utf8');
  const plano = globalThis.FolhaConectoresF3.importarJdf(xml);
  const saidaJson = flag('--saida-json');
  const txt = JSON.stringify(plano, null, 2) + '\n';
  if (saidaJson) await writeFile(saidaJson, txt, 'utf8');
  else process.stdout.write(txt);
  process.exit(0);
}

const arqPlano = flag('--plano');
const pastaSaida = flag('--saida');
if (!arqPlano || !pastaSaida) {
  console.error('Uso: node tools/conectar-f3.mjs --plano <plano-v2.json> --saida <dir> [--fila-rip <dir>]');
  process.exit(1);
}

const planoV2 = JSON.parse(await readFile(arqPlano, 'utf8'));
const res = await emitirPacoteF3(planoV2, pastaSaida, {
  pastaFilaRip: flag('--fila-rip', null),
  pdfExportado: flag('--pdf', null)
});
console.log(JSON.stringify({
  ok: res.ok,
  estagio: res.estagio,
  pastaSaida: res.pastaSaida,
  conectoresGerados: res.conectoresGerados || [],
  totalArquivos: (res.arquivos || []).length
}, null, 2));
if (!res.ok) process.exit(2);
