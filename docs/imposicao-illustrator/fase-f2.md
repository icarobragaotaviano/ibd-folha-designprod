# Fase F2 · Editorial, Padrões de Dobra, Compensações e Repetição

**Projeto:** DesignProd Imposição para Illustrator · **Esquema:** `2.2.0-f2` · **Referência funcional:** Kodak Preps 11.5 (F2: R05 avançado, R06, R07, R08, R09, R20 base e testes T07–T09).

---

## 1. Módulos entregues na Fase F2

| Módulo | Responsabilidade |
| --- | --- |
| [`core/producao/folha/editorial.js`](../../core/producao/folha/editorial.js) | Biblioteca/editor de padrões de dobra, cadernos, shingling/creep H+V, bottling com pivô, produtos mistos + Wire-o, Come and Go, corte e empilhamento (Cut & Stack), repetição/rótulos, versões/matriz de chapas e boneco numerado imprimível. |
| [`core/producao/folha/biblioteca.js`](../../core/producao/folha/biblioteca.js) | Biblioteca versionada (semver) de papéis, mídias, dispositivos, dobras, templates, marcas, padrões de repetição e hot folders, com snapshot imutável por OS liberada e rastreio de OS impactadas. |
| [`core/producao/folha/contrato-v2.js`](../../core/producao/folha/contrato-v2.js) | Codificação dos registros F2 (`C` bottling/creep, `D` testemunhas de dobra, `K` escada de alceamento, `G` zonas de segurança Wire-o) em `codificarParaIllustratorV2`. |
| [`core/producao/folha/relatorio.js`](../../core/producao/folha/relatorio.js) | Renderização SVG de linhas/testemunhas de dobra, escada de alceamento, zonas de furação e ângulo com bottling; seções HTML para editorial, repetição, matriz de chapas e Cut & Stack. |
| [`plugins/adobe-cep/host/runner.jsx`](../../plugins/adobe-cep/host/runner.jsx) | Ponte ExtendScript ES3 com suporte aos registros `C`/`D`/`K`/`G`: rotação de bottling ao redor do pivô, testemunhas de dobra tracejadas e escada de alceamento em Registro nativo, e zonas de segurança na camada não imprimível `Imposição · Guias`. |
| [`plugins/adobe-cep/index.html`](../../plugins/adobe-cep/index.html) / [`js/folha.js`](../../plugins/adobe-cep/js/folha.js) | Alternância entre **Peças avulsas**, **Editorial / Cadernos** e **Repetição / Rótulos**, seletor multi-forma (`F01`, `F02`, ...), prévia SVG em tempo real com dobras/alceamento/furação e download de **Boneco numerado (HTML)**. |

---

## 2. Capacidades e regras técnicas

### 2.1 Biblioteca e Editor de Padrões de Dobra (R07)
- Padrões embutidos validados fisicamente (`validarPadraoDobra`): `F4-1` (4p · 2×1), `F8-1` (8p · 2×2 cruz), `F8-2` (8p · 4×1 paralelo), `F12-1` (12p · 3×2), `F16-1` (16p · 4×2) e `LOOSE-2` (folhas soltas / Wire-o).
- Operações de editor: criação personalizada (`criarPadraoDobra`) com rejeição de pareamentos frente/verso impossíveis ou fólios ausentes, espelhamento horizontal (RTL / lombada à direita) e vertical (`espelharPadraoDobra`), e rotação de grade em múltiplos de 90° (`rotacionarPadraoDobra`) preservando o casamento físico frente/verso.
- Boneco numerado imprimível (`gerarBonecoHtml`) para conferência física antes de gravar chapas, exibindo fólios, seta de cabeça, linhas de dobra, escada de alceamento, zonas de furação e valores de creep/bottling por posição.

### 2.2 Compensações: Shingling (Creep) e Bottling (R08)
- **Shingling / Creep (`calcularShingling`):** horizontal e vertical, modos `auto` (calculado pela espessura medida e fator calibrado), `manual` e `zero`, extremos externo/interno explícitos, sinal configurável e aplicação `deslocar` ou `escalar` (reduz largura mantendo a lombada ancorada).
- **Bottling (`calcularBottlingCelula`):** modos `zero`, `manual` e `progressivo`, pivô configurável (`lombada_centro`, `lombada_pe`, `lombada_cabeca`, `centro` ou coordenadas `{ x, y }`), ordem explícita de transformações (`escala → bottling_rotacao_pivo → creep_translacao → rotacao_imposicao → translacao_folha`) e cruzes de referência `antes` / `depois`.

