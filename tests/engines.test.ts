import { describe, expect, it } from 'vitest';
import { resolveBankBrand } from '../shared/bank-branding.js';
import { categorizeTransactions } from '../shared/categorizer.js';
import { buildInstallmentPlans } from '../shared/installment-engine.js';
import {
  buildCashflowEntries,
  computeBalances,
  computeCategorySpendingByMonth,
  computeProjection,
} from '../shared/projection-engine.js';
import { detectRecurringItems } from '../shared/recurring-detector.js';
import { detectInternalTransfers } from '../shared/transfer-detector.js';
import type {
  BankAccount,
  CategoryRule,
  CreditCardBill,
  Investment,
  Transaction,
} from '../shared/types.js';

const mockAccounts: BankAccount[] = [
  {
    id: 'acc-bank-1',
    connectionId: 'conn-1',
    itemId: 'item-1',
    name: 'Conta Corrente',
    type: 'BANK',
    subtype: 'CHECKING_ACCOUNT',
    currencyCode: 'BRL',
    balance: 5000,
    updatedAt: '2026-12-30T10:00:00Z',
  },
  {
    id: 'acc-bank-2',
    connectionId: 'conn-2',
    itemId: 'item-2',
    name: 'Conta Digital',
    type: 'BANK',
    subtype: 'CHECKING_ACCOUNT',
    currencyCode: 'BRL',
    balance: 3000,
    updatedAt: '2026-12-30T10:00:00Z',
  },
  {
    id: 'acc-card-1',
    connectionId: 'conn-1',
    itemId: 'item-1',
    name: 'Cartão Principal',
    type: 'CREDIT',
    subtype: 'CREDIT_CARD',
    currencyCode: 'BRL',
    balance: 1800,
    creditLimit: 10000,
    availableCreditLimit: 8200,
    balanceDueDate: '2027-01-10',
    updatedAt: '2026-12-30T10:00:00Z',
  },
];

const mockInvestments: Investment[] = [
  {
    id: 'inv-1',
    connectionId: 'conn-1',
    name: 'CDB Liquidez Diária',
    type: 'FIXED_INCOME',
    balance: 25000,
    status: 'ACTIVE',
    updatedAt: '2026-12-30T10:00:00Z',
  },
];

const mockBills: CreditCardBill[] = [
  {
    id: 'bill-dec',
    accountId: 'acc-card-1',
    connectionId: 'conn-1',
    dueDate: '2026-12-10',
    dueMonth: '2026-12',
    totalAmount: 1500,
    paidAmount: 1500,
    status: 'PAID',
  },
  {
    id: 'bill-jan',
    accountId: 'acc-card-1',
    connectionId: 'conn-1',
    dueDate: '2027-01-10',
    dueMonth: '2027-01',
    totalAmount: 1800,
    paidAmount: 0,
    status: 'OPEN',
  },
];

function makeTx(partial: Partial<Transaction> & Pick<Transaction, 'id' | 'accountId' | 'connectionId' | 'accountType' | 'description' | 'amount' | 'date' | 'type'>): Transaction {
  return {
    pluggyId: partial.id,
    currencyCode: 'BRL',
    status: 'POSTED',
    categoryId: 'outros',
    categoryLocked: false,
    isInternal: false,
    internalLocked: false,
    ...partial,
  };
}

