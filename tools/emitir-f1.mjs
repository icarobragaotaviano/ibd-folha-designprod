#!/usr/bin/env node
/**
 * CLI do Piloto F1: planeja a partir de JSON de configuração ou plano v1/v2,
 * gera relatório HTML/SVG, manifesto de emissão atômica e verifica PDF exportado.
 *
 * Uso:
 *   node tools/emitir-f1.mjs --config <config.json> --saida <pasta> [--pdf <arquivo.pdf>] [--spot <nome>]
 */
import { readFile } from 'node:fs/promises';
import '../core/producao/folha/engine.js';
import '../core/producao/folha/operacoes.js';
import '../core/producao/folha/contrato-v2.js';
import { emitirPacoteF1 } from '../core/producao/folha/emissao.mjs';

const v2 = globalThis.FolhaContratoV2;

const argv = process.argv.slice(2);
const args = { spots: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--config') args.config = argv[++i];
  else if (a === '--saida') args.saida = argv[++i];
  else if (a === '--pdf') args.pdf = argv[++i];
  else if (a === '--ai') args.ai = argv[++i];
  else if (a === '--spot') args.spots.push(argv[++i]);
  else if (a === '--preset') args.preset = argv[++i];
  else if (a === '--prova') args.prova = true;
}

if (!args.config || !args.saida) {
  process.stderr.write('Uso: node tools/emitir-f1.mjs --config <config-ou-plano.json> --saida <pasta> [--pdf <arquivo.pdf>] [--spot <nome>]\n');
  process.exit(1);
}

try {
  const entrada = JSON.parse((await readFile(args.config, 'utf8')).replace(/^\uFEFF/, ''));
  let plano;
  if (entrada.versaoContrato === 2) plano = entrada;
  else if (entrada.versaoContrato === 1) plano = v2.migrarPlanoV1(entrada).plano;
  else plano = v2.planejarPilotoF1(entrada);

  const res = await emitirPacoteF1(plano, args.saida, {
    pdfExportado: args.pdf || null,
    aiMestre: args.ai || null,
    tintasEspeciaisEsperadas: args.spots,
    presetPdf: args.preset || null,
    permitirProvaIdentificada: Boolean(args.prova)
  });

  process.stdout.write(JSON.stringify(res, null, 2) + '\n');
  if (!res.ok) process.exitCode = 1;
} catch (erro) {
  process.stderr.write(`emitir-f1: ${erro.message}\n`);
  process.exitCode = 1;
}
