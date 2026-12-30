import { extractInstallmentInfo } from './installment-engine.js';
import type { RecurringItem, RecurringKind, Transaction } from './types.js';

const FIXED_BILL_REGEX =
  /\b(aluguel|condominio|quintoandar|enel|cpfl|cemig|light|sabesp|copasa|comgas|energia|agua|gas|vivo|claro|tim|oi fibra|internet|iptu|escola|faculdade|plano de saude|unimed|sulamerica)\b/i;

const SUBSCRIPTION_REGEX =
  /\b(netflix|spotify|disney|hbo|max\.com|prime|amazon prime|apple\.com|icloud|google one|youtube|openai|chatgpt|claude|github|aws|smartfit|smart fit|bluefit|gympass|wellhub|adobe|microsoft|canva|notion|meli\+|globoplay)\b/i;

export function normalizeMerchantKey(description: string): string {
  return description
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(compra|credito|debito|automatico|pix|boleto|pgto|pagto|br|ltda|sa)\b/g, ' ')
    .replace(/[0-9/*#\-_.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyRecurringKind(title: string, categoryId: string): RecurringKind {
  if (FIXED_BILL_REGEX.test(title) || categoryId === 'moradia') return 'fixed';
  if (SUBSCRIPTION_REGEX.test(title) || categoryId === 'assinaturas') return 'subscription';
  return 'subscription';
}

export function recurringMonthlyCost(item: Pick<RecurringItem, 'amount' | 'cycle'>): number {
  return item.cycle === 'annual' ? item.amount / 12 : item.amount;
}

/**
 * Automatically detects subscriptions and fixed recurring expenses purely from Open Finance history.
 * - Requires at least 2 distinct calendar months (or a known subscription merchant).
 * - Checks amount consistency (+-30%) and detects price hikes vs previous charge.
 * - Preserves user's active/paused simulation toggle and cycle/kind overrides from previous state.
 */
export function detectRecurringItems(
  transactions: Transaction[],
  existingItems: RecurringItem[] = []
): RecurringItem[] {
  const existingByKey = new Map(existingItems.map((i) => [i.normalizedKey, i]));
  const groups = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (tx.type !== 'DEBIT' || tx.isInternal) continue;
    // Exclude installment purchases — they belong to the installment engine!
    if (extractInstallmentInfo(tx)) continue;

    const key = normalizeMerchantKey(tx.counterpartyName || tx.description);
    if (!key || key.length < 3) continue;

    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(tx);
  }

  const detected: RecurringItem[] = [];

  for (const [key, txs] of groups.entries()) {
    const sorted = [...txs].sort((a, b) => b.date.localeCompare(a.date));
    const distinctMonths = new Set(sorted.map((t) => t.date.slice(0, 7)));

    const latest = sorted[0];
    const isKnownSub = SUBSCRIPTION_REGEX.test(`${latest.description} ${latest.descriptionRaw || ''}`);
    if (distinctMonths.size < 2 && !isKnownSub) continue;

    // Verify cadence: monthly charges usually fall within +-7 days of the same day-of-month
    const days = sorted.slice(0, 4).map((t) => parseInt(t.date.slice(8, 10), 10));
    const minDay = Math.min(...days);
    const maxDay = Math.max(...days);
    const circularSpread = Math.min(maxDay - minDay, 31 - maxDay + minDay);
    if (distinctMonths.size >= 2 && circularSpread > 8 && !isKnownSub) {
      continue;
    }

    // Check amount consistency across recent occurrences
    const latestAmt = Math.abs(latest.amount);
    const prev = sorted.find((t) => t.date.slice(0, 7) !== latest.date.slice(0, 7));
    const prevAmt = prev ? Math.abs(prev.amount) : null;

    if (prevAmt && Math.abs(latestAmt - prevAmt) / Math.max(prevAmt, 1) > 0.35 && !FIXED_BILL_REGEX.test(latest.description)) {
      continue;
    }

    const existing = existingByKey.get(key);
    const priceChange = prevAmt !== null ? Number((latestAmt - prevAmt).toFixed(2)) : 0;
    const day = parseInt(latest.date.slice(8, 10), 10) || 1;
    const method =
      latest.accountType === 'CREDIT'
        ? 'Crédito'
        : latest.operationType === 'PIX'
          ? 'Pix'
          : /boleto/i.test(`${latest.description} ${latest.operationType || ''}`)
            ? 'Boleto'
            : 'Débito Auto';

    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) {
      hash ^= key.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const generatedId = `rec-${(hash >>> 0).toString(36)}`;

    detected.push({
      id: existing?.id || generatedId,
      title: existing?.title || latest.description,
      normalizedKey: key,
      connectionId: latest.connectionId,
      accountId: latest.accountId,
      method,
      amount: latestAmt,
      previousAmount: prevAmt,
      priceChange: Math.abs(priceChange) >= 0.5 ? priceChange : 0,
      cycle: existing?.cycle || 'monthly',
      day,
      renewalMonth: existing?.renewalMonth || null,
      categoryId: existing?.categoryId || latest.categoryId,
      kind: existing?.kind || classifyRecurringKind(latest.description, latest.categoryId),
      source: 'OPEN_FINANCE',
      active: existing ? existing.active : true,
      lastChargedAt: latest.date,
    });
  }

  return detected.sort((a, b) => recurringMonthlyCost(b) - recurringMonthlyCost(a));
}
