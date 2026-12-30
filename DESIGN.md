# DESIGN.md — Finiza (Material Design 3 Expressive)

## 1. Visão Geral do Produto
**Finiza** é uma aplicação web de controle financeiro pessoal integrada ao Open Finance Brasil (via Pluggy Passport), consolidando contas correntes, cartões de crédito, faturas, investimentos, orçamentos, metas e projeção de gastos para **Nubank**, **Mercado Pago** e **Banco do Brasil**.

## 2. Direção Estética — Material Design 3 Expressive
- **Personalidade:** Minimalista, moderna, energética onde importa e calma onde há leitura de dados.
- **Princípio M3 Expressive:** Um elemento *hero* de alto impacto por tela (ex.: saldo consolidado ou saldo projetado), combinado com formas orgânicas e generosas (`28px` / `pill`), hierarquia tipográfica forte e contrastes elevados, mantendo listas de transações, filtros e formulários limpos e imediatamente escaneáveis.
- **Idioma da Interface:** Português do Brasil (`pt-BR`), moeda `R$` (`1.234,56`), datas `DD/MM/AAAA`.

## 3. Sistema de Cores (Neutros Limpos + Vibrantes com Alto Contraste — WCAG AA+/AAA)

### Superfícies & Neutros (Light Theme Principal)
- `surface`: `#FAFAFA` — Fundo principal da aplicação
- `surface-container-lowest`: `#FFFFFF` — Cards principais e áreas de dados
- `surface-container-low`: `#F3F5F8` — Rail de navegação, barras secundárias e cards sutis
- `surface-container`: `#EAECEF` — Chips inativos, fundos de gráficos, trilhas de progresso
- `surface-container-high`: `#DFE3EA` — Estados hover neutros
- `on-surface`: `#0D1117` — Texto primário e números principais (contraste ~18:1)
- `on-surface-variant`: `#424A53` — Rótulos secundários, datas, legendas (contraste >8:1)
- `outline-variant`: `#D5DBE3` — Divisores sutis de `1px`

### Cores Vibrantes de Alto Contraste
- `primary`: `#004EEB` — Azul Cobalto vibrante (ação principal, item ativo na navegação, linha principal de projeção)
- `on-primary`: `#FFFFFF`
- `primary-container`: `#DCE7FF` / `on-primary-container`: `#001952`
- `secondary`: `#00995D` — Esmeralda vibrante (entradas, saldo positivo, metas no ritmo)
- `secondary-container`: `#CEFBE6` / `on-secondary-container`: `#00331D`
- `tertiary`: `#F04E1F` — Laranja Coral expressivo (projeções futuras, alertas de atenção, parcelas futuras)
- `tertiary-container`: `#FFE1D6` / `on-tertiary-container`: `#4A1100`
- `error`: `#D61936` — Carmesim de alto contraste (despesas, limite crítico, orçamento estourado)
- `error-container`: `#FFD9DF` / `on-error-container`: `#59000E`

### Identificadores de Instituição (somente em badges/avatares pequenos)
- **Nubank:** fundo `#820AD1`, texto `#FFFFFF` (monograma `Nu`)
- **Mercado Pago:** fundo `#009EE3`, texto `#FFFFFF` (monograma `MP`)
- **Banco do Brasil:** fundo `#F9DD16`, texto `#003882` (monograma `BB`)

## 4. Tipografia (Expressive Type Scale)
- **Família Principal:** `Plus Jakarta Sans` (display, títulos e UI)
- **Família Numérica/Tabular:** `Plus Jakarta Sans` ou `JetBrains Mono` com `font-variant-numeric: tabular-nums` obrigatório em todos os valores monetários (`R$`) e percentuais.
- **Escala:**
  - `Display Large` (Hero saldo): `44px–52px`, peso `800`, letter-spacing `-0.035em`, line-height `1.05`
  - `Headline Medium` (Títulos de página): `28px`, peso `700`, letter-spacing `-0.025em`
  - `Title Medium` (Títulos de card): `16px`, peso `700`, letter-spacing `-0.01em`
  - `Body Medium` (Transações/descrições): `14px`, peso `500`, line-height `1.45`
  - `Label Small` (Metadados/chips): `12px`, peso `600`, letter-spacing `0.02em`

