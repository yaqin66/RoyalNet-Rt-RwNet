const API_BASE: string = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const PORTAL_TOKEN_KEY = 'royalnet_portal_token';
const AGENT_TOKEN_KEY = 'royalnet_agent_token';

let accessToken: string | null = null;
let customerAccessToken: string | null =
  typeof window !== 'undefined' ? localStorage.getItem(PORTAL_TOKEN_KEY) : null;
let restorePromise: Promise<AuthUser | null> | null = null;
let agentAccessToken: string | null =
  typeof window !== 'undefined' ? localStorage.getItem(AGENT_TOKEN_KEY) : null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setCustomerAccessToken(token: string | null): void {
  customerAccessToken = token;
  if (typeof window !== 'undefined') {
    if (token) {
      localStorage.setItem(PORTAL_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(PORTAL_TOKEN_KEY);
    }
  }
}

export function getCustomerAccessToken(): string | null {
  if (!customerAccessToken && typeof window !== 'undefined') {
    customerAccessToken = localStorage.getItem(PORTAL_TOKEN_KEY);
  }
  return customerAccessToken;
}

export function setAgentAccessToken(token: string | null): void {
  agentAccessToken = token;
  if (typeof window !== 'undefined') {
    if (token) {
      localStorage.setItem(AGENT_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AGENT_TOKEN_KEY);
    }
  }
}

export function getAgentAccessToken(): string | null {
  if (!agentAccessToken && typeof window !== 'undefined') {
    agentAccessToken = localStorage.getItem(AGENT_TOKEN_KEY);
  }
  return agentAccessToken;
}

export interface ApiErrorBody {
  readonly code: string;
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

export interface WaGatewayConfig {
  provider: string;
  api_url: string;
  api_token: string;
  sender_phone: string | null;
  portal_base_url: string;
  is_enabled: boolean;
  auto_remind_h3: boolean;
  auto_remind_due: boolean;
  auto_notify_paid: boolean;
  auto_notify_isolate: boolean;
  reminder_hour: number;
  tpl_reminder_h3: string;
  tpl_reminder_due: string;
  tpl_payment_paid: string;
  tpl_isolated: string;
}

export interface WaOutboxLogItem {
  id: string;
  customer_id: string | null;
  invoice_id: string | null;
  event_type: string;
  recipient_phone: string;
  recipient_name: string;
  message_body: string;
  status: string;
  provider_response: string | null;
  sent_at: string;
}

export type ExpenseCategory =
  | 'bandwidth'
  | 'electricity'
  | 'material'
  | 'salary'
  | 'maintenance'
  | 'other';

export interface OperationalExpenseItem {
  id: string;
  expense_code: string;
  expense_date: string;
  category: ExpenseCategory;
  title: string;
  vendor_name: string | null;
  amount: number;
  payment_method: string;
  notes: string | null;
  created_at: string;
}

export interface ProfitLossReportData {
  month: string;
  summary: {
    grossRevenue: number;
    paidInvoiceCount: number;
    unpaidReceivable: number;
    unpaidInvoiceCount: number;
    totalOpex: number;
    agentCommissionTotal: number;
    totalExpenses: number;
    netProfit: number;
    profitMarginPct: number;
    activeCustomers: number;
    arpu: number;
  };
  categoryBreakdown: Array<{ category: ExpenseCategory; total: number }>;
  monthlyTrend: Array<{
    month: string;
    revenue: number;
    opex: number;
    netProfit: number;
  }>;
}

export interface InventoryStockItem {
  id: string;
  item_code: string;
  category: string;
  item_name: string;
  brand_model: string | null;
  serial_number: string | null;
  mac_address: string | null;
  qty: number;
  uom: string;
  unit_price: number;
  total_price: number;
  status: string;
  assigned_customer_code: string | null;
  notes: string | null;
  created_at: string;
}

export const inventoryStockApi = {
  list: async (params?: { search?: string; status?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await request<{
      data: {
        items: InventoryStockItem[];
        summary: { totalItems: number; totalUnits: number; totalAssetValue: number };
      };
    }>(`/inventory/stock-items${suffix}`);
    return res.data;
  },

  create: async (data: {
    category: string;
    itemName: string;
    brandModel?: string;
    serialNumber?: string;
    macAddress?: string;
    qty: number;
    uom: string;
    unitPrice: number;
    status?: string;
    assignedCustomerCode?: string;
    notes?: string;
  }) => {
    const res = await request<{ data: InventoryStockItem }>('/inventory/stock-items', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },

  update: async (
    id: string,
    data: {
      category: string;
      itemName: string;
      brandModel?: string;
      serialNumber?: string;
      macAddress?: string;
      qty: number;
      uom: string;
      unitPrice: number;
      status?: string;
      assignedCustomerCode?: string;
      notes?: string;
    },
  ) => {
    const res = await request<{ data: InventoryStockItem }>(`/inventory/stock-items/${id}`, {
      method: 'PUT',
      body: data,
    });
    return res.data;
  },

  delete: async (id: string) => {
    return request(`/inventory/stock-items/${id}`, { method: 'DELETE' });
  },
};

export const financeApi = {
  getProfitLoss: async (month: string) => {
    const res = await request<{ data: ProfitLossReportData }>(
      `/finance/profit-loss?month=${encodeURIComponent(month)}`,
    );
    return res.data;
  },

  listExpenses: async (month: string) => {
    const res = await request<{ data: OperationalExpenseItem[] }>(
      `/finance/expenses?month=${encodeURIComponent(month)}`,
    );
    return res.data;
  },

  createExpense: async (data: {
    expenseDate: string;
    category: ExpenseCategory;
    title: string;
    vendorName?: string;
    amount: number;
    paymentMethod?: string;
    notes?: string;
  }) => {
    const res = await request<{ data: OperationalExpenseItem }>('/finance/expenses', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },

  updateExpense: async (
    id: string,
    data: {
      expenseDate: string;
      category: ExpenseCategory;
      title: string;
      vendorName?: string;
      amount: number;
      paymentMethod?: string;
      notes?: string;
    },
  ) => {
    const res = await request<{ data: OperationalExpenseItem }>(`/finance/expenses/${id}`, {
      method: 'PUT',
      body: data,
    });
    return res.data;
  },

  deleteExpense: async (id: string) => {
    return request(`/finance/expenses/${id}`, { method: 'DELETE' });
  },
};

export const whatsappApi = {
  getConfig: async () => {
    const res = await request<{ data: WaGatewayConfig }>('/whatsapp/config');
    return res.data;
  },

  saveConfig: async (data: Partial<WaGatewayConfig>) => {
    const res = await request<{ data: WaGatewayConfig }>('/whatsapp/config', {
      method: 'PUT',
      body: data,
    });
    return res.data;
  },

  listLogs: async () => {
    const res = await request<{ data: WaOutboxLogItem[] }>('/whatsapp/logs');
    return res.data;
  },

  sendTest: async (phone: string, message: string) => {
    const res = await request<{ data: { sent: boolean; status: string; detail: string } }>(
      '/whatsapp/test',
      {
        method: 'POST',
        body: { phone, message },
      },
    );
    return res.data;
  },

  runRemindersNow: async () => {
    const res = await request<{ data: { h3Sent: number; dueSent: number } }>(
      '/whatsapp/run-reminders',
      {
        method: 'POST',
      },
    );
    return res.data;
  },
};

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = body.code;
    this.details = body.details;
  }
}

interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly body?: unknown;
  readonly skipAuthRetry?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options);

  if (
    response.status === 401 &&
    options.skipAuthRetry !== true &&
    !path.startsWith('/portal/') &&
    !path.startsWith('/agent-portal/')
  ) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return parse<T>(await send(path, { ...options, skipAuthRetry: true }));
    }
  }

  return parse<T>(response);
}

