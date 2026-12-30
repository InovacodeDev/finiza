import { Amplify } from 'aws-amplify';
import { getCurrentUser, signIn, signOut } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../../amplify/data/resource.js';
import { resolveBankBrand } from '../../shared/bank-branding.js';
import { DEFAULT_CATEGORIES } from '../../shared/default-categories.js';
import type {
  AppBootstrapPayload,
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
} from '../../shared/types.js';

// Automatically detect amplify_outputs.json when built/deployed on AWS Amplify (zero hardcoded deploy config!)
const amplifyModules = import.meta.glob('../../amplify_outputs.json', {
  eager: true,
}) as Record<string, { default?: Record<string, unknown> }>;

const amplifyOutputs = Object.values(amplifyModules)[0]?.default ?? null;
export const IS_AMPLIFY_MODE = Boolean(amplifyOutputs && Object.keys(amplifyOutputs).length > 0);

if (IS_AMPLIFY_MODE && amplifyOutputs) {
  Amplify.configure(amplifyOutputs as Parameters<typeof Amplify.configure>[0]);
}

const TOKEN_STORAGE_KEY = 'finiza_admin_token';

function getAmplifyClient() {
  return generateClient<Schema>();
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
        const user = await getCurrentUser();
        return { email: user.signInDetails?.loginId || user.username };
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
      const res = await signIn({ username: email.trim().toLowerCase(), password });
      if (!res.isSignedIn) {
        throw new Error('Autenticação adicional necessária no Cognito.');
      }
      return { email: email.trim().toLowerCase() };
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
      await signOut();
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
      client.models.BankConnection.list({ limit: 50 }),
      client.models.BankAccount.list({ limit: 200 }),
      client.models.CreditCardBill.list({ limit: 500 }),
      client.models.Transaction.list({ limit: 2000 }),
      client.models.Investment.list({ limit: 500 }),
      client.models.Category.list({ limit: 100 }),
      client.models.CategoryRule.list({ limit: 200 }),
      client.models.RecurringItem.list({ limit: 200 }),
      client.models.Budget.list({ limit: 100 }),
      client.models.Goal.list({ limit: 100 }),
      client.models.SyncLog.list({ limit: 30 }),
    ]);

    return {
      connections: (conns.data as unknown as BankConnection[]) || [],
      accounts: (accs.data as unknown as BankAccount[]) || [],
      bills: (bills.data as unknown as CreditCardBill[]) || [],
      transactions: ((txs.data as unknown as Transaction[]) || []).sort((a, b) =>
        b.date.localeCompare(a.date)
      ),
      investments: (invs.data as unknown as Investment[]) || [],
      categories:
        cats.data && cats.data.length > 0
          ? (cats.data as unknown as Category[])
          : DEFAULT_CATEGORIES,
      rules: (rules.data as unknown as CategoryRule[]) || [],
      recurring: (recs.data as unknown as RecurringItem[]) || [],
      budgets: (budgets.data as unknown as Budget[]) || [],
      goals: (goals.data as unknown as Goal[]) || [],
      syncLogs: ((logs.data as unknown as SyncLog[]) || []).sort((a, b) =>
        b.timestamp.localeCompare(a.timestamp)
      ),
      pluggyConfigured: true,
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
    await client.models.BankConnection.create({
      id: `conn-${cleanId}`,
      itemId: cleanId,
      institutionName: name,
      shortCode: brand.shortCode,
      brandBg: brand.brandBg,
      brandFg: brand.brandFg,
      status: 'PENDING',
    });
    await client.mutations.triggerPluggySync({ itemId: cleanId });
  },

  async deleteConnection(connectionId: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/connections/${encodeURIComponent(connectionId)}`, {
        method: 'DELETE',
      });
      return;
    }
    const client = getAmplifyClient();
    await client.models.BankConnection.delete({ id: connectionId });
  },

  async syncConnections(itemId?: string): Promise<unknown> {
    if (!IS_AMPLIFY_MODE) {
      return localFetch('/api/sync', {
        method: 'POST',
        body: JSON.stringify({ itemId }),
      });
    }
    const client = getAmplifyClient();
    const res = await client.mutations.triggerPluggySync({ itemId: itemId || undefined });
    return res.data;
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
    await client.models.Transaction.update({
      id,
      ...(payload.categoryId ? { categoryId: payload.categoryId, categoryLocked: true } : {}),
      ...(typeof payload.isInternal === 'boolean'
        ? { isInternal: payload.isInternal, internalLocked: true }
        : {}),
    });
    if (payload.createRulePattern && payload.categoryId) {
      await client.models.CategoryRule.create({
        pattern: payload.createRulePattern.trim().toUpperCase(),
        categoryId: payload.categoryId,
        hits: 1,
      });
    }
  },

  async updateRecurring(
    id: string,
    patch: Partial<Pick<RecurringItem, 'active' | 'kind' | 'cycle' | 'categoryId' | 'title' | 'renewalMonth'>>
  ): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/recurring/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      return;
    }
    const client = getAmplifyClient();
    await client.models.RecurringItem.update({
      id,
      ...patch,
    });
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
    const existing = await client.models.Budget.list({ limit: 100 });
    const match = existing.data?.find((b) => b.categoryId === categoryId);
    if (match) {
      await client.models.Budget.update({ id: match.id, monthlyLimit });
    } else {
      await client.models.Budget.create({ categoryId, monthlyLimit });
    }
  },

  async deleteBudget(categoryId: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/budgets/${encodeURIComponent(categoryId)}`, {
        method: 'DELETE',
      });
      return;
    }
    const client = getAmplifyClient();
    const existing = await client.models.Budget.list({ limit: 100 });
    const match = existing.data?.find((b) => b.categoryId === categoryId);
    if (match) {
      await client.models.Budget.delete({ id: match.id });
    }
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
    if (goal.id) {
      await client.models.Goal.update({
        id: goal.id,
        title: goal.title,
        targetAmount: goal.targetAmount,
        currentAmount: goal.currentAmount,
        monthlyContribution: goal.monthlyContribution,
        linkedInvestmentId: goal.linkedInvestmentId,
        color: goal.color,
      });
    } else {
      await client.models.Goal.create({
        title: goal.title,
        targetAmount: goal.targetAmount,
        currentAmount: goal.currentAmount,
        monthlyContribution: goal.monthlyContribution,
        linkedInvestmentId: goal.linkedInvestmentId,
        color: goal.color,
      });
    }
  },

  async deleteGoal(id: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/goals/${encodeURIComponent(id)}`, { method: 'DELETE' });
      return;
    }
    const client = getAmplifyClient();
    await client.models.Goal.delete({ id });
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
    await client.models.CategoryRule.create({
      pattern: pattern.trim().toUpperCase(),
      categoryId,
      hits: 0,
    });
  },

  async deleteRule(id: string): Promise<void> {
    if (!IS_AMPLIFY_MODE) {
      await localFetch(`/api/rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
      return;
    }
    const client = getAmplifyClient();
    await client.models.CategoryRule.delete({ id });
  },
};
