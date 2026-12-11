# Convenções e validação — versão 03

## Modelo de simulação
Todas as dimensões são mm. Coordenadas X/Y referem-se ao canto superior esquerdo do corte. A pinça de entrada fica embaixo na vista da máquina; a contrapinça e reserva de controle ficam em cima. A área útil exclui todas as reservas.

Sheetwise e editorial compatibilizam as margens laterais pelo maior valor para garantir a área de registro nas duas faces. Work-and-turn também compatibiliza as laterais, divide no eixo vertical e reserva metade do intervalo central em cada metade. Work-and-tumble compatibiliza a reserva superior (contrapinça + controle) com a pinça inferior e divide no eixo horizontal. A reserva maior em ambas as bordas é conservadora.

As faces são vistas pelo lado impresso. Em sheetwise o verso tem posição horizontal refletida. Nos modos que reutilizam forma, a mesma composição é exibida em ambas as passagens, na orientação de entrada da máquina. No tumble o par tem rotação de 180° e a segunda passagem agarra a borda física oposta.

## Editorial
Uma folha física recebe quatro páginas, com uma única dobra vertical. Canoa encaixa folhas, da externa à interna; alceado usa cadernos independentes de quatro páginas em sequência. Paginação padrão é de leitura ocidental. O total é completado com brancos até múltiplo de quatro.

Exemplo de 16 páginas canoa: folha externa frente 16/1 e verso 2/15; folha interna frente 10/7 e verso 8/9. Alceado: primeiro caderno frente 4/1, verso 2/3; segundo frente 8/5, verso 6/7.

Não é um padrão de dobra cruzada de 16 páginas. A posição e rotação da seção se aplicam a todas as folhas editoriais.

Creep é manual, em mm de deslocamento de conteúdo por página, com zero na folha externa e máximo na interna. Aparece no quadro tracejado de conteúdo. O corte permanece fixo. Espessura é registrada independentemente da gramagem, sem gerar compensação automática. O modo alceado de uma folha por caderno não aplica esse recuo.

## Produção
Peças avulsas: folhas líquidas = teto(tiragem / peças acabadas por folha).
Editorial: folhas líquidas = exemplares × folhas por exemplar.
Perdas: adicional = teto(folhas líquidas × percentual / 100).
Acerto: folhas por forma × formas distintas. É uma estimativa declarada; não modela reutilização de maculatura entre acertos.
Total: líquidas + perdas + acerto. Passagens = total × 1 ou 2, conforme modo.
Massa kg = largura_mm × altura_mm × gramagem_g_m2 × folhas / 1e9.

## Edição e persistência
Edições manuais preservam o vínculo com o verso. Colisões incluem sangria. Geometria incompatível bloqueia SVG e salvamento de modelo. Alterar medidas que definem a grade regenera a montagem; histórico permite recuperar a anterior. Modelos são locais ao navegador. A nova versão usa estado próprio, sem migrar automaticamente o protótipo antigo.

## Verificação realizada
Testes automatizados: quatro modos de impressão, correspondência dos pares, margens assimétricas, fibra, massa de resma, acerto e perdas, brancos, paginação canoa/alceada, recuo, exclusão e sobreposição.
Interface: seleção, duplicação com conflito, desfazer, edição de posição fora da área com exportação bloqueada, alteração de 16 para 13 páginas com três brancos, frente/verso e salvamento de modelo.

## Ainda requer validação de produção
Boneco físico, precisão de esquadro/registro, limites reais de máquina, quantidade de acerto, comportamento do substrato, fresagem, dobras múltiplas, barras de controle, marcas e compensações. Sem certificação ISO ou saída de produção nesta fase.
