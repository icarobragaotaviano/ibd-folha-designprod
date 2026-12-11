<div align="center">

<img src="public/favicon.svg" width="64" alt="Folha DesignProd logo" />

# Folha DesignProd (`ibd-folha-designprod`)

**Estúdio completo de design digital, criação de arte em milímetros (`mm`) e imposição gráfica direta.**

Parte da suíte **IBD · Impressão & Produção Gráfica**. Combina um editor visual completo (camadas, tipografia, templates, animações, vídeo/GIF/PPTX, SVG, PDF vetorial, IA BYOK, colaboração em tempo real e MCP) com o motor técnico do **IBD Folha** (unidades físicas em `mm`, sangria, margem de segurança, sugestão automática de folha, corte misto `0°+90°`, preflight de produção e exportação de **PDF vetorial imposto** com marcas de corte e registro).

</div>

---

## ✨ Recursos principais

### 1. Estúdio Digital Completo
- Editor vetorial/raster com camadas, guias inteligentes, réguas e colaboração em tempo real
- 366 templates gratuitos, 369 fontes Google Fonts, biblioteca de ícones, ilustrações e stickers
- Exportação local em **PNG, JPG, WebP, SVG, PDF vetorial, PPTX, GIF animado e Vídeo (WebM/MP4)**
- Ferramentas de IA (remoção de fundo on-device, escrita mágica, tradução, camadas mágicas, BYOK)
- Servidor **MCP** e API REST v1 para automação por agentes

### 2. Modo Impresso (`mm`) & Imposição Direta (IBD Folha)
- **Canvas em milímetros (`150` ou `300 DPI`)** com visualização não-exportada de **Sangria (`bleed`)**, **Linha de Corte (`trim`)** e **Margem de Segurança**
- **Réguas calibradas em `mm`** com origem `0` no refile da peça
- **Sugestão automática de folha** ranqueada por aproveitamento entre formatos de oficina (`Nobel T9/T8/T4`, `SRA3`, `A3`, `66×96`, `76×112`, etc.)
- **Motor de imposição**: orientação automática, retrato `0°`, paisagem `90°` e **corte misto simétrico (`0° + 90°`)**, cálculo de pinça, aparas e peso estimado
- **Preflight de pré-impressão**: validação geométrica da folha + verificação de DPI efetivo das imagens no canvas
- **Exportação de PDF Imposto vetorial**: folha montada em pontos reais (`mm → pt`) usando PDF Form XObjects (preservando texto vetorial e fontes embarcadas), marcas de corte, marcas de registro e rodapé técnico

### 3. Monorepo & Suíte Unificada IBD
Este repositório consolida os quatro projetos da suíte IBD em um único codebase:

| Módulo / Pacote | Caminho | Rota no App | O que entrega |
|---|---|---|---|
| **Estúdio & Imposição Direta** | `src/` | `/` | Editor vetorial/raster em `mm`, sangria, imposição e PDF/X imposto |
| **Preflight Categorizado v1.1** | `src/lib/preflight/` | `/preflight` | Diagnóstico somente leitura por categoria, destino e perfis ICC por substrato |
| **IBD Folha v6** | `packages/folha/` | `/folha` | Estúdio completo de imposição comercial, editorial, CTP e grandes formatos |
| **IBD Numera Bloco** | `packages/numera-bloco/` | `/numera-bloco` | Numeração de blocos, vias, colunas e posicionamento X/Y |
| **IBD DesignProd** | `packages/designprod/` | `/designprod` | Vitrine web, 117+ scripts Adobe/Corel/Affinity/TraceDraw, actions e plugins UXP/CEP |

---

## 🚀 Desenvolvimento & Deploy na Vercel

```bash
npm install
npm run suite:sync
npm run typecheck
npm test
npm run designprod:test
npm run folha:test
npm run numera:test
npm run build
npm run dev
```

### Variáveis de ambiente recomendadas (Vercel)
- `DATABASE_URL` — string de conexão PostgreSQL (ex.: Supabase/Neon com transaction pooler)
- `SITE_URL` / `NEXT_PUBLIC_SITE_URL` — URL pública do deploy (ex.: `https://ibd-folha-designprod.vercel.app`)
- `CANVIX_ADMIN_USERS` — lista de usuários administradores iniciais (variável interna preservada)
- `CANVIX_MCP_TOKEN` — token opcional de operador para o endpoint `/api/mcp`
- Chaves opcionais de mídia/IA: `PEXELS_API_KEY`, `PIXABAY_API_KEY`, provedores BYOK no perfil ou console `/admin`

---

## 🦀 Avaliação Rust vs TypeScript/WASM

Consulte [docs/RUST-EVALUATION.md](docs/RUST-EVALUATION.md) para a análise arquitetural detalhada do que vale a pena migrar para **Rust → WebAssembly (Web Worker)** (compressão/subsetting de PDF, CMYK/PDF-X, otimizador multi-SKU e filtros raster 300 DPI) e do que deve permanecer em **TypeScript/Next.js** (UI, estado, API routes na Vercel e imposição single-SKU).

---

## Créditos e licenças

Parte deste projeto é derivada do Canvix, licenciado sob MIT. Ver THIRD_PARTY_NOTICES.md.
