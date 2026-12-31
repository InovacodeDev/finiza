# Finiza — Controle Financeiro Pessoal com Open Finance Brasil

> Desenvolvido pela **[Inovacode](https://inovacode.dev/)** • Código aberto sob licença MIT • Repositório oficial: **[InovacodeDev/finiza](https://github.com/InovacodeDev/finiza)**

Aplicação open-source, minimalista e no padrão **Material Design 3 Expressive** para controle financeiro pessoal integrado ao **Open Finance Brasil** via **[Pluggy Passport](https://www.pluggy.ai/passport)** (gratuito para uso pessoal com até **5 contas do mesmo CPF**).

Construído pela **Inovacode** com **TypeScript**, **Node.js**, **React (Vite)** e **AWS Amplify Gen 3 (PostgreSQL Serverless + Row-Level Security + Better Auth + Data API + AWS Lambda & EventBridge)** — **sem nenhum dado de deploy fixo ou senha padrão no repositório**, pronto para você fazer **fork** e publicar na sua própria conta AWS com total privacidade.

---

## Principais Funcionalidades

- **Espelho 100% Open Finance (até 5 contas de qualquer banco):** Conecte qualquer uma das 220+ instituições suportadas pela Pluggy (Nubank, Mercado Pago, Banco do Brasil, Itaú, Inter, Bradesco, Santander, C6, BTG, XP, etc.). Nome, cores, contas, cartões, faturas, investimentos e recorrências são descobertos automaticamente via Pluggy API v2.
- **Regime de Vencimento de Fatura:** Compras individuais no crédito ficam organizadas exclusivamente na tela **Cartões e Faturas**. No extrato mensal e na Visão Geral entra apenas o **valor consolidado da fatura no mês de vencimento**, sem duplicidade com o pagamento da fatura.
- **Detecção de Transferências Internas:** Pix/TED entre contas do mesmo CPF e pagamentos de fatura são detectados automaticamente para não inflar receitas e despesas.
- **Parcelamentos Sem Limite de Meses:** Todas as parcelas futuras de compras parceladas (sejam 6, 10, 12, 18 ou 24 meses) são rastreadas e incluídas até a última prestação na tela de Cartões e na Projeção de Gastos.
- **Assinaturas e Contas Fixas:** Tela dedicada com detecção automática pelo histórico Open Finance, próximas cobranças (15 dias), alertas de reajuste de preço, impacto anualizado e pausa para simular economia.
- **Projeção de Fluxo de Caixa:** Parte **apenas do saldo livre em contas correntes** (mantendo investimentos separados no Patrimônio Consolidado), projetando receitas base, recorrentes ativas, todas as parcelas futuras e média móvel de variáveis.
- **Orçamentos e Metas:** Os únicos cadastros manuais do app — limites mensais por categoria e metas financeiras (com opção de vincular o saldo da meta automaticamente a um investimento sincronizado).
- **Acesso Exclusivo Admin (Senha Única por Desenvolvedor nos Secrets):** Cadastro público bloqueado em [`amplify.jsonc`](./amplify.jsonc) (`"disableSignUp": true`) + Row-Level Security (RLS) restrito à tabela `public.admins`. A conta única de administrador é provisionada a partir dos secrets pessoais (`ADMIN_EMAIL` e `ADMIN_PASSWORD`) de cada desenvolvedor.

---

## Guia Completo: Fork → Pluggy Passport → Deploy no AWS Amplify Gen 3

> **Zero configuração fixa:** Este repositório não versiona `.env`, `.secrets/`, `amplify.local.json`, `.amplify/`, bancos locais ou chaves da AWS/Pluggy. Ao fazer fork, cada desenvolvedor cria uma infraestrutura 100% isolada na **sua** conta AWS com sua **própria senha admin** nos Secrets.

### Pré-requisitos
- Conta na **AWS** com **AWS CLI v2** (`aws amplifygen3 --version`) e **AWS SAM CLI** (`sam --version`) instalados
- **Node.js 22+**
- Conta pessoal gratuita no **[Pluggy Passport](https://passport.pluggy.ai/)**

---

### Passo 1 — Faça o Fork do repositório
1. Acesse **[github.com/InovacodeDev/finiza](https://github.com/InovacodeDev/finiza)** e clique em **Fork** no topo da página para copiar o projeto para a sua conta do GitHub.
2. Clone o seu fork localmente:
   ```bash
   git clone https://github.com/<seu-usuario>/finiza.git
   cd finiza
   npm install
   ```

---

### Passo 2 — Crie sua conta gratuita no Pluggy Passport (Open Finance)
1. Acesse **[passport.pluggy.ai](https://passport.pluggy.ai/)** e entre com sua conta (self-service e gratuito para uso pessoal).
2. Verifique seu CPF conectando sua primeira conta PF pelo Open Finance.
3. Conecte as demais instituições desejadas na Carteira (**até 5 conexões gratuitas** do mesmo CPF).
4. No menu **Acesso via API**:
   - Selecione as conexões que deseja disponibilizar para o Finiza e clique em **Criar acesso**.
   - Guarde o **`Client ID`** e o **`Client Secret`** (o secret aparece apenas uma vez).
   - Em **Conexões na API**, aguarde o status ficar *"Disponível na API"* e anote o **`itemId`** de cada banco conectado.

---

### Passo 3 — Deploy Automático com 1 Clique via GitHub Actions *(funciona até pelo celular!)*

O repositório já inclui o workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml), que faz **tudo sozinho** (cria o app no Amplify Gen 3, aplica as migrations PostgreSQL, sincroniza seus secrets, cria sua conta admin e publica a Lambda agendada do Pluggy).

1. No seu repositório (ou fork) no GitHub, vá em **Settings → Secrets and variables → Actions → New repository secret** e cadastre:

| Secret no GitHub | Obrigatório? | Onde conseguir / o que colocar |
| --- | --- | --- |
| `AWS_ACCESS_KEY_ID` | Sim *(ou use `AWS_ROLE_ARN` via OIDC)* | Console AWS → **IAM → Users → Create user** (ex.: `finiza-deploy`) → anexe permissões de deploy → aba **Security credentials → Create access key → Third-party service** |
| `AWS_SECRET_ACCESS_KEY` | Sim *(se usar Access Key)* | Gerado junto com o `AWS_ACCESS_KEY_ID` (copie na hora — aparece uma única vez) |
| `AWS_REGION` | Opcional *(padrão: `us-east-1`)* | Região da AWS onde deseja hospedar (ex.: `us-east-1` ou `sa-east-1`) |
| `ADMIN_EMAIL` | Sim | Seu e-mail pessoal para login único no Finiza |
| `ADMIN_PASSWORD` | Sim | Sua senha forte e única de administrador (mín. 8 caracteres) |
| `PLUGGY_CLIENT_ID` | Sim | **[passport.pluggy.ai](https://passport.pluggy.ai/)** → **Acesso via API → Criar acesso** |
| `PLUGGY_CLIENT_SECRET` | Sim | Gerado junto com o `PLUGGY_CLIENT_ID` no Pluggy Passport (aparece uma única vez) |
| `PLUGGY_WEBHOOK_SECRET` | Opcional | Qualquer frase/token aleatório criado por você para autenticar webhooks do Pluggy |
| `PLUGGY_ITEM_IDS` | Opcional | IDs iniciais das contas separados por vírgula (também podem ser adicionados pela tela **Open Finance** do app) |

2. Abra a aba **Actions** no GitHub (no navegador ou app do celular) → selecione **Deploy Finiza (AWS Amplify Gen 3)** → clique em **Run workflow** → escolha `production` → confirme **Run workflow**.
3. Ao finalizar (cerca de 3–5 min), clique na execução concluída: o resumo (**Summary**) exibirá o **link direto do seu Finiza** pronto para login!

---

### Passo 3 (Alternativo via Terminal / CLI) — Deploy Manual no AWS Amplify Gen 3

Caso prefira rodar diretamente pelo terminal da sua máquina (ou pelo AWS CloudShell):

1. Autentique na sua conta AWS:
   ```bash
   aws login
   ```
2. Crie e publique o app + backend gerenciado (**PostgreSQL Serverless + migrations + Better Auth com `disableSignUp: true`**):
   ```bash
   # Primeiro deploy no ambiente preview (cria o app, o banco e aplica migrations/)
   aws amplifygen3 deploy

   # Quando validar, publique em production:
   aws amplifygen3 deploy -e production
   ```
   > **Console Web:** Você também pode acompanhar seu app no **[AWS Amplify Console](https://console.aws.amazon.com/amplifygen3/home)** (lembre-se de desativar deploys de PR de forks caso habilite CI nativo por Git: `aws amplifygen3 env edit --env preview --deploy-on-fork-pull-request disable`).

---

### Passo 4 — Cadastre os Secrets individuais por desenvolvedor (incluindo `ADMIN_PASSWORD`)

Cada desenvolvedor que faz fork define seus **próprios secrets** isolados na sua conta AWS — nenhuma senha padrão ou chave é compartilhada no código:

| Variável / Secret | Tipo | Descrição |
| --- | --- | --- |
| `ADMIN_EMAIL` | Variável / Secret | E-mail da sua conta única de administrador no Finiza |
| `ADMIN_PASSWORD` | **Secret (`--secret`)** | Sua senha pessoal e única de administrador (mín. 8 caracteres) |
| `PLUGGY_CLIENT_ID` | **Secret (`--secret`)** | Client ID pessoal gerado no Pluggy Passport |
| `PLUGGY_CLIENT_SECRET` | **Secret (`--secret`)** | Client Secret pessoal gerado no Pluggy Passport |
| `PLUGGY_WEBHOOK_SECRET` | **Secret (`--secret`)** *(opcional)* | Segredo compartilhado para autenticar webhooks do Pluggy |

Cadastre os secrets no seu ambiente `production` no AWS Amplify Gen 3 (o valor é lido de forma oculta no terminal — nunca passe senhas como argumento visível):

```bash
aws amplifygen3 var set ADMIN_EMAIL seu-email@exemplo.com --env production
aws amplifygen3 var set ADMIN_PASSWORD --secret --env production
aws amplifygen3 var set PLUGGY_CLIENT_ID --secret --env production
aws amplifygen3 var set PLUGGY_CLIENT_SECRET --secret --env production
aws amplifygen3 var set PLUGGY_WEBHOOK_SECRET --secret --env production
```

> Você também pode cadastrar os mesmos secrets via **AWS Amplify Console → Environment variables → Add → marque `Secret`**.

---

### Passo 5 — Deploy da Lambda de Sincronização Pluggy + Provisionamento Automático do Admin

No AWS Amplify Gen 3, jobs agendados (EventBridge diário), webhooks e integrações com APIs externas usam **AWS Lambda** conectada ao branch do seu backend (`amplifygen3:Connect`). O template pronto está em [`functions/template.yaml`](./functions/template.yaml) com todos os parâmetros sensíveis marcados como `NoEcho: true`:

1. Obtenha `BackendUrl`, `PublishableKey` e `BranchArn` do seu ambiente `production`:
   ```bash
   aws amplifygen3 backend info --env production --output json
   ```
2. Faça o build e deploy da função Lambda (substituindo pelos valores do passo anterior e pela URL do seu app retornada no `aws amplifygen3 deploy -e production`):
   ```bash
   sam build --template-file functions/template.yaml
   sam deploy \
     --stack-name finiza-pluggy-sync-production \
     --resolve-s3 \
     --capabilities CAPABILITY_IAM \
     --no-confirm-changeset \
     --no-fail-on-empty-changeset \
     --parameter-overrides \
       BackendUrl="<BackendUrl>" \
       PublishableKey="<PublishableKey>" \
       BranchArn="<BranchArn>" \
       AppOrigin="https://<seu-dominio-ou-amplify-url>" \
       AdminEmail="<ADMIN_EMAIL>" \
       AdminPassword="<ADMIN_PASSWORD>" \
       PluggyClientId="<PLUGGY_CLIENT_ID>" \
       PluggyClientSecret="<PLUGGY_CLIENT_SECRET>" \
       PluggyWebhookSecret="<PLUGGY_WEBHOOK_SECRET>"
   ```
3. Conecte a `FunctionUrl` gerada pelo `sam deploy` ao frontend Amplify e republique:
   ```bash
   aws amplifygen3 var set AMPLIFY_PLUGGY_SYNC_URL "<FunctionUrl>" --env production
   aws amplifygen3 deploy -e production
   ```
4. **Provisione sua conta única de administrador a partir dos secrets** (cria o usuário verificado no Amplify Auth e libera o acesso RLS em `public.admins`):
   ```bash
   # Opção 1: Direto pela Lambda recém-implantada (lê ADMIN_EMAIL e ADMIN_PASSWORD dos secrets da Lambda)
   aws lambda invoke \
     --function-name "<FunctionName-do-sam-deploy>" \
     --cli-binary-format raw-in-base64-out \
     --payload '{"action":"bootstrap-admin"}' \
     out.json && cat out.json && rm out.json

   # Opção 2: Via script CLI local (lê ADMIN_EMAIL e ADMIN_PASSWORD do seu ambiente/.env/.secrets)
   AMPLIFY_BACKEND_URL="<BackendUrl>" npm run bootstrap:admin
   ```
   > Para rotacionar a senha do admin depois, atualize o secret `ADMIN_PASSWORD` e rode novamente com `{"action":"bootstrap-admin","syncPassword":true}` ou `npm run bootstrap:admin -- --sync-password`.

5. *(Opcional)* Para sincronização em tempo real sempre que seus bancos atualizarem no Open Finance, cadastre a `WebhookUrl` (saída do `sam deploy`) no Pluggy Passport para os eventos `item/updated` e `transactions/updated` com o header `x-pluggy-webhook-secret`.

---

### Passo 6 — Conecte seus bancos no Finiza
1. Abra a URL gerada pelo AWS Amplify e faça login com o `ADMIN_EMAIL` e `ADMIN_PASSWORD` cadastrados nos seus secrets.
2. Acesse a aba **Open Finance** → clique em **Conectar conta**.
3. Cole o **`itemId`** de cada banco copiado do Pluggy Passport (até 5 contas). O Finiza descobrirá automaticamente o nome da instituição, cores, saldos, cartões, faturas, parcelas, investimentos e assinaturas.

---

## Desenvolvimento Local

Você pode rodar o Finiza localmente de duas formas:

### Opção A — Modo Local Rápido (Node + SQLite + API Real da Pluggy, sem Docker)
Ideal para desenvolver ou testar com seus dados reais da Pluggy rapidamente:

```bash
# 1. Instale as dependências
npm install

# 2. Copie o template de variáveis de ambiente
cp .env.example .env
# Edite .env com seus ADMIN_EMAIL, ADMIN_PASSWORD, PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET únicos

# 3. Inicie API local (porta 3001) + Frontend Vite
npm run dev
```

O banco local SQLite é criado automaticamente em `.data/finiza.db` (ignorado pelo Git). Caso `ADMIN_PASSWORD` não seja preenchido no `.env`, o servidor gera uma senha temporária aleatória no console (nenhuma senha fixa existe no código).

### Opção B — AWS Amplify Gen 3 Local Backend (PostgreSQL + Better Auth locais com Docker/Finch)
Para testar localmente exatamente com o mesmo PostgreSQL, migrations e RLS da produção:

```bash
# 1. Inicie o backend local + Vite (aplica migrations/ automaticamente)
npm run local

# 2. Em outro terminal, provisione sua conta admin local a partir do seu .env / .secrets/admin.env
AMPLIFY_BACKEND_URL="http://localhost:5431" npm run bootstrap:admin
```

---

## Arquitetura do Projeto

```text
finiza/
├── amplify.jsonc                          # Config oficial AWS Amplify Gen 3 (SPA + Better Auth disableSignUp)
├── migrations/
│   └── 20261230210000_init_finiza.sql     # Schema PostgreSQL 17 + RLS (public.admins) + seed de categorias PT-BR
├── functions/
│   ├── template.yaml                      # AWS SAM: Lambda Pluggy Sync + Webhook + EventBridge diário + NoEcho secrets
│   └── pluggy-sync/handler.ts             # Handler Lambda (service_role + verificação JWT admin + bootstrap-admin)
├── scripts/
│   └── bootstrap-admin.ts                 # Script CLI idempotente para criar/atualizar conta admin via secrets
├── shared/                                # Motores isomórficos compartilhados (Frontend, Lambda e Node local)
│   ├── pluggy-client.ts                   # Cliente Pluggy API v2 (cursor pagination, +90d parcelas/agendamentos)
│   ├── pg-mappers.ts                      # Conversores snake_case (PostgreSQL) ↔ camelCase (TypeScript)
│   ├── transfer-detector.ts               # Deduplicação de Pix/TED mesmo CPF e pagamento de fatura
│   ├── categorizer.ts                     # Regras do usuário + mapa Pluggy + palavras-chave BR
│   ├── installment-engine.ts              # Projeção ilimitada de todas as parcelas futuras
│   ├── recurring-detector.ts              # Detecção automática de assinaturas, fixas e reajustes de preço
│   ├── projection-engine.ts               # Fluxo de caixa (regime vencimento + partida somente conta corrente)
│   └── bank-branding.ts                   # Identidade visual dinâmica para qualquer instituição Open Finance
├── server/                                # Servidor local opcional (Express + node:sqlite) para dev sem Docker
├── src/                                   # Frontend React + TypeScript + Vanilla CSS (Material Design 3 Expressive)
│   ├── index.css                          # Design tokens Light/Dark + Bottom Sheets M3 Expressive
│   ├── lib/api.ts                         # Auto-detecção: AWS Amplify Gen 3 SDK ou fallback local Express
│   └── pages/                             # 7 telas completas (Visão Geral, Extrato, Cartões, Assinaturas, Projeção, Metas, Open Finance)
└── tests/
    └── engines.test.ts                    # Testes unitários dos motores financeiros (Vitest)
```

---

## Scripts Disponíveis

```bash
npm run dev              # Sobe API local (SQLite) + Vite em modo desenvolvimento
npm run local            # Sobe AWS Amplify Gen 3 local backend (PostgreSQL + Auth via Docker/Finch)
npm run bootstrap:admin  # Cria/sincroniza a conta admin a partir de ADMIN_EMAIL + ADMIN_PASSWORD (secrets)
npm run deploy:preview   # Publica frontend + migrations no ambiente preview do Amplify Gen 3
npm run deploy:prod      # Publica frontend + migrations no ambiente production do Amplify Gen 3
npm run test             # Roda a suíte de testes unitários dos motores financeiros (Vitest)
npm run typecheck        # Verifica tipagem TypeScript (frontend + servidor + Lambda + scripts)
npm run build            # Gera build de produção otimizado (dist/)
```

---

## Segurança e Privacidade

- **Sem cadastro público:** `emailAndPassword.disableSignUp: true` em [`amplify.jsonc`](./amplify.jsonc) impede criação de novas contas.
- **Row-Level Security (RLS) restrito ao admin:** Todas as tabelas em `public` exigem `private.is_finiza_admin()`, bloqueando completamente o role `anon` e qualquer usuário não listado em `public.admins`. Valide a qualquer momento com `aws amplifygen3 db lint --env production --fail-on error`.
- **Secrets 100% isolados por desenvolvedor:** `ADMIN_PASSWORD`, `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` e `PLUGGY_WEBHOOK_SECRET` nunca são versionados no Git nem injetados no bundle do navegador.
- **Somente leitura bancária:** O Open Finance Brasil via Pluggy Passport concede acesso exclusivamente de consulta — nenhuma movimentação financeira pode ser executada pelo aplicativo.

---

## Créditos e Licença

Projeto idealizado e desenvolvido pela **[Inovacode](https://inovacode.dev/)** ([@InovacodeDev](https://github.com/InovacodeDev)).  
Distribuído sob a licença **[MIT](./LICENSE)**. Sinta-se à vontade para fazer fork, contribuir e adaptar para o seu controle financeiro pessoal.
