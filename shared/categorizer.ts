import { BUILTIN_BR_MERCHANT_KEYWORDS, PLUGGY_CATEGORY_MAP } from './default-categories.js';
import type { CategoryRule, Transaction } from './types.js';

function compileRuleRegex(pattern: string): RegExp | null {
  const trimmed = pattern.trim();
  if (!trimmed) return null;
  try {
    return new RegExp(trimmed, 'i');
  } catch {
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(escaped, 'i');
  }
}

/**
 * Categorization hierarchy (highest to lowest):
 * 1. Manual user override (categoryLocked === true)
 * 2. Internal transfer / credit card bill payment -> 'transferencia'
 * 3. Custom user rules (CategoryRule[])
 * 4. Pluggy category mapping (PT-BR)
 * 5. Curated Brazilian merchant keywords
 * 6. Income fallback ('receita') or 'outros'
 */
export function categorizeTransactions(
  transactions: Transaction[],
  rules: CategoryRule[]
): { transactions: Transaction[]; updatedRules: CategoryRule[] } {
  const compiled = rules.map((rule) => ({
    rule: { ...rule, hits: 0 },
    regex: compileRuleRegex(rule.pattern),
  }));

  const categorized = transactions.map((tx) => {
    const next = { ...tx };

    if (next.categoryLocked) {
      return next;
    }

    if (next.isInternal) {
      next.categoryId = 'transferencia';
      return next;
    }

    const haystack = [
      next.description,
      next.descriptionRaw || '',
      next.counterpartyName || '',
    ].join(' ');

    // Priority 3: User rules
    for (const entry of compiled) {
      if (entry.regex && entry.regex.test(haystack)) {
        next.categoryId = entry.rule.categoryId;
        entry.rule.hits += 1;
        return next;
      }
    }

    // Priority 4: Pluggy standard category
    if (next.pluggyCategory) {
      const key = next.pluggyCategory.trim().toLowerCase();
      const mapped = PLUGGY_CATEGORY_MAP[key];
      if (mapped && mapped !== 'outros') {
        next.categoryId = mapped;
        return next;
      }
    }

    // Priority 5: Curated Brazilian merchant keywords
    for (const kw of BUILTIN_BR_MERCHANT_KEYWORDS) {
      if (kw.regex.test(haystack)) {
        next.categoryId = kw.categoryId;
        return next;
      }
    }

    // Priority 6: Fallback
    if (next.type === 'CREDIT' && next.accountType === 'BANK') {
      next.categoryId = 'receita';
    } else {
      next.categoryId = 'outros';
    }

    return next;
  });

  return {
    transactions: categorized,
    updatedRules: compiled.map((c) => c.rule),
  };
}
