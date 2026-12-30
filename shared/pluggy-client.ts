/**
 * Pluggy v2 REST API Client (Open Finance Brasil / Pluggy Passport Personal Access).
 * Uses cursor pagination on /v2/transactions and /v2/investments (required for apps created after June 2026).
 */

export interface PluggyItemResponse {
  id: string;
  connector: {
    id: number;
    name: string;
    primaryColor?: string | null;
    imageUrl?: string | null;
    institutionUrl?: string | null;
  };
  status: string;
  executionStatus?: string | null;
  lastUpdatedAt?: string | null;
  consentExpiresAt?: string | null;
  createdAt?: string | null;
}

export interface PluggyAccountResponse {
  id: string;
  itemId: string;
  type: 'BANK' | 'CREDIT';
  subtype: string;
  number?: string | null;
  name: string;
  marketingName?: string | null;
  balance: number;
  currencyCode: string;
  updatedAt?: string;
  bankData?: {
    closingBalance?: number | null;
    automaticallyInvestedBalance?: number | null;
  } | null;
  creditData?: {
    level?: string | null;
    brand?: string | null;
    balanceCloseDate?: string | null;
    balanceDueDate?: string | null;
    availableCreditLimit?: number | null;
    creditLimit?: number | null;
    minimumPayment?: number | null;
    status?: string | null;
  } | null;
}

export interface PluggyBillResponse {
  id: string;
  dueDate: string;
  billClosingDate?: string | null;
  totalAmount: number;
  totalAmountCurrencyCode?: string;
  minimumPaymentAmount?: number | null;
  allowsInstallments?: boolean;
  payments?: Array<{
    id: string;
    amount: number;
    paymentDate?: string;
    valueType?: string;
  }>;
}

export interface PluggyTransactionResponse {
  id: string;
  accountId: string;
  description: string;
  descriptionRaw?: string | null;
  currencyCode: string;
  amount: number;
  date: string;
  type: 'DEBIT' | 'CREDIT';
  status: 'POSTED' | 'PENDING';
  category?: string | null;
  categoryId?: string | null;
  operationType?: string | null;
  providerId?: string | null;
  paymentData?: {
    payer?: {
      name?: string | null;
      documentNumber?: { type?: string; value?: string | null } | null;
    } | null;
    receiver?: {
      name?: string | null;
      documentNumber?: { type?: string; value?: string | null } | null;
    } | null;
    paymentMethod?: string | null;
    reason?: string | null;
  } | null;
  creditCardMetadata?: {
    installmentNumber?: number | null;
    totalInstallments?: number | null;
    purchaseDate?: string | null;
    cardNumber?: string | null;
    billId?: string | null;
    billForecastDate?: string | null;
    paymentType?: string | null;
    billPostDate?: string | null;
  } | null;
  merchant?: {
    name?: string | null;
    businessName?: string | null;
    cnpj?: string | null;
    category?: string | null;
  } | null;
}

export interface PluggyInvestmentResponse {
  id: string;
  itemId: string;
  name: string;
  code?: string | null;
  type: string;
  subtype?: string | null;
  balance: number;
  amountOriginal?: number | null;
  amountProfit?: number | null;
  annualRate?: number | null;
  status: string;
  date?: string | null;
}

export class PluggyClient {
  private readonly baseUrl = 'https://api.pluggy.ai';
  private readonly clientId: string;
  private readonly clientSecret: string;
  private cachedApiKey: string | null = null;
  private apiKeyExpiresAt = 0;

  constructor(clientId: string, clientSecret: string) {
    this.clientId = clientId;
    this.clientSecret = clientSecret;
  }

  private async authenticate(): Promise<string> {
    const now = Date.now();
    // Pluggy apiKey is valid for 2 hours; refresh with 10 min margin
    if (this.cachedApiKey && now < this.apiKeyExpiresAt) {
      return this.cachedApiKey;
    }

    const res = await fetch(`${this.baseUrl}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: this.clientId,
        clientSecret: this.clientSecret,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Pluggy auth failed (${res.status}): ${text || res.statusText}`);
    }

    const data = (await res.json()) as { apiKey?: string };
    if (!data.apiKey) {
      throw new Error('Pluggy auth response missing apiKey');
    }

    this.cachedApiKey = data.apiKey;
    this.apiKeyExpiresAt = now + 110 * 60 * 1000;
    return data.apiKey;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const apiKey = await this.authenticate();
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': apiKey,
        ...(init?.headers || {}),
      },
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Pluggy API ${path} failed (${res.status}): ${text || res.statusText}`);
    }

    return (await res.json()) as T;
  }

  async getItem(itemId: string): Promise<PluggyItemResponse> {
    return this.request<PluggyItemResponse>(`/items/${encodeURIComponent(itemId)}`);
  }

  async triggerItemUpdate(itemId: string): Promise<PluggyItemResponse> {
    return this.request<PluggyItemResponse>(`/items/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
  }

  async listAccounts(itemId: string): Promise<PluggyAccountResponse[]> {
    const all: PluggyAccountResponse[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      const data = await this.request<{
        results: PluggyAccountResponse[];
        totalPages?: number;
      }>(`/accounts?itemId=${encodeURIComponent(itemId)}&page=${page}&pageSize=500`);
      all.push(...(data.results || []));
      totalPages = data.totalPages || 1;
      page += 1;
    }

    return all;
  }

  async listBills(accountId: string): Promise<PluggyBillResponse[]> {
    const all: PluggyBillResponse[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      const data = await this.request<{
        results: PluggyBillResponse[];
        totalPages?: number;
      }>(`/bills?accountId=${encodeURIComponent(accountId)}&page=${page}&pageSize=500`);
      all.push(...(data.results || []));
      totalPages = data.totalPages || 1;
      page += 1;
    }

    return all;
  }

  /**
   * Cursor-paginated /v2/transactions.
   * Uses a +90 days future window by default so Open Finance scheduled payments
   * and future credit card installments (e.g., Mercado Pago, BTG) are fetched cleanly.
   */
  async listTransactions(
    accountId: string,
    options?: { dateFrom?: string; dateTo?: string }
  ): Promise<PluggyTransactionResponse[]> {
    const now = new Date();
    const defaultFrom = new Date(now);
    defaultFrom.setMonth(defaultFrom.getMonth() - 12);
    const defaultTo = new Date(now);
    defaultTo.setDate(defaultTo.getDate() + 90);

    const dateFrom = options?.dateFrom || defaultFrom.toISOString().slice(0, 10);
    const dateTo = options?.dateTo || defaultTo.toISOString().slice(0, 10);

    const all: PluggyTransactionResponse[] = [];
    let query = `?accountId=${encodeURIComponent(accountId)}&dateFrom=${encodeURIComponent(dateFrom)}&dateTo=${encodeURIComponent(dateTo)}`;
    let safetyPages = 0;

    while (query && safetyPages < 40) {
      const data = await this.request<{
        results: PluggyTransactionResponse[];
        next: string | null;
      }>(`/v2/transactions${query}`);

      all.push(...(data.results || []));
      query = data.next || '';
      safetyPages += 1;
    }

    return all;
  }

  async listInvestments(itemId: string): Promise<PluggyInvestmentResponse[]> {
    const all: PluggyInvestmentResponse[] = [];
    let query = `?itemId=${encodeURIComponent(itemId)}`;
    let safetyPages = 0;

    while (query && safetyPages < 20) {
      const data = await this.request<{
        results: PluggyInvestmentResponse[];
        next: string | null;
      }>(`/v2/investments${query}`);

      all.push(...(data.results || []));
      query = data.next || '';
      safetyPages += 1;
    }

    return all;
  }
}