### 2.3 Produtos Mistos, Wire-o e Come and Go (R06 · T08)
- `planejarProdutoMistoF2` combina partes em papéis diferentes (ex.: capa em Supremo 300 g/m² com cálculo automático da lombada do miolo + orelhas, miolo em Couché 115 g/m² e encarte), separando formas por papel.
- Para Wire-o e Espiral, calcula a zona de furação configurável (padrão `11 + 3 = 14 mm`), espelha a borda automaticamente no verso (`esquerda ↔ direita`) e emite bloqueio `CONFLITO_ZONA_FURACAO` quando `caixaArteCritica` invade a faixa.
- `planejarComeAndGoMisto` valida compatibilidade de formato, papel, estilo e páginas entre dois produtos antes de combiná-los em formas compartilhadas.

### 2.4 Corte e Empilhamento · Cut & Stack (R07 · T09)
- `planejarCorteEmpilhamento` distribui registros sequenciais (ex.: `00001` a `00500` em 4 pilhas × 125 folhas), suportando `topo_para_base`, `base_para_topo`, `frenteEVerso` e preenchimento de brancos finais quando o total não é múltiplo de pilhas.
- `reconstruirSequenciaEmpilhamento` simula o corte em guilhotina e o empilhamento das pilhas provando a integridade da sequência final.

### 2.5 Repetição, Rótulos e Embalagens (R09)
- `planejarRepeticaoEmbalagem` suporta grade `colunas × linhas`, passo X/Y, escalonamento alternado por linha ou coluna, rotação alternada `0° / 180°`, preenchimento seletivo de SKUs (`todos`, `por_coluna`, `por_linha`, `xadrez`, `mapa`), desvio de obstáculos e verificação de `gapMinimoMm` da faca (`CutContour`).

### 2.6 Biblioteca Versionada e Versões de Conteúdo / Chapas (R20 base)
- `biblioteca.js` congela snapshots imutáveis em OS emitidas (`congelarSnapshotRecursos`) e, ao atualizar um recurso compartilhado (`atualizarRecursoEListarImpacto`), incrementa a versão semver e lista quais OS em aberto podem adotar a nova revisão sem alterar trabalhos já emitidos.
- `planejarVersoesChapas` separa canais base compartilhados (ex.: `C/M/Y`) das chapas de troca por idioma/região (ex.: `Black` com mapeamento de cor), calculando o total efetivo e as chapas economizadas.

---

## 3. Critérios de aceitação automatizados (T07–T09)

Execute com:

```bash
npm run test:imposicao-f2
```

| Trabalho / Requisito | Cobertura automatizada em [`tools/test-imposicao-f2.mjs`](../../tools/test-imposicao-f2.mjs) |
| --- | --- |
| **T07 · Livro e compensações** | Livreto 8p (`8/1, 2/7, 6/3, 4/5`), 6p com 2 brancos, caderno 16p `F16-1` com shingling H+V (deslocar e escalar), bottling com pivô e raio invariante das cruzes, RTL, escada de alceamento progressiva, marcas de dobra e boneco numerado HTML. |
| **T08 · Produtos mistos e Wire-o 14 mm** | Capa 300g com lombada calculada do miolo + miolo 115g + encarte; zona Wire-o `11+3=14 mm` espelhada no verso com aprovação fora da zona e bloqueio `CONFLITO_ZONA_FURACAO` ao invadir. |
| **T09 · Corte e empilhamento** | 500 registros `00001..00500` em 4×125 folhas (`00001/00126/00251/00376` na folha 1 e `00125/00250/00375/00500` na folha 125), duplex, `base_para_topo` e reconstrução integral da sequência. |
| **R05 / R06 / R09 / R20 / CEP / ES3** | Código de barras, Come and Go misto, repetição com SKUs/escalonamento/obstáculos/faca, biblioteca versionada com snapshot/impacto, matriz de chapas, ponte ES3 `runner.jsx` (`C/D/K/G`), relatório HTML/SVG, build do bundle `adobe-cep` e UI nos 3 modos. |
