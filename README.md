# Finiza — Controle Financeiro Pessoal com Open Finance Brasil

> Desenvolvido pela **[Inovacode](https://inovacode.dev/)** • Código aberto sob licença MIT • Repositório oficial: **[InovacodeDev/finiza](https://github.com/InovacodeDev/finiza)**

Aplicação open-source, minimalista e no padrão **Material Design 3 Expressive** para controle financeiro pessoal integrado ao **Open Finance Brasil** via **[Pluggy Passport](https://www.pluggy.ai/passport)** (gratuito para uso pessoal com até **5 contas do mesmo CPF**).

Construído pela **Inovacode** com **TypeScript**, **Node.js**, **React (Vite)** e **AWS Amplify Gen 2 (DynamoDB + Cognito + AppSync + Lambda)** — **sem nenhum dado de deploy fixo no repositório**, pronto para você fazer **fork** e publicar na sua própria conta AWS com total privacidade.

---

## Principais Funcionalidades

- **Espelho 100% Open Finance (até 5 contas de qualquer banco):** Conecte qualquer uma das 220+ instituições suportadas pela Pluggy (Nubank, Mercado Pago, Banco do Brasil, Itaú, Inter, Bradesco, Santander, C6, BTG, XP, etc.). Nome, cores, contas, cartões, faturas, investimentos e recorrências são descobertos automaticamente.
- **Regime de Vencimento de Fatura:** Compras individuais no crédito ficam organizadas exclusivamente na tela **Cartões e Faturas**. No extrato mensal e na Visão Geral entra apenas o **valor consolidado da fatura no mês de vencimento**, sem duplicidade com o pagamento da fatura.
- **Detecção de Transferências Internas:** Pix/TED entre contas do mesmo CPF e pagamentos de fatura são detectados automaticamente para não inflar receitas e despesas.
- **Parcelamentos Sem Limite de Meses:** Todas as parcelas futuras de compras parceladas (sejam 6, 10, 12, 18 ou 24 meses) são rastreadas e incluídas até a última prestação na tela de Cartões e na Projeção de Gastos.
- **Assinaturas e Contas Fixas:** Tela dedicada com detecção automática pelo histórico Open Finance, próximas cobranças (15 dias), alertas de reajuste de preço, impacto anualizado e pausa para simular economia.
- **Projeção de Fluxo de Caixa:** Parte **apenas do saldo livre em contas correntes** (mantendo investimentos separados no Patrimônio Consolidado), projetando receitas base, recorrentes ativas, todas as parcelas futuras e média móvel de variáveis.
- **Orçamentos e Metas:** Os únicos cadastros manuais do app — limites mensais por categoria e metas financeiras (com opção de vincular o saldo da meta automaticamente a um investimento sincronizado).
- **Acesso Exclusivo Admin:** Cadastro público desativado no AWS Cognito (`allowAdminCreateUserOnly: true`). Apenas a conta administradora criada automaticamente na inicialização do backend pode fazer login.

---

## Guia Completo: Fork → Pluggy Passport → Deploy no AWS Amplify

> **Zero configuração fixa:** Este repositório não versiona `amplify_outputs.json`, `.env`, bancos locais ou chaves da AWS/Pluggy. Ao fazer fork, seu deploy cria uma infraestrutura 100% isolada na **sua** conta AWS.

### Passo 1 — Faça o Fork do repositório
1. Acesse **[github.com/InovacodeDev/finiza](https://github.com/InovacodeDev/finiza)** e clique em **Fork** no topo da página para copiar o projeto para a sua conta do GitHub.

### Passo 2 — Crie sua conta gratuita no Pluggy Passport (Open Finance)
1. Acesse **[passport.pluggy.ai](https://passport.pluggy.ai/)** e entre com sua conta (self-service e gratuito para uso pessoal).
2. Verifique seu CPF conectando sua primeira conta PF pelo Open Finance.
3. Conecte as demais instituições desejadas na Carteira (**até 5 conexões gratuitas** do mesmo CPF).
4. No menu **Acesso via API**:
   - Selecione as conexões que deseja disponibilizar para o Finiza e clique em **Criar acesso**.
   - Guarde o **`Client ID`** e o **`Client Secret`** (o secret aparece apenas uma vez).
   - Em **Conexões na API**, aguarde o status ficar *"Disponível na API"* e anote o **`itemId`** de cada banco conectado.

### Passo 3 — Deploy na sua conta AWS Amplify
1. Acesse o **[AWS Amplify Console](https://console.aws.amazon.com/amplify/)** na sua conta AWS.
2. Clique em **Create new app** → escolha **GitHub** → selecione o **seu fork** do Finiza e a branch `main`.
3. O Amplify detectará automaticamente o arquivo [`amplify.yml`](./amplify.yml) (backend Gen 2 + build Vite).
4. Antes de concluir (ou em **Hosting → Secrets** após criar o app), cadastre os **4 Secrets obrigatórios**:

| Secret | Descrição | Exemplo |
| --- | --- | --- |
| `ADMIN_EMAIL` | E-mail da conta única de administrador (criada automaticamente no Cognito) | `voce@seudominio.com` |
| `ADMIN_PASSWORD` | Senha forte da conta admin (mín. 8 chars, maiúscula, minúscula, número e símbolo) | `SuaSenhaForte!2027` |
| `PLUGGY_CLIENT_ID` | Client ID gerado no Pluggy Passport | `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` |
| `PLUGGY_CLIENT_SECRET` | Client Secret gerado no Pluggy Passport | `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` |

5. Dispare o build (**Save and deploy**). Durante o deploy, o AWS Amplify provisionará automaticamente:
   - **Amazon Cognito** com cadastro público bloqueado (`allowAdminCreateUserOnly: true`)
   - **Lambda `seed-admin`** que cria automaticamente sua conta `ADMIN_EMAIL` + categorias padrão no DynamoDB
   - **Amazon DynamoDB + AWS AppSync** para persistência dos seus dados financeiros
   - **Lambda `pluggy-sync`** (execução agendada diária via EventBridge + botão sob demanda no app)
   - **Lambda `pluggy-webhook`** com URL dedicada para atualizações em tempo real

6. *(Opcional)* Para sincronização automática via webhook sempre que um banco atualizar dados, pegue a `pluggyWebhookUrl` nos outputs do deploy do Amplify e cadastre-a no Pluggy Passport para os eventos `item/updated` e `transactions/updated`.

### Passo 4 — Conecte seus bancos no Finiza
1. Abra a URL gerada pelo AWS Amplify e faça login com o `ADMIN_EMAIL` e `ADMIN_PASSWORD` configurados no Passo 3.
2. Acesse a aba **Open Finance** → clique em **Conectar conta**.
3. Cole o **`itemId`** de cada banco copiado do Pluggy Passport (até 5 contas). O Finiza buscará automaticamente o nome da instituição, cores, saldos, cartões, faturas, parcelas, investimentos e assinaturas.

---

## Desenvolvimento Local

Você pode rodar o Finiza localmente de duas formas:

### Opção A — Modo Local Rápido (Node + SQLite + API Real da Pluggy)
Ideal para desenvolver ou testar com seus dados reais da Pluggy sem precisar provisionar nada na AWS ainda:

```bash
# 1. Instale as dependências
npm install

# 2. Copie o template de variáveis de ambiente
cp .env.example .env
# Edite .env com ADMIN_EMAIL, ADMIN_PASSWORD, PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET

# 3. Inicie API local (porta 3001) + Frontend Vite (porta 5173)
npm run dev
```

Acesse `http://localhost:5173` e entre com o `ADMIN_EMAIL` e `ADMIN_PASSWORD` definidos no seu `.env`. O banco local SQLite é criado automaticamente em `.data/finiza.db` (ignorado pelo Git).

### Opção B — AWS Amplify Cloud Sandbox (Cognito + DynamoDB reais na AWS)
Se você já tem a AWS CLI autenticada localmente:

```bash
# Configure os 4 secrets no sandbox da sua conta AWS
npx ampx sandbox secret set ADMIN_EMAIL
npx ampx sandbox secret set ADMIN_PASSWORD
npx ampx sandbox secret set PLUGGY_CLIENT_ID
npx ampx sandbox secret set PLUGGY_CLIENT_SECRET

# Suba o backend Amplify Gen 2 (gera amplify_outputs.json localmente)
npm run sandbox

# Em outro terminal, inicie o frontend Vite (detecta amplify_outputs.json automaticamente)
npm run dev:web
```

---

## Scripts Disponíveis

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Roda backend local (`server/index.ts`) + frontend Vite em paralelo |
| `npm run dev:web` | Roda apenas o frontend Vite (`http://localhost:5173`) |
| `npm run dev:api` | Roda apenas a API local Node/Express (`http://localhost:3001`) |
| `npm run sandbox` | Provisiona sandbox pessoal AWS Amplify Gen 2 (`npx ampx sandbox`) |
| `npm run test` | Executa a suíte de testes unitários dos motores financeiros (`vitest`) |
| `npm run typecheck` | Valida tipagem TypeScript de frontend, shared, server e Amplify |
| `npm run build` | Compila TypeScript e gera bundle de produção Vite em `dist/` |

---

## Estrutura do Projeto

```text
finiza/
├── amplify/                     # Backend AWS Amplify Gen 2 (Cognito, AppSync/DynamoDB, Lambdas)
│   ├── auth/resource.ts         # Cognito Email Auth
│   ├── data/resource.ts         # Schema DynamoDB + mutation triggerPluggySync
│   ├── functions/
│   │   ├── seed-admin/          # Cria automaticamente a conta admin única + categorias
│   │   ├── pluggy-sync/         # Sync diário (EventBridge) + sob demanda via Pluggy API v2
│   │   └── pluggy-webhook/      # Receptor de webhooks Pluggy
│   └── backend.ts               # Bloqueio de self-signup, permissões IAM e trigger de seed
├── shared/                      # Motores financeiros puros (compartilhados entre Lambda, API local e Web)
│   ├── pluggy-client.ts         # Cliente Pluggy API v2 com cursor pagination
│   ├── transfer-detector.ts     # Pareamento de transferências mesmo CPF + pagamentos de fatura
│   ├── categorizer.ts           # Categorização por prioridade (manual > regras > Pluggy > keywords)
│   ├── installment-engine.ts    # Rastreamento e projeção de TODAS as parcelas futuras (sem limite)
│   ├── recurring-detector.ts    # Detecção automática de assinaturas, fixas e reajustes
│   ├── projection-engine.ts     # Regime de vencimento de fatura + projeção de fluxo de caixa
│   └── bank-branding.ts         # Identidade visual dinâmica para qualquer banco conectado
├── server/                      # API local Node/Express + SQLite para dev rápido
├── src/                         # Frontend React + Vite + Vanilla CSS (Material Design 3 Expressive)
├── tests/                       # Testes automatizados dos motores financeiros
├── amplify.yml                  # Build spec fork-ready para AWS Amplify Hosting
└── DESIGN.md                    # Especificação visual Material Design 3 Expressive
```

---

## Segurança e Privacidade

- O acesso ao Pluggy Passport é **somente leitura** — o Finiza nunca tem permissão para movimentar dinheiro nem armazena senhas bancárias.
- `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET` residem exclusivamente no backend (AWS Secrets Manager / `.env` local) e nunca são enviados ao navegador.
- Nenhum arquivo de ambiente (`.env`), banco de dados (`.data/*.db`) ou output de deploy (`amplify_outputs.json`) é versionado no Git.

---

## Sobre a Inovacode & Licença

Projeto open-source desenvolvido pela **[Inovacode](https://inovacode.dev/)** ([github.com/InovacodeDev](https://github.com/InovacodeDev)).

Distribuído sob a licença **[MIT](./LICENSE)** — fique à vontade para fazer fork, personalizar e rodar na sua própria conta AWS Amplify.

