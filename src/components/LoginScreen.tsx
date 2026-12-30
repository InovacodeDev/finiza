import { useState, type FormEvent } from 'react';
import { Lock, LogIn, ShieldCheck } from 'lucide-react';
import { IS_AMPLIFY_MODE } from '../lib/api.js';
import { FinizaLogo } from './BrandMark.js';

interface LoginScreenProps {
  onLogin: (email: string, password: string) => Promise<void>;
}

/**
 * Admin-only Sign-In screen.
 * No public sign-up option: `disableSignUp: true` in amplify.jsonc; the sole admin account
 * is provisioned per developer from private secrets (ADMIN_EMAIL / ADMIN_PASSWORD).
 */
export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onLogin(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao autenticar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-shell">
      <section className="login-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <FinizaLogo size={44} />
          <div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em' }}>
              Finiza
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 12 }} className="muted">
              Controle Financeiro Open Finance
            </p>
          </div>
        </div>

        <div
          className="m3-badge"
          style={{
            backgroundColor: 'var(--fz-primary-container)',
            color: 'var(--fz-on-primary-container)',
            marginBottom: 20,
          }}
        >
          <ShieldCheck size={14} />
          <span>Acesso exclusivo do administrador</span>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="field-label">
            E-mail do administrador
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="admin@exemplo.com"
              className="m3-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="field-label">
            Senha
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••••••"
              className="m3-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 14px',
                borderRadius: 14,
                fontSize: 13,
                fontWeight: 600,
                backgroundColor: 'var(--fz-error-container)',
                color: 'var(--fz-on-error-container)',
              }}
            >
              {error}
            </div>
          )}

          <button
            id="login-submit"
            type="submit"
            disabled={loading}
            className="m3-btn m3-btn-primary"
            style={{ width: '100%', padding: '13px 18px', marginTop: 4 }}
          >
            <LogIn size={16} />
            <span>{loading ? 'Entrando...' : 'Entrar no Finiza'}</span>
          </button>
        </form>

        <div
          style={{
            marginTop: 20,
            paddingTop: 16,
            borderTop: '1px solid var(--fz-outline-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            fontSize: 12,
          }}
          className="muted"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={14} />
            <span>
              {IS_AMPLIFY_MODE
                ? 'AWS Amplify Gen 3 Auth (cadastro público desativado)'
                : 'Modo local • Credenciais definidas no .env (ADMIN_EMAIL / ADMIN_PASSWORD)'}
            </span>
          </div>
          <div style={{ fontSize: 11 }}>
            Open source por{' '}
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
      </section>
    </main>
  );
}
