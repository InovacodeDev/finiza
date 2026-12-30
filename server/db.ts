import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_CATEGORIES } from '../shared/default-categories.js';
import type {
  BankAccount,
  BankConnection,
  Budget,
  Category,
  CategoryRule,
  CreditCardBill,
  Goal,
  Investment,
  RecurringItem,
  SyncLog,
  Transaction,
} from '../shared/types.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.FINIZA_DB_PATH || path.join(DATA_DIR, 'finiza.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS admin_user (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bank_connections (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL UNIQUE,
    connector_id INTEGER,
    institution_name TEXT NOT NULL,
    short_code TEXT NOT NULL,
    brand_bg TEXT NOT NULL,
    brand_fg TEXT NOT NULL,
    image_url TEXT,
    status TEXT NOT NULL,
    execution_status TEXT,
    consent_expires_at TEXT,
    last_synced_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bank_accounts (
    id TEXT PRIMARY KEY,
    connection_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    name TEXT NOT NULL,
    marketing_name TEXT,
    number TEXT,
    type TEXT NOT NULL,
    subtype TEXT NOT NULL,
    currency_code TEXT NOT NULL,
    balance REAL NOT NULL,
    closing_balance REAL,
    automatically_invested_balance REAL,
    credit_limit REAL,
    available_credit_limit REAL,
    balance_close_date TEXT,
    balance_due_date TEXT,
    minimum_payment REAL,
    card_brand TEXT,
    card_level TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS credit_card_bills (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    connection_id TEXT NOT NULL,
    due_date TEXT NOT NULL,
    due_month TEXT NOT NULL,
    closing_date TEXT,
    total_amount REAL NOT NULL,
    minimum_payment_amount REAL,
    allows_installments INTEGER NOT NULL DEFAULT 1,
    paid_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    pluggy_id TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL,
    connection_id TEXT NOT NULL,
    account_type TEXT NOT NULL,
    description TEXT NOT NULL,
    description_raw TEXT,
    amount REAL NOT NULL,
    currency_code TEXT NOT NULL,
    date TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    category_id TEXT NOT NULL,
    category_locked INTEGER NOT NULL DEFAULT 0,
    pluggy_category TEXT,
    operation_type TEXT,
    payment_method TEXT,
    counterparty_name TEXT,
    counterparty_document TEXT,
    is_internal INTEGER NOT NULL DEFAULT 0,
    internal_locked INTEGER NOT NULL DEFAULT 0,
    internal_reason TEXT,
    bill_id TEXT,
    bill_forecast_date TEXT,
    installment_number INTEGER,
    total_installments INTEGER,
    purchase_date TEXT,
    card_number TEXT,
    provider_id TEXT
  );

  CREATE TABLE IF NOT EXISTS investments (
    id TEXT PRIMARY KEY,
    connection_id TEXT NOT NULL,
    name TEXT NOT NULL,
    code TEXT,
    type TEXT NOT NULL,
    subtype TEXT,
    balance REAL NOT NULL,
    amount_original REAL,
    amount_profit REAL,
    annual_rate REAL,
    status TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    is_system INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS category_rules (
    id TEXT PRIMARY KEY,
    pattern TEXT NOT NULL,
    category_id TEXT NOT NULL,
    hits INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS recurring_items (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    normalized_key TEXT NOT NULL UNIQUE,
    connection_id TEXT NOT NULL,
    account_id TEXT NOT NULL,
    method TEXT NOT NULL,
    amount REAL NOT NULL,
    previous_amount REAL,
    price_change REAL NOT NULL DEFAULT 0,
    cycle TEXT NOT NULL,
    day INTEGER NOT NULL,
    renewal_month TEXT,
    category_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    last_charged_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS budgets (
    category_id TEXT PRIMARY KEY,
    monthly_limit REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    target_amount REAL NOT NULL,
    current_amount REAL NOT NULL,
    monthly_contribution REAL NOT NULL,
    linked_investment_id TEXT,
    color TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sync_logs (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    scope TEXT NOT NULL,
    transactions_added INTEGER NOT NULL,
    transactions_updated INTEGER NOT NULL,
    internal_transfers_detected INTEGER NOT NULL,
    status TEXT NOT NULL,
    message TEXT
  );
`);

export function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

/**
 * Auto-seeds the sole Admin user (NO public sign-up!) and default categories on DB init.
 * Uses ADMIN_EMAIL and ADMIN_PASSWORD from the developer's private environment/secrets.
 * If ADMIN_PASSWORD is not set in local dev, generates a random one-time password and prints it once.
 */
export function ensureSeededDatabase() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@finiza.local').trim().toLowerCase();
  let adminPassword = (process.env.ADMIN_PASSWORD || '').trim();

  const existingAdmin = db.prepare('SELECT id, email FROM admin_user WHERE id = 1').get() as
    | { id: number; email: string }
    | undefined;

  if (!existingAdmin) {
    if (!adminPassword) {
      adminPassword = crypto.randomBytes(12).toString('base64url');
      console.warn(
        `[Finiza] ADMIN_PASSWORD não definido no .env. Senha temporária gerada para ${adminEmail}: ${adminPassword}`
      );
      console.warn(
        '[Finiza] Recomendado: defina ADMIN_EMAIL e ADMIN_PASSWORD únicos no seu .env (ou Secrets no AWS Amplify).'
      );
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(adminPassword, salt);
    db.prepare(
      'INSERT INTO admin_user (id, email, password_hash, salt, created_at) VALUES (1, ?, ?, ?, ?)'
    ).run(adminEmail, passwordHash, salt, new Date().toISOString());
  }

  const insertCat = db.prepare(
    'INSERT OR IGNORE INTO categories (id, name, color, is_system) VALUES (?, ?, ?, ?)'
  );
  for (const cat of DEFAULT_CATEGORIES) {
    insertCat.run(cat.id, cat.name, cat.color, cat.isSystem ? 1 : 0);
  }
}

export function verifyAdminCredentials(email: string, password: string): { email: string } | null {
  const row = db
    .prepare('SELECT email, password_hash, salt FROM admin_user WHERE id = 1')
    .get() as { email: string; password_hash: string; salt: string } | undefined;

  if (!row) return null;
  if (row.email.toLowerCase() !== email.trim().toLowerCase()) return null;

  const candidate = hashPassword(password, row.salt);
  const ok = crypto.timingSafeEqual(
    Buffer.from(candidate, 'hex'),
    Buffer.from(row.password_hash, 'hex')
  );
  return ok ? { email: row.email } : null;
}

// =========================================================================
// REPOSITORY QUERIES
// =========================================================================
export function getAllConnections(): BankConnection[] {
  const rows = db.prepare('SELECT * FROM bank_connections ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    itemId: String(r.item_id),
    connectorId: r.connector_id != null ? Number(r.connector_id) : null,
    institutionName: String(r.institution_name),
    shortCode: String(r.short_code),
    brandBg: String(r.brand_bg),
    brandFg: String(r.brand_fg),
    imageUrl: r.image_url ? String(r.image_url) : null,
    status: String(r.status) as BankConnection['status'],
    executionStatus: r.execution_status ? String(r.execution_status) : null,
    consentExpiresAt: r.consent_expires_at ? String(r.consent_expires_at) : null,
    lastSyncedAt: r.last_synced_at ? String(r.last_synced_at) : null,
    createdAt: String(r.created_at),
  }));
}

export function upsertConnection(conn: BankConnection) {
  db.prepare(`
    INSERT INTO bank_connections (
      id, item_id, connector_id, institution_name, short_code, brand_bg, brand_fg,
      image_url, status, execution_status, consent_expires_at, last_synced_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(item_id) DO UPDATE SET
      connector_id = excluded.connector_id,
      institution_name = excluded.institution_name,
      short_code = excluded.short_code,
      brand_bg = excluded.brand_bg,
      brand_fg = excluded.brand_fg,
      image_url = excluded.image_url,
      status = excluded.status,
      execution_status = excluded.execution_status,
      consent_expires_at = excluded.consent_expires_at,
      last_synced_at = excluded.last_synced_at
  `).run(
    conn.id,
    conn.itemId,
    conn.connectorId ?? null,
    conn.institutionName,
    conn.shortCode,
    conn.brandBg,
    conn.brandFg,
    conn.imageUrl ?? null,
    conn.status,
    conn.executionStatus ?? null,
    conn.consentExpiresAt ?? null,
    conn.lastSyncedAt ?? null,
    conn.createdAt
  );
}

export function deleteConnectionById(id: string) {
  db.prepare('DELETE FROM transactions WHERE connection_id = ?').run(id);
  db.prepare('DELETE FROM credit_card_bills WHERE connection_id = ?').run(id);
  db.prepare('DELETE FROM bank_accounts WHERE connection_id = ?').run(id);
  db.prepare('DELETE FROM investments WHERE connection_id = ?').run(id);
  db.prepare('DELETE FROM recurring_items WHERE connection_id = ?').run(id);
  db.prepare('DELETE FROM bank_connections WHERE id = ?').run(id);
}

export function getAllAccounts(): BankAccount[] {
  const rows = db.prepare('SELECT * FROM bank_accounts ORDER BY type ASC, name ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    connectionId: String(r.connection_id),
    itemId: String(r.item_id),
    name: String(r.name),
    marketingName: r.marketing_name ? String(r.marketing_name) : null,
    number: r.number ? String(r.number) : null,
    type: String(r.type) as BankAccount['type'],
    subtype: String(r.subtype),
    currencyCode: String(r.currency_code),
    balance: Number(r.balance),
    closingBalance: r.closing_balance != null ? Number(r.closing_balance) : null,
    automaticallyInvestedBalance: r.automatically_invested_balance != null ? Number(r.automatically_invested_balance) : null,
    creditLimit: r.credit_limit != null ? Number(r.credit_limit) : null,
    availableCreditLimit: r.available_credit_limit != null ? Number(r.available_credit_limit) : null,
    balanceCloseDate: r.balance_close_date ? String(r.balance_close_date) : null,
    balanceDueDate: r.balance_due_date ? String(r.balance_due_date) : null,
    minimumPayment: r.minimum_payment != null ? Number(r.minimum_payment) : null,
    cardBrand: r.card_brand ? String(r.card_brand) : null,
    cardLevel: r.card_level ? String(r.card_level) : null,
    updatedAt: String(r.updated_at),
  }));
}

export function upsertAccount(acc: BankAccount) {
  db.prepare(`
    INSERT INTO bank_accounts (
      id, connection_id, item_id, name, marketing_name, number, type, subtype,
      currency_code, balance, closing_balance, automatically_invested_balance,
      credit_limit, available_credit_limit, balance_close_date, balance_due_date,
      minimum_payment, card_brand, card_level, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      marketing_name = excluded.marketing_name,
      balance = excluded.balance,
      closing_balance = excluded.closing_balance,
      automatically_invested_balance = excluded.automatically_invested_balance,
      credit_limit = excluded.credit_limit,
      available_credit_limit = excluded.available_credit_limit,
      balance_close_date = excluded.balance_close_date,
      balance_due_date = excluded.balance_due_date,
      minimum_payment = excluded.minimum_payment,
      card_brand = excluded.card_brand,
      card_level = excluded.card_level,
      updated_at = excluded.updated_at
  `).run(
    acc.id,
    acc.connectionId,
    acc.itemId,
    acc.name,
    acc.marketingName ?? null,
    acc.number ?? null,
    acc.type,
    acc.subtype,
    acc.currencyCode,
    acc.balance,
    acc.closingBalance ?? null,
    acc.automaticallyInvestedBalance ?? null,
    acc.creditLimit ?? null,
    acc.availableCreditLimit ?? null,
    acc.balanceCloseDate ?? null,
    acc.balanceDueDate ?? null,
    acc.minimumPayment ?? null,
    acc.cardBrand ?? null,
    acc.cardLevel ?? null,
    acc.updatedAt
  );
}

export function getAllBills(): CreditCardBill[] {
  const rows = db.prepare('SELECT * FROM credit_card_bills ORDER BY due_date DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    accountId: String(r.account_id),
    connectionId: String(r.connection_id),
    dueDate: String(r.due_date),
    dueMonth: String(r.due_month),
    closingDate: r.closing_date ? String(r.closing_date) : null,
    totalAmount: Number(r.total_amount),
    minimumPaymentAmount: r.minimum_payment_amount != null ? Number(r.minimum_payment_amount) : null,
    allowsInstallments: Boolean(r.allows_installments),
    paidAmount: Number(r.paid_amount),
    status: String(r.status) as CreditCardBill['status'],
  }));
}

export function upsertBill(bill: CreditCardBill) {
  db.prepare(`
    INSERT INTO credit_card_bills (
      id, account_id, connection_id, due_date, due_month, closing_date,
      total_amount, minimum_payment_amount, allows_installments, paid_amount, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      due_date = excluded.due_date,
      due_month = excluded.due_month,
      closing_date = excluded.closing_date,
      total_amount = excluded.total_amount,
      minimum_payment_amount = excluded.minimum_payment_amount,
      allows_installments = excluded.allows_installments,
      paid_amount = excluded.paid_amount,
      status = excluded.status
  `).run(
    bill.id,
    bill.accountId,
    bill.connectionId,
    bill.dueDate,
    bill.dueMonth,
    bill.closingDate ?? null,
    bill.totalAmount,
    bill.minimumPaymentAmount ?? null,
    bill.allowsInstallments ? 1 : 0,
    bill.paidAmount,
    bill.status
  );
}

export function getAllTransactions(): Transaction[] {
  const rows = db.prepare('SELECT * FROM transactions ORDER BY date DESC, id DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    pluggyId: String(r.pluggy_id),
    accountId: String(r.account_id),
    connectionId: String(r.connection_id),
    accountType: String(r.account_type) as Transaction['accountType'],
    description: String(r.description),
    descriptionRaw: r.description_raw ? String(r.description_raw) : null,
    amount: Number(r.amount),
    currencyCode: String(r.currency_code),
    date: String(r.date),
    type: String(r.type) as Transaction['type'],
    status: String(r.status) as Transaction['status'],
    categoryId: String(r.category_id),
    categoryLocked: Boolean(r.category_locked),
    pluggyCategory: r.pluggy_category ? String(r.pluggy_category) : null,
    operationType: r.operation_type ? String(r.operation_type) : null,
    paymentMethod: r.payment_method ? String(r.payment_method) : null,
    counterpartyName: r.counterparty_name ? String(r.counterparty_name) : null,
    counterpartyDocument: r.counterparty_document ? String(r.counterparty_document) : null,
    isInternal: Boolean(r.is_internal),
    internalLocked: Boolean(r.internal_locked),
    internalReason: r.internal_reason ? String(r.internal_reason) : null,
    billId: r.bill_id ? String(r.bill_id) : null,
    billForecastDate: r.bill_forecast_date ? String(r.bill_forecast_date) : null,
    installmentNumber: r.installment_number != null ? Number(r.installment_number) : null,
    totalInstallments: r.total_installments != null ? Number(r.total_installments) : null,
    purchaseDate: r.purchase_date ? String(r.purchase_date) : null,
    cardNumber: r.card_number ? String(r.card_number) : null,
    providerId: r.provider_id ? String(r.provider_id) : null,
  }));
}

export function upsertTransactions(list: Transaction[]) {
  const stmt = db.prepare(`
    INSERT INTO transactions (
      id, pluggy_id, account_id, connection_id, account_type, description, description_raw,
      amount, currency_code, date, type, status, category_id, category_locked,
      pluggy_category, operation_type, payment_method, counterparty_name, counterparty_document,
      is_internal, internal_locked, internal_reason, bill_id, bill_forecast_date,
      installment_number, total_installments, purchase_date, card_number, provider_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(pluggy_id) DO UPDATE SET
      description = excluded.description,
      description_raw = excluded.description_raw,
      amount = excluded.amount,
      date = excluded.date,
      status = excluded.status,
      category_id = excluded.category_id,
      category_locked = excluded.category_locked,
      pluggy_category = excluded.pluggy_category,
      operation_type = excluded.operation_type,
      payment_method = excluded.payment_method,
      counterparty_name = excluded.counterparty_name,
      counterparty_document = excluded.counterparty_document,
      is_internal = excluded.is_internal,
      internal_locked = excluded.internal_locked,
      internal_reason = excluded.internal_reason,
      bill_id = excluded.bill_id,
      bill_forecast_date = excluded.bill_forecast_date,
      installment_number = excluded.installment_number,
      total_installments = excluded.total_installments,
      purchase_date = excluded.purchase_date,
      card_number = excluded.card_number,
      provider_id = excluded.provider_id
  `);

  db.exec('BEGIN');
  try {
    for (const tx of list) {
      stmt.run(
        tx.id,
        tx.pluggyId,
        tx.accountId,
        tx.connectionId,
        tx.accountType,
        tx.description,
        tx.descriptionRaw ?? null,
        tx.amount,
        tx.currencyCode,
        tx.date,
        tx.type,
        tx.status,
        tx.categoryId,
        tx.categoryLocked ? 1 : 0,
        tx.pluggyCategory ?? null,
        tx.operationType ?? null,
        tx.paymentMethod ?? null,
        tx.counterpartyName ?? null,
        tx.counterpartyDocument ?? null,
        tx.isInternal ? 1 : 0,
        tx.internalLocked ? 1 : 0,
        tx.internalReason ?? null,
        tx.billId ?? null,
        tx.billForecastDate ?? null,
        tx.installmentNumber ?? null,
        tx.totalInstallments ?? null,
        tx.purchaseDate ?? null,
        tx.cardNumber ?? null,
        tx.providerId ?? null
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getAllInvestments(): Investment[] {
  const rows = db.prepare('SELECT * FROM investments ORDER BY balance DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    connectionId: String(r.connection_id),
    name: String(r.name),
    code: r.code ? String(r.code) : null,
    type: String(r.type),
    subtype: r.subtype ? String(r.subtype) : null,
    balance: Number(r.balance),
    amountOriginal: r.amount_original != null ? Number(r.amount_original) : null,
    amountProfit: r.amount_profit != null ? Number(r.amount_profit) : null,
    annualRate: r.annual_rate != null ? Number(r.annual_rate) : null,
    status: String(r.status),
    updatedAt: String(r.updated_at),
  }));
}

export function upsertInvestment(inv: Investment) {
  db.prepare(`
    INSERT INTO investments (
      id, connection_id, name, code, type, subtype, balance,
      amount_original, amount_profit, annual_rate, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      balance = excluded.balance,
      amount_original = excluded.amount_original,
      amount_profit = excluded.amount_profit,
      annual_rate = excluded.annual_rate,
      status = excluded.status,
      updated_at = excluded.updated_at
  `).run(
    inv.id,
    inv.connectionId,
    inv.name,
    inv.code ?? null,
    inv.type,
    inv.subtype ?? null,
    inv.balance,
    inv.amountOriginal ?? null,
    inv.amountProfit ?? null,
    inv.annualRate ?? null,
    inv.status,
    inv.updatedAt
  );
}

export function getAllCategories(): Category[] {
  const rows = db.prepare('SELECT * FROM categories ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    color: String(r.color),
    isSystem: Boolean(r.is_system),
  }));
}

export function getAllRules(): CategoryRule[] {
  const rows = db.prepare('SELECT * FROM category_rules ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    pattern: String(r.pattern),
    categoryId: String(r.category_id),
    hits: Number(r.hits),
    createdAt: String(r.created_at),
  }));
}

export function upsertRule(rule: CategoryRule) {
  db.prepare(`
    INSERT INTO category_rules (id, pattern, category_id, hits, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      pattern = excluded.pattern,
      category_id = excluded.category_id,
      hits = excluded.hits
  `).run(rule.id, rule.pattern, rule.categoryId, rule.hits, rule.createdAt);
}

export function deleteRuleById(id: string) {
  db.prepare('DELETE FROM category_rules WHERE id = ?').run(id);
}

export function getAllRecurring(): RecurringItem[] {
  const rows = db.prepare('SELECT * FROM recurring_items ORDER BY active DESC, amount DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    normalizedKey: String(r.normalized_key),
    connectionId: String(r.connection_id),
    accountId: String(r.account_id),
    method: String(r.method),
    amount: Number(r.amount),
    previousAmount: r.previous_amount != null ? Number(r.previous_amount) : null,
    priceChange: Number(r.price_change),
    cycle: String(r.cycle) as RecurringItem['cycle'],
    day: Number(r.day),
    renewalMonth: r.renewal_month ? String(r.renewal_month) : null,
    categoryId: String(r.category_id),
    kind: String(r.kind) as RecurringItem['kind'],
    source: 'OPEN_FINANCE',
    active: Boolean(r.active),
    lastChargedAt: String(r.last_charged_at),
  }));
}

export function replaceRecurringItems(items: RecurringItem[]) {
  const stmt = db.prepare(`
    INSERT INTO recurring_items (
      id, title, normalized_key, connection_id, account_id, method, amount,
      previous_amount, price_change, cycle, day, renewal_month, category_id,
      kind, source, active, last_charged_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(normalized_key) DO UPDATE SET
      title = excluded.title,
      amount = excluded.amount,
      previous_amount = excluded.previous_amount,
      price_change = excluded.price_change,
      cycle = excluded.cycle,
      day = excluded.day,
      renewal_month = excluded.renewal_month,
      category_id = excluded.category_id,
      kind = excluded.kind,
      active = excluded.active,
      last_charged_at = excluded.last_charged_at
  `);
  db.exec('BEGIN');
  try {
    for (const item of items) {
      stmt.run(
        item.id,
        item.title,
        item.normalizedKey,
        item.connectionId,
        item.accountId,
        item.method,
        item.amount,
        item.previousAmount ?? null,
        item.priceChange,
        item.cycle,
        item.day,
        item.renewalMonth ?? null,
        item.categoryId,
        item.kind,
        item.source,
        item.active ? 1 : 0,
        item.lastChargedAt
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getAllBudgets(): Budget[] {
  const rows = db.prepare('SELECT * FROM budgets ORDER BY monthly_limit DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    categoryId: String(r.category_id),
    monthlyLimit: Number(r.monthly_limit),
  }));
}

export function upsertBudget(budget: Budget) {
  db.prepare(`
    INSERT INTO budgets (category_id, monthly_limit) VALUES (?, ?)
    ON CONFLICT(category_id) DO UPDATE SET monthly_limit = excluded.monthly_limit
  `).run(budget.categoryId, budget.monthlyLimit);
}

export function deleteBudgetByCategory(categoryId: string) {
  db.prepare('DELETE FROM budgets WHERE category_id = ?').run(categoryId);
}

export function getAllGoals(): Goal[] {
  const rows = db.prepare('SELECT * FROM goals ORDER BY target_amount DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    targetAmount: Number(r.target_amount),
    currentAmount: Number(r.current_amount),
    monthlyContribution: Number(r.monthly_contribution),
    linkedInvestmentId: r.linked_investment_id ? String(r.linked_investment_id) : null,
    color: String(r.color),
  }));
}

export function upsertGoal(goal: Goal) {
  db.prepare(`
    INSERT INTO goals (id, title, target_amount, current_amount, monthly_contribution, linked_investment_id, color)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      target_amount = excluded.target_amount,
      current_amount = excluded.current_amount,
      monthly_contribution = excluded.monthly_contribution,
      linked_investment_id = excluded.linked_investment_id,
      color = excluded.color
  `).run(
    goal.id,
    goal.title,
    goal.targetAmount,
    goal.currentAmount,
    goal.monthlyContribution,
    goal.linkedInvestmentId ?? null,
    goal.color
  );
}

export function deleteGoalById(id: string) {
  db.prepare('DELETE FROM goals WHERE id = ?').run(id);
}

export function getSyncLogs(limit = 20): SyncLog[] {
  const rows = db.prepare('SELECT * FROM sync_logs ORDER BY timestamp DESC LIMIT ?').all(limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    timestamp: String(r.timestamp),
    scope: String(r.scope),
    transactionsAdded: Number(r.transactions_added),
    transactionsUpdated: Number(r.transactions_updated),
    internalTransfersDetected: Number(r.internal_transfers_detected),
    status: String(r.status) as SyncLog['status'],
    message: r.message ? String(r.message) : null,
  }));
}

export function insertSyncLog(log: SyncLog) {
  db.prepare(`
    INSERT INTO sync_logs (
      id, timestamp, scope, transactions_added, transactions_updated,
      internal_transfers_detected, status, message
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    log.id,
    log.timestamp,
    log.scope,
    log.transactionsAdded,
    log.transactionsUpdated,
    log.internalTransfersDetected,
    log.status,
    log.message ?? null
  );
}
