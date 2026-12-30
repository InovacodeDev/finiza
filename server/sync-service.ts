import { resolveBankBrand } from '../shared/bank-branding.js';
import { categorizeTransactions } from '../shared/categorizer.js';
import { PluggyClient } from '../shared/pluggy-client.js';
import { detectRecurringItems } from '../shared/recurring-detector.js';
import { detectInternalTransfers } from '../shared/transfer-detector.js';
import type {
  BankAccount,
  BankConnection,
  CreditCardBill,
  Investment,
  Transaction,
} from '../shared/types.js';
import {
  getAllAccounts,
  getAllConnections,
  getAllRecurring,
  getAllRules,
  getAllTransactions,
  insertSyncLog,
  replaceRecurringItems,
  upsertAccount,
  upsertBill,
  upsertConnection,
  upsertInvestment,
  upsertRule,
  upsertTransactions,
} from './db.js';

export function isPluggyConfigured(): boolean {
  return Boolean(process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET);
}

/**
 * Re-runs internal transfer detection, categorization rules, and recurring detection
 * over the persisted Open Finance mirror (called after sync or after rule/tx edits).
 */
export function reprocessIntelligencePipeline() {
  const accounts = getAllAccounts();
  const transactions = getAllTransactions();
  const rules = getAllRules();
  const existingRecurring = getAllRecurring();

  const { transactions: withTransfers, detectedCount } = detectInternalTransfers(
    transactions,
    accounts
  );
  const { transactions: categorized, updatedRules } = categorizeTransactions(
    withTransfers,
    rules
  );
  const recurring = detectRecurringItems(categorized, existingRecurring);

  upsertTransactions(categorized);
  for (const r of updatedRules) upsertRule(r);
  replaceRecurringItems(recurring);

  return {
    internalTransfersDetected: detectedCount,
    recurringDetected: recurring.length,
  };
}

/**
 * Connects and syncs one or all configured Pluggy Passport items (supports up to 5 free personal connections,
 * dynamically discovering ANY institution supported by Open Finance Brasil).
 */
