import type { BankAccount, Transaction } from './types.js';

const BILL_PAYMENT_REGEX =
  /\b(pagamento\s*(de\s*)?fatura|pagto\s*fatura|fatura\s*cart[aã]o|pagamento\s*cart[aã]o|credit\s*card\s*payment|pagamento\s*recebido|pag\s*tit\s*cartao)\b/i;

const SELF_TRANSFER_REGEX =
  /\b(mesma\s*titularidade|mesmo\s*cpf|transferencia\s*entre\s*contas|same\s*person\s*transfer|aplicacao\s*automatica|resgate\s*automatico|rdb\s*resgate|caixinha)\b/i;

function normalizeDoc(doc?: string | null): string {
  return (doc || '').replace(/\D/g, '');
}

function dayDiff(dateA: string, dateB: string): number {
  const a = new Date(dateA.slice(0, 10) + 'T12:00:00Z').getTime();
  const b = new Date(dateB.slice(0, 10) + 'T12:00:00Z').getTime();
  return Math.abs(Math.round((a - b) / (24 * 60 * 60 * 1000)));
}

/**
 * Detects:
 * 1. Credit card bill payments (checking debit + credit card credit) -> marked internal so bills count ONCE on due date.
 * 2. Internal transfers between the user's own connected accounts (same CPF / matching opposite-sign pairs within +-1 day).
 */
export function detectInternalTransfers(
  transactions: Transaction[],
  accounts: BankAccount[],
  ownerDocuments: string[] = []
): { transactions: Transaction[]; detectedCount: number } {
  const normalizedOwnerDocs = new Set(ownerDocuments.map(normalizeDoc).filter(Boolean));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const result = transactions.map((tx) => ({ ...tx }));
  let detectedCount = 0;

  // Step 1: Flag bill payments and explicit same-holder transfers
  for (const tx of result) {
    if (tx.internalLocked) continue;

    const combinedText = `${tx.description} ${tx.descriptionRaw || ''} ${tx.pluggyCategory || ''}`;
    const opType = (tx.operationType || '').toUpperCase();

    if (
      opType === 'PAGAMENTO_FATURA' ||
      BILL_PAYMENT_REGEX.test(combinedText) ||
      (tx.accountType === 'CREDIT' && tx.type === 'CREDIT' && /pagamento/i.test(combinedText))
    ) {
      tx.isInternal = true;
      tx.internalReason = 'Pagamento de fatura de cartão';
      detectedCount += 1;
      continue;
    }

    if (SELF_TRANSFER_REGEX.test(combinedText)) {
      tx.isInternal = true;
      tx.internalReason = 'Transferência entre contas próprias';
      detectedCount += 1;
      continue;
    }

    const cpDoc = normalizeDoc(tx.counterpartyDocument);
    if (cpDoc && normalizedOwnerDocs.has(cpDoc)) {
      tx.isInternal = true;
      tx.internalReason = 'Mesma titularidade (CPF)';
      detectedCount += 1;
      continue;
    }

    tx.isInternal = false;
    tx.internalReason = null;
  }

  // Step 2: Pair matching DEBIT/CREDIT transactions across DIFFERENT bank accounts within +-1 day
  const bankDebits = result.filter(
    (t) => !t.internalLocked && !t.isInternal && t.accountType === 'BANK' && t.type === 'DEBIT'
  );
  const bankCredits = result.filter(
    (t) => !t.internalLocked && !t.isInternal && t.accountType === 'BANK' && t.type === 'CREDIT'
  );

  const matchedCreditIds = new Set<string>();

  for (const debit of bankDebits) {
    const absAmount = Math.round(Math.abs(debit.amount) * 100);
    if (absAmount === 0) continue;

    const match = bankCredits.find((credit) => {
      if (matchedCreditIds.has(credit.id)) return false;
      if (credit.accountId === debit.accountId) return false;
      const creditAbs = Math.round(Math.abs(credit.amount) * 100);
      if (creditAbs !== absAmount) return false;
      if (dayDiff(debit.date, credit.date) > 1) return false;

      // Ensure at least one side looks like a transfer/Pix/TED or comes from a different institution
      const accA = accountMap.get(debit.accountId);
      const accB = accountMap.get(credit.accountId);
      const diffInstitution = accA && accB && accA.connectionId !== accB.connectionId;
      const transferHint = /pix|ted|doc|transf/i.test(
        `${debit.description} ${debit.operationType || ''} ${credit.description} ${credit.operationType || ''}`
      );
      return Boolean(diffInstitution || transferHint);
    });

    if (match) {
      debit.isInternal = true;
      debit.internalReason = 'Transferência pareada entre contas';
      match.isInternal = true;
      match.internalReason = 'Transferência pareada entre contas';
      matchedCreditIds.add(match.id);
      detectedCount += 2;
    }
  }

  return { transactions: result, detectedCount };
}