## 5. Formas & Espaçamento (M3 Expressive Shapes)
- **Hero Cards & Painéis Principais:** `border-radius: 28px`
- **Cards de Conteúdo & Módulos:** `border-radius: 22px`
- **Inputs & List Items destacados:** `border-radius: 16px`
- **Botões, Segmented Controls, Chips, Navigation Pills & Badges:** `border-radius: 9999px` (pill completo)
- **Barras de Progresso Expressivas:** altura `10px–12px`, extremidades totalmente arredondadas (`9999px`), contraste claro entre preenchimento e trilha (`#EAECEF`).
- **Grid & Respiro:** Padding externo desktop `32px`, gap entre cards `20px`, padding interno de cards `24px`.

## 6. Navegação & Layout Responsivo
- **Desktop (`>= 1024px`):** Navigation Rail / Sidebar fixa limpa à esquerda (`248px`) em `surface-container-low` com logo **Finiza**, 6 itens de navegação em formato pill ativo (`primary-container` + `on-primary-container`), e footer discreto com status de sincronização Open Finance + botão pill **"Sincronizar"**.
- **Top Bar limpa:** Título da página à esquerda, seletor de mês/período em segmented pill ao centro/direita e botão de ação rápida (ex.: `+ Novo previsto` ou `Sincronizar`).
- **Mobile (`< 1024px`):** Navigation Bar inferior flutuante estilo M3 Expressive com 5 destinos principais + acesso a Conexões no topo.

## 7. Inventário de Telas do Finiza
1. **Visão Geral (`overview`)** — Card hero de Saldo Consolidado & Patrimônio, 3 cards horizontais de bancos (Nubank, Mercado Pago, Banco do Brasil), KPIs do mês (Entradas, Saídas, Balanço Livre, Faturas Abertas), gráfico de Fluxo de Caixa (real + projetado), resumo de categorias e alerta rápido de projeção.
2. **Transações (`transactions`)** — Barra de busca em pill, filtros expressivos (Banco, Categoria, Tipo, toggle "Ocultar transferências internas"), lista agrupada por data com valores tabulares alinhados à direita, indicação de Pix/Cartão/Parcela e bottom sheet para recategorizar ou criar regra automática.
3. **Cartões e Faturas (`cards`)** — Cards visuais minimalistas dos cartões (Nubank, Mercado Pago, BB) com limite utilizado/disponível, vencimento e fechamento, detalhamento da fatura aberta e cronograma de compras parceladas nos próximos meses.
4. **Assinaturas e Recorrentes (`recurring`)** — Custo mensal e impacto anualizado, próximas cobranças (15 dias), alertas de reajuste de preço detectados no Open Finance, filtros (Assinaturas digitais, Contas fixas, Anuais, Pausadas), simulador de economia anual ao pausar/cancelar e cadastro manual.
5. **Projeção de Gastos (`projections`)** — Hero com Saldo Projetado para 30/90/180 dias, gráfico combinado de barras (Realizado vs Projetado por 6 meses), blocos separados de *Despesas Recorrentes Detectadas*, *Parcelas Futuras de Cartão*, *Estimativa de Variáveis* e *Lançamentos Previstos* com botão de adicionar/simular gasto futuro.
6. **Orçamentos e Metas (`budgets-goals`)** — Grade de orçamentos mensais por categoria com barras expressivas de alto contraste (verde/laranja/carmesim) e seção de Metas Financeiras (ex.: Reserva de Emergência, Viagem) com progresso, valor acumulado e prazo estimado.
7. **Conexões Open Finance (`connections`)** — Gestão dos 3 bancos conectados via Pluggy Passport (Nubank, Mercado Pago, Banco do Brasil) com status, última sincronização, validade do consentimento, campo para `itemId`, histórico de sincronizações e tabela de regras de categorização automática.
