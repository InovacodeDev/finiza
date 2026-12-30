import { createClient, type BackendClient } from '@aws-amplifygen3/backend-client-js';
import { resolveBankBrand } from '../../shared/bank-branding.js';
import { DEFAULT_CATEGORIES } from '../../shared/default-categories.js';
import {
  rowToAccount,
  rowToBill,
  rowToBudget,
  rowToCategory,
  rowToConnection,
  rowToGoal,
  rowToInvestment,
  rowToRecurring,
  rowToRule,
  rowToSyncLog,
  rowToTransaction,
  type PgRow,
} from '../../shared/pg-mappers.js';
import type {
  AppBootstrapPayload,
  Goal,
  RecurringItem,
} from '../../shared/types.js';

// Automatically populated by AWS Amplify Gen 3 during `aws amplifygen3 deploy` or `aws amplifygen3 local run`.
// Zero fixed/hardcoded deploy identifiers: every fork gets its own backend URL & publishable key at build time.
const AMPLIFY_BACKEND_URL =
  typeof __AMPLIFY_BACKEND_URL__ === 'string' ? __AMPLIFY_BACKEND_URL__.trim() : '';
const AMPLIFY_BACKEND_PUBLISHABLE_KEY =
  typeof __AMPLIFY_BACKEND_PUBLISHABLE_KEY__ === 'string'
    ? __AMPLIFY_BACKEND_PUBLISHABLE_KEY__.trim()
    : '';
const AMPLIFY_PLUGGY_SYNC_URL =
  typeof __AMPLIFY_PLUGGY_SYNC_URL__ === 'string' ? __AMPLIFY_PLUGGY_SYNC_URL__.trim() : '';

export const IS_AMPLIFY_MODE = Boolean(AMPLIFY_BACKEND_URL && AMPLIFY_BACKEND_PUBLISHABLE_KEY);

const TOKEN_STORAGE_KEY = 'finiza_admin_token';

let cachedBackendClient: BackendClient | null = null;

function getAmplifyClient(): BackendClient {
  if (!cachedBackendClient) {
    cachedBackendClient = createClient(AMPLIFY_BACKEND_URL, AMPLIFY_BACKEND_PUBLISHABLE_KEY, {
      auth: { locale: 'pt-BR' },
    });
  }
  return cachedBackendClient;
}

function unwrapData<T>(
  res: { data: T; error: { code?: string; message?: string } | null },
  fallbackMessage: string
): T {
  if (res.error) {
    throw new Error(res.error.message || `${fallbackMessage} (${res.error.code || 'erro'})`);
  }
  return res.data;
}

