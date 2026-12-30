export interface BankBrand {
  shortCode: string;
  brandBg: string;
  brandFg: string;
}

const KNOWN_INSTITUTIONS: Array<{ match: RegExp; brand: BankBrand }> = [
  { match: /nubank|nu pagamentos/i, brand: { shortCode: 'Nu', brandBg: '#820AD1', brandFg: '#FFFFFF' } },
  { match: /mercado\s*pago/i, brand: { shortCode: 'MP', brandBg: '#009EE3', brandFg: '#FFFFFF' } },
  { match: /banco do brasil|\bbb\b/i, brand: { shortCode: 'BB', brandBg: '#F9DD16', brandFg: '#003882' } },
  { match: /ita[uú]/i, brand: { shortCode: 'It', brandBg: '#EC7000', brandFg: '#FFFFFF' } },
  { match: /bradesco/i, brand: { shortCode: 'Br', brandBg: '#CC092F', brandFg: '#FFFFFF' } },
  { match: /santander/i, brand: { shortCode: 'Sa', brandBg: '#EC0000', brandFg: '#FFFFFF' } },
  { match: /caixa/i, brand: { shortCode: 'CX', brandBg: '#005CA9', brandFg: '#FFFFFF' } },
  { match: /inter\b|banco inter/i, brand: { shortCode: 'In', brandBg: '#FF7A00', brandFg: '#FFFFFF' } },
  { match: /c6\s*bank/i, brand: { shortCode: 'C6', brandBg: '#18181B', brandFg: '#FFFFFF' } },
  { match: /btg/i, brand: { shortCode: 'BT', brandBg: '#001E62', brandFg: '#FFFFFF' } },
  { match: /\bxp\b/i, brand: { shortCode: 'XP', brandBg: '#111827', brandFg: '#FACC15' } },
  { match: /picpay/i, brand: { shortCode: 'PP', brandBg: '#11C76F', brandFg: '#FFFFFF' } },
  { match: /pagbank|pagseguro/i, brand: { shortCode: 'PB', brandBg: '#00A868', brandFg: '#FFFFFF' } },
  { match: /sicredi/i, brand: { shortCode: 'Si', brandBg: '#3FA110', brandFg: '#FFFFFF' } },
  { match: /sicoob/i, brand: { shortCode: 'Sc', brandBg: '#003641', brandFg: '#FFFFFF' } },
  { match: /neon/i, brand: { shortCode: 'Ne', brandBg: '#00A5F0', brandFg: '#FFFFFF' } },
  { match: /next/i, brand: { shortCode: 'Nx', brandBg: '#00FF5F', brandFg: '#0D1117' } },
  { match: /rico/i, brand: { shortCode: 'Ri', brandBg: '#FF5200', brandFg: '#FFFFFF' } },
  { match: /nomad/i, brand: { shortCode: 'No', brandBg: '#111827', brandFg: '#FFD600' } },
  { match: /wise/i, brand: { shortCode: 'Wi', brandBg: '#9FE870', brandFg: '#163300' } },
];

const FALLBACK_PALETTE: Array<{ bg: string; fg: string }> = [
  { bg: '#004EEB', fg: '#FFFFFF' },
  { bg: '#008A54', fg: '#FFFFFF' },
  { bg: '#E84819', fg: '#FFFFFF' },
  { bg: '#1D4ED8', fg: '#FFFFFF' },
  { bg: '#0F766E', fg: '#FFFFFF' },
  { bg: '#B45309', fg: '#FFFFFF' },
  { bg: '#334155', fg: '#FFFFFF' },
];

function computeContrastFg(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65 ? '#0D1117' : '#FFFFFF';
}

function buildShortCode(name: string): string {
  const clean = name
    .replace(/\b(banco|bank|pagamentos|instituicao|financeira|s\.a\.|sa|ltda|open finance|pessoal|empresarial)\b/gi, '')
    .trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  const source = words[0] || name.trim() || 'OF';
  return source.slice(0, 2).toUpperCase();
}

/**
 * Resolves branding dynamically for ANY of the 220+ Pluggy institutions,
 * ensuring fork users connecting any bank get crisp high-contrast badges.
 */
export function resolveBankBrand(institutionName: string, pluggyPrimaryColor?: string | null): BankBrand {
  for (const entry of KNOWN_INSTITUTIONS) {
    if (entry.match.test(institutionName)) {
      return entry.brand;
    }
  }

  const shortCode = buildShortCode(institutionName);
  if (pluggyPrimaryColor && /^#?[0-9a-fA-F]{6}$/.test(pluggyPrimaryColor)) {
    const bg = pluggyPrimaryColor.startsWith('#') ? pluggyPrimaryColor : `#${pluggyPrimaryColor}`;
    return { shortCode, brandBg: bg, brandFg: computeContrastFg(bg) };
  }

  let hash = 0;
  for (let i = 0; i < institutionName.length; i++) {
    hash = (hash * 31 + institutionName.charCodeAt(i)) >>> 0;
  }
  const pick = FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
  return { shortCode, brandBg: pick.bg, brandFg: pick.fg };
}
