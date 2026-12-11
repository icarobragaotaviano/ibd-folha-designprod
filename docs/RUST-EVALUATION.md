# Avaliação Arquitetural: Rust (WASM / Native) vs TypeScript no `ibd-folha-designprod` (Vercel)

Este documento analisa objetivamente quais módulos do **Folha DesignProd** se beneficiam de **Rust** (especialmente compilado para **WebAssembly em Web Worker no navegador**) e quais **não são vantajosos** em Rust considerando a arquitetura Next.js 16 + React 19 + Konva + Vercel.

---

## Resumo Executivo

| Camada | Veredito | Onde roda | Motivo principal |
|---|---|---|---|
| **PDF/X, CMYK, ICC, Flate & Subsetting TTF em escala** | **Vale muito em Rust → WASM** | Browser (Web Worker) | 10×–30× mais rápido, menor consumo de RAM em folhas de alta resolução e viabiliza PDF/X-1a/CMYK real sem estourar limites da Vercel |
| **Otimizador Multi-SKU / Nesting 2D Irregular** | **Vale em Rust → WASM** | Browser (Web Worker) | Busca combinatória / guilhotina multi-SKU para 10–50 artes diferentes é CPU-bound puro |
| **Filtros raster 300 DPI / Upscale / Inpaint / Quantizador GIF** | **Vale em Rust → WASM (SIMD)** | Browser (Web Worker) | Loops pesados pixel a pixel em `Uint8ClampedArray` ficam 5×–20× mais rápidos com SIMD/WASM |
| **UI React, Estado Zustand, Konva Stage** | **NÃO vale em Rust** | Browser (Main thread) | Overhead de serialização JS↔WASM e perda da produtividade/ecossistema React + Konva |
| **API Routes Vercel (`/api/**`, Prisma, Auth, IA, Stock)** | **NÃO vale em Rust** | Vercel Serverless | 100% I/O-bound (latência de Postgres e HTTP externo domina); binários nativos complicam bundle e limites de 50 MB |
| **Imposição single-SKU atual (`src/lib/imposition/engine.js`)** | **NÃO vale reescrever agora** | Browser / Node | Já executa em `< 1 ms` no V8 com zero dependências |
| **Exportação de Vídeo (`src/lib/video-export.ts`)** | **NÃO vale em Rust** | Browser | Já utiliza `WebCodecs` acelerado por hardware do navegador |

---

## 1. O que **VALE A PENA** migrar ou implementar em Rust (via WASM no cliente)

### 1.1 Pipeline Avançado de PDF Gráfico & CMYK (`src/lib/pdf/*`, `src/lib/imposition/imposed-pdf.ts`)
- **Situação atual:** `PdfWriter` (`src/lib/pdf/pdf-writer.ts`) e `VectorPageRenderer` (`src/lib/pdf/vector-page.ts`) emitem PDF 1.4 em RGB sem compressão Flate nos streams de conteúdo (`ops`).
- **Ganho com Rust (`lopdf` / `pdf-writer` + `flate2` + `ttf-parser` / `subsetter` + `lcms2`/`qcms`):**
  1. **Conversão ICC RGB → CMYK real + Overprint + PDF/X-1a / PDF/X-4** diretamente no navegador (essencial para offset profissional).
  2. **Compressão Flate/Zlib + Subsetting TTF completo** reduzindo arquivos impostos com centenas de elementos em 40%–75%.
  3. **Zero custo de servidor:** como o WASM roda em Web Worker no computador do usuário, a Vercel não sofre timeouts de função serverless (10s/60s) nem limites de payload (4.5 MB).

### 1.2 Otimizador Multi-SKU e Nesting 2D (`src/lib/imposition/engine.js` — evolução futura)
- **Situação atual:** O motor do `ibd-folha` resolve peça única, corte misto `0°+90°` e ganging básico instantaneamente (`< 1 ms`).
- **Quando Rust compensa:** Ao adicionar **ganging automático multi-SKU com 10–50 arquivos distintos** (ex.: otimizar tiragens combinadas em múltiplas folhas simultâneas usando *Simulated Annealing* ou *Branch & Bound* de corte guilhotinado). Esse tipo de busca combinatória é 15×–40× mais rápido em Rust/WASM sem travar a UI.

