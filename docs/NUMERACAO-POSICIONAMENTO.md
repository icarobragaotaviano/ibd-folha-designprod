# Numeração variável e posicionamento X/Y

Disponível na aba Numera Bloco da suíte e em `/numera-bloco/`. Não requer backend. Configurações ficam no navegador e podem ser salvas/abertas em JSON. O projeto é independente dos registros de OS; o nome da OS é preservado quando enviado pela suíte.

## Fluxo

1. Informe blocos, folhas por bloco, início e formatação. Um número por folha; final = início + blocos × folhas − 1.
2. Ative ou desative a divisão. Cada coluna recebe exatamente `total de números / colunas`, independentemente dos limites dos blocos. A divisão precisa ser exata: o aplicativo pede ajuste se houver resto. Para 500 números iniciando em 00001, quatro colunas têm 125 números cada e exibem os inícios 00001, 00126, 00251 e 00376. A tabela de colunas destaca início e quantidade; o CSV também inclui o fim.
3. Informe folha, página, quantidade, grade, margens e espaçamentos em mm. O botão de grade automática respeita as dimensões e a orientação escolhida. Girar a folha troca largura/altura; girar páginas transforma a geometria individualmente.
4. Defina X/Y interno, largura e altura da caixa real do numerador. Adicione pontos para canhoto/recibo ou outras posições. Selecione página/ponto para editar posição absoluta, giro ou sequência. O arraste ajusta somente o ponto selecionado; os campos numéricos oferecem a mesma edição sem mouse.
5. Compare a primeira e a última folha, exibidas juntas com o início e o fim de cada sequência na mesma posição. A tabela de conferência também mostra os dois números lado a lado. O contador de folhas corresponde à quantidade de números por coluna; com 500 números em 4 colunas, são 125 folhas. As prévias respeitam a associação de cada ponto e se atualizam juntas ao editar ou arrastar na primeira folha. Confira os intervalos, avisos e posições. Copie a tabela ou exporte CSV. Erros geométricos e sequências inexistentes bloqueiam CSV/cópia de posições; CSV de blocos e colunas permanece disponível com numeração válida.

## Convenções geométricas

Origem no canto superior esquerdo da folha, X para direita, Y para baixo. X/Y do numerador sempre se refere à caixa delimitadora após o giro, nunca à linha de base do texto. A largura/altura informada deve ser medida no software gráfico, incluindo todos os algarismos; a prévia ajusta visualmente o texto à caixa e não mede uma fonte de produção.

Giros são horários. Para caixa `(x,y,w,h)` em página `W × H`:

| Giro | X local | Y local | Largura | Altura |
|---|---|---|---|---|
| 0° | x | y | w | h |
| 90° | H − y − h | x | h | w |
| 180° | W − x − w | H − y − h | w | h |
| 270° | y | W − x − w | h | w |

A grade de páginas com rotações mistas usa a maior largura de cada coluna e a maior altura de cada linha. Ajustes individuais de página usam coordenadas absolutas da folha. Ajustes individuais de numerador também são absolutos, somados ao deslocamento global; não mudam automaticamente quando a página é reposicionada. Restaure o ponto para voltar ao posicionamento relativo automático.

Segurança é um recuo configurável em todos os lados da página. Não inclui automaticamente áreas especiais de acabamento (picote, dobra, Wire-O); configure a posição e a distância apropriadas ao trabalho. Sobreposição, invasão de margem e caixa fora da página são erros. Proximidade do corte e espaçamento insuficiente são avisos.

## Associação de sequências

Colunas numéricas e colunas físicas são independentes. A associação automática percorre as páginas em ordem de leitura e reinicia na primeira sequência quando necessário. O aplicativo avisa quando há repetição automática ou faixas sem posição. Altere a sequência de cada página para trocar a ordem; pontos extras usam a sequência da página ou uma faixa explicitamente escolhida. Faixas sem posição devem ser montadas em outra folha ou receber uma associação antes da produção. Todas as faixas têm o mesmo comprimento. A conferência por bloco mantém os intervalos originais, mesmo quando a fronteira de uma coluna corta um bloco.

## Conversão e arquivos

X/Y originais permanecem na tabela e CSV, junto com X/Y de destino. A conversão primeiro aplica a referência do objeto (esquerda/centro/direita e topo/centro/base), depois subtrai a origem e aplica o sentido do eixo Y. A origem personalizada é medida no sistema original da folha. Rotação e dimensões da caixa acompanham a exportação. Confirme a referência ativa no documento CorelDRAW/Illustrator; não é feita uma suposição por nome de software.

CSV usa UTF-8 com BOM, `;` e aspas. Ao importar em planilha, defina os campos de numeração como texto para preservar zeros à esquerda. A tabela copiada usa tabulação. Os arquivos exportam intervalos e posições; não são PDFs impostos nem mesclagem folha a folha.

Limites explícitos para manter a interface responsiva: 100.000 blocos, 1.000 páginas, 50 pontos por página e 2.000 numeradores totais por montagem. Números precisam caber nos inteiros exatos de JavaScript; entradas inválidas não são arredondadas silenciosamente. Não há limite arbitrário de duas ou cinco colunas numéricas, mas cada uma precisa conter ao menos um número, com divisão exata e limite de 100.000 colunas por lote.

## Verificação

`npm test` inclui os exemplos 15001–17500, 708601–709100 em 2 e 5 colunas, 500 números em quatro colunas iguais, rejeição de divisão com resto, coordenadas (22,25), (172,25), (22,235), (172,235), giros, sobreposições, múltiplos pontos, conversões e CSV, além dos testes existentes da suíte.

Verificações de navegador: rota dedicada e módulo integrado, arraste, digitação, bloqueio de exportação inválida, CSV, salvar/abrir JSON, persistência ao recarregar e viewport móvel de 390 px.

## Zoom e leitura da prévia

A área de visualização tem zoom compartilhado de 50% a 400% para as duas folhas, botões +/−, controle deslizante, Ctrl + roda e Ajustar à janela. Com zoom, use as barras de rolagem para explorar a folha. Ampliar área de visualização oculta temporariamente as configurações.

Os números aparecem em rótulos horizontais destacados, com fonte monoespaçada e proporções naturais, independentemente da quantidade de dígitos e das dimensões da caixa. Esses rótulos são auxiliares de leitura, não o tamanho nem a orientação de impressão do texto. O ponto azul marca o X/Y e o contorno tracejado representa a caixa técnica já rotacionada. Zoom e destaque não alteram coordenadas, dimensões ou CSV.
