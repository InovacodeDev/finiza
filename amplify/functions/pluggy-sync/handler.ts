import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import { resolveBankBrand } from '../../../shared/bank-branding.js';
import { categorizeTransactions } from '../../../shared/categorizer.js';
import { PluggyClient } from '../../../shared/pluggy-client.js';
import { detectRecurringItems } from '../../../shared/recurring-detector.js';
import { detectInternalTransfers } from '../../../shared/transfer-detector.js';
import type {
  BankAccount,
  BankConnection,
  CategoryRule,
  CreditCardBill,
  Investment,
  RecurringItem,
  Transaction,
} from '../../../shared/types.js';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

async function scanAll<T>(tableName: string): Promise<T[]> {
  const items: T[] = [];
  let lastKey: Record<string, unknown> | undefined;
  do {
    const res = await ddb.send(
      new ScanCommand({
        TableName: tableName,
        ExclusiveStartKey: lastKey,
      })
    );
    if (res.Items) items.push(...(res.Items as T[]));
    lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (lastKey);
  return items;
}

async function putItem(tableName: string, typename: string, record: Record<string, unknown>) {
  const now = new Date().toISOString();
  await ddb.send(
    new PutCommand({
      TableName: tableName,
      Item: {
        createdAt: now,
        ...record,
        updatedAt: now,
        __typename: typename,
      },
    })
  );
}

interface SyncEvent {
  arguments?: {
    itemId?: string | null;
  };
  itemId?: string | null;
}

export const handler = async (event?: SyncEvent) => {
  const clientId = process.env.PLUGGY_CLIENT_ID;
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET;

  const tables = {
    connection: process.env.CONNECTION_TABLE_NAME!,
    account: process.env.ACCOUNT_TABLE_NAME!,
    bill: process.env.BILL_TABLE_NAME!,
    transaction: process.env.TRANSACTION_TABLE_NAME!,
    investment: process.env.INVESTMENT_TABLE_NAME!,
    rule: process.env.RULE_TABLE_NAME!,
    recurring: process.env.RECURRING_TABLE_NAME!,
    syncLog: process.env.SYNCLOG_TABLE_NAME!,
  };

  if (!clientId || !clientSecret) {
    throw new Error('PLUGGY_CLIENT_ID and PLUGGY_CLIENT_SECRET must be configured.');
  }

  const pluggy = new PluggyClient(clientId, clientSecret);
  const existingConnections = await scanAll<BankConnection>(tables.connection);
  const targetItemId = event?.arguments?.itemId || event?.itemId || null;

  const itemIdsToSync = targetItemId
    ? [targetItemId]
    : existingConnections.map((c) => c.itemId);

  if (itemIdsToSync.length === 0) {
    return {
      status: 'OK',
      message: 'Nenhuma conexão Open Finance cadastrada ainda.',
      transactionsAdded: 0,
      transactionsUpdated: 0,
    };
  }

  const existingTxList = await scanAll<Transaction>(tables.transaction);
  const existingTxByPluggy = new Map(existingTxList.map((t) => [t.pluggyId, t]));
  const existingRules = await scanAll<CategoryRule>(tables.rule);
  const existingRecurring = await scanAll<RecurringItem>(tables.recurring);

  const syncedAccounts: BankAccount[] = [];
  const allTxMap = new Map<string, Transaction>(existingTxByPluggy);
  const ownerDocs: string[] = [];

  let added = 0;
  let updated = 0;
  const nowIso = new Date().toISOString();

  for (const itemId of itemIdsToSync) {
    const item = await pluggy.getItem(itemId);
    const brand = resolveBankBrand(item.connector.name, item.connector.primaryColor);
    const existingConn = existingConnections.find((c) => c.itemId === itemId);
    const connectionId = existingConn?.id || `conn-${itemId}`;

    const connectionRecord: BankConnection = {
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

    await putItem(tables.connection, 'BankConnection', connectionRecord as unknown as Record<string, unknown>);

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
      syncedAccounts.push(accountRecord);
      await putItem(tables.account, 'BankAccount', accountRecord as unknown as Record<string, unknown>);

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

          const billRecord: CreditCardBill = {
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
          };
          await putItem(tables.bill, 'CreditCardBill', billRecord as unknown as Record<string, unknown>);
        }
      }

      const txs = await pluggy.listTransactions(acc.id);
      for (const tx of txs) {
        const prev = allTxMap.get(tx.id);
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
        allTxMap.set(tx.id, record);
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
      await putItem(tables.investment, 'Investment', invRecord as unknown as Record<string, unknown>);
    }
  }

  // Run intelligence pipeline across all stored transactions
  const allAccounts = await scanAll<BankAccount>(tables.account);
  const { transactions: withTransfers, detectedCount } = detectInternalTransfers(
    Array.from(allTxMap.values()),
    allAccounts.length ? allAccounts : syncedAccounts,
    ownerDocs
  );
  const { transactions: categorized, updatedRules } = categorizeTransactions(
    withTransfers,
    existingRules
  );
  const recurringItems = detectRecurringItems(categorized, existingRecurring);

  for (const tx of categorized) {
    await putItem(tables.transaction, 'Transaction', tx as unknown as Record<string, unknown>);
  }
  for (const rule of updatedRules) {
    await putItem(tables.rule, 'CategoryRule', rule as unknown as Record<string, unknown>);
  }
  for (const rec of recurringItems) {
    await putItem(tables.recurring, 'RecurringItem', rec as unknown as Record<string, unknown>);
  }

  await putItem(tables.syncLog, 'SyncLog', {
    id: `sync-${Date.now()}`,
    timestamp: nowIso,
    scope: targetItemId ? `Conexão ${targetItemId.slice(0, 8)}` : `Sync (${itemIdsToSync.length} conexões)`,
    transactionsAdded: added,
    transactionsUpdated: updated,
    internalTransfersDetected: detectedCount,
    status: 'OK',
    message: 'Sincronização concluída via Pluggy API v2',
  });

  return {
    status: 'OK',
    syncedConnections: itemIdsToSync.length,
    transactionsAdded: added,
    transactionsUpdated: updated,
    internalTransfersDetected: detectedCount,
    recurringDetected: recurringItems.length,
  };
};
