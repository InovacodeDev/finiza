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
} from './types.js';

export type PgRow = Record<string, unknown>;

const num = (v: unknown, fallback = 0): number =>
  v === null || v === undefined || v === '' ? fallback : Number(v);

const optNum = (v: unknown): number | null =>
  v === null || v === undefined || v === '' ? null : Number(v);

const optStr = (v: unknown): string | null =>
  v === null || v === undefined || v === '' ? null : String(v);

export function rowToConnection(r: PgRow): BankConnection {
  return {
    id: String(r.id),
    itemId: String(r.item_id),
    connectorId: optNum(r.connector_id),
    institutionName: String(r.institution_name),
    shortCode: String(r.short_code),
    brandBg: String(r.brand_bg),
    brandFg: String(r.brand_fg),
    imageUrl: optStr(r.image_url),
    status: String(r.status) as BankConnection['status'],
    executionStatus: optStr(r.execution_status),
    consentExpiresAt: optStr(r.consent_expires_at),
    lastSyncedAt: optStr(r.last_synced_at),
    createdAt: String(r.created_at),
  };
}

export function connectionToRow(c: BankConnection): PgRow {
  return {
    id: c.id,
    item_id: c.itemId,
    connector_id: c.connectorId ?? null,
    institution_name: c.institutionName,
    short_code: c.shortCode,
    brand_bg: c.brandBg,
    brand_fg: c.brandFg,
    image_url: c.imageUrl ?? null,
    status: c.status,
    execution_status: c.executionStatus ?? null,
    consent_expires_at: c.consentExpiresAt ?? null,
    last_synced_at: c.lastSyncedAt ?? null,
    created_at: c.createdAt,
  };
}

export function rowToAccount(r: PgRow): BankAccount {
  return {
    id: String(r.id),
    connectionId: String(r.connection_id),
    itemId: String(r.item_id),
    name: String(r.name),
    marketingName: optStr(r.marketing_name),
    number: optStr(r.number),
    type: String(r.type) as BankAccount['type'],
    subtype: String(r.subtype),
    currencyCode: String(r.currency_code || 'BRL'),
    balance: num(r.balance),
    closingBalance: optNum(r.closing_balance),
    automaticallyInvestedBalance: optNum(r.automatically_invested_balance),
    creditLimit: optNum(r.credit_limit),
    availableCreditLimit: optNum(r.available_credit_limit),
    balanceCloseDate: optStr(r.balance_close_date),
    balanceDueDate: optStr(r.balance_due_date),
    minimumPayment: optNum(r.minimum_payment),
    cardBrand: optStr(r.card_brand),
    cardLevel: optStr(r.card_level),
    updatedAt: String(r.updated_at),
  };
}

export function accountToRow(a: BankAccount): PgRow {
  return {
    id: a.id,
    connection_id: a.connectionId,
    item_id: a.itemId,
    name: a.name,
    marketing_name: a.marketingName ?? null,
    number: a.number ?? null,
    type: a.type,
    subtype: a.subtype,
    currency_code: a.currencyCode,
    balance: a.balance,
    closing_balance: a.closingBalance ?? null,
    automatically_invested_balance: a.automaticallyInvestedBalance ?? null,
    credit_limit: a.creditLimit ?? null,
    available_credit_limit: a.availableCreditLimit ?? null,
    balance_close_date: a.balanceCloseDate ?? null,
    balance_due_date: a.balanceDueDate ?? null,
    minimum_payment: a.minimumPayment ?? null,
    card_brand: a.cardBrand ?? null,
    card_level: a.cardLevel ?? null,
    updated_at: a.updatedAt,
  };
}

export function rowToBill(r: PgRow): CreditCardBill {
  return {
    id: String(r.id),
    accountId: String(r.account_id),
    connectionId: String(r.connection_id),
    dueDate: String(r.due_date),
    dueMonth: String(r.due_month),
    closingDate: optStr(r.closing_date),
    totalAmount: num(r.total_amount),
    minimumPaymentAmount: optNum(r.minimum_payment_amount),
    allowsInstallments: Boolean(r.allows_installments ?? true),
    paidAmount: num(r.paid_amount),
    status: String(r.status) as CreditCardBill['status'],
  };
}

