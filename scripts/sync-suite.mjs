#!/usr/bin/env node
/**
 * Sincroniza os apps web da Suíte IBD (Folha, Numera Bloco e DesignProd)
 * para public/suite/{folha,numera-bloco,designprod}/, mantendo os pacotes
 * em packages/* como fonte única de verdade.
 */
import { execFileSync } from 'node:child_process'
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SUITE_OUT = path.join(ROOT, 'public', 'suite')

const SKIP_STATIC_ENTRIES = new Set([
  '.git',
  '.github',
  '.gitignore',
  '.gitattributes',
  'node_modules',
  'docs',
  'tests',
  'package.json',
  'package-lock.json',
  'vercel.json',
  'README.md',
])

const TEXT_EXTENSIONS = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.json'])

async function copyStaticPackage(srcDir, destDir) {
  await mkdir(destDir, { recursive: true })
  const entries = await readdir(srcDir, { withFileTypes: true })
  let count = 0
  for (const entry of entries) {
    if (SKIP_STATIC_ENTRIES.has(entry.name)) continue
    const from = path.join(srcDir, entry.name)
    const to = path.join(destDir, entry.name)
    await cp(from, to, { recursive: true, force: true })
    count++
  }
  return count
}

function rewriteDesignProdRootPaths(content) {
  const prefix = '/suite/designprod'
  return content
    .replaceAll('href="/apps/', `href="${prefix}/apps/`)
    .replaceAll('<base href="/apps/', `<base href="${prefix}/apps/`)
    .replaceAll('"/apps/', `"${prefix}/apps/`)
    .replaceAll("'/apps/", `'${prefix}/apps/`)
    .replaceAll('`/apps/', `\`${prefix}/apps/`)
    .replaceAll('href="/downloads/', `href="${prefix}/downloads/`)
    .replaceAll('"/downloads/', `"${prefix}/downloads/`)
    .replaceAll("'/downloads/", `'${prefix}/downloads/`)
    .replaceAll('href="/arquivos/', `href="${prefix}/arquivos/`)
    .replaceAll('"/arquivos/', `"${prefix}/arquivos/`)
    .replaceAll("'/arquivos/", `'${prefix}/arquivos/`)
    .replaceAll('href="/scripts/', `href="${prefix}/scripts/`)
    .replaceAll('"/scripts/', `"${prefix}/scripts/`)
    .replaceAll('href="/tutoriais/', `href="${prefix}/tutoriais/`)
    .replaceAll('"/tutoriais/', `"${prefix}/tutoriais/`)
    .replaceAll('`/tutoriais/', `\`${prefix}/tutoriais/`)
    .replaceAll('"/ibd-theme.css"', `"${prefix}/ibd-theme.css"`)
    .replaceAll('"/guias.css"', `"${prefix}/guias.css"`)
    .replaceAll('"/guias.js"', `"${prefix}/guias.js"`)
    .replaceAll('"/ibd-apps-launcher.js"', `"${prefix}/ibd-apps-launcher.js"`)
}

async function rewriteDesignProdTree(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  let rewritten = 0
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      rewritten += await rewriteDesignProdTree(full)
      continue
    }
    if (!TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue
    const raw = await readFile(full, 'utf8')
    const next = rewriteDesignProdRootPaths(raw)
    if (next !== raw) {
      await writeFile(full, next, 'utf8')
      rewritten++
    }
  }
  return rewritten
}

async function main() {
  await rm(SUITE_OUT, { recursive: true, force: true })
  await mkdir(SUITE_OUT, { recursive: true })

  // 1. Folha v6
  const folhaSrc = path.join(ROOT, 'packages', 'folha')
  const folhaDest = path.join(SUITE_OUT, 'folha')
  const folhaCount = await copyStaticPackage(folhaSrc, folhaDest)

  // 2. Numera Bloco
  const numeraSrc = path.join(ROOT, 'packages', 'numera-bloco')
  const numeraDest = path.join(SUITE_OUT, 'numera-bloco')
  const numeraCount = await copyStaticPackage(numeraSrc, numeraDest)

  // 3. DesignProd (build da vitrine + painel UXP/CEP + apps Nobel)
  const designprodDir = path.join(ROOT, 'packages', 'designprod')
  execFileSync(process.execPath, [path.join(designprodDir, 'tools', 'build-site.mjs')], {
    cwd: designprodDir,
    stdio: 'inherit',
  })

  const designprodSiteOut = path.join(designprodDir, 'site', 'publico')
  await stat(path.join(designprodSiteOut, 'index.html'))
  const designprodDest = path.join(SUITE_OUT, 'designprod')
  await cp(designprodSiteOut, designprodDest, { recursive: true, force: true })
  const rewrittenFiles = await rewriteDesignProdTree(designprodDest)

  console.log(
    `[suite:sync] OK — folha (${folhaCount} itens), numera-bloco (${numeraCount} itens), designprod (${rewrittenFiles} arquivos ajustados para /suite/designprod).`,
  )
}

await main()
