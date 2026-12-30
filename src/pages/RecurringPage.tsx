import { useMemo, useState } from 'react';
import { recurringMonthlyCost } from '../../shared/recurring-detector.js';
import type { AppBootstrapPayload, RecurringItem } from '../../shared/types.js';
import { BottomSheet } from '../components/BottomSheet.js';
import { BankBadge } from '../components/BrandMark.js';
import { formatBRL } from '../lib/format.js';

interface RecurringPageProps {
  data: AppBootstrapPayload;
  privacy: boolean;
  onNavigate: (screen: string) => void;
  onUpdateRecurring: (
    id: string,
    patch: Partial<Pick<RecurringItem, 'active' | 'kind' | 'cycle' | 'categoryId' | 'title' | 'renewalMonth'>>
  ) => Promise<void>;
}

/**
 * Subscriptions & Fixed Bills Screen (100% automatically detected from Open Finance history).
 */
export function RecurringPage({
  data,
  privacy,
  onNavigate,
  onUpdateRecurring,
}: RecurringPageProps) {
  const [kindFilter, setKindFilter] = useState<'all' | 'subscription' | 'fixed' | 'annual' | 'paused'>('all');
  const [bankFilter, setBankFilter] = useState<string>('all');
  const [editing, setEditing] = useState<RecurringItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editKind, setEditKind] = useState<'subscription' | 'fixed'>('subscription');
  const [editCycle, setEditCycle] = useState<'monthly' | 'annual'>('monthly');
  const [editCat, setEditCat] = useState('assinaturas');
  const [editActive, setEditActive] = useState(true);

  const connMap = useMemo(() => new Map(data.connections.map((c) => [c.id, c])), [data.connections]);
  const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const activeItems = data.recurring.filter((r) => r.active);
  const pausedItems = data.recurring.filter((r) => !r.active);
  const totalMonthly = activeItems.reduce((s, r) => s + recurringMonthlyCost(r), 0);
  const totalAnnual = totalMonthly * 12;
  const subsMonthly = activeItems
    .filter((r) => r.kind === 'subscription')
    .reduce((s, r) => s + recurringMonthlyCost(r), 0);
  const fixedMonthly = activeItems
    .filter((r) => r.kind === 'fixed')
    .reduce((s, r) => s + recurringMonthlyCost(r), 0);
  const priceHikes = activeItems.filter((r) => r.priceChange > 0);
  const pausedAnnualSavings = pausedItems.reduce((s, r) => s + recurringMonthlyCost(r) * 12, 0);

  const todayDay = new Date().getDate();
  const upcoming = useMemo(() => {
    return activeItems
      .filter((r) => r.cycle === 'monthly')
      .map((r) => ({
        ...r,
        daysAway: r.day >= todayDay ? r.day - todayDay : 31 - todayDay + r.day,
      }))
      .filter((r) => r.daysAway <= 15)
      .sort((a, b) => a.daysAway - b.daysAway);
  }, [activeItems, todayDay]);

  const filtered = useMemo(() => {
    return data.recurring.filter((r) => {
      if (bankFilter !== 'all' && r.connectionId !== bankFilter) return false;
      if (kindFilter === 'subscription' && (r.kind !== 'subscription' || !r.active)) return false;
      if (kindFilter === 'fixed' && (r.kind !== 'fixed' || !r.active)) return false;
      if (kindFilter === 'annual' && r.cycle !== 'annual') return false;
      if (kindFilter === 'paused' && r.active) return false;
      return true;
    });
  }, [data.recurring, bankFilter, kindFilter]);

  const openEditor = (item: RecurringItem) => {
    setEditing(item);
    setEditTitle(item.title);
    setEditKind(item.kind);
    setEditCycle(item.cycle);
    setEditCat(item.categoryId);
    setEditActive(item.active);
  };

  const handleSave = async () => {
    if (!editing) return;
    await onUpdateRecurring(editing.id, {
      title: editTitle.trim() || editing.title,
      kind: editKind,
      cycle: editCycle,
      categoryId: editCat,
      active: editActive,
    });
    setEditing(null);
  };

  const moneyClass = `tabular ${privacy ? 'privacy-blur' : ''}`;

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
            <div className="m3-badge" style={{ backgroundColor: 'var(--fz-hero-pill)', color: '#FFFFFF', alignSelf: 'flex-start' }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, backgroundColor: '#528BFF' }} />
              <span>{activeItems.length} recorrentes detectadas automaticamente via Open Finance</span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 }}>
              <span className={`display-amount ${moneyClass}`}>{formatBRL(totalMonthly)}</span>
              <span className="hero-muted" style={{ fontSize: 15, fontWeight: 700 }}>/ mês</span>
            </div>

            <div className="hero-muted" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 13 }}>
              <span>
                Impacto anual: <strong style={{ color: '#FFFFFF' }} className={moneyClass}>{formatBRL(totalAnnual)}/ano</strong>
              </span>
              <span>•</span>
              <span>
                Contas fixas: <strong style={{ color: '#FFFFFF' }} className={moneyClass}>{formatBRL(fixedMonthly)}</strong>
              </span>
              <span>•</span>
              <span>
                Assinaturas: <strong style={{ color: '#FFFFFF' }} className={moneyClass}>{formatBRL(subsMonthly)}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            className="m3-btn m3-btn-primary"
            onClick={() => onNavigate('projections')}
          >
            Ver impacto na projeção
          </button>
        </div>
      </section>

      {/* Audit Strip */}
      <section className="grid-auto-3">
        <div className="m3-card">
          <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            Assinaturas digitais
          </div>
          <div className={moneyClass} style={{ fontSize: 22, fontWeight: 800, color: 'var(--fz-primary)' }}>
            {formatBRL(subsMonthly)}<span style={{ fontSize: 12, fontWeight: 600 }}>/mês</span>
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            {formatBRL(subsMonthly * 12)}/ano • {activeItems.filter((r) => r.kind === 'subscription').length} serviços
          </div>
        </div>

        <div className="m3-card">
          <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            Reajustes detectados
          </div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 800,
              color: priceHikes.length > 0 ? 'var(--fz-tertiary)' : 'var(--fz-secondary)',
            }}
          >
            {priceHikes.length} {priceHikes.length === 1 ? 'alerta' : 'alertas'}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            {priceHikes.length > 0
              ? priceHikes.map((p) => `${p.title} (+${formatBRL(p.priceChange)})`).join(', ')
              : 'Nenhum aumento recente'}
          </div>
        </div>

        <div className="m3-card">
          <div className="muted" style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            Economia com pausas (simulação)
          </div>
          <div className={moneyClass} style={{ fontSize: 22, fontWeight: 800, color: 'var(--fz-secondary)' }}>
            {formatBRL(pausedAnnualSavings)}<span style={{ fontSize: 12, fontWeight: 600 }}>/ano</span>
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            {pausedItems.length} {pausedItems.length === 1 ? 'item pausado na projeção' : 'itens pausados na projeção'}
          </div>
        </div>
      </section>

      {/* Upcoming 15 Days */}
      {upcoming.length > 0 && (
        <section className="m3-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <h2 className="section-title">Próximas Cobranças (Próx. 15 dias)</h2>
              <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
                Recorrentes previstas com base no histórico Open Finance
              </p>
            </div>
            <span
              className={`m3-badge ${moneyClass}`}
              style={{
                backgroundColor: 'var(--fz-tertiary-container)',
                color: 'var(--fz-on-tertiary-container)',
              }}
            >
              {formatBRL(upcoming.reduce((s, u) => s + u.amount, 0))}
            </span>
          </div>
          <div className="h-scroll">
            {upcoming.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => openEditor(u)}
                style={{
                  minWidth: 190,
                  padding: 14,
                  borderRadius: 18,
                  border: '1px solid var(--fz-outline-subtle)',
                  backgroundColor: 'var(--fz-surface-low)',
                  textAlign: 'left',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span
                    className="m3-badge"
                    style={{ backgroundColor: 'var(--fz-surface-lowest)', color: 'var(--fz-primary)', fontSize: 11 }}
                  >
                    Dia {String(u.day).padStart(2, '0')}
                  </span>
                  <BankBadge connection={connMap.get(u.connectionId)} size="sm" />
                </div>
                <div style={{ fontSize: 13, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {u.title}
                </div>
                <div className={moneyClass} style={{ fontSize: 15, fontWeight: 800, marginTop: 4 }}>
                  {formatBRL(u.amount)}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Full List */}
      <section className="m3-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="h-scroll">
          {(
            [
              { id: 'all', label: `Todas (${data.recurring.length})` },
              { id: 'subscription', label: 'Assinaturas digitais' },
              { id: 'fixed', label: 'Contas fixas' },
              { id: 'annual', label: 'Anuais' },
              { id: 'paused', label: `Pausadas (${pausedItems.length})` },
            ] as const
          ).map((k) => (
            <button
              key={k.id}
              type="button"
              className="m3-chip"
              data-selected={kindFilter === k.id}
              onClick={() => setKindFilter(k.id)}
            >
              {k.label}
            </button>
          ))}

          <span style={{ width: 1, backgroundColor: 'var(--fz-outline-subtle)', margin: '0 4px' }} />

          <button
            type="button"
            className="m3-chip"
            data-selected={bankFilter === 'all'}
            onClick={() => setBankFilter('all')}
          >
            Todos bancos
          </button>
          {data.connections.map((c) => (
            <button
              key={c.id}
              type="button"
              className="m3-chip"
              data-selected={bankFilter === c.id}
              onClick={() => setBankFilter(c.id)}
            >
              {c.institutionName}
            </button>
          ))}
        </div>

        <div className="list-divide">
          {filtered.length === 0 ? (
            <div className="muted" style={{ padding: '32px 0', textAlign: 'center', fontSize: 14 }}>
              {data.recurring.length === 0
                ? 'Sincronize suas contas Open Finance para o Finiza detectar automaticamente assinaturas e contas fixas.'
                : 'Nenhuma recorrência encontrada neste filtro.'}
            </div>
          ) : (
            filtered.map((item) => {
              const conn = connMap.get(item.connectionId);
              const cat = catMap.get(item.categoryId);
              const monthly = recurringMonthlyCost(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  className="row-btn"
                  style={{ opacity: item.active ? 1 : 0.6 }}
                  onClick={() => openEditor(item)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <BankBadge connection={conn} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 14,
                            fontWeight: 800,
                            textDecoration: item.active ? 'none' : 'line-through',
                          }}
                        >
                          {item.title}
                        </span>
                        {item.priceChange > 0 && (
                          <span
                            className="m3-badge"
                            style={{
                              backgroundColor: 'var(--fz-tertiary-container)',
                              color: 'var(--fz-on-tertiary-container)',
                              fontSize: 11,
                            }}
                          >
                            ▲ +{formatBRL(item.priceChange)}
                          </span>
                        )}
                        {!item.active && (
                          <span
                            className="m3-badge"
                            style={{
                              backgroundColor: 'var(--fz-surface-container)',
                              color: 'var(--fz-on-surface-variant)',
                              fontSize: 11,
                            }}
                          >
                            Pausada
                          </span>
                        )}
                      </div>
                      <div className="muted" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4, fontSize: 12 }}>
                        <span>{cat?.name || 'Outros'}</span>
                        <span>•</span>
                        <span>
                          {item.cycle === 'annual'
                            ? `Anual • Dia ${String(item.day).padStart(2, '0')}`
                            : `Mensal • Todo dia ${String(item.day).padStart(2, '0')}`}
                        </span>
                        <span>• {item.method}</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div className={moneyClass} style={{ fontSize: 15, fontWeight: 800 }}>
                      {formatBRL(item.cycle === 'annual' ? item.amount : monthly)}
                      <span className="muted" style={{ fontSize: 11, fontWeight: 600 }}>
                        {item.cycle === 'annual' ? '/ano' : '/mês'}
                      </span>
                    </div>
                    <div className={`muted ${moneyClass}`} style={{ fontSize: 12 }}>
                      {item.cycle === 'annual'
                        ? `${formatBRL(monthly)}/mês`
                        : `${formatBRL(monthly * 12)}/ano`}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      <BottomSheet
        open={Boolean(editing)}
        title="Gerenciar Assinatura / Recorrente"
        onClose={() => setEditing(null)}
      >
        {editing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 16,
                backgroundColor: 'var(--fz-tertiary-container)',
                color: 'var(--fz-on-tertiary-container)',
                fontSize: 13,
                lineHeight: 1.45,
              }}
            >
              {editActive
                ? `Pausar este serviço na simulação economiza ${formatBRL(recurringMonthlyCost(editing) * 12)}/ano na Projeção de Gastos.`
                : `Item pausado na projeção — economia simulada de ${formatBRL(recurringMonthlyCost(editing) * 12)}/ano.`}
            </div>

            <label className="field-label">
              Nome de exibição
              <input
                type="text"
                className="m3-input"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label className="field-label">
                Tipo
                <select
                  className="m3-select"
                  value={editKind}
                  onChange={(e) => setEditKind(e.target.value as 'subscription' | 'fixed')}
                >
                  <option value="subscription">Assinatura digital</option>
                  <option value="fixed">Conta fixa</option>
                </select>
              </label>

              <label className="field-label">
                Ciclo
                <select
                  className="m3-select"
                  value={editCycle}
                  onChange={(e) => setEditCycle(e.target.value as 'monthly' | 'annual')}
                >
                  <option value="monthly">Mensal</option>
                  <option value="annual">Anual</option>
                </select>
              </label>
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
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
              />
              <span>Incluir na Projeção de Gastos (ativa)</span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button type="button" className="m3-btn m3-btn-outline" onClick={() => setEditing(null)}>
                Cancelar
              </button>
              <button type="button" className="m3-btn m3-btn-primary" onClick={handleSave}>
                Salvar
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