export function billToRow(b: CreditCardBill): PgRow {
  return {
    id: b.id,
    account_id: b.accountId,
    connection_id: b.connectionId,
    due_date: b.dueDate,
    due_month: b.dueMonth,
    closing_date: b.closingDate ?? null,
    total_amount: b.totalAmount,
    minimum_payment_amount: b.minimumPaymentAmount ?? null,
    allows_installments: b.allowsInstallments ?? true,
    paid_amount: b.paidAmount,
    status: b.status,
  };
}

export function rowToTransaction(r: PgRow): Transaction {
  return {
    id: String(r.id),
    pluggyId: String(r.pluggy_id),
    accountId: String(r.account_id),
    connectionId: String(r.connection_id),
    accountType: String(r.account_type) as Transaction['accountType'],
    description: String(r.description),
    descriptionRaw: optStr(r.description_raw),
    amount: num(r.amount),
    currencyCode: String(r.currency_code || 'BRL'),
    date: String(r.date),
    type: String(r.type) as Transaction['type'],
    status: String(r.status) as Transaction['status'],
    categoryId: String(r.category_id || 'outros'),
    categoryLocked: Boolean(r.category_locked),
    pluggyCategory: optStr(r.pluggy_category),
    operationType: optStr(r.operation_type),
    paymentMethod: optStr(r.payment_method),
    counterpartyName: optStr(r.counterparty_name),
    counterpartyDocument: optStr(r.counterparty_document),
    isInternal: Boolean(r.is_internal),
    internalLocked: Boolean(r.internal_locked),
    internalReason: optStr(r.internal_reason),
    billId: optStr(r.bill_id),
    billForecastDate: optStr(r.bill_forecast_date),
    installmentNumber: optNum(r.installment_number),
    totalInstallments: optNum(r.total_installments),
    purchaseDate: optStr(r.purchase_date),
    cardNumber: optStr(r.card_number),
    providerId: optStr(r.provider_id),
  };
}

export function transactionToRow(t: Transaction): PgRow {
  return {
    id: t.id,
    pluggy_id: t.pluggyId,
    account_id: t.accountId,
    connection_id: t.connectionId,
    account_type: t.accountType,
    description: t.description,
    description_raw: t.descriptionRaw ?? null,
    amount: t.amount,
    currency_code: t.currencyCode,
    date: t.date,
    type: t.type,
    status: t.status,
    category_id: t.categoryId,
    category_locked: t.categoryLocked,
    pluggy_category: t.pluggyCategory ?? null,
    operation_type: t.operationType ?? null,
    payment_method: t.paymentMethod ?? null,
    counterparty_name: t.counterpartyName ?? null,
    counterparty_document: t.counterpartyDocument ?? null,
    is_internal: t.isInternal,
    internal_locked: t.internalLocked,
    internal_reason: t.internalReason ?? null,
    bill_id: t.billId ?? null,
    bill_forecast_date: t.billForecastDate ?? null,
    installment_number: t.installmentNumber ?? null,
    total_installments: t.totalInstallments ?? null,
    purchase_date: t.purchaseDate ?? null,
    card_number: t.cardNumber ?? null,
    provider_id: t.providerId ?? null,
  };
}

export function rowToInvestment(r: PgRow): Investment {
  return {
    id: String(r.id),
    connectionId: String(r.connection_id),
    name: String(r.name),
    code: optStr(r.code),
    type: String(r.type),
    subtype: optStr(r.subtype),
    balance: num(r.balance),
    amountOriginal: optNum(r.amount_original),
    amountProfit: optNum(r.amount_profit),
    annualRate: optNum(r.annual_rate),
    status: String(r.status),
    updatedAt: String(r.updated_at),
  };
}

