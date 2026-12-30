import { useState } from 'react';
import { AlertTriangle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { AppBootstrapPayload } from '../../shared/types.js';
import { BottomSheet } from '../components/BottomSheet.js';
import { BankBadge } from '../components/BrandMark.js';
import { daysUntil, formatShortDate, formatSyncTime } from '../lib/format.js';

interface ConnectionsPageProps {
  data: AppBootstrapPayload;
  syncing: boolean;
  onAddConnection: (itemId: string, label?: string) => Promise<void>;
  onDeleteConnection: (connectionId: string) => Promise<void>;
  onSync: (itemId?: string) => Promise<void>;
  onAddRule: (pattern: string, categoryId: string) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
}

/**
 * Dynamic Open Finance Connection Manager:
 * Supports up to 5 free personal Pluggy Passport connections for ANY institution
 * supported by Open Finance Brasil (not locked to any specific bank).
 */
export function ConnectionsPage({
  data,
  syncing,
  onAddConnection,
  onDeleteConnection,
  onSync,
  onAddRule,
  onDeleteRule,
}: ConnectionsPageProps) {
  const [connSheetOpen, setConnSheetOpen] = useState(false);
  const [itemId, setItemId] = useState('');
  const [label, setLabel] = useState('');
  const [submittingConn, setSubmittingConn] = useState(false);

  const [ruleSheetOpen, setRuleSheetOpen] = useState(false);
  const [rulePattern, setRulePattern] = useState('');
  const [ruleCat, setRuleCat] = useState('alimentacao');

  const catMap = new Map(data.categories.map((c) => [c.id, c]));
  const canAddMore = data.connections.length < data.maxFreeConnections;

  const handleAddConn = async () => {
    if (!itemId.trim()) return;
    setSubmittingConn(true);
    try {
      await onAddConnection(itemId.trim(), label.trim() || undefined);
      setItemId('');
      setLabel('');
      setConnSheetOpen(false);
    } finally {
      setSubmittingConn(false);
    }
  };

  const handleAddRule = async () => {
    if (!rulePattern.trim()) return;
    await onAddRule(rulePattern.trim(), ruleCat);
    setRulePattern('');
    setRuleSheetOpen(false);
  };

  return (
    <div className="view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Pluggy Passport Status Banner */}
      <section className="m3-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span
                className="m3-badge"
                style={{
                  backgroundColor: data.pluggyConfigured
                    ? 'var(--fz-secondary-container)'
                    : 'var(--fz-tertiary-container)',
                  color: data.pluggyConfigured
                    ? 'var(--fz-on-secondary-container)'
                    : 'var(--fz-on-tertiary-container)',
                }}
              >
                Pluggy Passport • {data.connections.length}/{data.maxFreeConnections} conexões gratuitas
              </span>
              {!data.pluggyConfigured && (
                <span
                  className="m3-badge"
                  style={{
                    backgroundColor: 'var(--fz-error-container)',
                    color: 'var(--fz-on-error-container)',
                  }}
                >
                  Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET
                </span>
              )}
            </div>
            <h2 className="section-title">Conexões Open Finance Brasil (Qualquer Instituição)</h2>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Conecte qualquer conta do seu CPF no Pluggy Passport (até 5 contas) e cole o{' '}
              <code className="mono">itemId</code> aqui. Nome, cores, contas, cartões, faturas e investimentos
              são descobertos automaticamente.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              className="m3-btn m3-btn-tonal"
              disabled={!canAddMore}
              onClick={() => setConnSheetOpen(true)}
            >
              <Plus size={15} />
              <span>Conectar conta ({data.connections.length}/{data.maxFreeConnections})</span>
            </button>
            <button
              type="button"
              className="m3-btn m3-btn-primary"
              disabled={syncing || data.connections.length === 0}
              onClick={() => onSync()}
            >
              <RefreshCw size={15} className={syncing ? 'spin' : undefined} />
              <span>{syncing ? 'Sincronizando...' : 'Sincronizar todas'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Connected Banks Grid */}
      {data.connections.length === 0 ? (
        <section className="m3-card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800 }}>
            Nenhuma conexão Open Finance cadastrada
          </h3>
          <p className="muted" style={{ maxWidth: 520, margin: '0 auto 18px', fontSize: 13, lineHeight: 1.5 }}>
            1. Acesse <strong>passport.pluggy.ai</strong> e conecte suas contas bancárias (até 5).
            <br />
            2. Em <strong>Acesso via API → Conexões na API</strong>, copie o <code className="mono">itemId</code> de cada conta e adicione abaixo.
          </p>
          <button type="button" className="m3-btn m3-btn-primary" onClick={() => setConnSheetOpen(true)}>
            <Plus size={15} />
            <span>Adicionar itemId do Pluggy Passport</span>
          </button>
        </section>
      ) : (
        <section className="grid-auto-3">
          {data.connections.map((conn) => {
            const connAccounts = data.accounts.filter((a) => a.connectionId === conn.id);
            const connInvestments = data.investments.filter((i) => i.connectionId === conn.id);
            const expDays = daysUntil(conn.consentExpiresAt);
            const consentWarn = expDays !== null && expDays <= 30;
            const statusError = conn.status === 'LOGIN_ERROR';

            return (
              <div key={conn.id} className="m3-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <BankBadge connection={conn} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {conn.institutionName}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: statusError
                            ? 'var(--fz-error)'
                            : conn.status === 'CONNECTED'
                              ? 'var(--fz-secondary)'
                              : 'var(--fz-tertiary)',
                        }}
                      >
                        ● {conn.status === 'CONNECTED' ? 'Conectado' : conn.status === 'LOGIN_ERROR' ? 'Renovar consentimento' : conn.status}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="m3-btn m3-btn-outline"
                      style={{ padding: '6px 12px', fontSize: 12 }}
                      disabled={syncing}
                      onClick={() => onSync(conn.itemId)}
                    >
                      Sync
                    </button>
                    <button
                      type="button"
                      className="m3-btn m3-btn-danger m3-icon-btn"
                      style={{ width: 32, height: 32 }}
                      aria-label={`Remover conexão ${conn.institutionName}`}
                      onClick={() => onDeleteConnection(conn.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {(consentWarn || statusError) && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 12,
                      backgroundColor: 'var(--fz-error-container)',
                      color: 'var(--fz-on-error-container)',
                      fontSize: 12,
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <AlertTriangle size={14} />
                    <span>
                      {statusError
                        ? 'Consentimento expirado — renove no Pluggy Passport.'
                        : `Consentimento vence em ${expDays} dias.`}
                    </span>
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    paddingTop: 10,
                    borderTop: '1px solid var(--fz-outline-subtle)',
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span className="muted">Item ID</span>
                    <code className="mono" style={{ fontWeight: 700, fontSize: 11 }}>
                      {conn.itemId.length > 18 ? `${conn.itemId.slice(0, 18)}…` : conn.itemId}
                    </code>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="muted">Consentimento</span>
                    <strong>{conn.consentExpiresAt ? formatShortDate(conn.consentExpiresAt) : '—'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="muted">Última leitura</span>
                    <span className="tabular">{formatSyncTime(conn.lastSyncedAt)}</span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    <span className="m3-badge" style={{ backgroundColor: 'var(--fz-surface-low)', fontSize: 11 }}>
                      {connAccounts.filter((a) => a.type === 'BANK').length} conta(s)
                    </span>
                    <span className="m3-badge" style={{ backgroundColor: 'var(--fz-surface-low)', fontSize: 11 }}>
                      {connAccounts.filter((a) => a.type === 'CREDIT').length} cartão(ões)
                    </span>
                    <span className="m3-badge" style={{ backgroundColor: 'var(--fz-surface-low)', fontSize: 11 }}>
                      {connInvestments.length} investimento(s)
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Rules + Sync History */}
      <section className="grid-12">
        <div className="m3-card col-7" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <h2 className="section-title">Regras de Categorização Automática</h2>
              <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
                Aplicadas automaticamente em toda sincronização
              </p>
            </div>
            <button type="button" className="m3-btn m3-btn-tonal" onClick={() => setRuleSheetOpen(true)}>
              <Plus size={14} />
              <span>Nova regra</span>
            </button>
          </div>

          <div className="list-divide">
            {data.rules.length === 0 ? (
              <div className="muted" style={{ padding: '20px 0', fontSize: 13 }}>
                Nenhuma regra personalizada criada ainda.
              </div>
            ) : (
              data.rules.map((r) => {
                const cat = catMap.get(r.categoryId);
                return (
                  <div key={r.id} className="row-item" style={{ fontSize: 13 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                      <code
                        className="mono"
                        style={{
                          padding: '4px 10px',
                          borderRadius: 10,
                          backgroundColor: 'var(--fz-surface-low)',
                          fontWeight: 700,
                          fontSize: 12,
                        }}
                      >
                        {r.pattern}
                      </code>
                      <span className="muted">→</span>
                      <span className="m3-badge" style={{ backgroundColor: 'var(--fz-surface-low)' }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 99,
                            backgroundColor: cat?.color || '#52525B',
                          }}
                        />
                        {cat?.name || r.categoryId}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span className="muted" style={{ fontSize: 12 }}>
                        {r.hits} itens
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteRule(r.id)}
                        style={{ border: 0, background: 'transparent', color: 'var(--fz-error)', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="m3-card col-5" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h2 className="section-title">Histórico de Sincronizações</h2>
            <p className="muted" style={{ margin: '3px 0 0', fontSize: 12 }}>
              Execuções manuais, webhooks e agendamentos diários
            </p>
          </div>
          <div className="list-divide">
            {data.syncLogs.length === 0 ? (
              <div className="muted" style={{ padding: '20px 0', fontSize: 13 }}>
                Nenhuma sincronização executada ainda.
              </div>
            ) : (
              data.syncLogs.slice(0, 12).map((l) => (
                <div key={l.id} className="row-item" style={{ fontSize: 12 }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 13 }}>{l.scope}</div>
                    <div className="muted" style={{ marginTop: 2 }}>
                      {formatSyncTime(l.timestamp)} • +{l.transactionsAdded} novas • {l.internalTransfersDetected} transf. internas
                    </div>
                    {l.status === 'ERROR' && l.message && (
                      <div style={{ color: 'var(--fz-error)', marginTop: 2, fontWeight: 600 }}>{l.message}</div>
                    )}
                  </div>
                  <span
                    className="m3-badge"
                    style={{
                      backgroundColor:
                        l.status === 'OK' ? 'var(--fz-secondary-container)' : 'var(--fz-error-container)',
                      color:
                        l.status === 'OK' ? 'var(--fz-on-secondary-container)' : 'var(--fz-on-error-container)',
                    }}
                  >
                    {l.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Add Connection Bottom Sheet */}
      <BottomSheet
        open={connSheetOpen}
        title="Conectar Conta via Pluggy Passport"
        onClose={() => setConnSheetOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
            No <strong>Pluggy Passport</strong> (<code className="mono">passport.pluggy.ai</code>), vá em{' '}
            <strong>Acesso via API → Conexões na API</strong> e copie o <code className="mono">itemId</code> da
            instituição conectada (qualquer banco suportado, até 5 conexões gratuitas).
          </p>

          <label className="field-label">
            Item ID do Pluggy Passport (obrigatório)
            <input
              type="text"
              className="m3-input mono"
              placeholder="ex.: a0922d6f-2007-4169-a181-b961500608db"
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
            />
          </label>

          <label className="field-label">
            Apelido provisório (opcional — atualizado automaticamente pela Pluggy)
            <input
              type="text"
              className="m3-input"
              placeholder="Ex.: Minha conta principal"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="m3-btn m3-btn-outline" onClick={() => setConnSheetOpen(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className="m3-btn m3-btn-primary"
              disabled={submittingConn || !itemId.trim()}
              onClick={handleAddConn}
            >
              {submittingConn ? 'Conectando e sincronizando...' : 'Salvar e sincronizar'}
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Add Rule Bottom Sheet */}
      <BottomSheet
        open={ruleSheetOpen}
        title="Nova Regra Automática"
        onClose={() => setRuleSheetOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="field-label">
            Texto ou regex no extrato
            <input
              type="text"
              className="m3-input"
              placeholder="Ex.: UBER, IFOOD|RAPPI, MERCADOLIVRE"
              value={rulePattern}
              onChange={(e) => setRulePattern(e.target.value)}
            />
          </label>

          <label className="field-label">
            Categorizar como
            <select
              className="m3-select"
              value={ruleCat}
              onChange={(e) => setRuleCat(e.target.value)}
            >
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="m3-btn m3-btn-outline" onClick={() => setRuleSheetOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="m3-btn m3-btn-primary" onClick={handleAddRule}>
              Criar regra
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
