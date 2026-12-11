# AGENTS.md — ibd-folha-designprod

## Regra permanente: atribuição MIT do Canvix

Este projeto usa código derivado do **Canvix** (https://github.com/mir-ashiq/canvix), licenciado sob MIT. Consulte `.agents/rules/canvix-mit-attribution.md` e garanta em toda tarefa:

1. Manter `THIRD_PARTY_NOTICES.md` na raiz íntegro (Canvix, `https://github.com/mir-ashiq/canvix`, `Copyright (c) 2026 Ashiq Hussain Mir`, texto integral MIT). Nunca apagar, renomear ou esvaziar `THIRD_PARTY_NOTICES.md` nem `LICENSE`.
2. Manter `// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md` no topo de todo arquivo derivado do Canvix.
3. Manter no `README.md` a seção `## Créditos e licenças` com:
   `Parte deste projeto é derivada do Canvix, licenciado sob MIT. Ver THIRD_PARTY_NOTICES.md.`
4. Confirmar ao final de cada tarefa a integridade de `THIRD_PARTY_NOTICES.md`, dos cabeçalhos de atribuição e das licenças de terceiros.

## Gates (CI order — all green before push)

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
