import {
  addMonthsToYearMonth,
  buildInstallmentPlans,
  compareYearMonth,
  resolveCreditTxDueMonth,
} from './installment-engine.js';
import { recurringMonthlyCost } from './recurring-detector.js';
import type {
  BankAccount,
  CashflowEntry,
  CreditCardBill,
  InstallmentPlan,
  Investment,
  MonthlyProjectionPoint,
  ProjectionSummary,
  RecurringItem,
  Transaction,
} from './types.js';

const PT_MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export function formatYearMonthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = parseInt(m, 10) - 1;
  return `${PT_MONTHS[idx] || m}/${y.slice(2)}`;
}

/**
 * Computes net worth safely without double-counting automaticallyInvestedBalance.
 */
export function computeBalances(accounts: BankAccount[], investments: Investment[]) {
  const checkingBalance = accounts
    .filter((a) => a.type === 'BANK')
    .reduce((sum, a) => sum + (Number.isFinite(a.balance) ? a.balance : 0), 0);

  const investmentsBalance = investments
    .filter((inv) => inv.status !== 'TOTAL_WITHDRAWAL')
    .reduce((sum, inv) => sum + (Number.isFinite(inv.balance) ? inv.balance : 0), 0);

  // If a bank has no Investment records synced yet, fall back to automaticallyInvestedBalance
  const connIdsWithInvestments = new Set(investments.map((i) => i.connectionId));
  const fallbackAutoInvested = accounts
    .filter((a) => a.type === 'BANK' && !connIdsWithInvestments.has(a.connectionId))
    .reduce((sum, a) => sum + (a.automaticallyInvestedBalance || 0), 0);

  const totalInvestments = investmentsBalance + fallbackAutoInvested;

  return {
    checkingBalance,
    investmentsBalance: totalInvestments,
    netWorth: checkingBalance + totalInvestments,
  };
}

/**
 * Builds the consolidated cash-flow statement respecting Finiza's exact accounting rule:
 * - Checking/savings transactions (`accountType === 'BANK'`) appear directly.
 * - Individual credit card purchases stay ONLY inside the Cartões screen.
 * - In the due-date month (`bill.dueMonth`), ONLY the consolidated Credit Card Bill amount appears!
 *   (Bill payment debits from checking accounts are already flagged `isInternal = true` so they never double-count.)
 */
