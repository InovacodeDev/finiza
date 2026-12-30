import type { BankAccount, CreditCardBill, InstallmentPlan, Transaction } from './types.js';

const DESC_INSTALLMENT_REGEX = /\b(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\b/i;

export function addMonthsToYearMonth(ym: string, offset: number): string {
  const [yStr, mStr] = ym.split('-');
  const year = parseInt(yStr, 10);
  const monthIdx = parseInt(mStr, 10) - 1 + offset;
  const targetYear = year + Math.floor(monthIdx / 12);
  const targetMonth = (((monthIdx % 12) + 12) % 12) + 1;
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
}

export function compareYearMonth(a: string, b: string): number {
  return a.localeCompare(b);
}

function normalizeInstallmentTitle(desc: string): string {
  return desc
    .replace(DESC_INSTALLMENT_REGEX, '')
    .replace(/[-–—•*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractInstallmentInfo(tx: Transaction): {
  current: number;
  total: number;
} | null {
  if (
    tx.installmentNumber &&
    tx.totalInstallments &&
    tx.totalInstallments > 1 &&
    tx.installmentNumber >= 1 &&
    tx.installmentNumber <= tx.totalInstallments
  ) {
    return { current: tx.installmentNumber, total: tx.totalInstallments };
  }

  const text = `${tx.description} ${tx.descriptionRaw || ''}`;
  const match = text.match(DESC_INSTALLMENT_REGEX);
  if (!match) return null;

  const current = parseInt(match[1], 10);
  const total = parseInt(match[2], 10);
  if (total > 1 && total <= 60 && current >= 1 && current <= total) {
    return { current, total };
  }
  return null;
}

/**
 * Resolves the due-date month (YYYY-MM) for a credit card transaction:
 * 1. Associated bill dueMonth (via billId)
 * 2. Pluggy Open Finance billForecastDate (YYYY-MM)
 * 3. Account's next balanceDueDate if transaction is recent/pending
 * 4. Fallback: transaction's own YYYY-MM
 */
export function resolveCreditTxDueMonth(
  tx: Transaction,
  billMap: Map<string, CreditCardBill>,
  accountMap: Map<string, BankAccount>
): string {
  if (tx.billId && billMap.has(tx.billId)) {
    return billMap.get(tx.billId)!.dueMonth;
  }
  if (tx.billForecastDate && /^\d{4}-\d{2}/.test(tx.billForecastDate)) {
    return tx.billForecastDate.slice(0, 7);
  }
  const acc = accountMap.get(tx.accountId);
  if (tx.status === 'PENDING' && acc?.balanceDueDate && /^\d{4}-\d{2}/.test(acc.balanceDueDate)) {
    return acc.balanceDueDate.slice(0, 7);
  }
  return tx.date.slice(0, 7);
}

/**
 * Builds ALL active installment plans with UNLIMITED future horizon (no 6-month cap!).
 * Properly deduplicates banks that already return future-dated installment rows
 * (such as Mercado Pago or BTG) by anchoring on the current/latest non-future installment
 * and projecting every single remaining installment through totalInstallments.
 */
export function buildInstallmentPlans(
  transactions: Transaction[],
  accounts: BankAccount[],
  bills: CreditCardBill[],
  referenceMonth: string // YYYY-MM (current month)
): InstallmentPlan[] {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const billMap = new Map(bills.map((b) => [b.id, b]));

  type GroupEntry = {
    tx: Transaction;
    current: number;
    total: number;
    dueMonth: string;
    cleanTitle: string;
  };

  const groups = new Map<string, GroupEntry[]>();

  for (const tx of transactions) {
    if (tx.accountType !== 'CREDIT' || tx.type !== 'DEBIT' || tx.isInternal) continue;
    const info = extractInstallmentInfo(tx);
    if (!info) continue;

    const cleanTitle = normalizeInstallmentTitle(tx.description) || tx.description;
    const dueMonth = resolveCreditTxDueMonth(tx, billMap, accountMap);
    const amountBucket = Math.round(Math.abs(tx.amount));
    const key = `${tx.accountId}::${cleanTitle.toLowerCase()}::${info.total}::${amountBucket}`;

    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({
      tx,
      current: info.current,
      total: info.total,
      dueMonth,
      cleanTitle,
    });
  }

  const plans: InstallmentPlan[] = [];

  for (const [key, entries] of groups.entries()) {
    // Prefer entries whose dueMonth <= referenceMonth to anchor current progress,
    // otherwise pick the earliest upcoming installment.
    const pastOrCurrent = entries
      .filter((e) => compareYearMonth(e.dueMonth, referenceMonth) <= 0)
      .sort((a, b) => b.current - a.current || compareYearMonth(b.dueMonth, a.dueMonth));

    const anchor =
      pastOrCurrent[0] ||
      [...entries].sort((a, b) => a.current - b.current || compareYearMonth(a.dueMonth, b.dueMonth))[0];

    const remaining = anchor.total - anchor.current;
    if (remaining <= 0 && compareYearMonth(anchor.dueMonth, referenceMonth) <= 0) {
      continue;
    }

    const monthlyAmount = Math.abs(anchor.tx.amount);
    const acc = accountMap.get(anchor.tx.accountId);
    const futureSchedule: InstallmentPlan['futureSchedule'] = [];

    // If anchor itself is already in a future month (> referenceMonth), include it first
    const startOffset = compareYearMonth(anchor.dueMonth, referenceMonth) > 0 ? 0 : 1;
    for (let step = startOffset; step <= remaining; step++) {
      const targetMonth = addMonthsToYearMonth(anchor.dueMonth, step);
      if (compareYearMonth(targetMonth, referenceMonth) <= 0) continue;
      futureSchedule.push({
        month: targetMonth,
        installmentNumber: anchor.current + step,
        amount: monthlyAmount,
      });
    }

    if (futureSchedule.length === 0) continue;

    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) {
      hash ^= key.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    plans.push({
      id: `inst-${(hash >>> 0).toString(36)}`,
      title: anchor.cleanTitle,
      connectionId: anchor.tx.connectionId,
      accountId: anchor.tx.accountId,
      cardName: acc?.marketingName || acc?.name || 'Cartão de Crédito',
      currentInstallment: anchor.current,
      totalInstallments: anchor.total,
      remainingInstallments: futureSchedule.length,
      monthlyAmount,
      categoryId: anchor.tx.categoryId,
      lastSeenMonth: anchor.dueMonth,
      futureSchedule,
    });
  }

  return plans.sort((a, b) => b.monthlyAmount - a.monthlyAmount);
}
