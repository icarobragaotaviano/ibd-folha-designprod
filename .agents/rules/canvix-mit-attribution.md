# Regra permanente: atribuição MIT do Canvix

Este projeto (`ibd-folha-designprod`) usa código derivado do **Canvix** (https://github.com/mir-ashiq/canvix), licenciado sob **MIT**. Em toda alteração realizada neste repositório, garanta obrigatoriamente:

1. **Arquivo de avisos na raiz:**
   - Crie e mantenha `THIRD_PARTY_NOTICES.md` na raiz do projeto com:
     - Nome do projeto de origem: `Canvix`
     - Link do repositório: `https://github.com/mir-ashiq/canvix`
     - Aviso de copyright original exato (`Copyright (c) 2026 Ashiq Hussain Mir` / `© 2026 Ashiq Hussain Mir`)
     - Texto integral da licença MIT
   - Nunca apague, renomeie ou esvazie `THIRD_PARTY_NOTICES.md` ou `LICENSE`.

2. **Cabeçalho em arquivos derivados:**
   - Em todo arquivo derivado do código do Canvix, mantenha no topo o cabeçalho:
     `// Baseado em Canvix (MIT) — ver THIRD_PARTY_NOTICES.md`
   - Ao criar um arquivo novo a partir de código do Canvix, inclua esse cabeçalho.
   - Ao editar, mover ou renomear um arquivo derivado, preserve o cabeçalho.
   - Só remova o cabeçalho se o arquivo for reescrito do zero sem nenhum código, estrutura ou trecho derivado do Canvix — registrando a remoção no relatório da tarefa.

3. **README.md:**
   - Mantenha a seção `## Créditos e licenças` com a linha:
     `Parte deste projeto é derivada do Canvix, licenciado sob MIT. Ver THIRD_PARTY_NOTICES.md.`

4. **Proteção contra remoção em renomeações:**
   - Nunca substitua "Canvix" em `THIRD_PARTY_NOTICES.md`, `LICENSE`, cabeçalhos de atribuição, seção "Créditos e licenças" do `README.md`, manifestos/atribuições de assets de terceiros ou arquivos upstream de manifesto de funding.
   - Nunca use "Canvix" nem "Canva" no nome do produto, logo ou textos de marketing/interface voltados ao usuário.

5. **Confirmação ao final de cada tarefa:**
   - Confirme que `THIRD_PARTY_NOTICES.md` existe e está íntegro;
   - Confirme que os cabeçalhos de atribuição dos arquivos derivados foram preservados;
   - Confirme que nenhum aviso de copyright ou licença de terceiros foi removido.
