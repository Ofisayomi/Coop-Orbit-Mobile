import { apiClient } from './http-client';

export interface OrgFinanceRequestDto {
  id: string;
  isIncome: boolean;
  category: string;
  amount: number;
  effectiveDate: string;
  description: string;
  method: string;
  receiptRef?: string | null;
  status: string;
  rejectionReason?: string | null;
  requestedByName: string;
  approvedByName?: string | null;
  reversalOfId?: string | null;
  createdAt: string;
}

export interface CreateOrgFinancePayload {
  isIncome: boolean;
  category: string;
  amount: number;
  effectiveDate: string;
  description: string;
  method: 'cash' | 'transfer';
  receiptRef?: string;
}

export interface ProfitAndLossLineDto {
  label: string;
  amount: number;
}

export interface ProfitAndLossDto {
  from: string;
  to: string;
  incomeLines: ProfitAndLossLineDto[];
  totalIncome: number;
  expenseLines: ProfitAndLossLineDto[];
  totalExpenses: number;
  netSurplus: number;
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error((await response.text()) || 'Request failed');
  }
  return response.json() as Promise<T>;
}

async function readText(response: Response, fallback: string): Promise<string> {
  if (!response.ok) {
    throw new Error((await response.text()) || fallback);
  }
  return response.text();
}

export const OrgFinanceService = {
  async getRequests(params?: { status?: string; isIncome?: boolean }): Promise<OrgFinanceRequestDto[]> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.isIncome !== undefined) query.set('isIncome', String(params.isIncome));
    const suffix = query.toString();
    const data = await readJson<OrgFinanceRequestDto[]>(
      await apiClient.get(`/org-finance/requests${suffix ? `?${suffix}` : ''}`),
    );
    return Array.isArray(data) ? data : [];
  },

  async createRequest(payload: CreateOrgFinancePayload): Promise<string> {
    const response = await apiClient.post('/org-finance/requests', {
      body: JSON.stringify(payload),
    });
    return readText(response, 'Unable to submit entry');
  },

  async approveRequest(id: string): Promise<string> {
    const response = await apiClient.post(`/org-finance/requests/${encodeURIComponent(id)}/approve`);
    return readText(response, 'Unable to approve entry');
  },

  async rejectRequest(id: string, reason: string): Promise<string> {
    const response = await apiClient.post(`/org-finance/requests/${encodeURIComponent(id)}/reject`, {
      body: JSON.stringify({ reason }),
    });
    return readText(response, 'Unable to reject entry');
  },

  async revertRequest(id: string, reason: string): Promise<string> {
    const response = await apiClient.post(`/org-finance/requests/${encodeURIComponent(id)}/revert`, {
      body: JSON.stringify({ reason }),
    });
    return readText(response, 'Unable to revert entry');
  },

  async getProfitAndLoss(from: string, to: string): Promise<ProfitAndLossDto> {
    const query = new URLSearchParams({ from, to }).toString();
    return readJson<ProfitAndLossDto>(await apiClient.get(`/org-finance/profit-loss?${query}`));
  },
};