const request = apiRequest;

function send(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = path.startsWith('/portal/')
    ? getCustomerAccessToken()
    : path.startsWith('/agent-portal/')
      ? getAgentAccessToken()
      : accessToken;
  if (token !== null) headers['Authorization'] = `Bearer ${token}`;

  return fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const json: unknown = text === '' ? null : (JSON.parse(text) as unknown);

  if (!response.ok) {
    const body = json as { error?: ApiErrorBody } | null;
    throw new ApiRequestError(
      response.status,
      body?.error ?? { code: 'E_UNKNOWN', message: 'Terjadi kesalahan' },
    );
  }

  return json as T;
}

async function tryRefresh(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!response.ok) {
      accessToken = null;
      return false;
    }
    const body = (await response.json()) as { accessToken: string };
    accessToken = body.accessToken;
    return true;
  } catch {
    accessToken = null;
    return false;
  }
}

export interface AuthUser {
  readonly publicId: string;
  readonly username: string;
  readonly fullName: string;
  readonly role: string;
  readonly roleCode: string | null;
  readonly permissions: readonly string[];
}

export interface LoginResponse {
  readonly accessToken: string;
  readonly accessTokenExpiresIn: number;
  readonly user: AuthUser;
}

export const authApi = {
  login: async (username: string, password: string): Promise<LoginResponse> => {
    const result = await request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { username, password },
      skipAuthRetry: true,
    });
    accessToken = result.accessToken;
    return result;
  },

  logout: async (): Promise<void> => {
    try {
      await request<void>('/auth/logout', { method: 'POST', skipAuthRetry: true });
    } finally {
      accessToken = null;
    }
  },

  me: (): Promise<{ user: AuthUser }> => request<{ user: AuthUser }>('/auth/me'),

  restore: (): Promise<AuthUser | null> => {
    if (restorePromise !== null) return restorePromise;

    restorePromise = (async () => {
      const refreshed = await tryRefresh();
      if (!refreshed) return null;
      try {
        const result = await request<{ user: AuthUser }>('/auth/me');
        return result.user;
      } catch {
        accessToken = null;
        return null;
      }
    })().finally(() => {
      restorePromise = null;
    });

    return restorePromise;
  },
};

export interface ServicePlan {
  readonly id: string;
  readonly kode: string;
  readonly nama: string;
  readonly serviceType: string;
  readonly speedDownKbps: number;
  readonly speedUpKbps: number;
  readonly mikrotikProfileName: string;
  readonly monthlyPriceIdr: string;
  readonly installationFeeIdr: string;
  readonly taxRatePercent: string;
  readonly isActive: boolean;
  readonly sortOrder: number;
}

export interface CustomerSummary {
  readonly id: string;
  readonly publicId: string;
  readonly customerCode: string;
  readonly fullName: string;
  readonly phone: string;
  readonly email: string | null;
  readonly pppoeUsername: string | null;
  readonly serviceType: string;
  readonly planId: string | null;
  readonly planKode: string | null;
  readonly planNama: string | null;
  readonly planPriceIdr: string;
  readonly networkRouterId?: string | null;
  readonly customerStatus: string;
  readonly isolateStatus: string;
  readonly subscriptionStartDate: string | null;
  readonly subscriptionEndDate: string | null;
  readonly balanceIdr: string;
  readonly lastRxPowerDbm: string | null;
  readonly lastOpticalStatus: string;
  readonly address: string | null;
  readonly createdAt: string;
}

