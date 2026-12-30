import type { MonthlyProjectionPoint } from '../../shared/types.js';
import { formatBRL } from '../lib/format.js';

export interface CashflowBarPoint {
  label: string;
  income: number;
  expense: number;
  projected: boolean;
}

export function CashflowChart({ data }: { data: CashflowBarPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="muted" style={{ padding: '28px 0', textAlign: 'center', fontSize: 13 }}>
        Conecte e sincronize suas contas para visualizar o fluxo de caixa.
      </div>
    );
  }

  const maxVal = Math.max(...data.flatMap((d) => [d.income, d.expense]), 100) * 1.15;
  const stepX = 84;
  const width = Math.max(460, 72 + data.length * stepX);
  const firstProjectedIdx = data.findIndex((d) => d.projected);

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${width} 220`}
        style={{ width: '100%', minWidth: Math.min(width, 460), height: 'auto', display: 'block' }}
        role="img"
        aria-label="Fluxo de caixa real e projetado"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((step) => {
          const y = 180 - step * 150;
          const val = maxVal * step;
          const lbl = val >= 1000 ? `${Math.round(val / 1000)}k` : String(Math.round(val));
          return (
            <g key={step}>
              <line
                x1="44"
                y1={y}
                x2={width - 12}
                y2={y}
                stroke="var(--fz-outline-subtle)"
                strokeDasharray={step === 0 ? undefined : '4 4'}
              />
              <text
                x="36"
                y={y + 4}
                textAnchor="end"
                fontSize="12"
                fill="var(--fz-on-surface-variant)"
                className="tabular"
              >
                {lbl}
              </text>
            </g>
          );
        })}

        {firstProjectedIdx > 0 && (
          <g>
            <line
              x1={52 + firstProjectedIdx * stepX - 10}
              y1="14"
              x2={52 + firstProjectedIdx * stepX - 10}
              y2="184"
              stroke="var(--fz-outline)"
              strokeDasharray="5 4"
              strokeWidth="1.5"
            />
            <text
              x={52 + firstProjectedIdx * stepX - 2}
              y="22"
              fontSize="12"
              fontWeight="700"
              fill="var(--fz-tertiary)"
            >
              Projeção →
            </text>
          </g>
        )}

        {data.map((d, idx) => {
          const xBase = 58 + idx * stepX;
          const incH = Math.max(2, (d.income / maxVal) * 150);
          const expH = Math.max(2, (d.expense / maxVal) * 150);
          return (
            <g key={d.label + idx}>
              <rect
                x={xBase}
                y={180 - incH}
                width="22"
                height={incH}
                rx="7"
                fill="var(--fz-secondary)"
                opacity={d.projected ? 0.68 : 1}
              >
                <title>{`${d.label} — Entradas: ${formatBRL(d.income)}`}</title>
              </rect>
              <rect
                x={xBase + 26}
                y={180 - expH}
                width="22"
                height={expH}
                rx="7"
                fill={d.projected ? 'var(--fz-tertiary)' : 'var(--fz-primary)'}
                opacity={d.projected ? 0.9 : 1}
              >
                <title>{`${d.label} — Saídas: ${formatBRL(d.expense)}`}</title>
              </rect>
              <text
                x={xBase + 24}
                y="202"
                textAnchor="middle"
                fontSize="12"
                fontWeight={d.projected ? '700' : '600'}
                fill={d.projected ? 'var(--fz-tertiary)' : 'var(--fz-on-surface-variant)'}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function CategoryDonut({
  items,
  privacy,
}: {
  items: Array<{ id: string; name: string; color: string; amount: number }>;
  privacy: boolean;
}) {
  const total = items.reduce((s, i) => s + i.amount, 0);
  if (total <= 0) {
    return (
      <div className="muted" style={{ padding: '24px 0', textAlign: 'center', fontSize: 13 }}>
        Sem despesas categorizadas neste mês.
      </div>
    );
  }

  const r = 56;
  const circ = 2 * Math.PI * r;
  let acc = 0;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 20 }}>
      <div style={{ position: 'relative', width: 144, height: 144, flexShrink: 0 }}>
        <svg width="144" height="144" viewBox="0 0 144 144" style={{ transform: 'rotate(-90deg)' }}>
          <circle
            cx="72"
            cy="72"
            r={r}
            fill="none"
            stroke="var(--fz-surface-container)"
            strokeWidth="18"
          />
          {items.map((item) => {
            const pct = item.amount / total;
            const dash = pct * circ;
            const offset = -acc * circ;
            acc += pct;
            return (
              <circle
                key={item.id}
                cx="72"
                cy="72"
                r={r}
                fill="none"
                stroke={item.color}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
          }}
        >
          <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>
            Top {items.length}
          </span>
          <span className={`tabular ${privacy ? 'privacy-blur' : ''}`} style={{ fontSize: 13, fontWeight: 800 }}>
            {formatBRL(total)}
          </span>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {items.map((item) => {
          const pct = Math.round((item.amount / total) * 100);
          return (
            <div
              key={item.id}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '9999px',
                    backgroundColor: item.color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.name}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <span className={`tabular ${privacy ? 'privacy-blur' : ''}`} style={{ fontWeight: 800 }}>
                  {formatBRL(item.amount)}
                </span>
                <span className="muted tabular" style={{ fontSize: 12 }}>
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BalanceCurveChart({
  series,
  startingBalance,
}: {
  series: MonthlyProjectionPoint[];
  startingBalance: number;
}) {
  if (series.length === 0) return null;

  const balances = [startingBalance, ...series.map((s) => s.projectedBalance)];
  const minVal = Math.min(...balances);
  const maxVal = Math.max(...balances);
  const pad = Math.max((maxVal - minVal) * 0.12, 500);
  const lo = minVal - pad;
  const hi = maxVal + pad;
  const range = Math.max(hi - lo, 1);

  const stepX = Math.max(58, Math.min(92, Math.floor(480 / Math.max(series.length, 1))));
  const width = Math.max(360, 74 + series.length * stepX);
  const height = 220;

  const pts = series.map((p, idx) => {
    const x = series.length === 1 ? width / 2 : 64 + idx * stepX;
    const y = 178 - ((p.projectedBalance - lo) / range) * 140;
    return { x, y, point: p };
  });

  const path = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', minWidth: Math.min(width, 340), height: 'auto', display: 'block' }}
        role="img"
        aria-label="Curva de saldo projetado"
      >
        {[0, 0.5, 1].map((s) => {
          const y = 178 - s * 140;
          const v = lo + s * range;
          const lbl = Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v));
          return (
            <g key={s}>
              <line x1="48" y1={y} x2={width - 14} y2={y} stroke="var(--fz-outline-subtle)" strokeDasharray="4 4" />
              <text x="42" y={y + 4} textAnchor="end" fontSize="12" fill="var(--fz-on-surface-variant)" className="tabular">
                {lbl}
              </text>
            </g>
          );
        })}

        {pts.length > 1 && (
          <path
            d={path}
            fill="none"
            stroke="var(--fz-primary)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {pts.map((pt) => (
          <g key={pt.point.month}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r="6"
              fill="var(--fz-surface-lowest)"
              stroke={pt.point.projectedBalance < 0 ? 'var(--fz-error)' : 'var(--fz-primary)'}
              strokeWidth="3"
            >
              <title>{`${pt.point.label}: ${formatBRL(pt.point.projectedBalance)}`}</title>
            </circle>
            <text
              x={pt.x}
              y="204"
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill="var(--fz-on-surface-variant)"
            >
              {pt.point.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
