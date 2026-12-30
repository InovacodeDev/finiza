import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { pluggySync } from '../functions/pluggy-sync/resource.js';

const schema = a
  .schema({
    BankConnection: a
      .model({
        itemId: a.string().required(),
        connectorId: a.integer(),
        institutionName: a.string().required(),
        shortCode: a.string().required(),
        brandBg: a.string().required(),
        brandFg: a.string().required(),
        imageUrl: a.string(),
        status: a.string().required(),
        executionStatus: a.string(),
        consentExpiresAt: a.string(),
        lastSyncedAt: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    BankAccount: a
      .model({
        connectionId: a.string().required(),
        itemId: a.string().required(),
        name: a.string().required(),
        marketingName: a.string(),
        number: a.string(),
        type: a.string().required(), // BANK | CREDIT
        subtype: a.string().required(),
        currencyCode: a.string().required(),
        balance: a.float().required(),
        closingBalance: a.float(),
        automaticallyInvestedBalance: a.float(),
        creditLimit: a.float(),
        availableCreditLimit: a.float(),
        balanceCloseDate: a.string(),
        balanceDueDate: a.string(),
        minimumPayment: a.float(),
        cardBrand: a.string(),
        cardLevel: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    CreditCardBill: a
      .model({
        accountId: a.string().required(),
        connectionId: a.string().required(),
        dueDate: a.string().required(),
        dueMonth: a.string().required(),
        closingDate: a.string(),
        totalAmount: a.float().required(),
        minimumPaymentAmount: a.float(),
        allowsInstallments: a.boolean(),
        paidAmount: a.float().required(),
        status: a.string().required(), // OPEN | CLOSED | PAID
      })
      .authorization((allow) => [allow.authenticated()]),

    Transaction: a
      .model({
        pluggyId: a.string().required(),
        accountId: a.string().required(),
        connectionId: a.string().required(),
        accountType: a.string().required(), // BANK | CREDIT
        description: a.string().required(),
        descriptionRaw: a.string(),
        amount: a.float().required(),
        currencyCode: a.string().required(),
        date: a.string().required(),
        type: a.string().required(), // DEBIT | CREDIT
        status: a.string().required(), // POSTED | PENDING
        categoryId: a.string().required(),
        categoryLocked: a.boolean().required(),
        pluggyCategory: a.string(),
        operationType: a.string(),
        paymentMethod: a.string(),
        counterpartyName: a.string(),
        counterpartyDocument: a.string(),
        isInternal: a.boolean().required(),
        internalLocked: a.boolean().required(),
        internalReason: a.string(),
        billId: a.string(),
        billForecastDate: a.string(),
        installmentNumber: a.integer(),
        totalInstallments: a.integer(),
        purchaseDate: a.string(),
        cardNumber: a.string(),
        providerId: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    Investment: a
      .model({
        connectionId: a.string().required(),
        name: a.string().required(),
        code: a.string(),
        type: a.string().required(),
        subtype: a.string(),
        balance: a.float().required(),
        amountOriginal: a.float(),
        amountProfit: a.float(),
        annualRate: a.float(),
        status: a.string().required(),
      })
      .authorization((allow) => [allow.authenticated()]),

    Category: a
      .model({
        name: a.string().required(),
        color: a.string().required(),
        isSystem: a.boolean(),
      })
      .authorization((allow) => [allow.authenticated()]),

    CategoryRule: a
      .model({
        pattern: a.string().required(),
        categoryId: a.string().required(),
        hits: a.integer().required(),
      })
      .authorization((allow) => [allow.authenticated()]),

    RecurringItem: a
      .model({
        title: a.string().required(),
        normalizedKey: a.string().required(),
        connectionId: a.string().required(),
        accountId: a.string().required(),
        method: a.string().required(),
        amount: a.float().required(),
        previousAmount: a.float(),
        priceChange: a.float().required(),
        cycle: a.string().required(), // monthly | annual
        day: a.integer().required(),
        renewalMonth: a.string(),
        categoryId: a.string().required(),
        kind: a.string().required(), // subscription | fixed
        source: a.string().required(), // OPEN_FINANCE
        active: a.boolean().required(),
        lastChargedAt: a.string().required(),
      })
      .authorization((allow) => [allow.authenticated()]),

    Budget: a
      .model({
        categoryId: a.string().required(),
        monthlyLimit: a.float().required(),
      })
      .authorization((allow) => [allow.authenticated()]),

    Goal: a
      .model({
        title: a.string().required(),
        targetAmount: a.float().required(),
        currentAmount: a.float().required(),
        monthlyContribution: a.float().required(),
        linkedInvestmentId: a.string(),
        color: a.string().required(),
      })
      .authorization((allow) => [allow.authenticated()]),

    SyncLog: a
      .model({
        timestamp: a.string().required(),
        scope: a.string().required(),
        transactionsAdded: a.integer().required(),
        transactionsUpdated: a.integer().required(),
        internalTransfersDetected: a.integer().required(),
        status: a.string().required(),
        message: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    triggerPluggySync: a
      .mutation()
      .arguments({
        itemId: a.string(),
      })
      .returns(a.json())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(pluggySync)),
  })
  .authorization((allow) => [allow.resource(pluggySync)]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
