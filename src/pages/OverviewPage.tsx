import { ArrowRight, ChevronRight, Link2, Sparkles } from 'lucide-react';
import { addMonthsToYearMonth } from '../../shared/installment-engine.js';
import {
  buildCashflowEntries,
  computeBalances,
  computeCategorySpendingByMonth,
  computeProjection,
  formatYearMonthLabel,
} from '../../shared/projection-engine.js';
import type { AppBootstrapPayload } from '../../shared/types.js';
import { BankBadge } from '../components/BrandMark.js';
import { CashflowChart, CategoryDonut } from '../components/Charts.js';
import { formatBRL, formatSyncTime } from '../lib/format.js';

interface OverviewPageProps {
  data: AppBootstrapPayload;
  selectedMonth: string;
  privacy: boolean;
  onNavigate: (screen: string) => void;
  onSelectBank: (connectionId: string) => void;
}

export function OverviewPage({
  data,
  selectedMonth,
  privacy,
  onNavigate,
  onSelectBank,
}: OverviewPageProps) {
  const { checkingBalance, investmentsBalance, netWorth } = computeBalances(
    data.accounts,
    data.investments
  );

  const cashflow = buildCashflowEntries(data.accounts, data.bills, data.transactions);
  const monthEntries = cashflow.filter((e) => e.month === selectedMonth && !e.isInternal);

  const monthIncome = monthEntries
    .filter((e) => e.amount > 0)
    .reduce((s, e) => s + e.amount, 0);
  const monthExpense = monthEntries
    .filter((e) => e.amount < 0)
    .reduce((s, e) => s + Math.abs(e.amount), 0);
  const monthFree = monthIncome - monthExpense;
  const savingsRate = monthIncome > 0 ? Math.round((monthFree / monthIncome) * 100) : 0;

  const openBillsTotal = data.bills
    .filter((b) => b.status === 'OPEN')
    .reduce((s, b) => s + b.totalAmount, 0);

  const { summary: proj } = computeProjection({
    accounts: data.accounts,
    bills: data.bills,
    transactions: data.transactions,
    recurring: data.recurring,
    referenceMonth: selectedMonth,
    requestedMonths: 3,
  });

  // Historical 3 months + 3 projected months
  const histMonths = [
    addMonthsToYearMonth(selectedMonth, -2),
    addMonthsToYearMonth(selectedMonth, -1),
    selectedMonth,
  ];
  const chartData = [
    ...histMonths.map((ym) => {
      const mEntries = cashflow.filter((e) => e.month === ym && !e.isInternal);
      return {
        label: formatYearMonthLabel(ym),
        income: mEntries.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0),
        expense: mEntries.filter((e) => e.amount < 0).reduce((s, e) => s + Math.abs(e.amount), 0),
        projected: false,
      };
    }),
    ...proj.series.map((p) => ({
      label: p.label,
      income: p.income,
      expense: p.totalExpense,
      projected: true,
    })),
  ];

  // Top 5 categories (due-date regime)
  const catSpending = computeCategorySpendingByMonth(
    selectedMonth,
    data.accounts,
    data.bills,
    data.transactions
  );
  const catMap = new Map(data.categories.map((c) => [c.id, c]));
  const topCategories = Object.entries(catSpending)
    .map(([id, amount]) => ({
      id,
      name: catMap.get(id)?.name || 'Outros',
      color: catMap.get(id)?.color || '#52525B',
      amount,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const moneyClass = `tabular ${privacy ? 'privacy-blur' : ''}`;
  const nextMonthProj = proj.series[0];

  return (
    <div className="view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Expressive Hero Card */}
      <section className="m3-hero">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 20,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              className="m3-badge"
              style={{
                backgroundColor: 'var(--fz-hero-pill)',
                color: 'var(--fz-hero-fg)',
                alignSelf: 'flex-start',
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '9999px',
                  backgroundColor: data.connections.length > 0 ? '#22D38A' : '#FF784E',
                }}
              />
              <span>
                Patrimônio Consolidado • {data.connections.length}/{data.maxFreeConnections} conexões Open Finance
              </span>
            </div>

            <div className={`display-amount ${moneyClass}`}>{formatBRL(netWorth)}</div>

            <div
              className="hero-muted"
              style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 13 }}
            >
              <span>
                Saldo livre em contas:{' '}
                <strong style={{ color: '#FFFFFF' }} className={moneyClass}>
                  {formatBRL(checkingBalance)}
                </strong>
              </span>
              <span>•</span>
              <span>
                Investimentos:{' '}
                <strong style={{ color: '#FFFFFF' }} className={moneyClass}>
                  {formatBRL(investmentsBalance)}
                </strong>
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              onClick={() => onNavigate('projections')}
              className="m3-btn m3-btn-primary"
            >
              <span>Ver projeção de gastos</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('connections')}
              className="m3-btn m3-btn-hero-ghost"
            >
              <Link2 size={15} />
              <span>Gerenciar bancos</span>
            </button>
          </div>
        </div>
      </section>

      {/* Empty state onboarding when no bank is connected yet */}
      {data.connections.length === 0 ? (
        <section className="m3-card" style={{ textAlign: 'center', padding: '36px 24px' }}>
          <div
            className="m3-badge"
            style={{
              backgroundColor: 'var(--fz-primary-container)',
              color: 'var(--fz-on-primary-container)',
              marginBottom: 12,
            }}
          >
            <Sparkles size={14} />
            <span>100% Espelho do Open Finance</span>
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 800 }}>
            Conecte suas contas do Pluggy Passport
          </h2>
          <p className="muted" style={{ maxWidth: 520, margin: '0 auto 20px', fontSize: 14, lineHeight: 1.5 }}>
            Adicione até {data.maxFreeConnections} conexões bancárias do seu CPF (qualquer instituição
            suportada pelo Open Finance Brasil). O Finiza descobre automaticamente contas, cartões,
            faturas, parcelamentos, investimentos e assinaturas.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('connections')}
            className="m3-btn m3-btn-primary"
          >
            <Link2 size={16} />
            <span>Adicionar primeira conexão Open Finance</span>
          </button>
        </section>
      ) : (
        /* Dynamic Cards for EVERY connected institution (up to 5+) */
        <section className="grid-auto-3">
          {data.connections.map((conn) => {
            const connChecking = data.accounts
              .filter((a) => a.connectionId === conn.id && a.type === 'BANK')
              .reduce((s, a) => s + a.balance, 0);
            const connOpenBill = data.bills
              .filter((b) => b.connectionId === conn.id && b.status === 'OPEN')
              .reduce((s, b) => s + b.totalAmount, 0);

            return (
              <button
                key={conn.id}
                type="button"
                onClick={() => onSelectBank(conn.id)}
                className="m3-card m3-card-clickable"
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 16,
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <BankBadge connection={conn} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 800,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {conn.institutionName}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {formatSyncTime(conn.lastSyncedAt)}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={16} className="muted" />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                    <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
                      Saldo em conta
                    </span>
                    <span className={moneyClass} style={{ fontSize: 17, fontWeight: 800 }}>
                      {formatBRL(connChecking)}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      paddingTop: 10,
                      borderTop: '1px solid var(--fz-outline-subtle)',
                      fontSize: 12,
                    }}
                  >
                    <span className="muted">Fatura aberta</span>
                    <span
                      className={moneyClass}
                      style={{
                        fontWeight: 700,
                        color: connOpenBill > 0 ? 'var(--fz-error)' : 'var(--fz-on-surface-variant)',
                      }}
                    >
                      {formatBRL(connOpenBill)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* 4 Monthly KPIs (Due-Date Credit Card Bill Regime) */}
      <section className="grid-kpi-4">
        <div className="m3-card">
          <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            Entradas no mês
          </div>
          <div className={moneyClass} style={{ fontSize: 22, fontWeight: 800, color: 'var(--fz-secondary)' }}>
            {formatBRL(monthIncome)}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            Créditos em conta (sem transf.)
          </div>
        </div>

        <div className="m3-card">
          <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            Saídas + Faturas no venc.
          </div>
          <div className={moneyClass} style={{ fontSize: 22, fontWeight: 800, color: 'var(--fz-error)' }}>
            {formatBRL(monthExpense)}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            Regime de vencimento da fatura
          </div>
        </div>

        <div className="m3-card">
          <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            Balanço livre
          </div>
          <div className={moneyClass} style={{ fontSize: 22, fontWeight: 800, color: 'var(--fz-primary)' }}>
            {formatBRL(monthFree, true)}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            Taxa de poupança: {savingsRate}%
          </div>
        </div>

        <div className="m3-card">
          <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            Faturas em aberto
          </div>
          <div className={moneyClass} style={{ fontSize: 22, fontWeight: 800, color: 'var(--fz-tertiary)' }}>
            {formatBRL(openBillsTotal)}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            {data.accounts.filter((a) => a.type === 'CREDIT').length} cartões ativos
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid-12">
        <div className="m3-card col-7" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <h2 className="section-title">Fluxo de Caixa: Real vs Projetado</h2>
              <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
                Faturas contabilizadas pelo mês de vencimento + projeção automática Open Finance
              </p>
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 12, fontWeight: 600 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--fz-secondary)' }} />
                Entradas
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--fz-primary)' }} />
                Saídas
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--fz-tertiary)' }} />
                Projetado
              </span>
            </div>
          </div>
          <CashflowChart data={chartData} />
        </div>

        <div
          className="m3-card col-5"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}
        >
          <div>
            <h2 className="section-title">Gastos por Categoria ({formatYearMonthLabel(selectedMonth)})</h2>
            <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
              Débitos em conta + compras das faturas que vencem neste mês
            </p>
          </div>

          <CategoryDonut items={topCategories} privacy={privacy} />

          {nextMonthProj && (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 18,
                backgroundColor: 'var(--fz-tertiary-container)',
                color: 'var(--fz-on-tertiary-container)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                fontSize: 12,
              }}
            >
              <div style={{ lineHeight: 1.45 }}>
                <strong>Próximo mês ({nextMonthProj.label}):</strong> gastos estimados de{' '}
                <strong className={moneyClass}>{formatBRL(nextMonthProj.totalExpense)}</strong>{' '}
                (parcelas: <strong className={moneyClass}>{formatBRL(nextMonthProj.installments)}</strong>).
              </div>
              <button
                type="button"
                onClick={() => onNavigate('projections')}
                style={{
                  border: 0,
                  background: 'transparent',
                  color: 'inherit',
                  fontWeight: 800,
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                Abrir
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
