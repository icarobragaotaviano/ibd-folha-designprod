# DesignProd Imposição para Illustrator — Manual do Piloto F1

Entrega correspondente à **Fase F1 (Piloto em folhas)** do projeto técnico v1.0, cobrindo o fluxo completo de imposição avulsa no painel CEP do Illustrator, os cinco estilos de virada, conferência com verso sobreposto, relatório técnico HTML/SVG, emissão atômica com verificação pós-PDF e instalador Windows com rollback.

---

## 1. Instalação no Windows e procedimento de retorno (rollback)

### Gerar o pacote instalável

```bash
node tools/build-plugin.mjs adobe-cep
```

Saída gerada: `dist/ibd-adobe-cep-0.1.0.zip` (inclui `bundle/folha/engine.js`, `operacoes.js`, `contrato-v2.js`, `relatorio.js`, `host/runner.jsx`, ícones IBD claro/escuro/`@2X` e `Instalar-Windows.bat`).

### Instalar na estação Windows

1. Extraia o arquivo ZIP e execute `Instalar-Windows.bat`.
2. O instalador verifica a integridade de `host\runner.jsx` e `bundle\folha\contrato-v2.js`, salva automaticamente a instalação anterior em `%APPDATA%\Adobe\CEP\extensions\com.ibd.cep.ferramentas.anterior`, copia a nova versão e ativa `PlayerDebugMode` para CSXS 8–16.
3. Reinicie o Adobe Illustrator e abra **Janela → Extensões → IBD Ferramentas → Imposição**.

### Retorno à versão anterior (rollback)

1. Feche o Adobe Illustrator.
2. Remova `%APPDATA%\Adobe\CEP\extensions\com.ibd.cep.ferramentas`.
3. Renomeie `%APPDATA%\Adobe\CEP\extensions\com.ibd.cep.ferramentas.anterior` para `com.ibd.cep.ferramentas`.
4. Reabra o Adobe Illustrator.

### Matriz de compatibilidade alvo

- **Sistema operacional:** Windows 10/11 (piloto inicial).
- **Host:** Adobe Illustrator desktop com suporte CEP (`ILST [22.0,99.9]`, CSXS 8–16; temas claro e escuro sincronizados automaticamente via `ThemeColorChanged`).
- **Node.js (verificador local / CLI):** Node.js >= 18, zero dependências npm externas.

---

## 2. Fluxo de operação — Primeiro resultado em máquina (cartão frente e verso)

1. **1 · OS e fontes:**
   - Informe a OS no formato `XXXX-XXXXXX` (ex.: `2026-000101`) e o cliente.
   - Clique em **Escolher…** na arte da frente para vincular um PDF multipágina, AI, EPS ou imagem (PSD/TIFF/JPEG/PNG). Defina **Página** (ex.: `1`) e **Caixa PDF** (`BleedBox` ou `TrimBox`).
   - Em estilos frente e verso, o bloco do verso abre automaticamente: deixe vazio para reutilizar o mesmo PDF na página `2` ou selecione um segundo arquivo.
2. **2 · Folha de máquina e virada:**
   - Escolha **Usar folha de máquina** (`T4`, `T8`, `SRA3` ou personalizada), **Ajustar à montagem** (por colunas × linhas; estado `Sem máquina`) ou **Grade fracionária · corte seco (T01)**.
   - Selecione o **Estilo de trabalho**:
     - `Uma face (single)`
     - `Frente e verso separado (sheetwise)`
     - `Tira-retira lateral (work-and-turn)`
     - `Tira-retira cabeça/pé (work-and-tumble)`
     - `Reversão em máquina (perfector)`
3. **3 · Peça, refile, pinça e fibra:**
   - Ajuste largura, altura, sangria e tiragem. Em **Refile, pinça e fibra**, defina corte duplo ou simples compartilhado, margem técnica, pinça, borda da pinça e restrição de fibra/vinco.
