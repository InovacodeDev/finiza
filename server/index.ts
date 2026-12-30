import 'dotenv/config';
import crypto from 'node:crypto';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { resolveBankBrand } from '../shared/bank-branding.js';
import type { AppBootstrapPayload, Goal, RecurringItem } from '../shared/types.js';
import {
  deleteBudgetByCategory,
  deleteConnectionById,
  deleteGoalById,
  deleteRuleById,
  ensureSeededDatabase,
  getAllAccounts,
  getAllBills,
  getAllBudgets,
  getAllCategories,
  getAllConnections,
  getAllGoals,
  getAllInvestments,
  getAllRecurring,
  getAllRules,
  getAllTransactions,
  getSyncLogs,
  replaceRecurringItems,
  upsertBudget,
  upsertConnection,
  upsertGoal,
  upsertRule,
  upsertTransactions,
  verifyAdminCredentials,
} from './db.js';
import {
  isPluggyConfigured,
  reprocessIntelligencePipeline,
  syncPluggyConnections,
} from './sync-service.js';

ensureSeededDatabase();

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD || 'finiza-local-dev').digest('hex');

const MAX_FREE_CONNECTIONS = 5;

function signToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { email: string } | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email: string;
      exp: number;
    };
    if (Date.now() > parsed.exp) return null;
    return { email: parsed.email };
  } catch {
    return null;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const session = verifyToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login como administrador.' });
    return;
  }
  (req as Request & { adminEmail?: string }).adminEmail = session.email;
  next();
}

// =========================================================================
// AUTH (Admin-Only — NO public registration route!)
// =========================================================================
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Informe e-mail e senha.' });
    return;
  }
  const verified = verifyAdminCredentials(email, password);
  if (!verified) {
    res.status(401).json({ error: 'Credenciais inválidas. Apenas a conta admin pode acessar.' });
    return;
  }
  const token = signToken(verified.email);
  res.json({ token, email: verified.email });
});

app.get('/api/auth/me', requireAdmin, (req, res) => {
  res.json({ email: (req as Request & { adminEmail?: string }).adminEmail });
});

// =========================================================================
// BOOTSTRAP SNAPSHOT
// =========================================================================
app.get('/api/bootstrap', requireAdmin, (_req, res) => {
  const payload: AppBootstrapPayload = {
    connections: getAllConnections(),
    accounts: getAllAccounts(),
    bills: getAllBills(),
    transactions: getAllTransactions(),
    investments: getAllInvestments(),
    categories: getAllCategories(),
    rules: getAllRules(),
    recurring: getAllRecurring(),
    budgets: getAllBudgets(),
    goals: getAllGoals(),
    syncLogs: getSyncLogs(25),
    pluggyConfigured: isPluggyConfigured(),
    maxFreeConnections: MAX_FREE_CONNECTIONS,
  };
  res.json(payload);
});

// =========================================================================
// OPEN FINANCE CONNECTIONS (Dynamic up to 5 Pluggy Passport connections)
// =========================================================================
app.post('/api/connections', requireAdmin, async (req, res) => {
  try {
    const { itemId, label } = req.body as { itemId?: string; label?: string };
    const cleanId = (itemId || '').trim();
    if (!cleanId) {
      res.status(400).json({ error: 'Informe o itemId da conexão do Pluggy Passport.' });
      return;
    }

    const existing = getAllConnections();
    if (existing.length >= MAX_FREE_CONNECTIONS && !existing.some((c) => c.itemId === cleanId)) {
      res.status(400).json({
        error: `Limite de ${MAX_FREE_CONNECTIONS} conexões simultâneas do Pluggy Passport gratuito atingido.`,
      });
      return;
    }

    const institutionName = (label || 'Instituição Open Finance').trim();
    const brand = resolveBankBrand(institutionName);
    const nowIso = new Date().toISOString();

    upsertConnection({
      id: `conn-${cleanId}`,
      itemId: cleanId,
      connectorId: null,
      institutionName,
      shortCode: brand.shortCode,
      brandBg: brand.brandBg,
      brandFg: brand.brandFg,
      imageUrl: null,
      status: 'PENDING',
      executionStatus: null,
      consentExpiresAt: null,
      lastSyncedAt: null,
      createdAt: nowIso,
    });

    // Immediately sync real institution metadata, accounts, bills, transactions & investments if Pluggy is configured
    let syncResult = null;
    if (isPluggyConfigured()) {
      syncResult = await syncPluggyConnections(cleanId);
    }

    res.json({ ok: true, itemId: cleanId, syncResult });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao adicionar conexão.' });
  }
});

app.delete('/api/connections/:id', requireAdmin, (req, res) => {
  deleteConnectionById(String(req.params.id));
  reprocessIntelligencePipeline();
  res.json({ ok: true });
});

app.post('/api/sync', requireAdmin, async (req, res) => {
  try {
    const { itemId } = (req.body || {}) as { itemId?: string };
    const result = await syncPluggyConnections(itemId);
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao sincronizar com a Pluggy.' });
  }
});