### 1.3 Processamento de Imagem em 300 DPI (`src/lib/image-tools-engine.ts`, `upscale.ts`, `inpaint.ts`, `gif-export.ts`)
- Artes impressas a 300 DPI têm **9× a 16× mais pixels** que artes digitais 1080p (ex.: cartaz A3 300 DPI tem ~`3508 × 4961` = 17.4 megapixels).
- Operações como detecção de borda, inpainting/borracha mágica, nitidez, conversão CMYK preview (*soft proofing*) e quantização de paleta GIF em `src/lib/gif/` se beneficiam diretamente de Rust compilado com `wasm32-unknown-unknown` + `simd128`.

---

## 2. O que **NÃO É VANTAJOSO** em Rust (especialmente na Vercel)

### 2.1 Backend / API Routes na Vercel (`src/app/api/**`)
- Rotas de designs (`/api/designs`), pastas (`/api/folders`), autenticação (`/api/auth/*`), comentários, plugins e proxies de IA/Stock (`/api/ai/*`, `/api/stock-*`) passam >95% do tempo aguardando PostgreSQL (`@prisma/adapter-pg` em `src/lib/db.ts`) ou APIs externas.
- Reescrever rotas I/O-bound em Rust na Vercel exige runtime customizado/FFI ou microserviço externo separado, adiciona latência de manutenção e aumenta risco com limites de trace da Vercel, sem reduzir o tempo de resposta percebido.

### 2.2 Interface, Estado e Canvas Interativo (`src/components/**`, `src/store/editor-store.ts`, `CanvasStage.tsx`)
- O `react-konva` + React 19 + Zustand já gerencia seleções, drag-and-drop, snapping e edição de texto inline de forma reativa no DOM/Canvas2D.
- Colocar lógica de UI ou estado de edição em Rust/WASM gera marshaling contínuo pela ponte JS↔WASM a cada frame de mouse (`60–120 Hz`), piorando latência de input.

### 2.3 Motor Single-SKU Atual (`src/lib/imposition/engine.js`)
- Os cálculos atuais de aproveitamento (`compute`, `suggestImpositions`, `bookPlan`, `computeGrommets`) fazem algumas dezenas de iterações numéricas e rodam em sub-milissegundo em JS. Portá-los isoladamente para Rust traria zero ganho prático e duplicaria manutenção com o `ibd-folha`.

### 2.4 Codificação de Vídeo (`src/lib/video-export.ts`)
- Já usa `WebCodecs` (aceleração por GPU/hardware do navegador). Um encoder de vídeo em software via Rust/WASM seria muito mais lento e adicionaria vários MB ao bundle.

---

## 3. Arquitetura Recomendada para Evolução (Deploy Vercel)

1. **Manter na Vercel (TypeScript / Next.js 16):**
   - App Router, UI IBD, Editor Konva, Zustand, Prisma/PostgreSQL, API REST v1, MCP Server e motor atual `src/lib/imposition/engine.js`.
2. **Introduzir opcionalmente 1 crate Rust → WASM (`crates/print-core`):**
   - Compilado com `wasm-pack build --target web` e carregado **sob demanda (lazy)** dentro de um **Web Worker** apenas quando o usuário solicitar:
     - Exportação **PDF/X-1a / CMYK com perfis ICC** ou PDF Flate-comprimido gigante;
     - **Soft-proofing CMYK** de imagens 300 DPI;
     - **Otimizador Multi-SKU** avançado para múltiplas ordens de serviço simultâneas (`ibd-os-maneger`).
3. **Benefício de Deploy:** A Vercel continua servindo o app Next.js padrão + o arquivo `.wasm` estático em CDN, sem precisar de servidores Rust dedicados nem estourar memória/timeout de Serverless Functions.
