import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { computeCategorySpendingByMonth, formatYearMonthLabel } from '../../shared/projection-engine.js';
import type { AppBootstrapPayload, Goal } from '../../shared/types.js';
import { BottomSheet } from '../components/BottomSheet.js';
import { formatBRL } from '../lib/format.js';

interface BudgetsGoalsPageProps {
  data: AppBootstrapPayload;
  selectedMonth: string;
  privacy: boolean;
  onSaveBudget: (categoryId: string, monthlyLimit: number) => Promise<void>;
  onDeleteBudget: (categoryId: string) => Promise<void>;
  onSaveGoal: (goal: Omit<Goal, 'id'> & { id?: string }) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

const GOAL_COLORS = ['#008A54', '#004EEB', '#E84819', '#6D28D9', '#0891B2'];

export function BudgetsGoalsPage({
  data,
  selectedMonth,
  privacy,
  onSaveBudget,
  onDeleteBudget,
  onSaveGoal,
  onDeleteGoal,
}: BudgetsGoalsPageProps) {
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [budgetCat, setBudgetCat] = useState('alimentacao');
  const [budgetLimit, setBudgetLimit] = useState('1500');

  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | undefined>(undefined);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('20000');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalMonthly, setGoalMonthly] = useState('1000');
  const [goalLinkedInv, setGoalLinkedInv] = useState('');
  const [goalColor, setGoalColor] = useState(GOAL_COLORS[0]);

  const spendingByCat = useMemo(
    () =>
      computeCategorySpendingByMonth(
        selectedMonth,
        data.accounts,
        data.bills,
        data.transactions
      ),
    [selectedMonth, data.accounts, data.bills, data.transactions]
  );

  const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const invMap = useMemo(() => new Map(data.investments.map((i) => [i.id, i])), [data.investments]);

  const budgetRows = useMemo(
    () =>
      data.budgets.map((b) => ({
        ...b,
        spent: spendingByCat[b.categoryId] || 0,
        category: catMap.get(b.categoryId),
      })),
    [data.budgets, spendingByCat, catMap]
  );

  const totalLimit = budgetRows.reduce((s, b) => s + b.monthlyLimit, 0);
  const totalSpent = budgetRows.reduce((s, b) => s + b.spent, 0);
  const globalPct = totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : 0;
  const moneyClass = `tabular ${privacy ? 'privacy-blur' : ''}`;

  const openBudgetEditor = (catId?: string, existingLimit?: number) => {
    setBudgetCat(catId || 'alimentacao');
    setBudgetLimit(String(existingLimit || 1000));
    setBudgetSheetOpen(true);
  };

  const handleSaveBudget = async () => {
    const val = parseFloat(budgetLimit);
    if (!budgetCat || !Number.isFinite(val) || val <= 0) return;
    await onSaveBudget(budgetCat, val);
    setBudgetSheetOpen(false);
  };

  const openGoalEditor = (goal?: Goal) => {
    setEditingGoalId(goal?.id);
    setGoalTitle(goal?.title || '');
    setGoalTarget(String(goal?.targetAmount || 20000));
    setGoalCurrent(String(goal?.currentAmount || 0));
    setGoalMonthly(String(goal?.monthlyContribution || 1000));
    setGoalLinkedInv(goal?.linkedInvestmentId || '');
    setGoalColor(goal?.color || GOAL_COLORS[0]);
    setGoalSheetOpen(true);
  };

