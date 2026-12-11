# Regras do repositório e linha de corte (`main`)

## Fonte única de verdade

- A branch **`main`** é a **única branch oficial e válida** deste repositório (`icarobragaotaviano/designprod`).
- **Linha de corte oficial:** tag `baseline-main-2026-12-01` (consolidada em 01/12/2026 a partir de `37bf5014`).
- **Apenas alterações feitas a partir dessa linha de corte em diante são válidas.**

## Proibições para agentes e automações (ChatGPT / Codex / outros)

- **NÃO retomar** tarefas pausadas, rascunhos interrompidos ou sessões anteriores à tag `baseline-main-2026-12-01`.
- **NÃO reutilizar, fazer merge, rebase ou abrir PR** a partir de branches legadas (`codex/*`, `claude/*`, `nobel/*`, `projeto/*`).
- **NÃO fazer `git push --force`**, `git reset --hard` remoto nem reverter `main` para versões anteriores.
- **NÃO editar diretamente** a pasta instalada do plugin Adobe CEP (`~/Library/Application Support/Adobe/CEP/extensions/com.ibd.cep.ferramentas`); toda alteração deve ser feita em `main`, validada e instalada via `npm run build:plugins` + `plugins/adobe-cep/Instalar-macOS.command`.

## Validação obrigatória antes de qualquer commit

```bash
npm run catalog && npm run build:plugins && npm test && npm run build:site
```