export const plansApi = {
  list: async (params?: { serviceType?: string; isActive?: boolean }): Promise<ServicePlan[]> => {
    const query = new URLSearchParams();
    if (params?.serviceType) query.set('serviceType', params.serviceType);
    if (params?.isActive !== undefined) query.set('isActive', String(params.isActive));
    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await request<{ data: ServicePlan[] }>(`/service-plans${qs}`);
    return res.data;
  },

  getById: async (id: string): Promise<ServicePlan> => {
    const res = await request<{ data: ServicePlan }>(`/service-plans/${id}`);
    return res.data;
  },

  create: async (data: {
    kode: string;
    nama: string;
    serviceType: string;
    speedDownKbps: number;
    speedUpKbps: number;
    mikrotikProfileName: string;
    monthlyPriceIdr: string | number;
    installationFeeIdr?: string | number;
    taxRatePercent?: number;
    sortOrder?: number;
  }): Promise<ServicePlan> => {
    const res = await request<{ data: ServicePlan }>('/service-plans', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },

  toggleActive: async (id: string, isActive: boolean): Promise<ServicePlan> => {
    const res = await request<{ data: ServicePlan }>(`/service-plans/${id}/active`, {
      method: 'PATCH',
      body: { isActive },
    });
    return res.data;
  },

  update: async (
    id: string,
    data: {
      nama: string;
      speedDownKbps: number;
      speedUpKbps: number;
      mikrotikProfileName: string;
      monthlyPriceIdr: string | number;
      installationFeeIdr?: string | number;
      taxRatePercent?: number;
      sortOrder?: number;
    },
  ): Promise<ServicePlan> => {
    const res = await request<{ data: ServicePlan }>(`/service-plans/${id}`, {
      method: 'PUT',
      body: data,
    });
    return res.data;
  },

  delete: async (id: string): Promise<{ success: boolean; message: string }> => {
    const res = await request<{ data: { success: boolean; message: string } }>(`/service-plans/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  },
};

export const customersApi = {
  list: async (params?: {
    search?: string;
    status?: string;
    isolateStatus?: string;
    planId?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ data: CustomerSummary[]; total: number; limit: number; offset: number }> => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.isolateStatus) query.set('isolateStatus', params.isolateStatus);
    if (params?.planId) query.set('planId', params.planId);
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.offset) query.set('offset', String(params.offset));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ data: CustomerSummary[]; total: number; limit: number; offset: number }>(
      `/customers${qs}`,
    );
  },

  getById: async (id: string): Promise<CustomerSummary> => {
    const res = await request<{ data: CustomerSummary }>(`/customers/${id}`);
    return res.data;
  },

  create: async (data: {
    customerCode?: string;
    fullName: string;
    phone: string;
    email?: string;
    serviceType?: string;
    planId: string;
    pppoeUsername?: string;
    pppoePassword?: string;
    address?: string;
    networkRouterId?: string;
    agentId?: string;
    subscriptionEndDate?: string;
  }): Promise<{
    publicId: string;
    customerCode: string;
    portalPassword?: string;
    subscriptionEndDate?: string;
    isolateDate?: string;
    invoiceNumber?: string;
    agentCommissionIdr?: string;
  }> => {
    const res = await request<{
      data: {
        publicId: string;
        customerCode: string;
        portalPassword?: string;
        subscriptionEndDate?: string;
        isolateDate?: string;
        invoiceNumber?: string;
        agentCommissionIdr?: string;
      };
    }>('/customers', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },

  update: async (
    id: string,
    data: {
      fullName: string;
      phone: string;
      email?: string;
      planId: string;
      pppoeUsername?: string;
      pppoePassword?: string;
      address?: string;
      networkRouterId?: string;
      subscriptionEndDate?: string;
    },
  ): Promise<CustomerSummary> => {
    const res = await request<{ data: CustomerSummary }>(`/customers/${id}`, {
      method: 'PUT',
      body: data,
    });
    return res.data;
  },

  updateStatus: async (
    publicId: string,
    status: string,
  ): Promise<{ publicId: string; status: string }> => {
    const res = await request<{ data: { publicId: string; status: string } }>(
      `/customers/${publicId}/status`,
      {
        method: 'PATCH',
        body: { status },
      },
    );
    return res.data;
  },

  delete: async (id: string): Promise<{ success: boolean; message: string }> => {
    const res = await request<{ data: { success: boolean; message: string } }>(
      `/customers/${id}`,
      {
        method: 'DELETE',
      },
    );
    return res.data;
  },
};

export interface InvoiceSummary {
  readonly id: string;
  readonly invoiceNumber: string;
  readonly customerId: string;
  readonly customerCode: string;
  readonly customerNameSnapshot: string;
  readonly invoiceType: string;
  readonly billingPeriodStart: string | null;
  readonly billingPeriodEnd: string | null;
  readonly issueDate: string;
  readonly dueDate: string;
  readonly totalIdr: string;
  readonly paidAmountIdr: string;
  readonly paymentMethod: string | null;
  readonly uniqueCode: number | null;
  readonly invoiceStatus: string;
  readonly isRenewal: boolean;
  readonly paidAt: string | null;
  readonly createdAt: string;
}

export const invoicesApi = {
  list: async (params?: {
    customerId?: string;
    status?: string;
    invoiceType?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ data: InvoiceSummary[]; total: number; limit: number; offset: number }> => {
    const query = new URLSearchParams();
    if (params?.customerId) query.set('customerId', params.customerId);
    if (params?.status) query.set('status', params.status);
    if (params?.invoiceType) query.set('invoiceType', params.invoiceType);
    if (params?.search) query.set('search', params.search);
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.offset) query.set('offset', String(params.offset));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ data: InvoiceSummary[]; total: number; limit: number; offset: number }>(
      `/invoices${qs}`,
    );
  },

  runAutoIsolir: async (): Promise<{
    checked: number;
    suspendedCount: number;
    failedCount: number;
  }> => {
    const res = await request<{
      data: { checked: number; suspendedCount: number; failedCount: number };
    }>('/invoices/auto-isolir/run', { method: 'POST', body: {} });
    return res.data;
  },

  getByNumber: async (number: string): Promise<InvoiceSummary> => {
    const res = await request<{ data: InvoiceSummary }>(`/invoices/${number}`);
    return res.data;
  },

  issue: async (data: {
    customerPublicId: string;
    invoiceType: 'monthly' | 'installation' | 'prorate';
    periodStart: string;
    periodEnd: string;
    paymentMethod?: string;
    notes?: string;
  }): Promise<InvoiceSummary> => {
    const res = await request<{ data: InvoiceSummary }>('/invoices', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },

  cancel: async (id: string, reason: string): Promise<InvoiceSummary> => {
    const res = await request<{ data: InvoiceSummary }>(`/invoices/${id}/cancel`, {
      method: 'PATCH',
      body: { reason },
    });
    return res.data;
  },
};

export interface PaymentSummary {
  readonly id: string;
  readonly paymentReference: string;
  readonly invoiceId: string | null;
  readonly invoiceNumber: string | null;
  readonly customerId: string | null;
  readonly customerCode: string | null;
  readonly customerName: string | null;
  readonly provider: string;
  readonly paymentMethod: string;
  readonly providerTransactionId: string | null;
  readonly amountIdr: string;
  readonly adminFeeIdr: string;
  readonly uniqueCode: number | null;
  readonly senderBank: string | null;
  readonly senderName: string | null;
  readonly senderBankRef: string | null;
  readonly paymentStatus: string;
  readonly signatureValid: boolean;
  readonly receivedAt: string;
  readonly settledAt: string | null;
  readonly reconciledAt: string | null;
}

export interface PaymentWebhookOutcome {
  readonly status: 'APPLIED' | 'DUPLICATE' | 'SETTLED_UNALLOCATED';
  readonly paymentId: string | null;
  readonly invoiceId: string | null;
  readonly invoiceStatus: 'paid' | 'partial' | 'overpaid' | null;
  readonly customerId: string | null;
  readonly renewalApplied: boolean;
  readonly unisolated: boolean;
  readonly commissionInvoiceId: string | null;
  readonly remainingAmountIdr: string;
  readonly overpaidAmountIdr: string;
  readonly queuedActions: string[];
}

export const paymentsApi = {
  list: async (params?: {
    provider?: string;
    status?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ data: PaymentSummary[]; total: number; limit: number; offset: number }> => {
    const query = new URLSearchParams();
    if (params?.provider) query.set('provider', params.provider);
    if (params?.status) query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.offset) query.set('offset', String(params.offset));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ data: PaymentSummary[]; total: number; limit: number; offset: number }>(
      `/payments${qs}`,
    );
  },

  recordManual: async (data: {
    invoiceNumber: string;
    amountIdr: string | number;
    provider?: 'manual_cash' | 'manual_bank';
    senderBank?: string;
    senderName?: string;
    externalRef?: string;
  }): Promise<PaymentWebhookOutcome> => {
    const res = await request<{ data: PaymentWebhookOutcome }>('/payments/manual', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },
};

export interface SuspensionCustomerSummary {
  readonly id: string;
  readonly customerCode: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly pppoeUsername: string | null;
  readonly isolateStatus: string;
  readonly isolatedAt: string | null;
  readonly isolationMethod: string | null;
  readonly promiseToPayDate: string | null;
  readonly promiseToPayUntil: string | null;
  readonly promiseToPayCount: number;
  readonly planName: string | null;
  readonly planPrice: string | null;
}

export interface SpeedBoostSummary {
  readonly id: string;
  readonly customerId: string;
  readonly customerCode: string;
  readonly fullName: string;
  readonly pppoeUsername: string | null;
  readonly baseProfileName: string;
  readonly boostProfileName: string;
  readonly boostType: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly boostStatus: string;
  readonly notes: string | null;
}

export interface InterfaceTrafficSummary {
  readonly interfaceName: string;
  readonly rxBps: string;
  readonly txBps: string;
}

export interface PppSecretSummary {
  readonly username: string;
  readonly profile: string;
  readonly disabled: boolean;
  readonly callerIdMac: string | null;
}

export interface PppActiveSessionSummary {
  readonly id: string;
  readonly username: string;
  readonly service: string;
  readonly callerIdMac: string | null;
  readonly address: string | null;
  readonly uptime: string;
  readonly bytesIn: string;
  readonly bytesOut: string;
}

export interface RouterInterfaceTelemetrySummary {
  readonly name: string;
  readonly type: string | null;
  readonly running: boolean;
  readonly rxBps: string;
  readonly txBps: string;
  readonly rxDrop: number;
  readonly txDrop: number;
  readonly crcError: number;
}

export interface RouterTelemetrySummary {
  readonly routerId: string;
  readonly kode: string;
  readonly host: string;
  readonly apiPort: number;
  readonly cpuLoadPct: number;
  readonly cpuCount: number;
  readonly totalMemoryBytes: string;
  readonly freeMemoryBytes: string;
  readonly totalHddBytes: string;
  readonly freeHddBytes: string;
  readonly uptime: string;
  readonly boardTempC: number | null;
  readonly voltageV: number | null;
  readonly collectedAt: string;
  readonly interfaces: readonly RouterInterfaceTelemetrySummary[];
}

export interface OltOnuTelemetrySummary {
  readonly id: string;
  readonly ponPort: string;
  readonly onuIndex: string;
  readonly onuSerial: string | null;
  readonly customerCode: string | null;
  readonly customerName: string | null;
  readonly onuStatus: string;
  readonly rxPowerDbm: number | null;
  readonly txPowerDbm: number | null;
  readonly distanceM: number | null;
}

export interface NetworkRouterSummary {
  readonly id: string;
  readonly kode: string;
  readonly nama: string;
  readonly routerRole: string;
  readonly host: string;
  readonly apiPort: number;
  readonly useTls: boolean;
  readonly apiUsername: string;
  readonly apiPasswordRef: string;
  readonly model: string | null;
  readonly rosVersion: string | null;
  readonly rateLimitPerSec: number;
  readonly maxConcurrentJobs: number;
  readonly minWriteIntervalMs: number;
  readonly isMaster: boolean;
  readonly isActive: boolean;
  readonly lastSeenAt: string | null;
  readonly lastCpuLoadPct: number | null;
  readonly healthStatus: string;
}

export interface OutboxEventItem {
  readonly id: string;
  readonly eventId: string;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly eventType: string;
  readonly queueName: string | null;
  readonly dedupeKey: string | null;
  readonly publishState: string;
  readonly attempts: number;
  readonly availableAt: string;
  readonly publishedAt: string | null;
  readonly lastError: string | null;
  readonly createdAt: string;
}

export interface OutboxSummaryCounts {
  readonly pending: number;
  readonly processing: number;
  readonly published: number;
  readonly failed: number;
  readonly skipped: number;
}

export interface NetworkActionJobItem {
  readonly id: string;
  readonly jobRef: string;
  readonly actionType: string;
  readonly customerId: string | null;
  readonly customerCode: string | null;
  readonly customerName: string | null;
  readonly routerKode: string | null;
  readonly targetProfile: string | null;
  readonly previousProfile: string | null;
  readonly idempotencyKey: string | null;
  readonly actionStatus: string;
  readonly source: string;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly errorMessage: string | null;
  readonly scheduledAt: string;
  readonly finishedAt: string | null;
}

export interface CdataOnuItem {
  readonly ponPort: string;
  readonly onuId: number;
  readonly onuName: string;
  readonly description: string;
  readonly vendor: string;
  readonly model: string;
  readonly serialNumber: string;
  readonly swVersion: string;
  readonly hwVersion: string;
  readonly status: 'online' | 'los' | 'dying_gasp' | 'offline';
  readonly runningState: number;
  readonly rxPowerDbm: number | null;
  readonly txPowerDbm: number | null;
  readonly opticalStatus: 'ok' | 'warning' | 'critical' | 'los' | 'unknown';
  readonly lastDownCause: number;
  readonly lastDownCauseLabel: string;
  readonly onlineDurationSeconds: number;
  readonly lastDownAt: string | null;
  readonly lastUpAt: string | null;
  readonly lineProfile: string;
  readonly serviceProfile: string;
}

export const networkApi = {
  listRouters: async (): Promise<{ data: NetworkRouterSummary[] }> => {
    return request<{ data: NetworkRouterSummary[] }>('/network/routers');
  },

  getRouterTelemetry: async (routerId: string): Promise<{ data: RouterTelemetrySummary }> => {
    return request<{ data: RouterTelemetrySummary }>(
      `/network/routers/${encodeURIComponent(routerId)}/telemetry`,
    );
  },

  listOltOnus: async (oltId: string): Promise<{ data: OltOnuTelemetrySummary[] }> => {
    return request<{ data: OltOnuTelemetrySummary[] }>(
      `/network/olts/${encodeURIComponent(oltId)}/onus`,
    );
  },

  rebootOltOnu: async (
    oltId: string,
    onuId: string,
  ): Promise<{ queued: boolean; onuId: string }> => {
    const res = await request<{ data: { queued: boolean; onuId: string } }>(
      `/network/olts/${encodeURIComponent(oltId)}/onus/${encodeURIComponent(onuId)}/reboot`,
      { method: 'POST', body: {} },
    );
    return res.data;
  },

  listOutbox: async (params?: {
    state?: string;
    queueName?: string;
    limit?: number;
  }): Promise<{ data: OutboxEventItem[]; total: number; summary: OutboxSummaryCounts }> => {
    const query = new URLSearchParams();
    if (params?.state) query.set('state', params.state);
    if (params?.queueName) query.set('queueName', params.queueName);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ data: OutboxEventItem[]; total: number; summary: OutboxSummaryCounts }>(
      `/network/outbox${qs}`,
    );
  },

  listJobs: async (params?: {
    status?: string;
    actionType?: string;
    limit?: number;
  }): Promise<{ data: NetworkActionJobItem[]; total: number }> => {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.actionType) query.set('actionType', params.actionType);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<{ data: NetworkActionJobItem[]; total: number }>(`/network/jobs${qs}`);
  },

  publishOnce: async (): Promise<{
    claimed: number;
    published: number;
    retried: number;
    deadLettered: number;
  }> => {
    const res = await request<{
      data: { claimed: number; published: number; retried: number; deadLettered: number };
    }>('/network/outbox/publish-once', { method: 'POST', body: {} });
    return res.data;
  },

  toggleRouterActive: async (routerId: string, isActive: boolean): Promise<NetworkRouterSummary> => {
    const res = await request<{ data: NetworkRouterSummary }>(
      `/network/routers/${routerId}/active`,
      {
        method: 'PATCH',
        body: { isActive },
      },
    );
    return res.data;
  },

  enqueueProbe: async (routerId: string): Promise<{ dedupeKey: string; eventType: string }> => {
    const res = await request<{ data: { dedupeKey: string; eventType: string } }>(
      `/network/routers/${routerId}/probe`,
      { method: 'POST', body: {} },
    );
    return res.data;
  },

  enqueueAction: async (data: {
    customerId: string | number;
    actionType: 'isolate' | 'unisolate' | 'provision' | 'mac_bind';
    macAddress?: string;
  }): Promise<{ dedupeKey: string; eventType: string }> => {
    const res = await request<{ data: { dedupeKey: string; eventType: string } }>(
      '/network/actions',
      { method: 'POST', body: data },
    );
    return res.data;
  },

  listPppSecrets: async (routerId: string): Promise<PppSecretSummary[]> => {
    const res = await request<{ data: PppSecretSummary[] }>(
      `/network/routers/${routerId}/ppp-secrets`,
    );
    return res.data;
  },

  listPppActive: async (routerId: string): Promise<PppActiveSessionSummary[]> => {
    const res = await request<{ data: PppActiveSessionSummary[] }>(
      `/network/routers/${routerId}/ppp-active`,
    );
    return res.data;
  },

  kickPppActive: async (routerId: string, username: string): Promise<{ kicked: boolean }> => {
    return request<{ kicked: boolean }>(`/network/routers/${routerId}/ppp-active/kick`, {
      method: 'POST',
      body: { username },
    });
  },

  getInterfaceTraffic: async (
    routerId: string,
    interfaceName: string,
  ): Promise<{ data: InterfaceTrafficSummary }> => {
    return request<{ data: InterfaceTrafficSummary }>(
      `/network/routers/${routerId}/traffic/${encodeURIComponent(interfaceName)}`,
    );
  },

  listSuspensions: async (): Promise<SuspensionCustomerSummary[]> => {
    const res = await request<{ data: SuspensionCustomerSummary[] }>('/network/suspensions');
    return res.data;
  },

  grantPromiseToPay: async (data: {
    customerId: string | number;
    promiseDate: string;
    notes?: string;
  }): Promise<{ success: boolean; unisolatedUntil: string }> => {
    return request<{ success: boolean; unisolatedUntil: string }>(
      '/network/suspensions/promise-to-pay',
      {
        method: 'POST',
        body: data,
      },
    );
  },

  manualIsolate: async (data: {
    customerId: string | number;
    reason?: string;
  }): Promise<{ success: boolean }> => {
    return request<{ success: boolean }>('/network/suspensions/isolate', {
      method: 'POST',
      body: data,
    });
  },

  listSpeedBoosts: async (): Promise<SpeedBoostSummary[]> => {
    const res = await request<{ data: SpeedBoostSummary[] }>('/network/speed-boosts');
    return res.data;
  },

  createSpeedBoost: async (data: {
    customerId: string | number;
    boostProfileName: string;
    durationHours: number;
    notes?: string;
  }): Promise<{ boostId: string; endsAt: string }> => {
    return request<{ boostId: string; endsAt: string }>('/network/speed-boosts', {
      method: 'POST',
      body: data,
    });
  },

  cancelSpeedBoost: async (boostId: string | number): Promise<{ success: boolean }> => {
    return request<{ success: boolean }>(`/network/speed-boosts/${boostId}/cancel`, {
      method: 'POST',
      body: {},
    });
  },
};

export interface OpticalPointSummary {
  readonly id: string;
  readonly kode: string;
  readonly nama: string;
  readonly pointType: string;
  readonly portCapacity: number;
  readonly portUsed: number;
  readonly portReserved: number;
  readonly portFree: number;
  readonly status: string;
  readonly latitude: string | null;
  readonly longitude: string | null;
  readonly allowNewRegistration: boolean;
}

export interface RegistrationLeadSummary {
  readonly id: string;
  readonly leadNumber: string;
  readonly fullName: string;
  readonly phone: string;
  readonly address: string | null;
  readonly latitude: string | null;
  readonly longitude: string | null;
  readonly odpKode: string | null;
  readonly distanceToOdpM: string | null;
  readonly assignStatus: string;
  readonly waitingSince: string | null;
  readonly createdAt: string;
}

export const gisApi = {
  listOpticalPoints: async (): Promise<{ data: OpticalPointSummary[] }> => {
    return request<{ data: OpticalPointSummary[] }>('/gis/optical-points');
  },
  listLeads: async (): Promise<{ data: RegistrationLeadSummary[] }> => {
    return request<{ data: RegistrationLeadSummary[] }>('/gis/leads');
  },
  selfRegister: async (data: {
    fullName: string;
    phone: string;
    address?: string;
    latitude: number;
    longitude: number;
  }): Promise<{
    lead: RegistrationLeadSummary;
    assignedOdp: OpticalPointSummary | null;
    workOrderNumber: string | null;
  }> => {
    const res = await request<{
      data: {
        lead: RegistrationLeadSummary;
        assignedOdp: OpticalPointSummary | null;
        workOrderNumber: string | null;
      };
    }>('/gis/self-registration', { method: 'POST', body: data });
    return res.data;
  },

  getTopology: async () => {
    const res = await request<{
      data: {
        servers: Array<{
          id: string;
          kode: string;
          nama: string;
          alamat: string | null;
          latitude: number;
          longitude: number;
          isOnline: boolean;
        }>;
        nodes: Array<{
          id: string;
          kode: string;
          nama: string;
          nodeType: 'ODC' | 'ODP';
          parentKode: string | null;
          oltKode: string;
          ponPort: string;
          latitude: number;
          longitude: number;
          totalPorts: number;
          usedPorts: number;
          address: string;
          status: string;
          isOnline: boolean;
          routePath: [number, number][] | null;
        }>;
        customers: Array<{
          id: string;
          customerCode: string;
          fullName: string;
          pppoeUsername: string | null;
          customerStatus: string;
          isolateStatus: string;
          opticalStatus: string;
          rxPowerDbm: string | null;
          odpId: string | null;
          odpKode: string | null;
          latitude: number | null;
          longitude: number | null;
          address: string | null;
          isOnline: boolean;
          routePath: [number, number][] | null;
        }>;
      };
    }>('/gis/topology');
    return res.data;
  },

  createNode: async (data: {
    kode: string;
    nama: string;
    nodeType: 'ODC' | 'ODP';
    parentKode?: string;
    oltKode?: string;
    ponPort?: string;
    totalPorts: number;
    latitude: number;
    longitude: number;
    address?: string;
    routePath?: [number, number][];
  }) => {
    return request('/gis/nodes', { method: 'POST', body: data });
  },

  mapCustomer: async (data: {
    customerId: string;
    opticalPointId: string;
    latitude: number;
    longitude: number;
    routePath?: [number, number][];
  }) => {
    return request('/gis/map-customer', { method: 'POST', body: data });
  },

  saveServer: async (data: {
    kode: string;
    nama: string;
    alamat?: string;
    latitude: number;
    longitude: number;
  }) => {
    return request('/gis/servers', { method: 'POST', body: data });
  },

  updateNode: async (
    id: string,
    data: {
      kode: string;
      nama: string;
      nodeType: 'ODC' | 'ODP';
      parentKode?: string;
      oltKode?: string;
      ponPort?: string;
      totalPorts: number;
      latitude: number;
      longitude: number;
      address?: string;
      status?: string;
      routePath?: [number, number][];
    },
  ) => {
    return request(`/gis/nodes/${id}`, { method: 'PUT', body: data });
  },

  deleteNode: async (id: string) => {
    return request(`/gis/nodes/${id}`, { method: 'DELETE' });
  },

  deleteServer: async (id: string) => {
    return request(`/gis/servers/${id}`, { method: 'DELETE' });
  },

  unmapCustomer: async (customerId: string) => {
    return request(`/gis/map-customer/${customerId}`, { method: 'DELETE' });
  },
};

export interface DeviceInventoryItem {
  readonly id: string;
  readonly categoryKode: string;
  readonly serialNumber: string;
  readonly macAddress: string | null;
  readonly label: string | null;
  readonly status: string;
  readonly vendor: string | null;
  readonly model: string | null;
  readonly customerCode: string | null;
  readonly createdAt: string;
}

export interface ConsumableStockItem {
  readonly consumableId: string;
  readonly kode: string;
  readonly nama: string;
  readonly kategori: string;
  readonly satuan: string;
  readonly stokMinimum: number;
  readonly currentStock: number;
}

export const inventoryApi = {
  getOverview: async (): Promise<{
    devices: DeviceInventoryItem[];
    consumables: ConsumableStockItem[];
  }> => {
    return request<{
      devices: DeviceInventoryItem[];
      consumables: ConsumableStockItem[];
    }>('/inventory/overview');
  },
};

export interface TroubleTicketItem {
  readonly id: string;
  readonly ticketNumber: string;
  readonly customerId: string | null;
  readonly customerCode: string | null;
  readonly customerName: string | null;
  readonly ticketSource: string;
  readonly autoCreatedRule: string | null;
  readonly dedupeKey: string | null;
  readonly judul: string;
  readonly deskripsi: string | null;
  readonly priority: string;
  readonly status: string;
  readonly resolutionNote: string | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
}

export const ticketsApi = {
  listTickets: async (): Promise<{ data: TroubleTicketItem[] }> => {
    return request<{ data: TroubleTicketItem[] }>('/tickets');
  },
  createTicket: async (data: {
    customerId?: string;
    judul: string;
    deskripsi?: string;
    priority?: string;
  }): Promise<TroubleTicketItem> => {
    const res = await request<{ data: TroubleTicketItem }>('/tickets', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },
  resolveTicket: async (
    ticketId: string,
    resolutionNote: string,
  ): Promise<TroubleTicketItem> => {
    const res = await request<{ data: TroubleTicketItem }>(`/tickets/${ticketId}/resolve`, {
      method: 'POST',
      body: { resolutionNote },
    });
    return res.data;
  },
};

export interface OltDeviceItem {
  readonly id: string;
  readonly kode: string;
  readonly nama: string;
  readonly vendor: string;
  readonly model: string | null;
  readonly mgmt_host: string;
  readonly snmp_port: number;
  readonly total_pon_ports: number;
  readonly is_active: boolean;
  readonly health_status: string;
  readonly last_polled_at?: string | null;
}

export interface OpticalReadingItem {
  readonly id: string;
  readonly customerId: string;
  readonly customerCode: string;
  readonly customerName: string;
  readonly oltKode: string;
  readonly rxPowerDbm: string;
  readonly txPowerDbm: string | null;
  readonly opticalStatus: string;
  readonly isThresholdBreach: boolean;
  readonly recordedAt: string;
}

export const oltApi = {
  listOlts: async (): Promise<{ data: OltDeviceItem[] }> => {
    return request<{ data: OltDeviceItem[] }>('/olt/devices');
  },
  listCachedOnus: async (host?: string): Promise<{
    host: string;
    total: number;
    lastSyncedAt: string | null;
    data: CdataOnuItem[];
  }> => {
    const qs = host ? `?host=${encodeURIComponent(host)}` : '';
    return request<{
      host: string;
      total: number;
      lastSyncedAt: string | null;
      data: CdataOnuItem[];
    }>(`/olt/cdata/onus${qs}`);
  },
  fetchCdataOnus: async (data?: {
    host?: string;
    community?: string;
  }): Promise<{
    host: string;
    total: number;
    lastSyncedAt: string;
    data: CdataOnuItem[];
  }> => {
    return request<{
      host: string;
      total: number;
      lastSyncedAt: string;
      data: CdataOnuItem[];
    }>('/olt/cdata/fetch-onus', {
      method: 'POST',
      body: data ?? {},
    });
  },
  listReadings: async (): Promise<{ data: OpticalReadingItem[] }> => {
    return request<{ data: OpticalReadingItem[] }>('/olt/readings');
  },
  simulateTelemetry: async (data: {
    customerId: string | number;
    oltId: string | number;
    rxPowerDbm: number;
    opticalStatus: 'ok' | 'warning' | 'critical' | 'los';
  }): Promise<{ readingId: string; ticketCreated: boolean; ticketNumber: string | null }> => {
    const res = await request<{
      data: { readingId: string; ticketCreated: boolean; ticketNumber: string | null };
    }>('/olt/readings', { method: 'POST', body: data });
    return res.data;
  },
};

export interface AgentSummaryItem {
  readonly id: string;
  readonly publicId: string;
  readonly kodeAgen: string;
  readonly agentType: string;
  readonly namaUsaha: string;
  readonly namaPemilik: string;
  readonly phone: string | null;
  readonly komisiTipe: string;
  readonly komisiOnetimeIdr: string;
  readonly komisiRecurringIdr: string;
  readonly commissionHoldDays: number;
  readonly status: string;
  readonly availableBalanceIdr: string;
  readonly heldBalanceIdr: string;
  readonly portalPassword?: string;
}

export interface AgentWalletDetails {
  readonly wallet: {
    readonly id: string;
    readonly agentId: string;
    readonly availableBalanceIdr: string;
    readonly heldBalanceIdr: string;
    readonly withdrawnTotalIdr: string;
    readonly lifetimeEarnedIdr: string;
    readonly currencyCode: string;
    readonly isActive: boolean;
    readonly lastActivityAt: string | null;
  };
  readonly transactions: Array<{
    readonly id: string;
    readonly entryType: string;
    readonly balanceEffect: string;
    readonly amountIdr: string;
    readonly balanceAfterIdr: string;
    readonly heldAfterIdr: string;
    readonly referenceNo: string;
    readonly description: string | null;
    readonly occurredAt: string;
  }>;
}

export const agentsApi = {
  listAgents: async (): Promise<{ data: AgentSummaryItem[] }> => {
    return request<{ data: AgentSummaryItem[] }>('/agents');
  },
  createAgent: async (data: {
    namaUsaha: string;
    namaPemilik: string;
    phone: string;
    agentType?: string;
    komisiOnetimeIdr?: string | number;
  }): Promise<AgentSummaryItem> => {
    const res = await request<{ data: AgentSummaryItem }>('/agents', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },
  updateAgent: async (
    agentId: string,
    data: {
      namaUsaha: string;
      namaPemilik: string;
      phone: string;
      komisiOnetimeIdr?: string | number;
      status?: string;
    },
  ): Promise<AgentSummaryItem> => {
    const res = await request<{ data: AgentSummaryItem }>(`/agents/${agentId}`, {
      method: 'PUT',
      body: data,
    });
    return res.data;
  },
  deleteAgent: async (agentId: string): Promise<{ success: boolean; message: string }> => {
    const res = await request<{ data: { success: boolean; message: string } }>(
      `/agents/${agentId}`,
      {
        method: 'DELETE',
      },
    );
    return res.data;
  },
  resetPassword: async (agentId: string): Promise<{ kodeAgen: string; newPassword: string }> => {
    const res = await request<{ data: { kodeAgen: string; newPassword: string } }>(
      `/agents/${agentId}/reset-password`,
      { method: 'POST', body: {} },
    );
    return res.data;
  },
  getWallet: async (agentId: string): Promise<{ data: AgentWalletDetails }> => {
    return request<{ data: AgentWalletDetails }>(`/agents/${agentId}/wallet`);
  },
  releaseCommissions: async (agentId: string): Promise<{
    data: { releasedCount: number; totalReleasedIdr: string };
  }> => {
    return request<{ data: { releasedCount: number; totalReleasedIdr: string } }>(
      `/agents/${agentId}/release-commissions`,
      { method: 'POST', body: {} },
    );
  },
  requestWithdrawal: async (
    agentId: string,
    data: {
      amountIdr: string | number;
      adminFeeIdr?: string | number;
      bankName: string;
      bankAccountNumber: string;
      bankAccountName: string;
    },
  ): Promise<{ data: Record<string, unknown> }> => {
    return request<{ data: Record<string, unknown> }>(`/agents/${agentId}/withdraw`, {
      method: 'POST',
      body: data,
    });
  },
};

export interface AgentPortalOverview {
  readonly profile: {
    readonly agentId: string;
    readonly kodeAgen: string;
    readonly namaUsaha: string;
    readonly namaPemilik: string;
    readonly phone: string | null;
    readonly komisiOnetimeIdr: string;
    readonly status: string;
  };
  readonly wallet: {
    readonly id: string;
    readonly availableBalanceIdr: string;
    readonly heldBalanceIdr: string;
    readonly withdrawnTotalIdr: string;
    readonly lifetimeEarnedIdr: string;
  };
  readonly transactions: Array<{
    readonly id: string;
    readonly entryType: string;
    readonly balanceEffect: string;
    readonly amountIdr: string;
    readonly balanceAfterIdr: string;
    readonly heldAfterIdr: string;
    readonly referenceNo: string;
    readonly description: string | null;
    readonly occurredAt: string;
  }>;
  readonly customers: Array<{
    readonly id: string;
    readonly customerCode: string;
    readonly fullName: string;
    readonly phone: string;
    readonly planName: string | null;
    readonly status: string;
    readonly createdAt: string;
  }>;
  readonly withdrawals: Array<{
    readonly id: string;
    readonly withdrawalNumber: string;
    readonly amountIdr: string;
    readonly adminFeeIdr: string;
    readonly netAmountIdr: string;
    readonly bankName: string;
    readonly bankAccountNumber: string;
    readonly bankAccountName: string;
    readonly status: string;
    readonly requestedAt: string;
    readonly approvedAt: string | null;
    readonly transferRef: string | null;
    readonly rejectionReason: string | null;
  }>;
}

export const agentPortalApi = {
  login: async (kodeAgen: string, password: string) => {
    const res = await request<{
      accessToken: string;
      accessTokenExpiresIn: number;
      profile: AgentPortalOverview['profile'];
    }>('/agent-portal/auth/login', {
      method: 'POST',
      body: { kodeAgen, password },
      skipAuthRetry: true,
    });
    setAgentAccessToken(res.accessToken);
    return res;
  },

  logout: (): void => {
    setAgentAccessToken(null);
  },

  getOverview: async (): Promise<AgentPortalOverview> => {
    const res = await request<{ data: AgentPortalOverview }>('/agent-portal/me');
    return res.data;
  },

  requestWithdrawal: async (data: {
    amountIdr: string | number;
    bankName: string;
    bankAccountNumber: string;
    bankAccountName: string;
  }) => {
    const res = await request<{ data: Record<string, unknown> }>('/agent-portal/withdraw', {
      method: 'POST',
      body: data,
    });
    return res.data;
  },
};

export interface SystemMetricsResponse {
  readonly timestamp: string;
  readonly overallHealth: 'healthy' | 'degraded' | 'critical';
  readonly counts: {
    readonly customersActive: number;
    readonly customersIsolated: number;
    readonly invoicesUnpaid: number;
    readonly outboxPending: number;
    readonly outboxFailedDeadLetter: number;
    readonly networkJobsRunning: number;
    readonly networkJobsDeadLetter: number;
    readonly ticketsOpen: number;
    readonly whatsappSent: number;
    readonly whatsappFailed: number;
  };
  readonly infrastructure: {
    readonly routersTotal: number;
    readonly routersDegraded: number;
    readonly routersUnreachable?: number;
    readonly oltsTotal: number;
    readonly oltsDegraded?: number;
  };
  readonly network?: {
    readonly mikrotikTotal: number;
    readonly mikrotikActive: number;
    readonly pppoeActiveSessions: number;
    readonly bandwidthRxMbps: number;
    readonly bandwidthTxMbps: number;
    readonly bandwidthCapacityMbps: number;
    readonly lastProbeAt: string | null;
    readonly trafficHistory: readonly {
      readonly time: string;
      readonly rx: number;
      readonly tx: number;
    }[];
  };
  readonly financial?: {
    readonly monthlyRevenue: number;
    readonly previousMonthRevenue: number;
    readonly revenueGrowthPercent: number;
    readonly targetRevenue: number | null;
    readonly history: readonly {
      readonly month: string;
      readonly revenue: number;
      readonly target: number;
    }[];
  };
}

export const systemApi = {
  getMetrics: async (): Promise<{ data: SystemMetricsResponse }> => {
    return request<{ data: SystemMetricsResponse }>('/system/metrics');
  },
};

export interface PortalProfile {
  readonly customerCode: string;
  readonly fullName: string;
  readonly phone: string;
  readonly email: string | null;
  readonly address: string | null;
  readonly serviceType: string;
  readonly pppoeUsername: string | null;
  readonly planName: string | null;
  readonly planSpeedDownKbps: number | null;
  readonly planSpeedUpKbps: number | null;
  readonly planMonthlyPriceIdr: number;
  readonly customerStatus: string;
  readonly isolateStatus: string;
  readonly isolatedAt: string | null;
  readonly subscriptionStartDate: string | null;
  readonly subscriptionEndDate: string | null;
  readonly billingCycleDay: number | null;
  readonly balanceIdr: number;
}

export interface PortalGrace {
  readonly subscriptionEndDate: string | null;
  readonly dueDate: string | null;
  readonly graceUntil: string | null;
  readonly daysRemaining: number | null;
  readonly state: 'active' | 'grace' | 'overdue' | 'isolated' | 'unknown';
  readonly inPromisePeriod: boolean;
  readonly promiseUntil: string | null;
  readonly outstandingIdr: number;
  readonly openInvoiceCount: number;
}

export interface PortalInvoice {
  readonly id: string;
  readonly invoiceNumber: string;
  readonly invoiceType: string;
  readonly invoiceStatus: string;
  readonly issueDate: string;
  readonly dueDate: string;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly totalIdr: number;
  readonly paidAmountIdr: number;
  readonly outstandingIdr: number;
  readonly uniqueCode: number | null;
  readonly vaNumber: string | null;
  readonly paymentMethod: string | null;
  readonly paidAt: string | null;
}

export interface PortalUsage {
  readonly pppoeUsername: string | null;
  readonly bytesIn: number;
  readonly bytesOut: number;
  readonly sessions: number;
  readonly windowDays: number;
}

export interface PortalTicket {
  readonly id: string;
  readonly ticketNumber: string;
  readonly judul: string;
  readonly deskripsi: string | null;
  readonly priority: string;
  readonly status: string;
  readonly resolutionNote: string | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
}

export const portalApi = {
  login: async (
    customerCode: string,
    password: string,
  ): Promise<{ accessToken: string; accessTokenExpiresIn: number; profile: PortalProfile }> => {
    const res = await request<{
      accessToken: string;
      accessTokenExpiresIn: number;
      profile: PortalProfile;
    }>('/portal/auth/login', {
      method: 'POST',
      body: { customerCode, password },
      skipAuthRetry: true,
    });
    setCustomerAccessToken(res.accessToken);
    return res;
  },

  logout: (): void => {
    setCustomerAccessToken(null);
  },

  getProfile: async (): Promise<PortalProfile> => {
    const res = await request<{ profile: PortalProfile }>('/portal/me');
    return res.profile;
  },

  getGrace: async (): Promise<PortalGrace> => {
    const res = await request<{ grace: PortalGrace }>('/portal/me/grace');
    return res.grace;
  },

  getInvoices: async (): Promise<PortalInvoice[]> => {
    const res = await request<{ invoices: PortalInvoice[] }>('/portal/me/invoices');
    return res.invoices;
  },

  getInvoiceById: async (invoiceId: string): Promise<PortalInvoice> => {
    const res = await request<{ invoice: PortalInvoice }>(`/portal/me/invoices/${invoiceId}`);
    return res.invoice;
  },

  getUsage: async (): Promise<PortalUsage> => {
    const res = await request<{ usage: PortalUsage }>('/portal/me/usage');
    return res.usage;
  },

  getTickets: async (): Promise<PortalTicket[]> => {
    const res = await request<{ tickets: PortalTicket[] }>('/portal/me/tickets');
    return res.tickets;
  },

  createTicket: async (data: {
    judul: string;
    deskripsi?: string;
    priority?: 'low' | 'medium' | 'high';
  }): Promise<PortalTicket> => {
    const res = await request<{ ticket: PortalTicket }>('/portal/me/tickets', {
      method: 'POST',
      body: data,
    });
    return res.ticket;
  },
};