4. **4 · Conferência da folha:**
   - A prévia SVG atualiza em tempo real mostrando **pinça**, **eixo de virada**, **cabeça do leitor (`↑`)** e rótulos assimétricos (`A·p1` na frente, `B·p2` no verso).
   - Alterne entre **Frente**, **Verso (impressor)** e **Sobrepor à frente** para confirmar que frente e verso pertencem ao mesmo cartão e mantêm o sentido de leitura correto.
   - Use **Zoom (−/+)**, clique em qualquer pose para inspecionar coordenadas exatas, **Travar pose**, **Marcar branco** ou **Localizar no AI**, e use **Ler AI** para identificar no painel um item selecionado na prancheta.
   - Clique em qualquer ocorrência na lista de diagnósticos para saltar diretamente para a face/posição correspondente.
5. **5 · Aprovar e liberar:**
   - Clique em **Aprovar revisão** (trava aprovação na revisão + hash SHA-256; qualquer edição subsequente abre nova revisão automaticamente).
   - Escolha **Pacote F1 · AI + PDF + Relatório (v2)**, selecione o **Preset PDF** homologado do Illustrator (ou marque **Dividir PDF em um arquivo por face**) e clique em **Gerar no Illustrator**.
   - As guias ficam na camada `Imposição · Guias` (`printable = false` e ocultas automaticamente durante a exportação PDF). Marcas de corte, miras de registro, barra CMYK de 14 patches e slug ficam em `Imposição · Marcas técnicas` usando a amostra nativa de Registro (`/Separation /All`).

---

## 3. Migração de planos Folha v1 e verificação independente do PDF

### Importar plano v1 ou v2

- No botão **Importar JSON (v1/v2)**, planos exportados no Contrato v1 são migrados automaticamente via `FolhaContratoV2.migrarPlanoV1`.
- Se a geometria recalculada divergir em mais de `0,05 mm` em relação à prova anterior, o plano abre com estado `Revisão aberta` e lista as divergências.

### Verificação local pós-PDF e emissão atômica por CLI

```bash
# Verificar o PDF exportado pelo Illustrator contra o plano v2
node tools/verificar-pdf.mjs --verificar ./saida/2026-000101_rev1_producao.pdf --plano ./saida/2026-000101_rev1_plano-v2.json --exigir-registro

# Emitir pacote atômico completo (plano v2, relatório HTML, PDF, manifesto SHA-256 e marcador EMISSAO_CONCLUIDA.json)
node tools/emitir-f1.mjs --config ./saida/2026-000101_rev1_plano-v2.json --saida ./entrega-rip --pdf ./saida/2026-000101_rev1_producao.pdf --spot IBD_Teste_Verde
```

> **Conformidade PDF/X:** sem um validador normativo externo acoplado (`opcoes.validadorExterno`, ex.: veraPDF/qpdf), o verificador registra explicitamente `conformidadePdfX.status = "nao_verificado"` e orienta conferência independente no Acrobat Preflight / RIP.

---

## 4. Critério de liberação de perfis (homologação física T01–T06)

Um perfil de máquina/papel só passa a **liberado para produção** com zero falha crítica aberta e aceite assinado de pré-impressão, impressão e acabamento sobre as provas:

| Prova | Evidência em software (`npm run test:imposicao-f1` / `f0`) | Evidência física pendente em máquina |
| --- | --- | --- |
| **T01** · T4 9 peças, corte seco (`107⅓ × 157⅓ mm`) | Validado (`3, 110⅓, 217⅔, 325` e `3, 160⅓, 317⅔, 475`) | Medir refilo final no papel T4 |
| **T02** · Marcas na faixa 3 mm vs pinça 12 mm | Validado (16 marcas confinadas vs bloqueio em pinça 12 mm) | Aceite do acabamento para regra de 3 mm |
| **T03** · SRA3 corte duplo (21 poses, 3×7, gap 6 mm) | Validado (0 faltantes, 4 miras, 14 patches) | Homologar no RIP e medir intervalos de 6 mm |
| **T04** · Orientação real do verso (T8, 5 estilos) | Validado (Frente/Verso/Sobreposto + 5 viradas) | Imprimir e refilar cartão assimétrico A/B |
| **T05** · Arquivos de cliente (PDF pág. 3 deslocada, AI, PSD/PNG) | Validado no inspetor PDF e ponte ES3 (`f0-prova-illustrator.jsx`) | Confirmar retenção da pág. 3 ao reabrir AI no Windows |
| **T06** · PDF de produção (CMYK + `IBD_Teste_Verde` + overprint + sem guias) | Validado no verificador local + ocultação de guias na exportação | Conferir 5 chapas e sobreimpressão no RIP real |
