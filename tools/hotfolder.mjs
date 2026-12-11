#!/usr/bin/env node
/**
 * CLI de Pastas Monitoradas / Hot Folders (Fase F3 · R12).
 *
 * Uso:
 *   node tools/hotfolder.mjs --entrada ./inbox --saida ./outbox [--uma-vez] [--estabilidade-ms 1500] [--fila-rip ./rip]
 */
import { criarPerfilHotFolder, executarCicloHotFolder, iniciarMonitoramentoHotFolder } from '../core/producao/folha/hotfolder.mjs';

const args = process.argv.slice(2);
function flag(nome, padrao = null) {
  const i = args.indexOf(nome);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : padrao;
}

const entrada = flag('--entrada');
const saida = flag('--saida');
if (!entrada || !saida) {
  console.error('Uso: node tools/hotfolder.mjs --entrada <dir> --saida <dir> [--uma-vez] [--estabilidade-ms 1500] [--fila-rip <dir>]');
  process.exit(1);
}

const perfil = criarPerfilHotFolder({
  id: flag('--id', 'HF-CLI'),
  nome: flag('--nome', 'Hot Folder CLI'),
  pastaEntrada: entrada,
  pastaSaida: saida,
  pastaFilaRip: flag('--fila-rip', null),
  estabilidadeMs: Number(flag('--estabilidade-ms', args.includes('--uma-vez') ? '0' : '1500'))
});

if (args.includes('--uma-vez')) {
  const res = await executarCicloHotFolder(perfil);
  console.log(JSON.stringify(res, null, 2));
} else {
  console.log(`Monitorando ${perfil.pastaEntrada} -> ${perfil.pastaSaida} (estabilidade ${perfil.estabilidadeMs} ms)…`);
  iniciarMonitoramentoHotFolder(perfil, {
    intervaloMs: Number(flag('--intervalo-ms', '1000')),
    aoCiclo(c) {
      if (c.processados.length || c.duplicados.length || c.quarentena.length) {
        console.log(JSON.stringify(c));
      }
    },
    aoErro(e) { console.error('[hotfolder]', e.message); }
  });
}
