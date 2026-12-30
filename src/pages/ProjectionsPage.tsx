import { useMemo, useState } from 'react';
import { computeProjection } from '../../shared/projection-engine.js';
import { recurringMonthlyCost } from '../../shared/recurring-detector.js';
import type { AppBootstrapPayload, RecurringItem } from '../../shared/types.js';
import { BankBadge } from '../components/BrandMark.js';
import { BalanceCurveChart } from '../components/Charts.js';
import { formatBRL } from '../lib/format.js';

interface ProjectionsPageProps {
  data: AppBootstrapPayload;
  selectedMonth: string;
  privacy: boolean;
  onNavigate: (screen: string) => void;
  onToggleRecurring: (id: string, active: boolean) => Promise<void>;
}

/**
 * Pure Open Finance Cash-Flow Projection Screen:
 * - Starts strictly from liquid CHECKING balances (investments excluded per spec).
 * - Projects ALL future credit card installments with NO 6-month limit!
 * - Zero manual planned entries — 100% driven by synced Open Finance history, bills, installments & recurring items.
 */
export function ProjectionsPage({
  data,
  selectedMonth,
  privacy,
  onNavigate,
  onToggleRecurring,
}: ProjectionsPageProps) {
  const [horizon, setHorizon] = useState<number | 'all'>('all');

  const { summary, installments } = useMemo(
    () =>
      computeProjection({
        accounts: data.accounts,
        bills: data.bills,
        transactions: data.transactions,
        recurring: data.recurring,
        referenceMonth: selectedMonth,
        requestedMonths: horizon,
      }),
    [data.accounts, data.bills, data.transactions, data.recurring, selectedMonth, horizon]
  );

  const connMap = useMemo(() => new Map(data.connections.map((c) => [c.id, c])), [data.connections]);
  const lastPoint = summary.series[summary.series.length - 1];
  const avgMonthlyExpense =
    summary.series.length > 0
      ? summary.series.reduce((s, p) => s + p.totalExpense, 0) / summary.series.length
      : 0;
  const maxBar = Math.max(...summary.series.map((p) => Math.max(p.income, p.totalExpense)), 100) * 1.1;
  const moneyClass = `tabular ${privacy ? 'privacy-blur' : ''}`;

  const handleToggle = async (item: RecurringItem) => {
    await onToggleRecurring(item.id, !item.active);
  };

  return (
    <div className="view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Hero */}
      <section className="m3-hero">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 18,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <span
                className="m3-badge"
                style={{ backgroundColor: 'rgba(240, 78, 31, 0.24)', color: '#FFB49E' }}
              >
                Projeção 100% Open Finance • Somente Saldo em Conta
              </span>

              <div
                style={{
                  display: 'inline-flex',
                  padding: 4,
                  borderRadius: 9999,
                  backgroundColor: 'var(--fz-hero-pill)',
                }}
              >
                {(
                  [
                    { v: 1, l: '30d' },
                    { v: 3, l: '90d' },
                    { v: 6, l: '6m' },
                    { v: 12, l: '12m' },
                    { v: 'all', l: `Todas parcelas (${Math.max(6, summary.maxInstallmentMonths)}m)` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={String(opt.v)}
                    type="button"
                    onClick={() => setHorizon(opt.v)}
                    style={{
                      border: 0,
                      borderRadius: 9999,
                      padding: '5px 11px',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      backgroundColor: horizon === opt.v ? '#FFFFFF' : 'transparent',
                      color: horizon === opt.v ? '#0D1321' : 'var(--fz-hero-muted)',
                    }}
                  >
                    {opt.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="hero-muted" style={{ fontSize: 13 }}>
              Saldo livre projetado em contas ao fim de{' '}
              <strong style={{ color: '#FFFFFF' }}>{lastPoint?.label || '—'}</strong> (partindo de{' '}
              <span className={moneyClass}>{formatBRL(summary.currentCheckingBalance)}</span>)
            </div>

            <div className={`display-amount ${moneyClass}`}>
              {formatBRL(lastPoint?.projectedBalance ?? summary.currentCheckingBalance)}
            </div>

            <div className="hero-muted" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 13 }}>
              <span>
                Receita base estimada:{' '}
                <strong style={{ color: '#FFFFFF' }} className={moneyClass}>
                  {formatBRL(summary.baseMonthlyIncome)}/mês
                </strong>
              </span>
              <span>•</span>
              <span>
                Gasto médio projetado:{' '}
                <strong style={{ color: '#FFFFFF' }} className={moneyClass}>
                  {formatBRL(avgMonthlyExpense)}/mês
                </strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Stacked Expense Breakdown + Balance Curve */}
      <section className="grid-12">
        <div className="m3-card col-7" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <h2 className="section-title">Composição Mensal dos Gastos Projetados</h2>
              <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
                Recorrentes + todas as parcelas futuras de cartão + média de variáveis (3 meses)
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12, fontWeight: 600 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--fz-primary)' }} />
                Recorrentes
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--fz-tertiary)' }} />
                Parcelas
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--fz-on-surface-variant)' }} />
                Variáveis
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {summary.series.map((p) => {
              const recW = (p.recurring / maxBar) * 100;
              const instW = (p.installments / maxBar) * 100;
              const varW = (p.variable / maxBar) * 100;
              return (
                <div key={p.month} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, gap: 8 }}>
                    <span style={{ fontWeight: 800 }}>{p.label}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="muted">
                        Gastos:{' '}
                        <strong style={{ color: 'var(--fz-on-surface)' }} className={moneyClass}>
                          {formatBRL(p.totalExpense)}
                        </strong>
                      </span>
                      <span
                        className={`m3-badge ${moneyClass}`}
                        style={{
                          fontSize: 11,
                          backgroundColor:
                            p.net >= 0 ? 'var(--fz-secondary-container)' : 'var(--fz-error-container)',
                          color:
                            p.net >= 0 ? 'var(--fz-on-secondary-container)' : 'var(--fz-on-error-container)',
                        }}
                      >
                        {formatBRL(p.net, true)}
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      height: 14,
                      width: '100%',
                      borderRadius: 9999,
                      backgroundColor: 'var(--fz-surface-container)',
                      overflow: 'hidden',
                      display: 'flex',
                      gap: 2,
                    }}
                  >
                    {recW > 0 && (
                      <div
                        style={{ width: `${recW}%`, backgroundColor: 'var(--fz-primary)' }}
                        title={`Recorrentes: ${formatBRL(p.recurring)}`}
                      />
                    )}
                    {instW > 0 && (
                      <div
                        style={{ width: `${instW}%`, backgroundColor: 'var(--fz-tertiary)' }}
                        title={`Parcelas de cartão: ${formatBRL(p.installments)}`}
                      />
                    )}
                    {varW > 0 && (
                      <div
                        style={{ width: `${varW}%`, backgroundColor: 'var(--fz-on-surface-variant)', opacity: 0.65 }}
                        title={`Média de variáveis: ${formatBRL(p.variable)}`}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="m3-card col-5" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 className="section-title">Curva de Saldo Livre Acumulado</h2>
            <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
              Investimentos permanecem protegidos fora desta curva
            </p>
          </div>
          <BalanceCurveChart
            series={summary.series}
            startingBalance={summary.currentCheckingBalance}
          />
        </div>
      </section>

      {/* Simulation Controls: Recurring + Active Installments */}
      <section className="grid-auto-2">
        <div className="m3-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <h2 className="section-title">Simular Pausa em Recorrentes</h2>
              <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
                Desmarque uma assinatura para simular o impacto no caixa futuro
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('recurring')}
              style={{ border: 0, background: 'transparent', color: 'var(--fz-primary)', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}
            >
              Ver todas →
            </button>
          </div>

          <div className="list-divide">
            {data.recurring.length === 0 ? (
              <div className="muted" style={{ padding: '20px 0', fontSize: 13 }}>
                Nenhuma despesa recorrente detectada ainda.
              </div>
            ) : (
              data.recurring.slice(0, 8).map((r) => (
                <div key={r.id} className="row-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <input
                      type="checkbox"
                      checked={r.active}
                      onChange={() => handleToggle(r)}
                      aria-label={`Incluir ${r.title} na projeção`}
                    />
                    <BankBadge connection={connMap.get(r.connectionId)} size="sm" />
                    <div style={{ minWidth: 0, opacity: r.active ? 1 : 0.45, textDecoration: r.active ? 'none' : 'line-through' }}>
                      <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.title}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {r.cycle === 'annual' ? 'Anual (equiv./mês)' : `Dia ${String(r.day).padStart(2, '0')}`}
                      </div>
                    </div>
                  </div>
                  <span className={moneyClass} style={{ fontSize: 13, fontWeight: 800, flexShrink: 0 }}>
                    {formatBRL(recurringMonthlyCost(r))}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="m3-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <h2 className="section-title">Parcelamentos Ativos na Projeção</h2>
              <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
                Todas as parcelas futuras incluídas até a última prestação
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cards')}
              style={{ border: 0, background: 'transparent', color: 'var(--fz-primary)', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}
            >
              Ver cartões →
            </button>
          </div>

          <div className="list-divide">
            {installments.length === 0 ? (
              <div className="muted" style={{ padding: '20px 0', fontSize: 13 }}>
                Nenhuma parcela futura ativa detectada nos cartões.
              </div>
            ) : (
              installments.map((inst) => (
                <div key={inst.id} className="row-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <BankBadge connection={connMap.get(inst.connectionId)} size="sm" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {inst.title}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {inst.cardName} • Restam {inst.remainingInstallments} de {inst.totalInstallments} parcelas
                      </div>
                    </div>
                  </div>
                  <span className={moneyClass} style={{ fontSize: 13, fontWeight: 800, flexShrink: 0, color: 'var(--fz-tertiary)' }}>
                    {formatBRL(inst.monthlyAmount)}/mês
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
