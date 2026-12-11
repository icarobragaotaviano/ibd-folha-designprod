#!/usr/bin/env node
/**
 * CLI local de inspeção, verificação de PDF de produção e geração de amostras F0.
 *
 * Uso:
 *   node tools/verificar-pdf.mjs --inspecionar <arquivo.pdf>
 *   node tools/verificar-pdf.mjs --verificar <arquivo.pdf> [--plano <plano-v2.json>] [--spot <nome>] [--exigir-registro]
 *   node tools/verificar-pdf.mjs --gerar-amostras <pasta-destino>
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { inspecionarPdf, verificarPdfProducao } from '../core/producao/pdf/inspecionar.mjs';
import { gerarPdfT04Assimetrico, gerarPdfT05Multipagina, gerarPdfT06Producao } from '../core/producao/pdf/sintetico.mjs';

function lerArgs(argv) {
  const args = { _: [], spots: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--inspecionar') args.inspecionar = argv[++i];
    else if (a === '--verificar') args.verificar = argv[++i];
    else if (a === '--plano') args.plano = argv[++i];
    else if (a === '--gerar-amostras') args.gerarAmostras = argv[++i];
    else if (a === '--spot') args.spots.push(argv[++i]);
    else if (a === '--exigir-registro') args.exigirRegistro = true;
    else if (a === '--exigir-sobreimpressao') args.exigirSobreimpressao = true;
    else if (a === '--perfil-pdfx') args.perfilPdfX = argv[++i];
    else args._.push(a);
  }
  return args;
}

const args = lerArgs(process.argv.slice(2));

try {
  if (args.gerarAmostras) {
    const dir = path.resolve(args.gerarAmostras);
    await mkdir(dir, { recursive: true });
    const arquivos = [
      ['T04-cartao-frente-verso-assimetrico.pdf', gerarPdfT04Assimetrico()],
      ['T05-multipagina-caixas-deslocadas.pdf', gerarPdfT05Multipagina()],
      ['T06-producao-cmyk-spot-overprint.pdf', gerarPdfT06Producao()]
    ];
    for (const [nome, buf] of arquivos) {
      await writeFile(path.join(dir, nome), buf);
    }
    process.stdout.write(JSON.stringify({ ok: true, pasta: dir, arquivos: arquivos.map(a => a[0]) }, null, 2) + '\n');
  } else if (args.inspecionar) {
    const res = await inspecionarPdf(args.inspecionar);
    process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    if (res.protegido) process.exitCode = 1;
  } else if (args.verificar) {
    const opcoes = {
      tintasEspeciaisEsperadas: args.spots,
      exigirRegistro: Boolean(args.exigirRegistro),
      exigirSobreimpressao: Boolean(args.exigirSobreimpressao),
      perfilPdfX: args.perfilPdfX || null
    };
    if (args.plano) {
      const plano = JSON.parse((await readFile(args.plano, 'utf8')).replace(/^\uFEFF/, ''));
      const forma = plano.formas?.[0];
      if (forma) {
        opcoes.paginasEsperadas = forma.faces?.length || undefined;
        opcoes.dimensoesEsperadasMm = { w: forma.dimensoes.sw, h: forma.dimensoes.sh };
      }
    }
    const relatorio = await verificarPdfProducao(args.verificar, opcoes);
    process.stdout.write(JSON.stringify(relatorio, null, 2) + '\n');
    if (relatorio.bloqueiaProducao) process.exitCode = 1;
  } else {
    process.stderr.write(
      'Uso:\n' +
      '  node tools/verificar-pdf.mjs --inspecionar <arquivo.pdf>\n' +
      '  node tools/verificar-pdf.mjs --verificar <arquivo.pdf> [--plano <plano-v2.json>]\n' +
      '  node tools/verificar-pdf.mjs --gerar-amostras <pasta-destino>\n'
    );
    process.exitCode = 1;
  }
} catch (erro) {
  process.stderr.write(`verificar-pdf: ${erro.message}\n`);
  process.exitCode = 1;
}
