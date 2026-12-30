export type AccountType = 'BANK' | 'CREDIT';
export type AccountSubtype = 'CHECKING_ACCOUNT' | 'SAVINGS_ACCOUNT' | 'CREDIT_CARD' | string;
export type TransactionDirection = 'DEBIT' | 'CREDIT';
export type TransactionStatus = 'POSTED' | 'PENDING';
export type RecurringCycle = 'monthly' | 'annual';
export type RecurringKind = 'subscription' | 'fixed';

export interface BankConnection {
  id: string;
  itemId: string;
  connectorId?: number | null;
  institutionName: string;
  shortCode: string;
  brandBg: string;
  brandFg: string;
  imageUrl?: string | null;
  status: 'CONNECTED' | 'UPDATING' | 'LOGIN_ERROR' | 'OUTDATED' | 'PENDING';
  executionStatus?: string | null;
  consentExpiresAt?: string | null;
  lastSyncedAt?: string | null;
  createdAt: string;
}

export interface BankAccount {
  id: string;
  connectionId: string;
  itemId: string;
  name: string;
  marketingName?: string | null;
  number?: string | null;
  type: AccountType;
  subtype: AccountSubtype;
  currencyCode: string;
  balance: number;
  closingBalance?: number | null;
  automaticallyInvestedBalance?: number | null;
  creditLimit?: number | null;
  availableCreditLimit?: number | null;
  balanceCloseDate?: string | null;
  balanceDueDate?: string | null;
  minimumPayment?: number | null;
  cardBrand?: string | null;
  cardLevel?: string | null;
  updatedAt: string;
}

export interface CreditCardBill {
  id: string;
  accountId: string;
  connectionId: string;
  dueDate: string; // YYYY-MM-DD
  dueMonth: string; // YYYY-MM
  closingDate?: string | null;
  totalAmount: number;
  minimumPaymentAmount?: number | null;
  allowsInstallments?: boolean;
  paidAmount: number;
  status: 'OPEN' | 'CLOSED' | 'PAID';
}

export interface Transaction {
  id: string;
  pluggyId: string;
  accountId: string;
  connectionId: string;
  accountType: AccountType;
  description: string;
  descriptionRaw?: string | null;
  amount: number; // Negative for DEBIT, positive for CREDIT
  currencyCode: string;
  date: string; // YYYY-MM-DD
  type: TransactionDirection;
  status: TransactionStatus;
  categoryId: string;
  categoryLocked: boolean;
  pluggyCategory?: string | null;
  operationType?: string | null;
  paymentMethod?: string | null;
  counterpartyName?: string | null;
  counterpartyDocument?: string | null;
  isInternal: boolean;
  internalLocked: boolean;
  internalReason?: string | null;
  billId?: string | null;
  billForecastDate?: string | null; // YYYY-MM
  installmentNumber?: number | null;
  totalInstallments?: number | null;
  purchaseDate?: string | null;
  cardNumber?: string | null;
  providerId?: string | null;
}

export interface Investment {
  id: string;
  connectionId: string;
  name: string;
  code?: string | null;
  type: string;
  subtype?: string | null;
  balance: number;
  amountOriginal?: number | null;
  amountProfit?: number | null;
  annualRate?: number | null;
  status: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  isSystem?: boolean;
}

export interface CategoryRule {
  id: string;
  pattern: string;
  categoryId: string;
  hits: number;
  createdAt: string;
}

export interface RecurringItem {
  id: string;
  title: string;
  normalizedKey: string;
  connectionId: string;
  accountId: string;
  method: string;
  amount: number;
  previousAmount?: number | null;
  priceChange: number;
  cycle: RecurringCycle;
  day: number;
  renewalMonth?: string | null;
  categoryId: string;
  kind: RecurringKind;
  source: 'OPEN_FINANCE';
  active: boolean;
  lastChargedAt: string;
}

export interface Budget {
  categoryId: string;
  monthlyLimit: number;
}

export interface Goal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  linkedInvestmentId?: string | null;
  color: string;
}

export interface SyncLog {
  id: string;
  timestamp: string;
  scope: string;
  transactionsAdded: number;
  transactionsUpdated: number;
  internalTransfersDetected: number;
  status: 'OK' | 'ERROR';
  message?: string | null;
}

/**
 * Unified cash-flow statement item for the monthly Extrato / Visão Geral:
 * - Checking/bank transactions appear directly
 * - Credit card purchases stay ONLY inside the Cartões screen
 * - For credit cards, ONLY the consolidated Bill total appears in its due-date month
 */
export interface CashflowEntry {
  id: string;
  kind: 'BANK_TX' | 'CARD_BILL';
  date: string; // YYYY-MM-DD (transaction date or bill dueDate)
  month: string; // YYYY-MM
  connectionId: string;
  accountId: string;
  title: string;
  subtitle: string;
  amount: number; // Negative for outflow, positive for inflow
  type: TransactionDirection;
  categoryId: string;
  isInternal: boolean;
  status: string;
  billId?: string | null;
  transactionId?: string | null;
}

export interface InstallmentPlan {
  id: string;
  title: string;
  connectionId: string;
  accountId: string;
  cardName: string;
  currentInstallment: number;
  totalInstallments: number;
  remainingInstallments: number;
  monthlyAmount: number;
  categoryId: string;
  lastSeenMonth: string; // YYYY-MM
  futureSchedule: Array<{
    month: string; // YYYY-MM
    installmentNumber: number;
    amount: number;
  }>;
}

export interface MonthlyProjectionPoint {
  month: string; // YYYY-MM
  label: string; // e.g. Jan/27
  income: number;
  recurring: number;
  installments: number;
  variable: number;
  openBillsDue: number;
  totalExpense: number;
  net: number;
  projectedBalance: number;
}

export interface ProjectionSummary {
  currentCheckingBalance: number;
  baseMonthlyIncome: number;
  activeRecurringMonthly: number;
  variableMonthlyBaseline: number;
  maxInstallmentMonths: number;
  series: MonthlyProjectionPoint[];
}

export interface AppBootstrapPayload {
  connections: BankConnection[];
  accounts: BankAccount[];
  bills: CreditCardBill[];
  transactions: Transaction[];
  investments: Investment[];
  categories: Category[];
  rules: CategoryRule[];
  recurring: RecurringItem[];
  budgets: Budget[];
  goals: Goal[];
  syncLogs: SyncLog[];
  pluggyConfigured: boolean;
  maxFreeConnections: number;
}