  const handleSaveGoal = async () => {
    const target = parseFloat(goalTarget);
    const current = parseFloat(goalCurrent) || 0;
    const monthly = parseFloat(goalMonthly) || 0;
    if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0) return;
    await onSaveGoal({
      id: editingGoalId,
      title: goalTitle.trim(),
      targetAmount: target,
      currentAmount: current,
      monthlyContribution: monthly,
      linkedInvestmentId: goalLinkedInv || null,
      color: goalColor,
    });
    setGoalSheetOpen(false);
  };

  const expenseCategories = data.categories.filter(
    (c) => !['receita', 'transferencia', 'fatura_cartao'].includes(c.id)
  );

  return (
    <div className="view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Hero Budget Summary */}
      <section className="m3-hero">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 18,
          }}
        >
          <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="hero-muted" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Orçamento Mensal • {formatYearMonthLabel(selectedMonth)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 }}>
              <span className={`display-amount ${moneyClass}`}>{formatBRL(totalSpent)}</span>
              <span className="hero-muted" style={{ fontSize: 14, fontWeight: 600 }}>
                de {formatBRL(totalLimit)} ({globalPct}%)
              </span>
            </div>
            <div style={{ width: '100%', maxWidth: 420, height: 11, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.min(globalPct, 100)}%`,
                  height: '100%',
                  borderRadius: 99,
                  backgroundColor: globalPct >= 100 ? '#FF5C75' : globalPct >= 80 ? '#FF784E' : '#22D38A',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="m3-btn m3-btn-primary" onClick={() => openBudgetEditor()}>
              <Plus size={15} />
              <span>Novo orçamento</span>
            </button>
            <button type="button" className="m3-btn m3-btn-hero-ghost" onClick={() => openGoalEditor()}>
              <Plus size={15} />
              <span>Nova meta</span>
            </button>
          </div>
        </div>
      </section>

      {/* Category Budgets */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 className="section-title">Limites por Categoria</h2>
          <span className="muted" style={{ fontSize: 12 }}>
            Contabiliza débitos do mês + compras nas faturas com vencimento no mês
          </span>
        </div>

        {budgetRows.length === 0 ? (
          <div className="m3-card" style={{ textAlign: 'center', padding: '32px 20px' }}>
            <p className="muted" style={{ margin: '0 0 14px', fontSize: 14 }}>
              Você ainda não definiu limites mensais de orçamento por categoria.
            </p>
            <button type="button" className="m3-btn m3-btn-tonal" onClick={() => openBudgetEditor()}>
              <Plus size={15} />
              <span>Definir primeiro limite</span>
            </button>
          </div>
        ) : (
          <div className="grid-auto-3">
            {budgetRows.map((b) => {
              const pct = b.monthlyLimit > 0 ? Math.round((b.spent / b.monthlyLimit) * 100) : 0;
              const barColor =
                pct >= 100 ? 'var(--fz-error)' : pct >= 80 ? 'var(--fz-tertiary)' : 'var(--fz-secondary)';
              const badgeBg =
                pct >= 100
                  ? 'var(--fz-error-container)'
                  : pct >= 80
                    ? 'var(--fz-tertiary-container)'
                    : 'var(--fz-secondary-container)';
              const badgeFg =
                pct >= 100
                  ? 'var(--fz-on-error-container)'
                  : pct >= 80
                    ? 'var(--fz-on-tertiary-container)'
                    : 'var(--fz-on-secondary-container)';
              const status = pct >= 100 ? 'Estourado' : pct >= 80 ? 'Atenção' : 'No ritmo';

              return (
                <div key={b.categoryId} className="m3-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          width: 11,
                          height: 11,
                          borderRadius: 99,
                          backgroundColor: b.category?.color || '#004EEB',
                        }}
                      />
                      <span style={{ fontSize: 14, fontWeight: 800 }}>
                        {b.category?.name || b.categoryId}
                      </span>
                    </div>
                    <span className="m3-badge" style={{ backgroundColor: badgeBg, color: badgeFg, fontSize: 11 }}>
                      {status} • {pct}%
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                    <span className={moneyClass} style={{ fontSize: 18, fontWeight: 800 }}>
                      {formatBRL(b.spent)}
                    </span>
                    <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
                      Limite {formatBRL(b.monthlyLimit)}
                    </span>
                  </div>

                  <div className="m3-progress-track">
                    <div
                      className="m3-progress-fill"
                      style={{ width: `${Math.min(pct, 100)}%`, backgroundColor: barColor }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                    <span className="muted">
                      {b.monthlyLimit - b.spent >= 0
                        ? `Resta ${formatBRL(b.monthlyLimit - b.spent)}`
                        : `Excedeu ${formatBRL(b.spent - b.monthlyLimit)}`}
                    </span>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button
                        type="button"
                        onClick={() => openBudgetEditor(b.categoryId, b.monthlyLimit)}
                        style={{ border: 0, background: 'transparent', color: 'var(--fz-primary)', fontWeight: 800, cursor: 'pointer' }}
                      >
                        Ajustar
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBudget(b.categoryId)}
                        aria-label={`Remover orçamento de ${b.category?.name || b.categoryId}`}
                        style={{ border: 0, background: 'transparent', color: 'var(--fz-error)', cursor: 'pointer' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Financial Goals */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 className="section-title">Metas Financeiras</h2>
          <button type="button" className="m3-btn m3-btn-tonal" onClick={() => openGoalEditor()}>
            <Plus size={14} />
            <span>Criar meta</span>
          </button>
        </div>

        {data.goals.length === 0 ? (
          <div className="m3-card" style={{ textAlign: 'center', padding: '32px 20px' }}>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              Cadastre metas como Reserva de Emergência ou Viagens — você pode inclusive vincular o saldo
              automaticamente a um investimento sincronizado via Open Finance.
            </p>
          </div>
        ) : (
          <div className="grid-auto-3">
            {data.goals.map((g) => {
              const linkedInv = g.linkedInvestmentId ? invMap.get(g.linkedInvestmentId) : null;
              const effectiveCurrent = linkedInv ? linkedInv.balance : g.currentAmount;
              const pct = Math.min(100, Math.round((effectiveCurrent / Math.max(g.targetAmount, 1)) * 100));
              const remaining = Math.max(0, g.targetAmount - effectiveCurrent);
              const monthsLeft =
                g.monthlyContribution > 0 ? Math.ceil(remaining / g.monthlyContribution) : null;

              return (
                <div
                  key={g.id}
                  className="m3-card"
                  style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 800 }}>{g.title}</div>
                        {linkedInv && (
                          <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                            Vinculada a {linkedInv.name} (Open Finance)
                          </div>
                        )}
                      </div>
                      <span className="m3-badge" style={{ backgroundColor: 'var(--fz-surface-low)' }}>
                        {pct}%
                      </span>
                    </div>

                    <div className={moneyClass} style={{ fontSize: 22, fontWeight: 800 }}>
                      {formatBRL(effectiveCurrent)}
                    </div>

                    <div className="m3-progress-track">
                      <div
                        className="m3-progress-fill"
                        style={{ width: `${pct}%`, backgroundColor: g.color || 'var(--fz-primary)' }}
                      />
                    </div>

                    <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span>Alvo: {formatBRL(g.targetAmount)}</span>
                      <span>{monthsLeft !== null ? `~${monthsLeft} meses` : 'Sem aporte mensal'}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="m3-btn m3-btn-outline"
                      style={{ flex: 1 }}
                      onClick={() => openGoalEditor(g)}
                    >
                      Editar meta
                    </button>
                    <button
                      type="button"
                      className="m3-btn m3-btn-danger m3-icon-btn"
                      aria-label={`Excluir meta ${g.title}`}
                      onClick={() => onDeleteGoal(g.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Budget Bottom Sheet */}
      <BottomSheet
        open={budgetSheetOpen}
        title="Definir Orçamento Mensal"
        onClose={() => setBudgetSheetOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="field-label">
            Categoria
            <select
              className="m3-select"
              value={budgetCat}
              onChange={(e) => setBudgetCat(e.target.value)}
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field-label">
            Limite mensal (R$)
            <input
              type="number"
              min="1"
              step="50"
              className="m3-input tabular"
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="m3-btn m3-btn-outline" onClick={() => setBudgetSheetOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="m3-btn m3-btn-primary" onClick={handleSaveBudget}>
              Salvar orçamento
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Goal Bottom Sheet */}
      <BottomSheet
        open={goalSheetOpen}
        title={editingGoalId ? 'Editar Meta Financeira' : 'Nova Meta Financeira'}
        onClose={() => setGoalSheetOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="field-label">
            Nome da meta
            <input
              type="text"
              className="m3-input"
              placeholder="Ex.: Reserva de Emergência, Viagem, Carro..."
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label className="field-label">
              Valor alvo (R$)
              <input
                type="number"
                min="1"
                step="100"
                className="m3-input tabular"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
              />
            </label>
            <label className="field-label">
              Aporte mensal planejado (R$)
              <input
                type="number"
                min="0"
                step="50"
                className="m3-input tabular"
                value={goalMonthly}
                onChange={(e) => setGoalMonthly(e.target.value)}
              />
            </label>
          </div>

          {data.investments.length > 0 && (
            <label className="field-label">
              Vincular saldo automaticamente a um investimento (opcional)
              <select
                className="m3-select"
                value={goalLinkedInv}
                onChange={(e) => setGoalLinkedInv(e.target.value)}
              >
                <option value="">Usar valor acumulado manual</option>
                {data.investments.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.name} ({formatBRL(inv.balance)})
                  </option>
                ))}
              </select>
            </label>
          )}

          {!goalLinkedInv && (
            <label className="field-label">
              Valor já acumulado (R$)
              <input
                type="number"
                min="0"
                step="50"
                className="m3-input tabular"
                value={goalCurrent}
                onChange={(e) => setGoalCurrent(e.target.value)}
              />
            </label>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 700 }}>Cor:</span>
            {GOAL_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setGoalColor(c)}
                aria-label={`Selecionar cor ${c}`}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 99,
                  backgroundColor: c,
                  border: goalColor === c ? '3px solid var(--fz-on-surface)' : '2px solid transparent',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="m3-btn m3-btn-outline" onClick={() => setGoalSheetOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="m3-btn m3-btn-primary" onClick={handleSaveGoal}>
              Salvar meta
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