function createClientId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function callSyncFunction(payload: Record<string, unknown>): Promise<unknown> {
  if (!AMPLIFY_PLUGGY_SYNC_URL) {
    throw new Error(
      'URL da função de sincronização Pluggy não configurada. Defina AMPLIFY_PLUGGY_SYNC_URL nas variáveis do AWS Amplify.'
    );
  }
  const client = getAmplifyClient();
  const tokenRes = await client.auth.token();
  const jwt = tokenRes.data?.token;
  if (tokenRes.error || !jwt) {
    throw new Error('Sessão expirada. Faça login novamente para sincronizar com o Open Finance.');
  }

  const res = await fetch(AMPLIFY_PLUGGY_SYNC_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status} ao sincronizar com o Pluggy.`);
  }
  return data;
}

async function triggerReprocessIfAvailable(): Promise<void> {
  if (!AMPLIFY_PLUGGY_SYNC_URL) return;
  try {
    await callSyncFunction({ action: 'reprocess' });
  } catch {
    // Non-blocking: UI already saved the user's change in PostgreSQL.
  }
}

async function localFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

export const finizaApi = {
  async checkSession(): Promise<{ email: string } | null> {
    if (IS_AMPLIFY_MODE) {
      try {
        const client = getAmplifyClient();
        const { data, error } = await client.auth.getSession();
        if (error || !data.session?.user?.email) return null;
        return { email: data.session.user.email };
      } catch {
        return null;
      }
    }

    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return null;
    try {
      return await localFetch<{ email: string }>('/api/auth/me');
    } catch {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
  },

  async login(email: string, password: string): Promise<{ email: string }> {
    if (IS_AMPLIFY_MODE) {
      const client = getAmplifyClient();
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error } = await client.auth.signIn.email({
        email: normalizedEmail,
        password,
      });
      if (error || !data.session) {
        throw new Error(error?.message || 'Credenciais de administrador inválidas.');
      }
      return { email: data.session.user.email || normalizedEmail };
    }

    const res = await localFetch<{ token: string; email: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    return { email: res.email };
  },

  async logout(): Promise<void> {
    if (IS_AMPLIFY_MODE) {
      const client = getAmplifyClient();
      await client.auth.signOut();
      return;
    }
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  },

  async getBootstrap(): Promise<AppBootstrapPayload> {
    if (!IS_AMPLIFY_MODE) {
      return localFetch<AppBootstrapPayload>('/api/bootstrap');
    }

    const client = getAmplifyClient();
    const [
      conns,
      accs,
      bills,
      txs,
      invs,
      cats,
      rules,
      recs,
      budgets,
      goals,
      logs,
    ] = await Promise.all([
      client.from('bank_connections').select('*').order('created_at', { ascending: true }),
      client.from('bank_accounts').select('*'),
      client.from('credit_card_bills').select('*').order('due_date', { ascending: false }),
      client.from('transactions').select('*').order('date', { ascending: false }).limit(5000),
      client.from('investments').select('*'),
      client.from('categories').select('*'),
      client.from('category_rules').select('*').order('created_at', { ascending: false }),
      client.from('recurring_items').select('*').order('amount', { ascending: false }),
      client.from('budgets').select('*'),
      client.from('goals').select('*'),
      client.from('sync_logs').select('*').order('timestamp', { ascending: false }).limit(30),
    ]);

    const connections = (unwrapData(conns, 'Erro ao carregar conexões') as PgRow[]).map(
      rowToConnection
    );
    const accounts = (unwrapData(accs, 'Erro ao carregar contas') as PgRow[]).map(rowToAccount);
    const creditBills = (unwrapData(bills, 'Erro ao carregar faturas') as PgRow[]).map(rowToBill);
    const transactions = (unwrapData(txs, 'Erro ao carregar transações') as PgRow[]).map(
      rowToTransaction
    );
    const investments = (unwrapData(invs, 'Erro ao carregar investimentos') as PgRow[]).map(
      rowToInvestment
    );
    const categoryRows = (unwrapData(cats, 'Erro ao carregar categorias') as PgRow[]).map(
      rowToCategory
    );
    const categoryRules = (unwrapData(rules, 'Erro ao carregar regras') as PgRow[]).map(rowToRule);
    const recurring = (unwrapData(recs, 'Erro ao carregar recorrências') as PgRow[]).map(
      rowToRecurring
    );
    const budgetRows = (unwrapData(budgets, 'Erro ao carregar orçamentos') as PgRow[]).map(
      rowToBudget
    );
    const goalRows = (unwrapData(goals, 'Erro ao carregar metas') as PgRow[]).map(rowToGoal);
    const syncLogs = (unwrapData(logs, 'Erro ao carregar histórico de sync') as PgRow[]).map(
      rowToSyncLog
    );

    return {
      connections,
      accounts,
      bills: creditBills,
      transactions,
      investments,
      categories: categoryRows.length > 0 ? categoryRows : DEFAULT_CATEGORIES,
      rules: categoryRules,
      recurring,
      budgets: budgetRows,
      goals: goalRows,
      syncLogs,
      pluggyConfigured: Boolean(AMPLIFY_PLUGGY_SYNC_URL),
      maxFreeConnections: 5,
    };
  },

  async addConnection(itemId: string, label?: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch('/api/connections', {
        method: 'POST',
        body: JSON.stringify({ itemId, label }),
      });
      return;
    }

    const client = getAmplifyClient();
    const cleanId = itemId.trim();
    const name = label?.trim() || 'Instituição Open Finance';
    const brand = resolveBankBrand(name);

    unwrapData(
      await client.from('bank_connections').upsert(
        {
          id: `conn-${cleanId}`,
          item_id: cleanId,
          institution_name: name,
          short_code: brand.shortCode,
          brand_bg: brand.brandBg,
          brand_fg: brand.brandFg,
          status: 'PENDING',
          created_at: new Date().toISOString(),
        },
        { onConflict: 'item_id' }
      ),
      'Erro ao cadastrar conexão Open Finance'
    );

    if (AMPLIFY_PLUGGY_SYNC_URL) {
      await callSyncFunction({ itemId: cleanId });
    }
  },

  async deleteConnection(connectionId: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/connections/${encodeURIComponent(connectionId)}`, {
        method: 'DELETE',
      });
      return;
    }
    const client = getAmplifyClient();
    unwrapData(
      await client.from('bank_connections').delete().eq('id', connectionId),
      'Erro ao remover conexão'
    );
  },

  async syncConnections(itemId?: string): Promise<unknown> {
    if (!IS_AMPLIFY_MODE) {
      return localFetch('/api/sync', {
        method: 'POST',
        body: JSON.stringify({ itemId }),
      });
    }
    return callSyncFunction(itemId ? { itemId } : {});
  },

  async updateTransaction(
    id: string,
    payload: { categoryId?: string; isInternal?: boolean; createRulePattern?: string }
  ): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/transactions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return;
    }
    const client = getAmplifyClient();
    const patch: Record<string, unknown> = {};
    if (payload.categoryId) {
      patch.category_id = payload.categoryId;
      patch.category_locked = true;
    }
    if (typeof payload.isInternal === 'boolean') {
      patch.is_internal = payload.isInternal;
      patch.internal_locked = true;
      patch.internal_reason = payload.isInternal ? 'MANUAL_ADMIN' : null;
    }

    if (Object.keys(patch).length > 0) {
      unwrapData(
        await client.from('transactions').update(patch).eq('id', id),
        'Erro ao atualizar transação'
      );
    }

    if (payload.createRulePattern && payload.categoryId) {
      unwrapData(
        await client.from('category_rules').insert({
          id: createClientId('rule'),
          pattern: payload.createRulePattern.trim().toUpperCase(),
          category_id: payload.categoryId,
          hits: 1,
          created_at: new Date().toISOString(),
        }),
        'Erro ao criar regra automática'
      );
      await triggerReprocessIfAvailable();
    }
  },

  async updateRecurring(
    id: string,
    patch: Partial<
      Pick<RecurringItem, 'active' | 'kind' | 'cycle' | 'categoryId' | 'title' | 'renewalMonth'>
    >
  ): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/recurring/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      return;
    }
    const client = getAmplifyClient();
    const dbPatch: Record<string, unknown> = {};
    if (typeof patch.active === 'boolean') dbPatch.active = patch.active;
    if (patch.kind !== undefined) dbPatch.kind = patch.kind;
    if (patch.cycle !== undefined) dbPatch.cycle = patch.cycle;
    if (patch.categoryId !== undefined) dbPatch.category_id = patch.categoryId;
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.renewalMonth !== undefined) dbPatch.renewal_month = patch.renewalMonth;

    unwrapData(
      await client.from('recurring_items').update(dbPatch).eq('id', id),
      'Erro ao atualizar recorrência'
    );
  },

  async saveBudget(categoryId: string, monthlyLimit: number): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/budgets/${encodeURIComponent(categoryId)}`, {
        method: 'PUT',
        body: JSON.stringify({ monthlyLimit }),
      });
      return;
    }
    const client = getAmplifyClient();
    unwrapData(
      await client.from('budgets').upsert(
        {
          category_id: categoryId,
          monthly_limit: monthlyLimit,
        },
        { onConflict: 'category_id' }
      ),
      'Erro ao salvar orçamento'
    );
  },

  async deleteBudget(categoryId: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/budgets/${encodeURIComponent(categoryId)}`, {
        method: 'DELETE',
      });
      return;
    }
    const client = getAmplifyClient();
    unwrapData(
      await client.from('budgets').delete().eq('category_id', categoryId),
      'Erro ao remover orçamento'
    );
  },

  async saveGoal(goal: Omit<Goal, 'id'> & { id?: string }): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify(goal),
      });
      return;
    }
    const client = getAmplifyClient();
    const id = goal.id || createClientId('goal');
    unwrapData(
      await client.from('goals').upsert(
        {
          id,
          title: goal.title,
          target_amount: goal.targetAmount,
          current_amount: goal.currentAmount,
          monthly_contribution: goal.monthlyContribution,
          linked_investment_id: goal.linkedInvestmentId ?? null,
          color: goal.color,
        },
        { onConflict: 'id' }
      ),
      'Erro ao salvar meta financeira'
    );
  },

  async deleteGoal(id: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/goals/${encodeURIComponent(id)}`, { method: 'DELETE' });
      return;
    }
    const client = getAmplifyClient();
    unwrapData(
      await client.from('goals').delete().eq('id', id),
      'Erro ao remover meta'
    );
  },

  async addRule(pattern: string, categoryId: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch('/api/rules', {
        method: 'POST',
        body: JSON.stringify({ pattern, categoryId }),
      });
      return;
    }
    const client = getAmplifyClient();
    unwrapData(
      await client.from('category_rules').insert({
        id: createClientId('rule'),
        pattern: pattern.trim().toUpperCase(),
        category_id: categoryId,
        hits: 0,
        created_at: new Date().toISOString(),
      }),
      'Erro ao criar regra de categorização'
    );
    await triggerReprocessIfAvailable();
  },

  async deleteRule(id: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
      return;
    }
    const client = getAmplifyClient();
    unwrapData(
      await client.from('category_rules').delete().eq('id', id),
      'Erro ao remover regra'
    );
  },
};