export function buildCashflowEntries(
  accounts: BankAccount[],
  bills: CreditCardBill[],
  transactions: Transaction[]
): CashflowEntry[] {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const entries: CashflowEntry[] = [];

  for (const tx of transactions) {
    if (tx.accountType !== 'BANK') continue;
    entries.push({
      id: `cf-tx-${tx.id}`,
      kind: 'BANK_TX',
      date: tx.date,
      month: tx.date.slice(0, 7),
      connectionId: tx.connectionId,
      accountId: tx.accountId,
      title: tx.description,
      subtitle: tx.paymentMethod || tx.operationType || (tx.type === 'CREDIT' ? 'Entrada' : 'Débito'),
      amount: tx.amount,
      type: tx.type,
      categoryId: tx.categoryId,
      isInternal: tx.isInternal,
      status: tx.status,
      transactionId: tx.id,
    });
  }

  for (const bill of bills) {
    if (bill.totalAmount <= 0) continue;
    const acc = accountMap.get(bill.accountId);
    const cardLabel = acc?.marketingName || acc?.name || 'Cartão de Crédito';
    const dueShort = bill.dueDate.split('-').reverse().join('/');
    entries.push({
      id: `cf-bill-${bill.id}`,
      kind: 'CARD_BILL',
      date: bill.dueDate,
      month: bill.dueMonth,
      connectionId: bill.connectionId,
      accountId: bill.accountId,
      title: `Fatura ${cardLabel}`,
      subtitle: `Vencimento ${dueShort} • ${bill.status === 'PAID' ? 'Paga' : bill.status === 'CLOSED' ? 'Fechada' : 'Aberta'}`,
      amount: -Math.abs(bill.totalAmount),
      type: 'DEBIT',
      categoryId: 'fatura_cartao',
      isInternal: false,
      status: bill.status,
      billId: bill.id,
    });
  }

  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Computes category spending for Budgets & Category Breakdown in the due-date regime:
 * - Bank non-internal DEBITs in `month`
 * - Credit card non-internal DEBITs belonging to bills due in `month`
 */
export function computeCategorySpendingByMonth(
  month: string,
  accounts: BankAccount[],
  bills: CreditCardBill[],
  transactions: Transaction[]
): Record<string, number> {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const billMap = new Map(bills.map((b) => [b.id, b]));
  const totals: Record<string, number> = {};

  for (const tx of transactions) {
    if (tx.type !== 'DEBIT' || tx.isInternal) continue;
    const effectiveMonth =
      tx.accountType === 'CREDIT'
        ? resolveCreditTxDueMonth(tx, billMap, accountMap)
        : tx.date.slice(0, 7);

    if (effectiveMonth !== month) continue;
    totals[tx.categoryId] = (totals[tx.categoryId] || 0) + Math.abs(tx.amount);
  }

  return totals;
}

/**
 * Pure Open Finance Cash-Flow Projection Engine:
 * - Starts strictly from current liquid CHECKING balance (investments excluded per spec).
 * - Incorporates ALL future credit card installments with NO 6-month limit!
 * - Incorporates active Open Finance recurring expenses (allowing pause simulations).
 * - Estimates base monthly income and variable expenses from the last 3 months of real Open Finance data.
 */
export function computeProjection(params: {
  accounts: BankAccount[];
  bills: CreditCardBill[];
  transactions: Transaction[];
  recurring: RecurringItem[];
  referenceMonth: string; // YYYY-MM
  requestedMonths?: number | 'all';
}): { summary: ProjectionSummary; installments: InstallmentPlan[] } {
  const { accounts, bills, transactions, recurring, referenceMonth, requestedMonths = 'all' } = params;

  const { checkingBalance } = computeBalances(accounts, []);
  const installments = buildInstallmentPlans(transactions, accounts, bills, referenceMonth);

  // Determine the farthest installment month (unlimited horizon!)
  let maxInstallmentMonths = 0;
  for (const plan of installments) {
    for (const item of plan.futureSchedule) {
      const [refY, refM] = referenceMonth.split('-').map(Number);
      const [itY, itM] = item.month.split('-').map(Number);
      const diff = (itY - refY) * 12 + (itM - refM);
      if (diff > maxInstallmentMonths) maxInstallmentMonths = diff;
    }
  }

  const horizon =
    requestedMonths === 'all'
      ? Math.max(6, maxInstallmentMonths)
      : Math.max(1, requestedMonths);

  // Estimate base monthly income from last 3 months of non-internal BANK credits
  const lookbackMonths = [
    addMonthsToYearMonth(referenceMonth, -2),
    addMonthsToYearMonth(referenceMonth, -1),
    referenceMonth,
  ];
  const incomeByMonth = new Map<string, number>();
  const variableByMonth = new Map<string, number>();
  const recurringKeys = new Set(recurring.map((r) => r.normalizedKey));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const billMap = new Map(bills.map((b) => [b.id, b]));

  for (const tx of transactions) {
    if (tx.isInternal) continue;
    const effectiveMonth =
      tx.accountType === 'CREDIT'
        ? resolveCreditTxDueMonth(tx, billMap, accountMap)
        : tx.date.slice(0, 7);

    if (!lookbackMonths.includes(effectiveMonth)) continue;

    if (tx.accountType === 'BANK' && tx.type === 'CREDIT') {
      incomeByMonth.set(effectiveMonth, (incomeByMonth.get(effectiveMonth) || 0) + Math.abs(tx.amount));
    } else if (tx.type === 'DEBIT') {
      const isInstallment = Boolean(tx.totalInstallments && tx.totalInstallments > 1);
      const norm = tx.description.toLowerCase();
      const isRecurring = Array.from(recurringKeys).some((k) => k && norm.includes(k.slice(0, 8)));
      if (!isInstallment && !isRecurring) {
        variableByMonth.set(effectiveMonth, (variableByMonth.get(effectiveMonth) || 0) + Math.abs(tx.amount));
      }
    }
  }

  const incomeValues = Array.from(incomeByMonth.values()).filter((v) => v > 0);
  const baseMonthlyIncome =
    incomeValues.length > 0
      ? Math.round((incomeValues.reduce((s, v) => s + v, 0) / incomeValues.length) * 100) / 100
      : 0;

  const variableValues = Array.from(variableByMonth.values()).filter((v) => v > 0);
  const variableMonthlyBaseline =
    variableValues.length > 0
      ? Math.round((variableValues.reduce((s, v) => s + v, 0) / variableValues.length) * 100) / 100
      : 0;

  const activeRecurringMonthly = recurring
    .filter((r) => r.active)
    .reduce((sum, r) => sum + recurringMonthlyCost(r), 0);

  // Index installments by YYYY-MM across ALL remaining months
  const installmentsByMonth = new Map<string, number>();
  for (const plan of installments) {
    for (const step of plan.futureSchedule) {
      installmentsByMonth.set(
        step.month,
        (installmentsByMonth.get(step.month) || 0) + step.amount
      );
    }
  }

  // Open credit card bills already accumulated for future due months
  const openBillsByMonth = new Map<string, number>();
  for (const bill of bills) {
    if (bill.status !== 'PAID' && compareYearMonth(bill.dueMonth, referenceMonth) > 0) {
      openBillsByMonth.set(
        bill.dueMonth,
        (openBillsByMonth.get(bill.dueMonth) || 0) + bill.totalAmount
      );
    }
  }

  let runningBalance = checkingBalance;
  const series: MonthlyProjectionPoint[] = [];

  for (let m = 1; m <= horizon; m++) {
    const targetMonth = addMonthsToYearMonth(referenceMonth, m);
    const monthInstallments = Number((installmentsByMonth.get(targetMonth) || 0).toFixed(2));
    const openBillsDue = Number((openBillsByMonth.get(targetMonth) || 0).toFixed(2));
    const recurringAmount = Number(activeRecurringMonthly.toFixed(2));
    const variableAmount = Number(variableMonthlyBaseline.toFixed(2));

    // For next month (m=1), if open bills already exceed installment + credit portion,
    // use the higher figure so known current bill balances aren't underestimated.
    const estimatedTotal = Number(
      (recurringAmount + monthInstallments + variableAmount).toFixed(2)
    );
    const totalExpense = Math.max(estimatedTotal, openBillsDue);
    const net = Number((baseMonthlyIncome - totalExpense).toFixed(2));
    runningBalance = Number((runningBalance + net).toFixed(2));

    series.push({
      month: targetMonth,
      label: formatYearMonthLabel(targetMonth),
      income: baseMonthlyIncome,
      recurring: recurringAmount,
      installments: monthInstallments,
      variable: variableAmount,
      openBillsDue,
      totalExpense,
      net,
      projectedBalance: runningBalance,
    });
  }

  return {
    summary: {
      currentCheckingBalance: checkingBalance,
      baseMonthlyIncome,
      activeRecurringMonthly: Number(activeRecurringMonthly.toFixed(2)),
      variableMonthlyBaseline,
      maxInstallmentMonths,
      series,
    },
    installments,
  };
}