export async function syncPluggyConnections(specificItemId?: string) {
  const clientId = process.env.PLUGGY_CLIENT_ID;
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error(
      'Credenciais PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET não configuradas no ambiente.'
    );
  }

  const pluggy = new PluggyClient(clientId, clientSecret);
  const existingConnections = getAllConnections();

  // Bootstrap optional PLUGGY_ITEM_IDS env var if user configured comma-separated IDs
  const envItemIds = (process.env.PLUGGY_ITEM_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const itemIdsToSync = specificItemId
    ? [specificItemId]
    : Array.from(new Set([...existingConnections.map((c) => c.itemId), ...envItemIds]));

  if (itemIdsToSync.length === 0) {
    return {
      syncedConnections: 0,
      transactionsAdded: 0,
      transactionsUpdated: 0,
      internalTransfersDetected: 0,
      recurringDetected: 0,
    };
  }

  const existingTxByPluggy = new Map(getAllTransactions().map((t) => [t.pluggyId, t]));
  const nowIso = new Date().toISOString();
  const upsertedTxs: Transaction[] = [];
  let added = 0;
  let updated = 0;

  try {
    for (const itemId of itemIdsToSync) {
      const item = await pluggy.getItem(itemId);
      const brand = resolveBankBrand(item.connector.name, item.connector.primaryColor);
      const existingConn = existingConnections.find((c) => c.itemId === itemId);
      const connectionId = existingConn?.id || `conn-${itemId}`;

      const connection: BankConnection = {
        id: connectionId,
        itemId,
        connectorId: item.connector.id,
        institutionName: item.connector.name,
        shortCode: brand.shortCode,
        brandBg: brand.brandBg,
        brandFg: brand.brandFg,
        imageUrl: item.connector.imageUrl || null,
        status:
          item.status === 'UPDATED'
            ? 'CONNECTED'
            : item.status === 'LOGIN_ERROR'
              ? 'LOGIN_ERROR'
              : item.status === 'UPDATING'
                ? 'UPDATING'
                : 'OUTDATED',
        executionStatus: item.executionStatus || null,
        consentExpiresAt: item.consentExpiresAt || null,
        lastSyncedAt: nowIso,
        createdAt: existingConn?.createdAt || nowIso,
      };
      upsertConnection(connection);

      const accounts = await pluggy.listAccounts(itemId);
      for (const acc of accounts) {
        const accountRecord: BankAccount = {
          id: acc.id,
          connectionId,
          itemId,
          name: acc.name,
          marketingName: acc.marketingName || null,
          number: acc.number || null,
          type: acc.type,
          subtype: acc.subtype,
          currencyCode: acc.currencyCode || 'BRL',
          balance: acc.balance,
          closingBalance: acc.bankData?.closingBalance ?? null,
          automaticallyInvestedBalance: acc.bankData?.automaticallyInvestedBalance ?? null,
          creditLimit: acc.creditData?.creditLimit ?? null,
          availableCreditLimit: acc.creditData?.availableCreditLimit ?? null,
          balanceCloseDate: acc.creditData?.balanceCloseDate ?? null,
          balanceDueDate: acc.creditData?.balanceDueDate ?? null,
          minimumPayment: acc.creditData?.minimumPayment ?? null,
          cardBrand: acc.creditData?.brand ?? null,
          cardLevel: acc.creditData?.level ?? null,
          updatedAt: nowIso,
        };
        upsertAccount(accountRecord);

        if (acc.type === 'CREDIT') {
          const bills = await pluggy.listBills(acc.id);
          for (const b of bills) {
            const paidAmount = (b.payments || []).reduce((s, p) => s + (p.amount || 0), 0);
            const dueDate = b.dueDate.slice(0, 10);
            const isPastDue = dueDate < nowIso.slice(0, 10);
            const billStatus: CreditCardBill['status'] =
              paidAmount >= b.totalAmount && b.totalAmount > 0
                ? 'PAID'
                : isPastDue
                  ? 'CLOSED'
                  : 'OPEN';

            upsertBill({
              id: b.id,
              accountId: acc.id,
              connectionId,
              dueDate,
              dueMonth: dueDate.slice(0, 7),
              closingDate: b.billClosingDate ? b.billClosingDate.slice(0, 10) : null,
              totalAmount: b.totalAmount,
              minimumPaymentAmount: b.minimumPaymentAmount ?? null,
              allowsInstallments: b.allowsInstallments ?? true,
              paidAmount,
              status: billStatus,
            });
          }
        }

        const txs = await pluggy.listTransactions(acc.id);
        for (const tx of txs) {
          const prev = existingTxByPluggy.get(tx.id);
          const signedAmount =
            tx.type === 'DEBIT' ? -Math.abs(tx.amount) : Math.abs(tx.amount);
          const cp =
            tx.type === 'DEBIT' ? tx.paymentData?.receiver : tx.paymentData?.payer;

          const record: Transaction = {
            id: prev?.id || tx.id,
            pluggyId: tx.id,
            accountId: acc.id,
            connectionId,
            accountType: acc.type,
            description: tx.merchant?.name || tx.description,
            descriptionRaw: tx.descriptionRaw || tx.description,
            amount: signedAmount,
            currencyCode: tx.currencyCode || 'BRL',
            date: tx.date.slice(0, 10),
            type: tx.type,
            status: tx.status,
            categoryId: prev?.categoryLocked ? prev.categoryId : 'outros',
            categoryLocked: prev?.categoryLocked || false,
            pluggyCategory: tx.category || tx.merchant?.category || null,
            operationType: tx.operationType || null,
            paymentMethod: tx.paymentData?.paymentMethod || null,
            counterpartyName: cp?.name || tx.merchant?.name || null,
            counterpartyDocument: cp?.documentNumber?.value || tx.merchant?.cnpj || null,
            isInternal: prev?.internalLocked ? prev.isInternal : false,
            internalLocked: prev?.internalLocked || false,
            internalReason: prev?.internalReason || null,
            billId: tx.creditCardMetadata?.billId || null,
            billForecastDate: tx.creditCardMetadata?.billForecastDate || null,
            installmentNumber: tx.creditCardMetadata?.installmentNumber ?? null,
            totalInstallments: tx.creditCardMetadata?.totalInstallments ?? null,
            purchaseDate: tx.creditCardMetadata?.purchaseDate
              ? tx.creditCardMetadata.purchaseDate.slice(0, 10)
              : null,
            cardNumber: tx.creditCardMetadata?.cardNumber || null,
            providerId: tx.providerId || null,
          };

          if (prev) updated += 1;
          else added += 1;
          upsertedTxs.push(record);
        }
      }

      const investments = await pluggy.listInvestments(itemId).catch(() => []);
      for (const inv of investments) {
        const invRecord: Investment = {
          id: inv.id,
          connectionId,
          name: inv.name,
          code: inv.code || null,
          type: inv.type,
          subtype: inv.subtype || null,
          balance: inv.balance,
          amountOriginal: inv.amountOriginal ?? null,
          amountProfit: inv.amountProfit ?? null,
          annualRate: inv.annualRate ?? null,
          status: inv.status,
          updatedAt: nowIso,
        };
        upsertInvestment(invRecord);
      }
    }

    if (upsertedTxs.length > 0) {
      upsertTransactions(upsertedTxs);
    }

    const intel = reprocessIntelligencePipeline();

    insertSyncLog({
      id: `sync-${Date.now()}`,
      timestamp: nowIso,
      scope: specificItemId
        ? `Item ${specificItemId.slice(0, 8)}`
        : `Sync (${itemIdsToSync.length} conexões)`,
      transactionsAdded: added,
      transactionsUpdated: updated,
      internalTransfersDetected: intel.internalTransfersDetected,
      status: 'OK',
      message: 'Sincronização via Pluggy API v2 concluída',
    });

    return {
      syncedConnections: itemIdsToSync.length,
      transactionsAdded: added,
      transactionsUpdated: updated,
      ...intel,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido na sincronização';
    insertSyncLog({
      id: `sync-${Date.now()}`,
      timestamp: nowIso,
      scope: specificItemId ? `Item ${specificItemId.slice(0, 8)}` : 'Sync geral',
      transactionsAdded: added,
      transactionsUpdated: updated,
      internalTransfersDetected: 0,
      status: 'ERROR',
      message,
    });
    throw err;
  }
}
