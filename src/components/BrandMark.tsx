import type { BankConnection } from '../../shared/types.js';

export function FinizaLogo({ size = 38 }: { size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.34),
        backgroundColor: 'var(--fz-primary)',
        color: 'var(--fz-on-primary)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.56)}
        height={Math.round(size * 0.56)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 19V7a2 2 0 0 1 2-2h12" />
        <path d="M5 12h10" />
        <circle cx="17.5" cy="16.5" r="2.5" fill="currentColor" stroke="none" />
      </svg>
    </div>
  );
}

export function BankBadge({
  connection,
  size = 'md',
}: {
  connection?: Pick<BankConnection, 'shortCode' | 'brandBg' | 'brandFg' | 'institutionName'>;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 24 : 36;
  const fontSize = size === 'sm' ? 11 : 12;
  const short = connection?.shortCode || 'OF';
  const bg = connection?.brandBg || '#004EEB';
  const fg = connection?.brandFg || '#FFFFFF';

  return (
    <span
      title={connection?.institutionName || 'Instituição Open Finance'}
      style={{
        width: dim,
        height: dim,
        borderRadius: '9999px',
        backgroundColor: bg,
        color: fg,
        fontSize,
        fontWeight: 800,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        letterSpacing: '-0.02em',
      }}
    >
      {short}
    </span>
  );
}
