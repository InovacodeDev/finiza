import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  LayoutGrid,
  Link2,
  ListOrdered,
  LogOut,
  Moon,
  MoreHorizontal,
  RefreshCw,
  Repeat,
  Sun,
  Target,
  TrendingUp,
} from 'lucide-react';
import { addMonthsToYearMonth } from '../shared/installment-engine.js';
import { formatYearMonthLabel } from '../shared/projection-engine.js';
import type { AppBootstrapPayload, Goal, RecurringItem } from '../shared/types.js';
import { BottomSheet } from './components/BottomSheet.js';
import { BankBadge, FinizaLogo } from './components/BrandMark.js';
import { LoginScreen } from './components/LoginScreen.js';
import { finizaApi } from './lib/api.js';
import { currentYearMonth, formatSyncTime } from './lib/format.js';
import { BudgetsGoalsPage } from './pages/BudgetsGoalsPage.js';
import { CardsPage } from './pages/CardsPage.js';
import { ConnectionsPage } from './pages/ConnectionsPage.js';
import { OverviewPage } from './pages/OverviewPage.js';
import { ProjectionsPage } from './pages/ProjectionsPage.js';
import { RecurringPage } from './pages/RecurringPage.js';
import { TransactionsPage } from './pages/TransactionsPage.js';

type ScreenId =
  | 'overview'
  | 'transactions'
  | 'cards'
  | 'recurring'
  | 'projections'
  | 'budgets'
  | 'connections';

