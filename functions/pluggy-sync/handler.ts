import { createServerAdmin } from '@aws-amplifygen3/auth-js/server';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import { resolveBankBrand } from '../../shared/bank-branding.js';
import { categorizeTransactions } from '../../shared/categorizer.js';
import {
  accountToRow,
  billToRow,
  connectionToRow,
  investmentToRow,
  recurringToRow,
  rowToAccount,
  rowToConnection,
  rowToRecurring,
  rowToRule,
  rowToTransaction,
  ruleToRow,
  syncLogToRow,
  transactionToRow,
  type PgRow,
} from '../../shared/pg-mappers.js';
import { PluggyClient } from '../../shared/pluggy-client.js';
import { detectRecurringItems } from '../../shared/recurring-detector.js';
import { detectInternalTransfers } from '../../shared/transfer-detector.js';
import type {
  BankAccount,
  BankConnection,
  CreditCardBill,
  Investment,
  Transaction,
} from '../../shared/types.js';

interface FunctionUrlEvent {
  requestContext?: {
    http?: {
      method?: string;
      path?: string;
    };
  };
  headers?: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
  // Direct Lambda / EventBridge payload fields:
  action?: 'sync' | 'reprocess' | 'bootstrap-admin';
  itemId?: string;
  syncPassword?: boolean;
}

function getBackendUrl(): string {
  const url = (process.env.AMPLIFY_BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (!url) {
    throw new Error('AMPLIFY_BACKEND_URL não configurado na função Lambda.');
  }
  return url;
}

function createServiceClient() {
  return createClient(getBackendUrl(), {
    awsCredentialsProvider: fromNodeProviderChain(),
  });
}

async function assertDataOk<T>(
  label: string,
  promise: PromiseLike<{ data: T; error: { code?: string; message?: string } | null }>
): Promise<T> {
  const { data, error } = await promise;
  if (error) {
    throw new Error(`${label}: ${error.code || 'DB_ERROR'} — ${error.message || 'Erro desconhecido'}`);
  }
  return data;
}

async function upsertInBatches(
  service: ReturnType<typeof createServiceClient>,
  table: string,
  rows: PgRow[],
  onConflict = 'id',
  batchSize = 200
) {
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    await assertDataOk(
      `upsert ${table}`,
      service.from(table).upsert(chunk, { onConflict })
    );
  }
}

/**
 * Verifies the incoming HTTP caller holds a valid Amplify Auth JWT for a registered Finiza admin.
 * Delegates cryptographic JWT validation + RLS check to Amplify's Data Plane.
 */
async function verifyAdminBearerToken(authHeader?: string): Promise<boolean> {
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    return false;
  }
  const token = authHeader.slice(7).trim();
  const publishableKey = (process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY || '').trim();
  if (!token || !publishableKey) return false;

  const userClient = createClient(getBackendUrl(), publishableKey, {
    webTokenProvider: () => token,
  });

  const { data, error } = await userClient.from('admins').select('user_id').maybeSingle();
  return !error && Boolean(data && (data as PgRow).user_id);
}

/**
 * Idempotently provisions the sole Finiza admin account from per-developer secrets
 * (ADMIN_EMAIL + ADMIN_PASSWORD) and grants them row-level admin access in public.admins.
 */
export async function bootstrapAdminFromSecrets(options?: { syncPassword?: boolean }) {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = (process.env.ADMIN_PASSWORD || '').trim();

  if (!email || !password) {
    throw new Error(
      'Secrets ADMIN_EMAIL e ADMIN_PASSWORD são obrigatórios para provisionar a conta admin.'
    );
  }
  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD deve ter pelo menos 8 caracteres.');
  }

  const backendUrl = getBackendUrl();
  const adminAuth = createServerAdmin({
    baseUrl: `${backendUrl}/auth`,
    awsCredentialsProvider: fromNodeProviderChain(),
  });
  const serviceDb = createServiceClient();

  const listed = await adminAuth.listUsers({
    limit: 50,
    search: { field: 'email', value: email, operator: 'contains' },
  });
  if (listed.error) {
    throw new Error(`Falha ao consultar usuários no Amplify Auth: ${listed.error.message}`);
  }

  let user = listed.data.users.find((u) => (u.email || '').toLowerCase() === email) || null;
  let action: 'created' | 'existing' | 'password_updated' = 'existing';

  if (!user) {
    const created = await adminAuth.createUser({
      email,
      password,
      name: 'Administrador Finiza',
      data: { emailVerified: true },
    });
    if (created.error || !created.data.user) {
      throw new Error(
        `Falha ao criar conta admin: ${created.error?.message || 'usuário não retornado'}`
      );
    }
    user = created.data.user;
    action = 'created';
  } else if (options?.syncPassword) {
    const updated = await adminAuth.setUserPassword({
      userId: user.id,
      newPassword: password,
    });
    if (updated.error) {
      throw new Error(`Falha ao atualizar senha do admin: ${updated.error.message}`);
    }
    action = 'password_updated';
  }

  await assertDataOk(
    'upsert public.admins',
    serviceDb.from('admins').upsert({ user_id: user.id }, { onConflict: 'user_id' })
  );

  return { ok: true, action, userId: user.id, email };
}