// =========================================================================
// TRANSACTIONS (Open Finance Mirror — edit category / internal flag / rule only)
// =========================================================================
app.patch('/api/transactions/:id', requireAdmin, (req, res) => {
  const txId = String(req.params.id);
  const { categoryId, isInternal, createRulePattern } = req.body as {
    categoryId?: string;
    isInternal?: boolean;
    createRulePattern?: string;
  };

  const all = getAllTransactions();
  const target = all.find((t) => t.id === txId);
  if (!target) {
    res.status(404).json({ error: 'Transação não encontrada.' });
    return;
  }

  if (categoryId) {
    target.categoryId = categoryId;
    target.categoryLocked = true;
  }
  if (typeof isInternal === 'boolean') {
    target.isInternal = isInternal;
    target.internalLocked = true;
    target.internalReason = isInternal ? 'Marcado manualmente' : null;
  }

  upsertTransactions([target]);

  if (createRulePattern && createRulePattern.trim() && categoryId) {
    upsertRule({
      id: `rule-${Date.now()}`,
      pattern: createRulePattern.trim().toUpperCase(),
      categoryId,
      hits: 0,
      createdAt: new Date().toISOString(),
    });
    reprocessIntelligencePipeline();
  }

  res.json({ ok: true, transaction: target });
});

// =========================================================================
// RECURRING / SUBSCRIPTIONS (Open Finance mirror — adjust cycle/kind/simulation pause)
// =========================================================================
app.patch('/api/recurring/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id);
  const patch = req.body as Partial<Pick<RecurringItem, 'active' | 'kind' | 'cycle' | 'categoryId' | 'title' | 'renewalMonth'>>;
  const all = getAllRecurring();
  const target = all.find((r) => r.id === id);
  if (!target) {
    res.status(404).json({ error: 'Recorrente não encontrada.' });
    return;
  }
  const updated: RecurringItem = {
    ...target,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.active !== undefined ? { active: patch.active } : {}),
    ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
    ...(patch.cycle !== undefined ? { cycle: patch.cycle } : {}),
    ...(patch.categoryId !== undefined ? { categoryId: patch.categoryId } : {}),
    ...(patch.renewalMonth !== undefined ? { renewalMonth: patch.renewalMonth } : {}),
  };
  replaceRecurringItems([updated]);
  res.json({ ok: true, recurring: updated });
});

// =========================================================================
// BUDGETS (Manual CRUD allowed per spec)
// =========================================================================
app.put('/api/budgets/:categoryId', requireAdmin, (req, res) => {
  const categoryId = String(req.params.categoryId);
  const { monthlyLimit } = req.body as { monthlyLimit?: number };
  if (!monthlyLimit || monthlyLimit <= 0) {
    res.status(400).json({ error: 'Informe um limite mensal maior que zero.' });
    return;
  }
  upsertBudget({ categoryId, monthlyLimit });
  res.json({ ok: true });
});

app.delete('/api/budgets/:categoryId', requireAdmin, (req, res) => {
  deleteBudgetByCategory(String(req.params.categoryId));
  res.json({ ok: true });
});

// =========================================================================
// GOALS (Manual CRUD allowed per spec)
// =========================================================================
app.post('/api/goals', requireAdmin, (req, res) => {
  const body = req.body as Partial<Goal>;
  if (!body.title || !body.targetAmount || body.targetAmount <= 0) {
    res.status(400).json({ error: 'Informe título e valor alvo da meta.' });
    return;
  }
  const goal: Goal = {
    id: body.id || `goal-${Date.now()}`,
    title: body.title.trim(),
    targetAmount: Number(body.targetAmount),
    currentAmount: Number(body.currentAmount || 0),
    monthlyContribution: Number(body.monthlyContribution || 0),
    linkedInvestmentId: body.linkedInvestmentId || null,
    color: body.color || '#004EEB',
  };
  upsertGoal(goal);
  res.json({ ok: true, goal });
});

app.delete('/api/goals/:id', requireAdmin, (req, res) => {
  deleteGoalById(String(req.params.id));
  res.json({ ok: true });
});

// =========================================================================
// CATEGORIZATION RULES
// =========================================================================
app.post('/api/rules', requireAdmin, (req, res) => {
  const { pattern, categoryId } = req.body as { pattern?: string; categoryId?: string };
  if (!pattern?.trim() || !categoryId) {
    res.status(400).json({ error: 'Informe padrão e categoria.' });
    return;
  }
  const rule = {
    id: `rule-${Date.now()}`,
    pattern: pattern.trim().toUpperCase(),
    categoryId,
    hits: 0,
    createdAt: new Date().toISOString(),
  };
  upsertRule(rule);
  reprocessIntelligencePipeline();
  res.json({ ok: true, rule });
});

app.delete('/api/rules/:id', requireAdmin, (req, res) => {
  deleteRuleById(String(req.params.id));
  reprocessIntelligencePipeline();
  res.json({ ok: true });
});

// =========================================================================
// PLUGGY WEBHOOK RECEIVER
// =========================================================================
app.post('/api/webhooks/pluggy', async (req, res) => {
  try {
    const body = req.body as { event?: string; itemId?: string; data?: { itemId?: string } };
    const itemId = body.itemId || body.data?.itemId;
    if (
      itemId &&
      isPluggyConfigured() &&
      ['item/updated', 'transactions/created', 'transactions/updated'].includes(body.event || '')
    ) {
      await syncPluggyConnections(itemId);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Webhook error' });
  }
});

const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, () => {
  console.log(`Finiza API server listening on http://localhost:${PORT}`);
});