const NAV_ITEMS: Array<{
  id: ScreenId;
  label: string;
  short: string;
  subtitle: string;
  icon: typeof LayoutGrid;
}> = [
  {
    id: 'overview',
    label: 'Visão Geral',
    short: 'Início',
    subtitle: 'Patrimônio consolidado e resumo mensal no regime de vencimento',
    icon: LayoutGrid,
  },
  {
    id: 'transactions',
    label: 'Transações',
    short: 'Extrato',
    subtitle: 'Espelho do Open Finance • contas + faturas consolidadas no vencimento',
    icon: ListOrdered,
  },
  {
    id: 'cards',
    label: 'Cartões e Faturas',
    short: 'Cartões',
    subtitle: 'Compras no crédito, limites e todas as parcelas futuras sem limite',
    icon: CreditCard,
  },
  {
    id: 'recurring',
    label: 'Assinaturas e Fixas',
    short: 'Assinaturas',
    subtitle: 'Recorrentes detectadas via Open Finance, reajustes e impacto anual',
    icon: Repeat,
  },
  {
    id: 'projections',
    label: 'Projeção de Gastos',
    short: 'Projeção',
    subtitle: 'Fluxo de caixa futuro a partir do saldo livre em conta corrente',
    icon: TrendingUp,
  },
  {
    id: 'budgets',
    label: 'Orçamentos e Metas',
    short: 'Metas',
    subtitle: 'Limites mensais por categoria e metas financeiras',
    icon: Target,
  },
  {
    id: 'connections',
    label: 'Open Finance',
    short: 'Bancos',
    subtitle: 'Conexões Pluggy Passport (até 5 contas), consentimentos e regras',
    icon: Link2,
  },
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [data, setData] = useState<AppBootstrapPayload | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const [screen, setScreen] = useState<ScreenId>('overview');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYearMonth());
  const [txBankFilter, setTxBankFilter] = useState<string>('all');
  const [cardAccountFilter, setCardAccountFilter] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('finiza_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [privacy, setPrivacy] = useState<boolean>(() => {
    return localStorage.getItem('finiza_privacy') === 'true';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('finiza_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('finiza_privacy', String(privacy));
  }, [privacy]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout((window as Window & { __fzToast?: number }).__fzToast);
    (window as Window & { __fzToast?: number }).__fzToast = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoadingData(true);
    try {
      const snapshot = await finizaApi.getBootstrap();
      setData(snapshot);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao carregar dados do Finiza.');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    finizaApi
      .checkSession()
      .then((session) => {
        if (session) {
          setAdminEmail(session.email);
          return loadBootstrap();
        }
        return undefined;
      })
      .finally(() => setAuthChecked(true));
  }, [loadBootstrap]);

  const handleLogin = async (email: string, password: string) => {
    const session = await finizaApi.login(email, password);
    setAdminEmail(session.email);
    await loadBootstrap();
  };

  const handleLogout = async () => {
    await finizaApi.logout();
    setAdminEmail(null);
    setData(null);
  };

  const handleSync = async (itemId?: string) => {
    setSyncing(true);
    try {
      await finizaApi.syncConnections(itemId);
      await loadBootstrap();
      showToast('Dados sincronizados com o Open Finance!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha na sincronização com a Pluggy.');
    } finally {
      setSyncing(false);
    }
  };

  const handleAddConnection = async (itemId: string, label?: string) => {
    await finizaApi.addConnection(itemId, label);
    await loadBootstrap();
    showToast('Conexão Open Finance adicionada e sincronizada!');
  };

  const handleDeleteConnection = async (id: string) => {
    await finizaApi.deleteConnection(id);
    await loadBootstrap();
    showToast('Conexão removida.');
  };

  const handleUpdateTransaction = async (
    id: string,
    payload: { categoryId?: string; isInternal?: boolean; createRulePattern?: string }
  ) => {
    await finizaApi.updateTransaction(id, payload);
    await loadBootstrap();
    showToast(
      payload.createRulePattern
        ? 'Transação atualizada + regra automática criada!'
        : 'Transação atualizada!'
    );
  };

  const handleUpdateRecurring = async (
    id: string,
    patch: Partial<Pick<RecurringItem, 'active' | 'kind' | 'cycle' | 'categoryId' | 'title' | 'renewalMonth'>>
  ) => {
    await finizaApi.updateRecurring(id, patch);
    await loadBootstrap();
    showToast('Recorrente atualizada!');
  };

  const handleSaveBudget = async (categoryId: string, monthlyLimit: number) => {
    await finizaApi.saveBudget(categoryId, monthlyLimit);
    await loadBootstrap();
    showToast('Orçamento mensal salvo!');
  };

  const handleDeleteBudget = async (categoryId: string) => {
    await finizaApi.deleteBudget(categoryId);
    await loadBootstrap();
    showToast('Orçamento removido.');
  };

  const handleSaveGoal = async (goal: Omit<Goal, 'id'> & { id?: string }) => {
    await finizaApi.saveGoal(goal);
    await loadBootstrap();
    showToast('Meta financeira salva!');
  };

  const handleDeleteGoal = async (id: string) => {
    await finizaApi.deleteGoal(id);
    await loadBootstrap();
    showToast('Meta removida.');
  };

  const handleAddRule = async (pattern: string, categoryId: string) => {
    await finizaApi.addRule(pattern, categoryId);
    await loadBootstrap();
    showToast(`Regra "${pattern.toUpperCase()}" criada!`);
  };

  const handleDeleteRule = async (id: string) => {
    await finizaApi.deleteRule(id);
    await loadBootstrap();
    showToast('Regra removida.');
  };

  const monthOptions = useMemo(() => {
    const cur = currentYearMonth();
    return [
      addMonthsToYearMonth(cur, -2),
      addMonthsToYearMonth(cur, -1),
      cur,
    ];
  }, []);

  if (!authChecked) {
    return (
      <main className="login-shell">
        <div className="muted" style={{ fontSize: 14, fontWeight: 700 }}>
          Carregando Finiza...
        </div>
      </main>
    );
  }

  if (!adminEmail) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === screen) || NAV_ITEMS[0];
  const latestSync = data?.syncLogs?.[0]?.timestamp || null;
  const primaryMobileIds: ScreenId[] = ['overview', 'transactions', 'cards', 'recurring'];
  const secondaryMobileIds: ScreenId[] = ['projections', 'budgets', 'connections'];

  return (
    <div className="app-shell">
      {/* Desktop Navigation Rail */}
      <aside className="desktop-rail">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <FinizaLogo size={40} />
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1 }}>
                  Finiza
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                  Open Finance • PF
                </div>
              </div>
            </div>
          </div>

          <nav className="rail-nav" aria-label="Navegação principal">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  id={`nav-${item.id}`}
                  type="button"
                  className="nav-pill"
                  data-active={screen === item.id}
                  onClick={() => {
                    setScreen(item.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Pluggy Sync Status Card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            style={{
              padding: 14,
              borderRadius: 20,
              backgroundColor: 'var(--fz-surface-lowest)',
              border: '1px solid var(--fz-outline-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
              <strong>Pluggy Passport</strong>
              <span style={{ fontWeight: 700, color: 'var(--fz-secondary)' }}>
                {data?.connections.length ?? 0}/{data?.maxFreeConnections ?? 5} contas
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {(data?.connections || []).slice(0, 5).map((c) => (
                <BankBadge key={c.id} connection={c} size="sm" />
              ))}
              <span className="muted tabular" style={{ fontSize: 11, marginLeft: 'auto' }}>
                {latestSync ? formatSyncTime(latestSync) : 'Aguardando'}
              </span>
            </div>

            <button
              type="button"
              className="m3-btn m3-btn-primary"
              style={{ width: '100%', padding: '9px 14px', fontSize: 12 }}
              disabled={syncing || !data?.connections.length}
              onClick={() => handleSync()}
            >
              <RefreshCw size={14} className={syncing ? 'spin' : undefined} />
              <span>{syncing ? 'Sincronizando...' : 'Sincronizar bancos'}</span>
            </button>
          </div>

          <button
            type="button"
            className="nav-pill"
            style={{ padding: '9px 14px', fontSize: 13 }}
            onClick={handleLogout}
          >
            <LogOut size={16} />
            <span>Sair ({adminEmail.split('@')[0]})</span>
          </button>

          <div className="muted" style={{ fontSize: 11, padding: '0 14px' }}>
            Finiza por{' '}
            <a
              href="https://inovacode.dev"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--fz-primary)', fontWeight: 700, textDecoration: 'none' }}
            >
              Inovacode
            </a>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <span className="show-mobile-only">
                <FinizaLogo size={36} />
              </span>
              <div style={{ minWidth: 0 }}>
                <h1 className="page-title">{currentNav.label}</h1>
                <p className="page-subtitle hide-mobile">{currentNav.subtitle}</p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <div
                className="hide-mobile"
                style={{
                  padding: 4,
                  borderRadius: 9999,
                  backgroundColor: 'var(--fz-surface-low)',
                  border: '1px solid var(--fz-outline-subtle)',
                  gap: 2,
                }}
              >
                {monthOptions.map((ym) => (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => setSelectedMonth(ym)}
                    style={{
                      border: 0,
                      borderRadius: 9999,
                      padding: '5px 12px',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      backgroundColor: selectedMonth === ym ? 'var(--fz-surface-lowest)' : 'transparent',
                      color: selectedMonth === ym ? 'var(--fz-on-surface)' : 'var(--fz-on-surface-variant)',
                      boxShadow: selectedMonth === ym ? 'var(--fz-shadow-sm)' : 'none',
                    }}
                  >
                    {formatYearMonthLabel(ym)}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="m3-btn m3-btn-outline m3-icon-btn"
                title={privacy ? 'Mostrar valores' : 'Ocultar valores'}
                aria-label="Alternar privacidade de valores"
                onClick={() => setPrivacy((v) => !v)}
              >
                {privacy ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>

              <button
                type="button"
                className="m3-btn m3-btn-outline m3-icon-btn"
                title="Alternar tema Claro/Escuro"
                aria-label="Alternar tema"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              >
                {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              </button>

              <button
                type="button"
                className="m3-btn m3-btn-primary show-mobile-only"
                style={{ padding: '8px 13px', fontSize: 12 }}
                disabled={syncing || !data?.connections.length}
                onClick={() => handleSync()}
              >
                <RefreshCw size={14} className={syncing ? 'spin' : undefined} />
              </button>
            </div>
          </div>
        </header>

        <main className="main-content">
          {loadingData && !data ? (
            <div className="m3-card" style={{ padding: 40, textAlign: 'center' }}>
              <span className="muted" style={{ fontSize: 14, fontWeight: 700 }}>
                Carregando seus dados financeiros...
              </span>
            </div>
          ) : data ? (
            <>
              {screen === 'overview' && (
                <OverviewPage
                  data={data}
                  selectedMonth={selectedMonth}
                  privacy={privacy}
                  onNavigate={(s) => setScreen(s as ScreenId)}
                  onSelectBank={(connId) => {
                    setTxBankFilter(connId);
                    setScreen('transactions');
                  }}
                />
              )}

              {screen === 'transactions' && (
                <TransactionsPage
                  data={data}
                  selectedMonth={selectedMonth}
                  initialBankFilter={txBankFilter}
                  privacy={privacy}
                  onUpdateTransaction={handleUpdateTransaction}
                  onOpenCardBill={(accId) => {
                    setCardAccountFilter(accId);
                    setScreen('cards');
                  }}
                />
              )}

              {screen === 'cards' && (
                <CardsPage
                  data={data}
                  selectedMonth={selectedMonth}
                  initialCardAccountId={cardAccountFilter}
                  privacy={privacy}
                  onUpdateTransaction={handleUpdateTransaction}
                />
              )}

              {screen === 'recurring' && (
                <RecurringPage
                  data={data}
                  privacy={privacy}
                  onNavigate={(s) => setScreen(s as ScreenId)}
                  onUpdateRecurring={handleUpdateRecurring}
                />
              )}

              {screen === 'projections' && (
                <ProjectionsPage
                  data={data}
                  selectedMonth={selectedMonth}
                  privacy={privacy}
                  onNavigate={(s) => setScreen(s as ScreenId)}
                  onToggleRecurring={(id, active) => handleUpdateRecurring(id, { active })}
                />
              )}

              {screen === 'budgets' && (
                <BudgetsGoalsPage
                  data={data}
                  selectedMonth={selectedMonth}
                  privacy={privacy}
                  onSaveBudget={handleSaveBudget}
                  onDeleteBudget={handleDeleteBudget}
                  onSaveGoal={handleSaveGoal}
                  onDeleteGoal={handleDeleteGoal}
                />
              )}

              {screen === 'connections' && (
                <ConnectionsPage
                  data={data}
                  syncing={syncing}
                  onAddConnection={handleAddConnection}
                  onDeleteConnection={handleDeleteConnection}
                  onSync={handleSync}
                  onAddRule={handleAddRule}
                  onDeleteRule={handleDeleteRule}
                />
              )}
            </>
          ) : null}
        </main>
      </div>

      {/* Mobile Floating Bottom Navigation */}
      <nav className="mobile-bottom-bar" aria-label="Navegação mobile">
        {NAV_ITEMS.filter((i) => primaryMobileIds.includes(i.id)).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="mobile-tab"
              data-active={screen === item.id}
              onClick={() => {
                setScreen(item.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <Icon size={18} />
              <span>{item.short}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="mobile-tab"
          data-active={secondaryMobileIds.includes(screen)}
          onClick={() => setMobileMenuOpen(true)}
        >
          <MoreHorizontal size={18} />
          <span>Mais</span>
        </button>
      </nav>

      {/* Mobile "Mais" M3 Expressive Bottom Sheet */}
      <BottomSheet
        open={mobileMenuOpen}
        title="Mais seções do Finiza"
        onClose={() => setMobileMenuOpen(false)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {NAV_ITEMS.filter((i) => secondaryMobileIds.includes(i.id)).map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setScreen(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  width: '100%',
                  padding: 16,
                  borderRadius: 20,
                  border: 0,
                  backgroundColor: active ? 'var(--fz-primary-container)' : 'var(--fz-surface-low)',
                  color: active ? 'var(--fz-on-primary-container)' : 'var(--fz-on-surface)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Icon size={20} />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>{item.label}</div>
                    <div style={{ fontSize: 12, opacity: 0.8 }}>{item.subtitle}</div>
                  </div>
                </div>
                <ChevronRight size={16} />
              </button>
            );
          })}

          <button
            type="button"
            className="m3-btn m3-btn-outline"
            style={{ width: '100%', marginTop: 6 }}
            onClick={() => {
              setMobileMenuOpen(false);
              handleLogout();
            }}
          >
            <LogOut size={15} />
            <span>Sair ({adminEmail})</span>
          </button>
        </div>
      </BottomSheet>

      {toast && (
        <div className="toast-pill" role="status">
          <span style={{ width: 8, height: 8, borderRadius: 99, backgroundColor: 'var(--fz-secondary)' }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