/**
 * Re-runs internal transfer detection, categorization rules, and recurring subscription detection
 * over the PostgreSQL Open Finance mirror.
 */
export async function reprocessPipelineInPostgres(
  service = createServiceClient()
) {
  const [accountsRaw, txRaw, rulesRaw, recurringRaw] = await Promise.all([
    assertDataOk('select bank_accounts', service.from('bank_accounts').select('*')),
    assertDataOk('select transactions', service.from('transactions').select('*')),
    assertDataOk('select category_rules', service.from('category_rules').select('*')),
    assertDataOk('select recurring_items', service.from('recurring_items').select('*')),
  ]);

  const accounts = ((accountsRaw as PgRow[]) || []).map(rowToAccount);
  const transactions = ((txRaw as PgRow[]) || []).map(rowToTransaction);
  const rules = ((rulesRaw as PgRow[]) || []).map(rowToRule);
  const existingRecurring = ((recurringRaw as PgRow[]) || []).map(rowToRecurring);

  const { transactions: withTransfers, detectedCount } = detectInternalTransfers(
    transactions,
    accounts
  );
  const { transactions: categorized, updatedRules } = categorizeTransactions(
    withTransfers,
    rules
  );
  const recurring = detectRecurringItems(categorized, existingRecurring);

  if (categorized.length > 0) {
    await upsertInBatches(service, 'transactions', categorized.map(transactionToRow), 'id');
  }
  if (updatedRules.length > 0) {
    await upsertInBatches(service, 'category_rules', updatedRules.map(ruleToRow), 'id');
  }
  if (recurring.length > 0) {
    await upsertInBatches(service, 'recurring_items', recurring.map(recurringToRow), 'id');
  }

  const nextIds = new Set(recurring.map((r) => r.id));
  const staleIds = existingRecurring.map((r) => r.id).filter((id) => !nextIds.has(id));
  for (const staleId of staleIds) {
    await assertDataOk(
      'delete stale recurring_item',
      service.from('recurring_items').delete().eq('id', staleId)
    );
  }

  return {
    internalTransfersDetected: detectedCount,
    recurringDetected: recurring.length,
  };
}

/**
 * Syncs one or all connected Pluggy Passport items into Amplify Gen 3 PostgreSQL.
 */
export async function syncPluggyToPostgres(specificItemId?: string) {
  const clientId = (process.env.PLUGGY_CLIENT_ID || '').trim();
  const clientSecret = (process.env.PLUGGY_CLIENT_SECRET || '').trim();

  if (!clientId || !clientSecret) {
    throw new Error(
      'Secrets PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET não configurados na função Lambda.'
    );
  }

  const service = createServiceClient();
  const pluggy = new PluggyClient(clientId, clientSecret);

  const [existingConnsRaw, existingTxRaw] = await Promise.all([
    assertDataOk('select bank_connections', service.from('bank_connections').select('*')),
    assertDataOk('select transactions', service.from('transactions').select('*')),
  ]);

  const existingConnections = ((existingConnsRaw as PgRow[]) || []).map(rowToConnection);
  const existingTxByPluggy = new Map(
    ((existingTxRaw as PgRow[]) || []).map(rowToTransaction).map((t) => [t.pluggyId, t])
  );

  const envItemIds = (process.env.PLUGGY_ITEM_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const itemIdsToSync = specificItemId
    ? [specificItemId.trim()]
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

  const nowIso = new Date().toISOString();
  const accountRows: PgRow[] = [];
  const billRows: PgRow[] = [];
  const txRows: PgRow[] = [];
  const investmentRows: PgRow[] = [];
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
      await assertDataOk(
        'upsert bank_connection',
        service.from('bank_connections').upsert(connectionToRow(connection), { onConflict: 'id' })
      );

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
        accountRows.push(accountToRow(accountRecord));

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

            billRows.push(
              billToRow({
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
              })
            );
          }
        }

        const txs = await pluggy.listTransactions(acc.id);
        for (const tx of txs) {
          const prev = existingTxByPluggy.get(tx.id);
          const signedAmount =
            tx.type === 'DEBIT' ? -Math.abs(tx.amount) : Math.abs(tx.amount);
          const cp = tx.type === 'DEBIT' ? tx.paymentData?.receiver : tx.paymentData?.payer;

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
          txRows.push(transactionToRow(record));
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
        investmentRows.push(investmentToRow(invRecord));
      }
    }

    if (accountRows.length > 0) {
      await upsertInBatches(service, 'bank_accounts', accountRows, 'id');
    }
    if (billRows.length > 0) {
      await upsertInBatches(service, 'credit_card_bills', billRows, 'id');
    }
    if (txRows.length > 0) {
      await upsertInBatches(service, 'transactions', txRows, 'id');
    }
    if (investmentRows.length > 0) {
      await upsertInBatches(service, 'investments', investmentRows, 'id');
    }

    const intel = await reprocessPipelineInPostgres(service);

    await assertDataOk(
      'insert sync_log',
      service.from('sync_logs').insert(
        syncLogToRow({
          id: `sync-${Date.now()}`,
          timestamp: nowIso,
          scope: specificItemId
            ? `Item ${specificItemId.slice(0, 8)}`
            : `Sync (${itemIdsToSync.length} conexões)`,
          transactionsAdded: added,
          transactionsUpdated: updated,
          internalTransfersDetected: intel.internalTransfersDetected,
          status: 'OK',
          message: 'Sincronização via Pluggy API v2 (Amplify Gen 3) concluída',
        })
      )
    );

    return {
      syncedConnections: itemIdsToSync.length,
      transactionsAdded: added,
      transactionsUpdated: updated,
      ...intel,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido na sincronização';
    await service.from('sync_logs').insert(
      syncLogToRow({
        id: `sync-${Date.now()}`,
        timestamp: nowIso,
        scope: specificItemId ? `Item ${specificItemId.slice(0, 8)}` : 'Sync geral',
        transactionsAdded: added,
        transactionsUpdated: updated,
        internalTransfersDetected: 0,
        status: 'ERROR',
        message,
      })
    );
    throw err;
  }
}