describe('Finiza Core Financial Engines', () => {
  it('detects same-CPF internal transfers and credit card bill payments', () => {
    const txs: Transaction[] = [
      makeTx({
        id: 'tx-pix-out',
        accountId: 'acc-bank-1',
        connectionId: 'conn-1',
        accountType: 'BANK',
        description: 'Pix enviado para outra conta',
        amount: -1200,
        date: '2026-12-15',
        type: 'DEBIT',
        operationType: 'PIX',
      }),
      makeTx({
        id: 'tx-pix-in',
        accountId: 'acc-bank-2',
        connectionId: 'conn-2',
        accountType: 'BANK',
        description: 'Pix recebido',
        amount: 1200,
        date: '2026-12-15',
        type: 'CREDIT',
        operationType: 'PIX',
      }),
      makeTx({
        id: 'tx-bill-pay',
        accountId: 'acc-bank-1',
        connectionId: 'conn-1',
        accountType: 'BANK',
        description: 'Pagamento de fatura cartão',
        amount: -1500,
        date: '2026-12-10',
        type: 'DEBIT',
        operationType: 'PAGAMENTO_FATURA',
      }),
      makeTx({
        id: 'tx-grocery',
        accountId: 'acc-bank-1',
        connectionId: 'conn-1',
        accountType: 'BANK',
        description: 'Supermercado Pão de Açúcar',
        amount: -320,
        date: '2026-12-12',
        type: 'DEBIT',
      }),
    ];

    const { transactions } = detectInternalTransfers(txs, mockAccounts);
    expect(transactions.find((t) => t.id === 'tx-pix-out')?.isInternal).toBe(true);
    expect(transactions.find((t) => t.id === 'tx-pix-in')?.isInternal).toBe(true);
    expect(transactions.find((t) => t.id === 'tx-bill-pay')?.isInternal).toBe(true);
    expect(transactions.find((t) => t.id === 'tx-grocery')?.isInternal).toBe(false);
  });

  it('respects categorization priority: manual lock > custom rule > Pluggy/keyword', () => {
    const txs: Transaction[] = [
      makeTx({
        id: 't-locked',
        accountId: 'acc-bank-1',
        connectionId: 'conn-1',
        accountType: 'BANK',
        description: 'UBER TRIP',
        amount: -35,
        date: '2026-12-20',
        type: 'DEBIT',
        categoryId: 'lazer',
        categoryLocked: true,
      }),
      makeTx({
        id: 't-rule',
        accountId: 'acc-bank-1',
        connectionId: 'conn-1',
        accountType: 'BANK',
        description: 'LOJA CUSTOM XYZ',
        amount: -120,
        date: '2026-12-20',
        type: 'DEBIT',
      }),
      makeTx({
        id: 't-kw',
        accountId: 'acc-card-1',
        connectionId: 'conn-1',
        accountType: 'CREDIT',
        description: 'IFOOD RESTAURANTE',
        amount: -89,
        date: '2026-12-21',
        type: 'DEBIT',
      }),
    ];

    const rules: CategoryRule[] = [
      { id: 'r1', pattern: 'CUSTOM XYZ', categoryId: 'educacao', hits: 0, createdAt: '2026-12-01' },
    ];

    const { transactions, updatedRules } = categorizeTransactions(txs, rules);
    expect(transactions.find((t) => t.id === 't-locked')?.categoryId).toBe('lazer');
    expect(transactions.find((t) => t.id === 't-rule')?.categoryId).toBe('educacao');
    expect(transactions.find((t) => t.id === 't-kw')?.categoryId).toBe('alimentacao');
    expect(updatedRules[0].hits).toBe(1);
  });

  it('projects ALL future credit card installments without any 6-month limit', () => {
    const txs: Transaction[] = [
      makeTx({
        id: 'inst-18x',
        accountId: 'acc-card-1',
        connectionId: 'conn-1',
        accountType: 'CREDIT',
        description: 'MacBook Pro 2/18',
        amount: -650,
        date: '2026-12-05',
        type: 'DEBIT',
        billId: 'bill-dec',
        installmentNumber: 2,
        totalInstallments: 18,
      }),
    ];

    const plans = buildInstallmentPlans(txs, mockAccounts, mockBills, '2026-12');
    expect(plans).toHaveLength(1);
    expect(plans[0].remainingInstallments).toBe(16);
    expect(plans[0].futureSchedule).toHaveLength(16);
    expect(plans[0].futureSchedule[0].month).toBe('2027-01');
    expect(plans[0].futureSchedule[15].month).toBe('2028-04');
    expect(plans[0].futureSchedule[15].installmentNumber).toBe(18);
  });

  it('enforces due-date credit bill regime (credit txs stay on card; only bill appears in cashflow)', () => {
    const txs: Transaction[] = [
      makeTx({
        id: 'tx-salary',
        accountId: 'acc-bank-1',
        connectionId: 'conn-1',
        accountType: 'BANK',
        description: 'Salário',
        amount: 9000,
        date: '2026-12-05',
        type: 'CREDIT',
        categoryId: 'receita',
      }),
      makeTx({
        id: 'tx-card-purchase',
        accountId: 'acc-card-1',
        connectionId: 'conn-1',
        accountType: 'CREDIT',
        description: 'Restaurante',
        amount: -250,
        date: '2026-11-28',
        type: 'DEBIT',
        billId: 'bill-dec',
        categoryId: 'alimentacao',
      }),
    ];

    const entries = buildCashflowEntries(mockAccounts, mockBills, txs);
    // Individual credit card purchase must NOT appear in cashflow entries
    expect(entries.some((e) => e.transactionId === 'tx-card-purchase')).toBe(false);
    // Consolidated bill appears in its due-date month (2026-12)
    const decBill = entries.find((e) => e.billId === 'bill-dec');
    expect(decBill).toBeDefined();
    expect(decBill?.month).toBe('2026-12');
    expect(decBill?.amount).toBe(-1500);

    // Category spending attributes the November card purchase to its December due-date month
    const decSpending = computeCategorySpendingByMonth('2026-12', mockAccounts, mockBills, txs);
    expect(decSpending.alimentacao).toBe(250);
  });

  it('computes net worth with investments while projection starts strictly from checking balance', () => {
    const balances = computeBalances(mockAccounts, mockInvestments);
    expect(balances.checkingBalance).toBe(8000);
    expect(balances.investmentsBalance).toBe(25000);
    expect(balances.netWorth).toBe(33000);

    const txs: Transaction[] = [
      makeTx({
        id: 'inst-14x',
        accountId: 'acc-card-1',
        connectionId: 'conn-1',
        accountType: 'CREDIT',
        description: 'TV OLED 1/14',
        amount: -400,
        date: '2026-12-01',
        type: 'DEBIT',
        billId: 'bill-dec',
        installmentNumber: 1,
        totalInstallments: 14,
      }),
    ];

    const { summary } = computeProjection({
      accounts: mockAccounts,
      bills: mockBills,
      transactions: txs,
      recurring: [],
      referenceMonth: '2026-12',
      requestedMonths: 'all',
    });

    expect(summary.currentCheckingBalance).toBe(8000);
    expect(summary.maxInstallmentMonths).toBe(13);
    expect(summary.series).toHaveLength(13);
    expect(summary.series[12].installments).toBe(400);
  });

  it('detects recurring subscriptions and flags price hikes automatically', () => {
    const txs: Transaction[] = [
      makeTx({
        id: 'nf-nov',
        accountId: 'acc-card-1',
        connectionId: 'conn-1',
        accountType: 'CREDIT',
        description: 'Netflix Brasil',
        amount: -54.9,
        date: '2026-11-22',
        type: 'DEBIT',
        categoryId: 'assinaturas',
      }),
      makeTx({
        id: 'nf-dec',
        accountId: 'acc-card-1',
        connectionId: 'conn-1',
        accountType: 'CREDIT',
        description: 'Netflix Brasil',
        amount: -59.9,
        date: '2026-12-22',
        type: 'DEBIT',
        categoryId: 'assinaturas',
      }),
    ];

    const recurring = detectRecurringItems(txs);
    expect(recurring).toHaveLength(1);
    expect(recurring[0].kind).toBe('subscription');
    expect(recurring[0].priceChange).toBe(5);
  });

  it('resolves dynamic branding for any connected Open Finance institution', () => {
    expect(resolveBankBrand('Itaú Unibanco').shortCode).toBe('It');
    expect(resolveBankBrand('Banco Inter').shortCode).toBe('In');
    const custom = resolveBankBrand('Cooperativa Regional Sul', '#1E40AF');
    expect(custom.shortCode).toBe('CR');
    expect(custom.brandBg).toBe('#1E40AF');
    expect(custom.brandFg).toBe('#FFFFFF');
  });
});
