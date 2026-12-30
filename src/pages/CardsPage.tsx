import { useMemo, useState } from 'react';
import { buildInstallmentPlans } from '../../shared/installment-engine.js';
import { formatYearMonthLabel } from '../../shared/projection-engine.js';
import type { AppBootstrapPayload, Transaction } from '../../shared/types.js';
import { BottomSheet } from '../components/BottomSheet.js';
import { BankBadge } from '../components/BrandMark.js';
import { formatBRL, formatShortDate } from '../lib/format.js';

interface CardsPageProps {
  data: AppBootstrapPayload;
  selectedMonth: string;
  initialCardAccountId?: string | null;
  privacy: boolean;
  onUpdateTransaction: (
    id: string,
    payload: { categoryId?: string; isInternal?: boolean; createRulePattern?: string }
  ) => Promise<void>;
}

/**
 * Credit Cards, Bills & Unlimited Installments Screen:
 * - All individual credit card purchases live here (never cluttering the checking statement).
 * - Projects EVERY remaining future installment with NO 6-month cap!
 */
export function CardsPage({
  data,
  selectedMonth,
  initialCardAccountId,
  privacy,
  onUpdateTransaction,
}: CardsPageProps) {
  const creditAccounts = useMemo(
    () => data.accounts.filter((a) => a.type === 'CREDIT'),
    [data.accounts]
  );

  const [selectedCardId, setSelectedCardId] = useState<string>(
    initialCardAccountId || creditAccounts[0]?.id || ''
  );
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editCat, setEditCat] = useState('outros');
  const [createRule, setCreateRule] = useState(false);

  const connMap = useMemo(() => new Map(data.connections.map((c) => [c.id, c])), [data.connections]);
  const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const activeCard =
    creditAccounts.find((c) => c.id === selectedCardId) || creditAccounts[0] || null;

  const installmentPlans = useMemo(
    () => buildInstallmentPlans(data.transactions, data.accounts, data.bills, selectedMonth),
    [data.transactions, data.accounts, data.bills, selectedMonth]
  );

  // Build UNLIMITED future installment timeline (every month until the last active installment!)
  const futureMonthsTimeline = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const plan of installmentPlans) {
      for (const step of plan.futureSchedule) {
        byMonth.set(step.month, (byMonth.get(step.month) || 0) + step.amount);
      }
    }
    return Array.from(byMonth.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, total]) => ({
        month,
        label: formatYearMonthLabel(month),
        total,
      }));
  }, [installmentPlans]);

  const maxInstBar = Math.max(...futureMonthsTimeline.map((x) => x.total), 1);

  const totalOpenBills = data.bills
    .filter((b) => b.status === 'OPEN')
    .reduce((s, b) => s + b.totalAmount, 0);
  const totalLimit = creditAccounts.reduce((s, a) => s + (a.creditLimit || 0), 0);
  const totalAvailable = creditAccounts.reduce((s, a) => s + (a.availableCreditLimit || 0), 0);

  const cardBills = useMemo(
    () =>
      activeCard
        ? data.bills
            .filter((b) => b.accountId === activeCard.id)
            .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
        : [],
    [activeCard, data.bills]
  );

  const cardTxs = useMemo(
    () =>
      activeCard
        ? data.transactions
            .filter((t) => t.accountId === activeCard.id && !t.isInternal)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [activeCard, data.transactions]
  );

  const moneyClass = `tabular ${privacy ? 'privacy-blur' : ''}`;

  const saveCardTx = async () => {
    if (!editingTx) return;
    const kw = editingTx.description.split(/\s+/)[0]?.toUpperCase();
    await onUpdateTransaction(editingTx.id, {
      categoryId: editCat,
      createRulePattern: createRule && kw ? kw : undefined,
    });
    setEditingTx(null);
  };

  if (creditAccounts.length === 0) {
    return (
      <section className="m3-card view-enter" style={{ textAlign: 'center', padding: '44px 20px' }}>
        <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 800 }}>Nenhum cartão de crédito sincronizado</h2>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          Assim que você conectar bancos com cartão de crédito via Pluggy Passport, faturas, limites e
          todas as parcelas futuras aparecerão automaticamente aqui.
        </p>
      </section>
    );
  }

  return (
    <div className="view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Hero Summary */}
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="hero-muted" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Total em faturas abertas ({creditAccounts.length} cartões)
            </div>
            <div className={`display-amount ${moneyClass}`}>{formatBRL(totalOpenBills)}</div>
            <div className="hero-muted" style={{ fontSize: 13 }}>
              Limite disponível consolidado:{' '}
              <strong style={{ color: '#FFFFFF' }} className={moneyClass}>
                {formatBRL(totalAvailable)}
              </strong>{' '}
              de {formatBRL(totalLimit)}
            </div>
          </div>

          <div
            style={{
              padding: '14px 18px',
              borderRadius: 20,
              backgroundColor: 'var(--fz-hero-pill)',
              border: '1px solid var(--fz-hero-border)',
            }}
          >
            <div className="hero-muted" style={{ fontSize: 12 }}>
              Horizonte de parcelas futuras
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>
              {futureMonthsTimeline.length}{' '}
              {futureMonthsTimeline.length === 1 ? 'mês comprometido' : 'meses comprometidos'}
            </div>
          </div>
        </div>
      </section>

      {/* Selectable Credit Card Tiles */}
      <section className="grid-auto-3">
        {creditAccounts.map((card) => {
          const conn = connMap.get(card.connectionId);
          const openBill = data.bills.find((b) => b.accountId === card.id && b.status === 'OPEN');
          const used = openBill?.totalAmount ?? Math.abs(card.balance);
          const limit = card.creditLimit || Math.max(used, 1);
          const pct = Math.min(100, Math.round((used / limit) * 100));
          const isSelected = activeCard?.id === card.id;

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setSelectedCardId(card.id)}
              className="m3-card m3-card-clickable"
              style={
                isSelected
                  ? {
                      borderColor: 'var(--fz-primary)',
                      boxShadow: '0 0 0 2px var(--fz-primary-container)',
                    }
                  : undefined
              }
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <BankBadge connection={conn} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {card.marketingName || card.name}
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {card.cardBrand || 'Cartão'} {card.number ? `• ${card.number}` : ''}
                    </div>
                  </div>
                </div>
                <span
                  className="m3-badge"
                  style={{
                    backgroundColor: 'var(--fz-tertiary-container)',
                    color: 'var(--fz-on-tertiary-container)',
                    fontSize: 11,
                  }}
                >
                  Aberta
                </span>
              </div>

              <div className={moneyClass} style={{ fontSize: 22, fontWeight: 800, marginBottom: 10 }}>
                {formatBRL(used)}
              </div>

              <div className="m3-progress-track" style={{ marginBottom: 8 }}>
                <div
                  className="m3-progress-fill"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: pct > 75 ? 'var(--fz-error)' : 'var(--fz-primary)',
                  }}
                />
              </div>

              <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span>
                  Vence {openBill ? formatShortDate(openBill.dueDate) : card.balanceDueDate ? formatShortDate(card.balanceDueDate) : '—'}
                </span>
                <span className="tabular" style={{ fontWeight: 700 }}>
                  {pct}%
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Card Transactions + Full Unlimited Installments Timeline */}
      <section className="grid-12">
        <div className="m3-card col-6" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h2 className="section-title">
              Lançamentos no Cartão — {activeCard?.marketingName || activeCard?.name}
            </h2>
            <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
              Compras detalhadas ficam isoladas aqui • {cardBills.length} faturas registradas
            </p>
          </div>

          <div className="list-divide">
            {cardTxs.length === 0 ? (
              <div className="muted" style={{ padding: '24px 0', textAlign: 'center', fontSize: 13 }}>
                Nenhuma compra registrada neste cartão ainda.
              </div>
            ) : (
              cardTxs.slice(0, 35).map((tx) => {
                const cat = catMap.get(tx.categoryId);
                return (
                  <button
                    key={tx.id}
                    type="button"
                    className="row-btn"
                    style={{ padding: '12px 4px' }}
                    onClick={() => {
                      setEditingTx(tx);
                      setEditCat(tx.categoryId);
                      setCreateRule(false);
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {tx.description}
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                        {formatShortDate(tx.date)} • {cat?.name || 'Outros'}
                        {tx.installmentNumber && tx.totalInstallments
                          ? ` • Parcela ${tx.installmentNumber}/${tx.totalInstallments}`
                          : ''}
                      </div>
                    </div>
                    <div className={moneyClass} style={{ fontSize: 14, fontWeight: 800, flexShrink: 0 }}>
                      {formatBRL(Math.abs(tx.amount))}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="m3-card col-6" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 className="section-title">Todas as Parcelas Futuras (Sem Limite de Meses)</h2>
            <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
              Projeção completa até a quitação da última parcela ativa ({futureMonthsTimeline.length} meses)
            </p>
          </div>

          {futureMonthsTimeline.length === 0 ? (
            <div className="muted" style={{ padding: '24px 0', textAlign: 'center', fontSize: 13 }}>
              Nenhuma compra parcelada ativa detectada nos cartões.
            </div>
          ) : (
            <>
              <div className="h-scroll" style={{ alignItems: 'flex-end', minHeight: 142, paddingTop: 18 }}>
                {futureMonthsTimeline.map((bar) => {
                  const h = Math.max(12, Math.round((bar.total / maxInstBar) * 92));
                  return (
                    <div
                      key={bar.month}
                      style={{
                        minWidth: 56,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 6,
                        flexShrink: 0,
                      }}
                    >
                      <span className={`muted ${moneyClass}`} style={{ fontSize: 11, fontWeight: 700 }}>
                        {Math.round(bar.total)}
                      </span>
                      <div
                        style={{
                          width: '100%',
                          height: h,
                          borderRadius: '10px 10px 4px 4px',
                          backgroundColor: 'var(--fz-tertiary)',
                        }}
                        title={`${bar.label}: ${formatBRL(bar.total)}`}
                      />
                      <span style={{ fontSize: 12, fontWeight: 700 }}>{bar.label}</span>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  paddingTop: 12,
                  borderTop: '1px solid var(--fz-outline-subtle)',
                }}
              >
                {installmentPlans.map((plan) => {
                  const pct = Math.round((plan.currentInstallment / plan.totalInstallments) * 100);
                  const conn = connMap.get(plan.connectionId);
                  return (
                    <div key={plan.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <BankBadge connection={conn} size="sm" />
                          <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {plan.title}
                          </span>
                          <span
                            className="m3-badge"
                            style={{ backgroundColor: 'var(--fz-surface-low)', fontSize: 11 }}
                          >
                            {plan.currentInstallment}/{plan.totalInstallments}
                          </span>
                        </div>
                        <span className={moneyClass} style={{ fontWeight: 800, flexShrink: 0 }}>
                          {formatBRL(plan.monthlyAmount)}/mês
                        </span>
                      </div>
                      <div className="m3-progress-track" style={{ height: 7 }}>
                        <div
                          className="m3-progress-fill"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--fz-tertiary)' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      <BottomSheet
        open={Boolean(editingTx)}
        title="Categorizar Compra no Cartão"
        onClose={() => setEditingTx(null)}
      >
        {editingTx && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ padding: 14, borderRadius: 18, backgroundColor: 'var(--fz-surface-low)' }}>
              <div style={{ fontSize: 15, fontWeight: 800 }}>{editingTx.description}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                {formatShortDate(editingTx.date)} • {formatBRL(Math.abs(editingTx.amount))}
              </div>
            </div>

            <label className="field-label">
              Categoria
              <select className="m3-select" value={editCat} onChange={(e) => setEditCat(e.target.value)}>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: 12,
                borderRadius: 16,
                backgroundColor: 'var(--fz-surface-low)',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={createRule}
                onChange={(e) => setCreateRule(e.target.checked)}
              />
              <span>
                Criar regra automática para{' '}
                <strong>"{editingTx.description.split(/\s+/)[0]?.toUpperCase()}"</strong>
              </span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="m3-btn m3-btn-outline" onClick={() => setEditingTx(null)}>
                Cancelar
              </button>
              <button type="button" className="m3-btn m3-btn-primary" onClick={saveCardTx}>
                Salvar
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