export function investmentToRow(i: Investment): PgRow {
  return {
    id: i.id,
    connection_id: i.connectionId,
    name: i.name,
    code: i.code ?? null,
    type: i.type,
    subtype: i.subtype ?? null,
    balance: i.balance,
    amount_original: i.amountOriginal ?? null,
    amount_profit: i.amountProfit ?? null,
    annual_rate: i.annualRate ?? null,
    status: i.status,
    updated_at: i.updatedAt,
  };
}

export function rowToCategory(r: PgRow): Category {
  return {
    id: String(r.id),
    name: String(r.name),
    color: String(r.color),
    isSystem: Boolean(r.is_system),
  };
}

export function rowToRule(r: PgRow): CategoryRule {
  return {
    id: String(r.id),
    pattern: String(r.pattern),
    categoryId: String(r.category_id),
    hits: num(r.hits),
    createdAt: String(r.created_at),
  };
}

export function ruleToRow(r: CategoryRule): PgRow {
  return {
    id: r.id,
    pattern: r.pattern,
    category_id: r.categoryId,
    hits: r.hits,
    created_at: r.createdAt,
  };
}

export function rowToRecurring(r: PgRow): RecurringItem {
  return {
    id: String(r.id),
    title: String(r.title),
    normalizedKey: String(r.normalized_key),
    connectionId: String(r.connection_id),
    accountId: String(r.account_id),
    method: String(r.method),
    amount: num(r.amount),
    previousAmount: optNum(r.previous_amount),
    priceChange: num(r.price_change),
    cycle: String(r.cycle) as RecurringItem['cycle'],
    day: num(r.day, 1),
    renewalMonth: optStr(r.renewal_month),
    categoryId: String(r.category_id || 'assinaturas'),
    kind: String(r.kind) as RecurringItem['kind'],
    source: 'OPEN_FINANCE',
    active: Boolean(r.active),
    lastChargedAt: String(r.last_charged_at),
  };
}

export function recurringToRow(item: RecurringItem): PgRow {
  return {
    id: item.id,
    title: item.title,
    normalized_key: item.normalizedKey,
    connection_id: item.connectionId,
    account_id: item.accountId,
    method: item.method,
    amount: item.amount,
    previous_amount: item.previousAmount ?? null,
    price_change: item.priceChange,
    cycle: item.cycle,
    day: item.day,
    renewal_month: item.renewalMonth ?? null,
    category_id: item.categoryId,
    kind: item.kind,
    source: item.source,
    active: item.active,
    last_charged_at: item.lastChargedAt,
  };
}

export function rowToBudget(r: PgRow): Budget {
  return {
    categoryId: String(r.category_id),
    monthlyLimit: num(r.monthly_limit),
  };
}

export function rowToGoal(r: PgRow): Goal {
  return {
    id: String(r.id),
    title: String(r.title),
    targetAmount: num(r.target_amount),
    currentAmount: num(r.current_amount),
    monthlyContribution: num(r.monthly_contribution),
    linkedInvestmentId: optStr(r.linked_investment_id),
    color: String(r.color || '#004EEB'),
  };
}

export function goalToRow(g: Goal): PgRow {
  return {
    id: g.id,
    title: g.title,
    target_amount: g.targetAmount,
    current_amount: g.currentAmount,
    monthly_contribution: g.monthlyContribution,
    linked_investment_id: g.linkedInvestmentId ?? null,
    color: g.color,
  };
}

export function rowToSyncLog(r: PgRow): SyncLog {
  return {
    id: String(r.id),
    timestamp: String(r.timestamp),
    scope: String(r.scope),
    transactionsAdded: num(r.transactions_added),
    transactionsUpdated: num(r.transactions_updated),
    internalTransfersDetected: num(r.internal_transfers_detected),
    status: String(r.status) as SyncLog['status'],
    message: optStr(r.message),
  };
}

export function syncLogToRow(log: SyncLog): PgRow {
  return {
    id: log.id,
    timestamp: log.timestamp,
    scope: log.scope,
    transactions_added: log.transactionsAdded,
    transactions_updated: log.transactionsUpdated,
    internal_transfers_detected: log.internalTransfersDetected,
    status: log.status,
    message: log.message ?? null,
  };
}
