#!/usr/bin/env node
/**
 * CLI industrial Fase F4:
 *  - Migrar recurso legado Kodak Preps (.tpl, .job, .smk, .pjtf) para Folha v2 / Biblioteca JSON
 *  - Planejar rotativa multibobina (--rotativa) ou mosaico de mídia (--mosaico)
 *  - Emitir pacote F4 completo (--emitir-f4) com JDF, CIP3 PPF, PostScript e submissão JMF opcional
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import '../core/producao/folha/engine.js';
import '../core/producao/folha/operacoes.js';
import '../core/producao/folha/contrato-v2.js';
import '../core/producao/folha/industrial.js';
import '../core/producao/folha/legado.js';
import { emitirPacoteF4 } from '../core/producao/folha/emissao.mjs';

const args = process.argv.slice(2);
function flag(nome, padrao = null) {
  const i = args.indexOf(nome);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : padrao;
}

const arqLegado = flag('--importar-legado');
if (arqLegado) {
  const raw = await readFile(arqLegado, 'utf8');
  const res = globalThis.FolhaLegadoF4.detectarEImportarLegado(path.basename(arqLegado), raw);
  const saida = flag('--saida-json');
  const txt = JSON.stringify(res, null, 2) + '\n';
  if (saida) await writeFile(saida, txt, 'utf8');
  else process.stdout.write(txt);
  process.exit(0);
}

const arqPlano = flag('--emitir-f4');
const pastaSaida = flag('--saida');
if (arqPlano && pastaSaida) {
  const planoV2 = JSON.parse(await readFile(arqPlano, 'utf8'));
  const res = await emitirPacoteF4(planoV2, pastaSaida, { gerarPostScript: true });
  console.log(JSON.stringify({
    ok: res.ok,
    pastaSaida: res.pastaSaida,
    conectoresGerados: res.conectoresGerados,
    totalArquivos: res.arquivos.length
  }, null, 2));
  process.exit(res.ok ? 0 : 2);
}

console.error('Uso: node tools/conectar-f4.mjs --importar-legado <arquivo.tpl|.job|.smk|.pjtf> [--saida-json <out.json>] | --emitir-f4 <plano-v2.json> --saida <dir>');
process.exit(1);
