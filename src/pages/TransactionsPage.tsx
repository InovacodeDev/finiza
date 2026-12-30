import { useMemo, useState } from 'react';
import { CreditCard, Search } from 'lucide-react';
import { buildCashflowEntries } from '../../shared/projection-engine.js';
import type { AppBootstrapPayload, CashflowEntry } from '../../shared/types.js';
import { BottomSheet } from '../components/BottomSheet.js';
import { BankBadge } from '../components/BrandMark.js';
import { formatBRL, formatDayHeader } from '../lib/format.js';

interface TransactionsPageProps {
  data: AppBootstrapPayload;
  selectedMonth: string;
  initialBankFilter: string;
  privacy: boolean;
  onUpdateTransaction: (
    id: string,
    payload: { categoryId?: string; isInternal?: boolean; createRulePattern?: string }
  ) => Promise<void>;
  onOpenCardBill: (accountId: string) => void;
}

/**
 * Unified Account Statement (100% Open Finance Mirror):
 * - Shows checking/savings account movements directly.
 * - Individual credit card purchases stay ONLY on the Cartões screen.
 * - In the bill's due-date month, ONLY the consolidated Credit Card Bill total appears here!
 */
export function TransactionsPage({
  data,
  selectedMonth,
  initialBankFilter,
  privacy,
  onUpdateTransaction,
  onOpenCardBill,
}: TransactionsPageProps) {
  const [search, setSearch] = useState('');
  const [bankFilter, setBankFilter] = useState<string>(initialBankFilter || 'all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'DEBIT' | 'CREDIT'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [hideInternal, setHideInternal] = useState(true);
  const [allMonths, setAllMonths] = useState(false);

  // Bottom sheet state for editing a checking transaction
  const [editingEntry, setEditingEntry] = useState<CashflowEntry | null>(null);
  const [editCat, setEditCat] = useState('outros');
  const [editInternal, setEditInternal] = useState(false);
  const [createRule, setCreateRule] = useState(false);
  const [saving, setSaving] = useState(false);

  const connMap = useMemo(() => new Map(data.connections.map((c) => [c.id, c])), [data.connections]);
  const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const txMap = useMemo(() => new Map(data.transactions.map((t) => [t.id, t])), [data.transactions]);

  const allEntries = useMemo(
    () => buildCashflowEntries(data.accounts, data.bills, data.transactions),
    [data.accounts, data.bills, data.transactions]
  );

  const internalCount = useMemo(
    () =>
      allEntries.filter(
        (e) => e.isInternal && (allMonths || e.month === selectedMonth)
      ).length,
    [allEntries, allMonths, selectedMonth]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter((e) => {
      if (!allMonths && e.month !== selectedMonth) return false;
      if (hideInternal && e.isInternal) return false;
      if (bankFilter !== 'all' && e.connectionId !== bankFilter) return false;
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && e.categoryId !== categoryFilter) return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.subtitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allEntries, allMonths, selectedMonth, hideInternal, bankFilter, typeFilter, categoryFilter, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, CashflowEntry[]>();
    for (const item of filtered) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const sumIn = filtered.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0);
  const sumOut = filtered.filter((e) => e.amount < 0).reduce((s, e) => s + Math.abs(e.amount), 0);
  const moneyClass = `tabular ${privacy ? 'privacy-blur' : ''}`;

  const openEditSheet = (entry: CashflowEntry) => {
    if (entry.kind === 'CARD_BILL') {
      onOpenCardBill(entry.accountId);
      return;
    }
    setEditingEntry(entry);
    setEditCat(entry.categoryId);
    setEditInternal(entry.isInternal);
    setCreateRule(false);
  };

  const handleSave = async () => {
    if (!editingEntry?.transactionId) return;
    setSaving(true);
    try {
      const keyword = editingEntry.title.split(/\s+/)[0]?.toUpperCase();
      await onUpdateTransaction(editingEntry.transactionId, {
        categoryId: editCat,
        isInternal: editInternal,
        createRulePattern: createRule && keyword ? keyword : undefined,
      });
      setEditingEntry(null);
    } finally {
      setSaving(false);
    }
  };

  const editingTx = editingEntry?.transactionId ? txMap.get(editingEntry.transactionId) : null;

  return (
    <div className="view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Filters Card */}
      <section className="m3-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 16,
            backgroundColor: 'var(--fz-surface-low)',
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
          className="muted"
        >
          <CreditCard size={15} />
          <span>
            <strong>Regime de vencimento:</strong> compras individuais no crédito ficam na aba{' '}
            <strong>Cartões e Faturas</strong>; aqui aparece apenas o valor consolidado da fatura no mês de vencimento.
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: 14,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--fz-on-surface-variant)',
              }}
            />
            <input
              id="tx-search"
              type="text"
              className="m3-input"
              style={{ paddingLeft: 40 }}
              placeholder="Buscar no extrato (Pix, boleto, fatura, salário...)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="m3-chip"
            data-selected={hideInternal}
            onClick={() => setHideInternal((v) => !v)}
          >
            Ocultar transf. internas ({internalCount})
          </button>

          <button
            type="button"
            className="m3-chip"
            data-selected={allMonths}
            onClick={() => setAllMonths((v) => !v)}
          >
            {allMonths ? 'Todos os meses' : 'Somente mês selecionado'}
          </button>
        </div>

        <div className="h-scroll">
          <button
            type="button"
            className="m3-chip"
            data-selected={bankFilter === 'all'}
            onClick={() => setBankFilter('all')}
          >
            Todas as contas ({data.connections.length})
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

          <span style={{ width: 1, backgroundColor: 'var(--fz-outline-subtle)', margin: '0 4px' }} />

          {(
            [
              { id: 'all', label: 'Tudo' },
              { id: 'DEBIT', label: 'Saídas' },
              { id: 'CREDIT', label: 'Entradas' },
            ] as const
          ).map((tp) => (
            <button
              key={tp.id}
              type="button"
              className="m3-chip"
              data-selected={typeFilter === tp.id}
              onClick={() => setTypeFilter(tp.id)}
            >
              {tp.label}
            </button>
          ))}

          <select
            aria-label="Filtrar por categoria"
            className="m3-select"
            style={{ width: 'auto', minWidth: 160, padding: '7px 14px', borderRadius: 9999, fontSize: 13 }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">Todas categorias</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Filtered Totals */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--fz-outline-subtle)',
            fontSize: 12,
          }}
        >
          <div>
            <div className="muted">Entradas</div>
            <div className={moneyClass} style={{ fontSize: 15, fontWeight: 800, color: 'var(--fz-secondary)', marginTop: 2 }}>
              {formatBRL(sumIn, true)}
            </div>
          </div>
          <div>
            <div className="muted">Saídas + Faturas</div>
            <div className={moneyClass} style={{ fontSize: 15, fontWeight: 800, color: 'var(--fz-error)', marginTop: 2 }}>
              {formatBRL(-sumOut)}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="muted">Saldo do recorte</div>
            <div className={moneyClass} style={{ fontSize: 15, fontWeight: 800, color: 'var(--fz-primary)', marginTop: 2 }}>
              {formatBRL(sumIn - sumOut, true)}
            </div>
          </div>
        </div>
      </section>

      {/* Grouped Feed */}
      {grouped.length === 0 ? (
        <section className="m3-card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            Nenhuma movimentação encontrada para os filtros selecionados.
          </p>
        </section>
      ) : (
        grouped.map(([date, list]) => (
          <section key={date} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              className="muted"
              style={{
                fontSize: 12,
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                paddingLeft: 8,
              }}
            >
              {formatDayHeader(date)}
            </div>
            <div className="m3-card list-divide" style={{ padding: 0, overflow: 'hidden' }}>
              {list.map((entry) => {
                const conn = connMap.get(entry.connectionId);
                const cat = catMap.get(entry.categoryId);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="row-btn"
                    onClick={() => openEditSheet(entry)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                      <BankBadge connection={conn} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              fontSize: 14,
                              fontWeight: 700,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {entry.title}
                          </span>
                          {entry.kind === 'CARD_BILL' && (
                            <span
                              className="m3-badge"
                              style={{
                                backgroundColor: 'var(--fz-tertiary-container)',
                                color: 'var(--fz-on-tertiary-container)',
                                fontSize: 11,
                              }}
                            >
                              Fatura
                            </span>
                          )}
                          {entry.isInternal && (
                            <span
                              className="m3-badge"
                              style={{
                                backgroundColor: 'var(--fz-surface-container)',
                                color: 'var(--fz-on-surface-variant)',
                                fontSize: 11,
                              }}
                            >
                              Interna
                            </span>
                          )}
                        </div>
                        <div
                          className="muted"
                          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4, fontSize: 12 }}
                        >
                          <span
                            className="m3-badge"
                            style={{
                              backgroundColor: 'var(--fz-surface-low)',
                              color: 'var(--fz-on-surface)',
                              fontSize: 11,
                              fontWeight: 600,
                            }}
                          >
                            <span
                              style={{
                                width: 7,
                                height: 7,
                                borderRadius: 99,
                                backgroundColor: cat?.color || '#52525B',
                              }}
                            />
                            {cat?.name || 'Outros'}
                          </span>
                          <span>{entry.subtitle}</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div
                        className={moneyClass}
                        style={{
                          fontSize: 15,
                          fontWeight: 800,
                          color: entry.amount >= 0 ? 'var(--fz-secondary)' : 'var(--fz-on-surface)',
                        }}
                      >
                        {formatBRL(entry.amount, true)}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--fz-primary)', marginTop: 2 }}>
                        {entry.kind === 'CARD_BILL' ? 'Ver cartão →' : 'Editar'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}

      {/* M3 Expressive Bottom Sheet: Edit Transaction Category / Internal Transfer / Auto-Rule */}
      <BottomSheet
        open={Boolean(editingEntry)}
        title="Editar Transação"
        onClose={() => setEditingEntry(null)}
      >
        {editingEntry && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                padding: 14,
                borderRadius: 18,
                backgroundColor: 'var(--fz-surface-low)',
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div className="muted" style={{ fontSize: 12, fontWeight: 700 }}>
                  {connMap.get(editingEntry.connectionId)?.institutionName} • {editingEntry.subtitle}
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>{editingEntry.title}</div>
                {editingTx?.descriptionRaw && (
                  <div className="muted mono" style={{ fontSize: 11, marginTop: 4 }}>
                    {editingTx.descriptionRaw}
                  </div>
                )}
              </div>
              <div className="tabular" style={{ fontSize: 16, fontWeight: 800, flexShrink: 0 }}>
                {formatBRL(editingEntry.amount, true)}
              </div>
            </div>

            <label className="field-label">
              Categoria
              <select
                className="m3-select"
                value={editCat}
                onChange={(e) => setEditCat(e.target.value)}
              >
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
                checked={editInternal}
                onChange={(e) => setEditInternal(e.target.checked)}
              />
              <span>
                Marcar como <strong>Transferência Interna / Pagamento de Fatura</strong> (ignorar nos totais)
              </span>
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
                Criar regra automática para sempre categorizar{' '}
                <strong>"{editingEntry.title.split(/\s+/)[0]?.toUpperCase()}"</strong> assim
              </span>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button type="button" className="m3-btn m3-btn-outline" onClick={() => setEditingEntry(null)}>
                Cancelar
              </button>
              <button type="button" className="m3-btn m3-btn-primary" disabled={saving} onClick={handleSave}>
                {saving ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
