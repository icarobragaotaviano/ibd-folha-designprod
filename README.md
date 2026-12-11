# Numera Bloco (`ibd-numera-bloco`)

Aplicativo independente de preparação de numeração de blocos, divisão em colunas iguais, vias físicas, posicionamento X/Y de numeradores na folha e exportação CSV/JSON.

## Estrutura
- `index.html` — interface principal standalone
- `nbl.js` — motor de cálculo de blocos, vias e sequências
- `preparation.js` — motor de divisão em colunas, geometria e conversão de coordenadas (CorelDRAW / Illustrator)
- `studio.js` / `studio.css` — interface interativa com prévias da primeira e última folha, presets locais e exportação CSV/JSON
- `tests/` — suíte de testes (`npm test`)

## Deploy
Pronto para deploy estático direto na Vercel (`vercel.json` incluído, sem etapa de build).
