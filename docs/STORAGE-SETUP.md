# Configuração de Armazenamento Híbrido (Supabase + Google Drive)

O **Folha DesignProd** opera em arquitetura híbrida sem login para estúdio/gráfica compartilhada:

1. **Supabase PostgreSQL (schema isolado `designprod`)** — guarda projetos (`Design`), pastas (`Folder`), histórico de versões (`DesignVersion`), templates, kits de marca e metadados das mídias.
   - Fica isolado no projeto `folha-imposicao` (`sa-east-1`), sem interferir nas tabelas `public.*` do `ibd-os-maneger`.
2. **Google Drive (Service Account)** — armazena automaticamente uploads pesados de mídia (`Midias/`), PDFs Impostos (`PDFs-Impostos/`), exportações (`Exportacoes/`) e backups `.designprod.json` (`Backups-JSON/`), evitando lotar os 500 MB do plano gratuito do PostgreSQL e sem exigir login do usuário.

---

## Variáveis de Ambiente na Vercel

Configure em **Project Settings → Environment Variables** (Production e Preview):

### 1. Banco de Dados Supabase (obrigatório para modo nuvem)

```env
DATABASE_URL="postgresql://postgres.xrvecelhfrkzywxvvmjx:SUA_SENHA@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?schema=designprod"
DESIGNPROD_SHARED_WORKSPACE="1"
```

> Pegue a senha do banco e o host exato do **Transaction Pooler (porta 6543)** no painel do Supabase: **Project Settings → Database → Connection string → Transaction pooler**.

### 2. Google Drive via Service Account (opcional, recomendado)

1. No [Google Cloud Console](https://console.cloud.google.com/), crie ou selecione um projeto e ative a **Google Drive API**.
2. Vá em **IAM e administrador → Contas de serviço → Criar conta de serviço** (ex.: `folha-designprod-bot`).
3. Na aba **Chaves**, clique em **Adicionar chave → Criar nova chave → JSON** e baixe o arquivo `.json`.
4. No seu Google Drive (ou Drive Compartilhado), crie uma pasta (ex.: `Folha DesignProd`) e compartilhe-a como **Editor** com o `client_email` do JSON (ex.: `folha-designprod-bot@...iam.gserviceaccount.com`).
5. Copie o ID da pasta pela URL (`https://drive.google.com/drive/folders/<GOOGLE_DRIVE_FOLDER_ID>`).
6. Adicione na Vercel:

```env
GOOGLE_DRIVE_FOLDER_ID="ID_DA_PASTA_NO_DRIVE"
GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
```

*(Também é aceito `GOOGLE_SERVICE_ACCOUNT_JSON` codificado em Base64, ou separado em `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`.)*

---

## Verificação após configurar

1. Dispare um redeploy na Vercel (`vercel --prod --yes` ou pelo painel).
2. Abra `/api/health`: deve retornar `ok: true`, `"schema": "designprod"` e `"drive": { "configured": true }`.
3. Na Dashboard, o indicador no topo muda de **Modo Local** para **Supabase Nuvem** (+ **Drive Ativo**).
