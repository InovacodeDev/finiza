import type { Category } from './types.js';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'moradia', name: 'Moradia', color: '#004EEB', isSystem: true },
  { id: 'alimentacao', name: 'Alimentação', color: '#E84819', isSystem: true },
  { id: 'transporte', name: 'Transporte', color: '#008A54', isSystem: true },
  { id: 'assinaturas', name: 'Assinaturas', color: '#6D28D9', isSystem: true },
  { id: 'saude', name: 'Saúde', color: '#0891B2', isSystem: true },
  { id: 'compras', name: 'Compras', color: '#D11936', isSystem: true },
  { id: 'lazer', name: 'Lazer', color: '#CA8A04', isSystem: true },
  { id: 'educacao', name: 'Educação', color: '#2563EB', isSystem: true },
  { id: 'servicos', name: 'Serviços & Taxas', color: '#475569', isSystem: true },
  { id: 'fatura_cartao', name: 'Fatura de Cartão', color: '#E84819', isSystem: true },
  { id: 'investimentos', name: 'Investimentos', color: '#0F766E', isSystem: true },
  { id: 'receita', name: 'Receitas', color: '#008A54', isSystem: true },
  { id: 'transferencia', name: 'Transferência Interna', color: '#64748B', isSystem: true },
  { id: 'outros', name: 'Outros', color: '#52525B', isSystem: true },
];

/**
 * Maps Pluggy's English/Portuguese standard categories to Finiza's PT-BR categories.
 */
export const PLUGGY_CATEGORY_MAP: Record<string, string> = {
  // Income
  salary: 'receita',
  income: 'receita',
  'freelance': 'receita',
  'investments': 'investimentos',
  'fixed income': 'investimentos',
  'variable income': 'investimentos',
  'mutual funds': 'investimentos',
  'proceeds interests and dividends': 'receita',

  // Housing
  housing: 'moradia',
  rent: 'moradia',
  utilities: 'moradia',
  electricity: 'moradia',
  water: 'moradia',
  internet: 'moradia',
  telecommunications: 'moradia',

  // Food
  food: 'alimentacao',
  'food and drink': 'alimentacao',
  restaurants: 'alimentacao',
  groceries: 'alimentacao',
  supermarket: 'alimentacao',
  'eating out': 'alimentacao',
  'food delivery': 'alimentacao',

  // Transport
  transport: 'transporte',
  transportation: 'transporte',
  'taxi and ride-hailing': 'transporte',
  'public transportation': 'transporte',
  'gas stations': 'transporte',
  parking: 'transporte',
  automotive: 'transporte',
  tolls: 'transporte',

  // Health
  healthcare: 'saude',
  health: 'saude',
  pharmacy: 'saude',
  hospital: 'saude',
  'gym and fitness': 'saude',
  'health insurance': 'saude',

  // Subscriptions & Digital
  'digital services': 'assinaturas',
  'video streaming': 'assinaturas',
  'music streaming': 'assinaturas',
  software: 'assinaturas',
  subscriptions: 'assinaturas',

  // Shopping
  shopping: 'compras',
  'online shopping': 'compras',
  electronics: 'compras',
  clothing: 'compras',
  'home and garden': 'compras',

  // Leisure & Travel
  entertainment: 'lazer',
  leisure: 'lazer',
  travel: 'lazer',
  hotels: 'lazer',
  airlines: 'lazer',
  'bars and nightclubs': 'lazer',
  cinema: 'lazer',

  // Education
  education: 'educacao',
  books: 'educacao',
  'tuition': 'educacao',

  // Services / Taxes / Fees
  services: 'servicos',
  'bank fees': 'servicos',
  taxes: 'servicos',
  insurance: 'servicos',

  // Transfers & Bill payments
  transfers: 'transferencia',
  'same person transfer': 'transferencia',
  'transfer - pix': 'outros',
  'credit card payment': 'transferencia',
};

/**
 * Curated fallback keyword patterns for Brazilian merchants when Pluggy leaves category blank or generic.
 */
export const BUILTIN_BR_MERCHANT_KEYWORDS: Array<{ regex: RegExp; categoryId: string }> = [
  { regex: /\b(UBER|99APP|99POP|CABIFY|POSTO|SHELL|IPIRANGA|PETROBRAS|SEM PARAR|VELOE|CONECTCAR)\b/i, categoryId: 'transporte' },
  { regex: /\b(IFOOD|IFD\*|RAPPI|PAO DE ACUCAR|CARREFOUR|ASSAI|ATACADAO|EXTRA|SUPERMERCAD|PADARIA|MERCADO|RESTAURANTE|BURGER|MCDONALDS|STARBUCKS)\b/i, categoryId: 'alimentacao' },
  { regex: /\b(NETFLIX|SPOTIFY|DISNEY|MAX\.COM|HBOMAX|PRIME VIDEO|AMAZON PRIME|APPLE\.COM\/BILL|ICLOUD|GOOGLE ONE|YOUTUBE|OPENAI|CHATGPT|CLAUDE|GITHUB|AWS)\b/i, categoryId: 'assinaturas' },
  { regex: /\b(ALUGUEL|QUINTOANDAR|CONDOMINIO|ENEL|CPFL|CEMIG|LIGHT|SABESP|COPASA|COMGAS|VIVO|CLARO|TIM|OI FIBRA)\b/i, categoryId: 'moradia' },
  { regex: /\b(DROGASIL|DROGA RAIA|PAGUE MENOS|PANVEL|FARMACIA|SMARTFIT|SMART FIT|BLUEFIT|GYMPASS|WELLHUB|UNIMED|SULAMERICA|BRADESCO SAUDE|LABORATORIO|FLEURY)\b/i, categoryId: 'saude' },
  { regex: /\b(MERCADOLIVRE|MERCADO LIVRE|AMAZON|SHOPEE|MAGALU|MAGAZINE LUIZA|AMERICANAS|KABUM|CASAS BAHIA|ZARA|RENNER|RIACHUELO|CENTAURO|DELL|APPLE STORE)\b/i, categoryId: 'compras' },
  { regex: /\b(CINEMARK|INGRESSO|SYMPLA|LATAM|GOL|AZUL|AIRBNB|BOOKING|DECOLAR|STEAM|PLAYSTATION|NINTENDO)\b/i, categoryId: 'lazer' },
  { regex: /\b(ALURA|UDEMY|COURSERA|ROCKETSEAT|LIVRARIA|SARAIVA|ESTACIO|PUC|FGV|USP)\b/i, categoryId: 'educacao' },
  { regex: /\b(SALARIO|FOLHA|PRO-LABORE|DIVIDENDO|JCP|RENDIMENTO)\b/i, categoryId: 'receita' },
];
