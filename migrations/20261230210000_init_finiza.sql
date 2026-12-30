-- ============================================================================
-- Finiza — Initial PostgreSQL Schema & Row-Level Security (AWS Amplify Gen 3)
-- Open-source personal finance mirror for Open Finance Brasil (Pluggy Passport)
-- Developed by Inovacode (https://inovacode.dev)
-- ============================================================================

-- 1. Sole Admin registry (follows Amplify Gen 3 "Admins from a table" pattern)
-- Public sign-up is disabled in amplify.jsonc; the developer's unique admin user
-- is provisioned from secrets (ADMIN_EMAIL / ADMIN_PASSWORD) via bootstrap-admin.
create table public.admins (
  user_id text primary key references auth."user"(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

create policy "admins_see_self"
  on public.admins
  for select
  to authenticated
  using (user_id = (select auth.uid()));

grant select on public.admins to authenticated;

-- Helper schema & security definer check so RLS policies avoid recursion
-- and pass `aws amplifygen3 db lint --fail-on error` with zero warnings.
create schema if not exists private;

create or replace function private.is_finiza_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admins a
    where a.user_id = (select auth.uid())
  );
$$;

grant usage on schema private to authenticated;
grant execute on function private.is_finiza_admin() to authenticated;

-- ============================================================================
-- 2. Open Finance Connections (dynamic institutions, up to 5 free on Pluggy Passport)
-- ============================================================================
create table public.bank_connections (
  id text primary key,
  item_id text not null unique,
  connector_id integer,
  institution_name text not null,
  short_code text not null,
  brand_bg text not null,
  brand_fg text not null,
  image_url text,
  status text not null default 'PENDING',
  execution_status text,
  consent_expires_at text,
  last_synced_at text,
  created_at text not null default to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
);

alter table public.bank_connections enable row level security;

create policy "bank_connections_admin_select"
  on public.bank_connections for select to authenticated
  using ((select private.is_finiza_admin()));

create policy "bank_connections_admin_insert"
  on public.bank_connections for insert to authenticated
  with check ((select private.is_finiza_admin()));

create policy "bank_connections_admin_update"
  on public.bank_connections for update to authenticated
  using ((select private.is_finiza_admin()))
  with check ((select private.is_finiza_admin()));

create policy "bank_connections_admin_delete"
  on public.bank_connections for delete to authenticated
  using ((select private.is_finiza_admin()));

grant select, insert, update, delete on public.bank_connections to authenticated;

-- ============================================================================
-- 3. Bank Accounts & Credit Cards (100% Open Finance mirror)
-- ============================================================================
create table public.bank_accounts (
  id text primary key,
  connection_id text not null references public.bank_connections(id) on delete cascade,
  item_id text not null,
  name text not null,
  marketing_name text,
  number text,
  type text not null,
  subtype text not null,
  currency_code text not null default 'BRL',
  balance double precision not null default 0,
  closing_balance double precision,
  automatically_invested_balance double precision,
  credit_limit double precision,
  available_credit_limit double precision,
  balance_close_date text,
  balance_due_date text,
  minimum_payment double precision,
  card_brand text,
  card_level text,
  updated_at text not null
);

create index bank_accounts_connection_idx on public.bank_accounts (connection_id);
alter table public.bank_accounts enable row level security;

create policy "bank_accounts_admin_select"
  on public.bank_accounts for select to authenticated
  using ((select private.is_finiza_admin()));

grant select on public.bank_accounts to authenticated;

-- ============================================================================
-- 4. Credit Card Bills (due-date cashflow regime)
-- ============================================================================
create table public.credit_card_bills (
  id text primary key,
  account_id text not null references public.bank_accounts(id) on delete cascade,
  connection_id text not null references public.bank_connections(id) on delete cascade,
  due_date text not null,
  due_month text not null,
  closing_date text,
  total_amount double precision not null default 0,
  minimum_payment_amount double precision,
  allows_installments boolean not null default true,
  paid_amount double precision not null default 0,
  status text not null default 'OPEN'
);

create index credit_card_bills_account_idx on public.credit_card_bills (account_id);
create index credit_card_bills_due_month_idx on public.credit_card_bills (due_month);
alter table public.credit_card_bills enable row level security;

create policy "credit_card_bills_admin_select"
  on public.credit_card_bills for select to authenticated
  using ((select private.is_finiza_admin()));

grant select on public.credit_card_bills to authenticated;

-- ============================================================================
-- 5. Categories (seeded with Finiza default PT-BR categories)
-- ============================================================================
create table public.categories (
  id text primary key,
  name text not null,
  color text not null,
  is_system boolean not null default false
);

alter table public.categories enable row level security;

create policy "categories_admin_select"
  on public.categories for select to authenticated
  using ((select private.is_finiza_admin()));

grant select on public.categories to authenticated;

insert into public.categories (id, name, color, is_system) values
  ('moradia', 'Moradia', '#004EEB', true),
  ('alimentacao', 'Alimentação', '#E84819', true),
  ('transporte', 'Transporte', '#008A54', true),
  ('assinaturas', 'Assinaturas', '#6D28D9', true),
  ('saude', 'Saúde', '#0891B2', true),
  ('compras', 'Compras', '#D11936', true),
  ('lazer', 'Lazer', '#CA8A04', true),
  ('educacao', 'Educação', '#2563EB', true),
  ('servicos', 'Serviços & Taxas', '#475569', true),
  ('fatura_cartao', 'Fatura de Cartão', '#E84819', true),
  ('investimentos', 'Investimentos', '#0F766E', true),
  ('receita', 'Receitas', '#008A54', true),
  ('transferencia', 'Transferência Interna', '#64748B', true),
  ('outros', 'Outros', '#52525B', true)
on conflict (id) do nothing;

-- ============================================================================
-- 6. Transactions (100% Open Finance mirror; admin may recategorize or toggle internal)
-- ============================================================================
create table public.transactions (
  id text primary key,
  pluggy_id text not null unique,
  account_id text not null references public.bank_accounts(id) on delete cascade,
  connection_id text not null references public.bank_connections(id) on delete cascade,
  account_type text not null,
  description text not null,
  description_raw text,
  amount double precision not null,
  currency_code text not null default 'BRL',
  date text not null,
  type text not null,
  status text not null,
  category_id text not null default 'outros',
  category_locked boolean not null default false,
  pluggy_category text,
  operation_type text,
  payment_method text,
  counterparty_name text,
  counterparty_document text,
  is_internal boolean not null default false,
  internal_locked boolean not null default false,
  internal_reason text,
  bill_id text,
  bill_forecast_date text,
  installment_number integer,
  total_installments integer,
  purchase_date text,
  card_number text,
  provider_id text
);

create index transactions_date_idx on public.transactions (date desc);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_connection_idx on public.transactions (connection_id);
create index transactions_bill_idx on public.transactions (bill_id);
alter table public.transactions enable row level security;

create policy "transactions_admin_select"
  on public.transactions for select to authenticated
  using ((select private.is_finiza_admin()));

create policy "transactions_admin_update"
  on public.transactions for update to authenticated
  using ((select private.is_finiza_admin()))
  with check ((select private.is_finiza_admin()));

grant select on public.transactions to authenticated;
grant update (category_id, category_locked, is_internal, internal_locked, internal_reason) on public.transactions to authenticated;

-- ============================================================================
-- 7. Investments (counted in Consolidated Net Worth, excluded from checking cashflow start)
-- ============================================================================
create table public.investments (
  id text primary key,
  connection_id text not null references public.bank_connections(id) on delete cascade,
  name text not null,
  code text,
  type text not null,
  subtype text,
  balance double precision not null default 0,
  amount_original double precision,
  amount_profit double precision,
  annual_rate double precision,
  status text not null default 'ACTIVE',
  updated_at text not null
);

create index investments_connection_idx on public.investments (connection_id);
alter table public.investments enable row level security;

create policy "investments_admin_select"
  on public.investments for select to authenticated
  using ((select private.is_finiza_admin()));

grant select on public.investments to authenticated;

-- ============================================================================
-- 8. Auto-Categorization Rules
-- ============================================================================
create table public.category_rules (
  id text primary key,
  pattern text not null,
  category_id text not null,
  hits integer not null default 0,
  created_at text not null default to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
);

alter table public.category_rules enable row level security;

create policy "category_rules_admin_select"
  on public.category_rules for select to authenticated
  using ((select private.is_finiza_admin()));

create policy "category_rules_admin_insert"
  on public.category_rules for insert to authenticated
  with check ((select private.is_finiza_admin()));

create policy "category_rules_admin_update"
  on public.category_rules for update to authenticated
  using ((select private.is_finiza_admin()))
  with check ((select private.is_finiza_admin()));

create policy "category_rules_admin_delete"
  on public.category_rules for delete to authenticated
  using ((select private.is_finiza_admin()));

grant select, insert, update, delete on public.category_rules to authenticated;

-- ============================================================================
-- 9. Subscriptions & Fixed Bills (auto-detected from Open Finance history)
-- ============================================================================
create table public.recurring_items (
  id text primary key,
  title text not null,
  normalized_key text not null unique,
  connection_id text not null references public.bank_connections(id) on delete cascade,
  account_id text not null,
  method text not null,
  amount double precision not null,
  previous_amount double precision,
  price_change double precision not null default 0,
  cycle text not null default 'monthly',
  day integer not null default 1,
  renewal_month text,
  category_id text not null default 'assinaturas',
  kind text not null default 'subscription',
  source text not null default 'OPEN_FINANCE',
  active boolean not null default true,
  last_charged_at text not null
);

alter table public.recurring_items enable row level security;

create policy "recurring_items_admin_select"
  on public.recurring_items for select to authenticated
  using ((select private.is_finiza_admin()));

create policy "recurring_items_admin_update"
  on public.recurring_items for update to authenticated
  using ((select private.is_finiza_admin()))
  with check ((select private.is_finiza_admin()));

grant select on public.recurring_items to authenticated;
grant update (active, kind, cycle, category_id, title, renewal_month) on public.recurring_items to authenticated;

-- ============================================================================
-- 10. Monthly Budgets (manual CRUD allowed)
-- ============================================================================
create table public.budgets (
  category_id text primary key,
  monthly_limit double precision not null check (monthly_limit > 0)
);

alter table public.budgets enable row level security;

create policy "budgets_admin_select"
  on public.budgets for select to authenticated
  using ((select private.is_finiza_admin()));

create policy "budgets_admin_insert"
  on public.budgets for insert to authenticated
  with check ((select private.is_finiza_admin()));

create policy "budgets_admin_update"
  on public.budgets for update to authenticated
  using ((select private.is_finiza_admin()))
  with check ((select private.is_finiza_admin()));

create policy "budgets_admin_delete"
  on public.budgets for delete to authenticated
  using ((select private.is_finiza_admin()));

grant select, insert, update, delete on public.budgets to authenticated;

-- ============================================================================
-- 11. Financial Goals (manual CRUD allowed)
-- ============================================================================
create table public.goals (
  id text primary key,
  title text not null,
  target_amount double precision not null check (target_amount > 0),
  current_amount double precision not null default 0,
  monthly_contribution double precision not null default 0,
  linked_investment_id text,
  color text not null default '#004EEB'
);

alter table public.goals enable row level security;

create policy "goals_admin_select"
  on public.goals for select to authenticated
  using ((select private.is_finiza_admin()));

create policy "goals_admin_insert"
  on public.goals for insert to authenticated
  with check ((select private.is_finiza_admin()));

create policy "goals_admin_update"
  on public.goals for update to authenticated
  using ((select private.is_finiza_admin()))
  with check ((select private.is_finiza_admin()));

create policy "goals_admin_delete"
  on public.goals for delete to authenticated
  using ((select private.is_finiza_admin()));

grant select, insert, update, delete on public.goals to authenticated;

-- ============================================================================
-- 12. Open Finance Sync Audit Logs
-- ============================================================================
create table public.sync_logs (
  id text primary key,
  timestamp text not null,
  scope text not null,
  transactions_added integer not null default 0,
  transactions_updated integer not null default 0,
  internal_transfers_detected integer not null default 0,
  status text not null,
  message text
);

create index sync_logs_timestamp_idx on public.sync_logs (timestamp desc);
alter table public.sync_logs enable row level security;

create policy "sync_logs_admin_select"
  on public.sync_logs for select to authenticated
  using ((select private.is_finiza_admin()));

grant select on public.sync_logs to authenticated;