function jsonResponse(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function parseBody(event: FunctionUrlEvent): Record<string, unknown> {
  if (!event.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function getHeader(headers: Record<string, string | undefined> | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

export const handler = async (event: FunctionUrlEvent = {}) => {
  // 1. Direct AWS Lambda invocation (EventBridge Scheduler OR `aws lambda invoke`)
  if (!event.requestContext?.http) {
    if (event.action === 'bootstrap-admin') {
      return bootstrapAdminFromSecrets({ syncPassword: Boolean(event.syncPassword) });
    }
    if (event.action === 'reprocess') {
      return reprocessPipelineInPostgres();
    }
    return syncPluggyToPostgres(event.itemId);
  }

  // 2. HTTP Lambda Function URL invocation
  const method = (event.requestContext.http.method || 'GET').toUpperCase();
  const path = event.requestContext.http.path || '/';

  if (method === 'OPTIONS') {
    return { statusCode: 204, body: '' };
  }
  if (method !== 'POST') {
    return jsonResponse(405, { error: 'Use POST para sincronização ou webhook.' });
  }

  const body = parseBody(event);

  try {
    // 2a. Pluggy real-time webhook (`POST /webhook` or Pluggy event payload)
    const isWebhook = path.endsWith('/webhook') || typeof body.event === 'string';
    if (isWebhook) {
      const expectedSecret = (process.env.PLUGGY_WEBHOOK_SECRET || '').trim();
      if (expectedSecret) {
        const provided =
          getHeader(event.headers, 'x-pluggy-webhook-secret') ||
          event.queryStringParameters?.secret ||
          '';
        if (provided !== expectedSecret) {
          return jsonResponse(401, { error: 'Webhook secret inválido.' });
        }
      }

      const itemId =
        typeof body.itemId === 'string'
          ? body.itemId
          : typeof (body.data as Record<string, unknown> | undefined)?.itemId === 'string'
            ? String((body.data as Record<string, unknown>).itemId)
            : undefined;

      if (!itemId) {
        return jsonResponse(200, { ignored: true, reason: 'No itemId in webhook payload' });
      }

      const result = await syncPluggyToPostgres(itemId);
      return jsonResponse(200, { ok: true, webhook: true, ...result });
    }

    // 2b. Authenticated Finiza Admin UI request (`Authorization: Bearer <Amplify JWT>`)
    const isAdmin = await verifyAdminBearerToken(getHeader(event.headers, 'authorization'));
    if (!isAdmin) {
      return jsonResponse(401, { error: 'Sessão de administrador inválida ou expirada.' });
    }

    if (body.action === 'reprocess') {
      const result = await reprocessPipelineInPostgres();
      return jsonResponse(200, result);
    }

    const itemId = typeof body.itemId === 'string' && body.itemId.trim() ? body.itemId.trim() : undefined;
    const result = await syncPluggyToPostgres(itemId);
    return jsonResponse(200, result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno na função de sincronização.';
    console.error('[Finiza PluggySync Lambda]', err);
    return jsonResponse(500, { error: message });
  }
};
