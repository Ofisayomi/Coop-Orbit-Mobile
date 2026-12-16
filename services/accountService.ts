import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { getValidAccessToken } from './authService';
import { getOrCreateDeviceId } from './device';
import { apiClient } from './http-client';
import {
  EXCEL_MIME,
  PDF_MIME,
  fileNameFromHeaders,
  mimeTypeFromHeaders,
  type DownloadedReport,
} from './report-service';

export interface AccountTypeDto {
  id: string;
  name: string;
  accountCategory: string;
}

export interface CreateLoanAccountPayload {
  name: string;
  description: string;
  loanTypeId: string;
  interestRate: number;
  interestFrequency: number;
  maxGuarantors: number;
  processingFee: number;
  maxRepaymentDuration: number;
  /** 1 = Fixed, 2 = Reducing */
  interestType: number;
  /** 1 = Upfront, 2 = Distributed, 3 = Deducted */
  interestStrategy: number;
  requiredAmount?: number;
  linkedAmountAccount?: string;
  linkedPercentageAccount?: string;
  requiredPercentage?: number;
  singleLoanConstraint: boolean;
  beneficiaries: string[];
  guarantorConstraint: boolean;
  repaymentThreshold: number;
  selectedGuarantorRoles: string[];
}

export interface CreateSavingsAccountPayload {
  name: string;
  description: string;
  beneficiaries: string[];
  accountTypeId: string;
  interestRate: number;
}

export interface CreateEngagementAccountPayload {
  name: string;
  description: string;
  beneficiaries: string[];
}

export interface AccountDetailDto {
  id: string;
  accountName: string;
  accountDescription: string;
  accountTypeId: string;
  accountCategory: string;
  interestRate: number;
  interestType: number;
  interestFrequency: number;
  interestStrategy: number;
  processingFee: number;
  guarantorCount: number;
  linkedPercentageAccount?: string | null;
  linkedAmountAccount?: string | null;
  requiredPercentage: number;
  requiredAmount: number;
  singleLoanConstraint: boolean;
  beneficiaries: string[];
  guarantorConstraint: boolean;
  repaymentThreshold: number;
  selectedGuarantorRoles: string[];
  maxRepaymentDuration: number;
  isActive: boolean;
}

export interface UpdateAccountPayload {
  name: string;
  description: string;
  interestRate: number;
  interestFrequency: number;
  interestStrategy: number;
  processingFee: number;
  guarantorCount: number;
  maxRepaymentDuration: number;
  requiredAmount: number;
  linkedAmountAccount?: string;
  linkedPercentageAccount?: string;
  requiredPercentage: number;
  singleLoanConstraint: boolean;
  beneficiaries: string[];
  guarantorConstraint: boolean;
  repaymentThreshold: number;
  selectedGuarantorRoles: string[];
}

export interface AccountDto {
  id: string;
  accountType: string;
  accountDescription?: string | null;
  interestRate: number;
  isActive: boolean;
  accountName: string;
  balance: number;
}

export interface AccountBalanceDto {
  accountId: string;
  accountName: string;
  balance: number;
}

export interface OrgMemberAccountBalanceDto {
  memberId: string;
  membershipId: string;
  firstName: string;
  lastName: string;
  email: string;
  membershipType: string;
  balance: number;
  hasAccount: boolean;
}

export interface LoanProductDto {
  loanId: string;
  loanName: string;
  loanDescription: string;
  /** Stored per-period fraction (e.g. 0.05 = 5% per period), same as the API. */
  interestRate: number;
  /** 1 = Fixed, 2 = Reducing */
  interestType: number;
  /** 1 = Monthly, 6 = EverySixMonths, 12 = Yearly (months per period) */
  loanInterestFrequency: number;
  guarantorCount: number;
  processingFee: number;
  /** Longest tenure in months allowed on this product (0 = uncapped). */
  maxRepaymentDuration: number;
  guarantorTypes: string[];
}

export interface GuarantorDto {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  membershipId?: string | null;
  membershipType?: string | null;
}

export interface MemberDto {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  userName?: string | null;
  membershipId?: string | null;
  emailAddress?: string | null;
  phoneNumber?: string | null;
  address?: string | null;
  membershipType?: string | null;
  role?: string | null;
  status?: string | null;
  gender?: string | null;
  occupation?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  nextOfKinPhone?: string | null;
  nextOfKinEmail?: string | null;
  nextOfKinAddress?: string | null;
  shares?: number | null;
  loanBalance?: number | null;
  totalSavings?: number | null;
  profilePictureUrl?: string | null;
  dateOfBirth?: string | null;
  nextOfKin?: string | null;
}

export interface PaginatedMembersResponse {
  items: MemberDto[];
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  totalItems: number;
  nextCursor?: string | null;
}

export interface MemberAccountBalanceDto {
  accountId: string;
  accountName: string;
  accountType: string;
  balance: number;
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error((await response.text()) || 'Request failed');
  }
  return response.json() as Promise<T>;
}

export interface ActivityDto {
  activityType: string;
  dateCreated: string;
  details: string;
}

export interface AccountSummaryDto {
  name: string;
  balance: number;
  accountType: string;
}

export interface DashboardStatsDto {
  totalMember: number;
  activeLoans: number;
  totalSavings: number;
  totalShares: number;
  activities: ActivityDto[];
  accountSummaries: AccountSummaryDto[];
}

export type ActivityFeedScope = 'organization' | 'personal';

export interface ActivityFeedItemDto {
  id: number;
  activityType: string;
  details: string;
  dateCreated: string;
}

export interface ActivityFeedResultDto {
  items: ActivityFeedItemDto[];
  nextCursor?: string | null;
}

export interface LoanGuarantorRequestDto {
  id: string;
  memberId?: string | null;
  applicantName: string;
  loanAmount: number;
  loanName: string;
  comment?: string | null;
  createdDate: string;
  status: string;
}

export interface PaginatedGuarantorRequestsResponse {
  items: LoanGuarantorRequestDto[];
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  totalItems: number;
  nextCursor?: string | null;
}

export interface GuarantorInfo {
  guarantorMemberId?: string;
  guarantorName: string;
  status: string;
}

export interface LoanActivityDto {
  activityType: string;
  details: string;
  dateCreated: string;
  actorName: string;
}

export interface UpdateLoanDetailsPayload {
  amount?: number;
  comment?: string;
  duration?: number;
}

export interface ReplaceGuarantorPayload {
  oldGuarantorMemberId: string;
  newGuarantorMemberId: string;
}

export interface LoanRequestDto {
  id: string;
  amount: number;
  comment?: string;
  status: string;
  created: string;
  loanName: string;
  applicantName: string;
  amountPaid: number;
  balanceRemaining: number;
}

export interface PaginatedLoanRequestsResponse {
  items: LoanRequestDto[];
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  totalItems: number;
  nextCursor?: string | null;
}

export interface LoanTransactionDto {
  transactionName: string;
  date: string;
  amount: number;
  status: string;
  balance: number;
}

export interface LoanDetailDto {
  applicantId?: string;
  applicantName: string;
  amount: number;
  interestRate: number;
  repaymentPeriod: number;
  monthlyRepayment: number;
  loanPurpose: string;
  totalInterest: number;
  loanName: string;
  status: string;
  membershipId: string;
  loanBalance: number;
  membershipType?: string;
  feePaymentStatus?: string;
  processingFee?: number;
  interestStrategy?: string;
  interestType?: string;
  loanDuration?: number;
  totalSavings?: number;
  guarantors: GuarantorInfo[];
  transactions?: LoanTransactionDto[];
}

export interface RepaymentScheduleDto {
  installmentNo: number;
  dueDate: string;
  principalExpected: number;
  interestExpected: number;
  totalExpected: number;
  amountPaid: number;
  balanceRemaining: number;
  status: number;
}

export interface UserSearchDto {
  id: string;
  firstName: string;
  lastName: string;
  membershipId?: string | null;
  email?: string | null;
}

export interface OrganizationDto {
  id: string;
  organizationName: string;
  organizationType: string;
}

export interface OrganizationBankAccountDto {
  id: string;
  organizationId: string;
  bankName: string;
  accountNumber: string;
  description?: string | null;
  isActive: boolean;
}

export interface OrganizationBankAccountRequest {
  bankName: string;
  accountNumber: string;
  description?: string;
}

export const AccountService = {
  async getAccounts(memberId?: string, includeAll?: boolean): Promise<AccountDto[]> {
    const query = new URLSearchParams();
    if (memberId) query.set('memberId', memberId);
    if (includeAll) query.set('includeAll', 'true');
    const suffix = query.toString();
    return readJson<AccountDto[]>(await apiClient.get(`/accounts${suffix ? `?${suffix}` : ''}`));
  },

  async getPaymentAccounts(memberId?: string): Promise<AccountDto[]> {
    const query = memberId ? `?memberId=${encodeURIComponent(memberId)}` : '';
    try {
      const response = await apiClient.get(`/accounts/payment${query}`);
      if (response.ok) {
        return readJson<AccountDto[]>(response);
      }
    } catch {
      // Fallback to getAccounts
    }
    return this.getAccounts(memberId);
  },

  async searchMembers(query: string): Promise<UserSearchDto[]> {
    if (!query.trim()) return [];
    try {
      const response = await apiClient.get(`/users/search?search=${encodeURIComponent(query)}`);
      if (response.ok) {
        return readJson<UserSearchDto[]>(response);
      }
    } catch {
      // Return empty if fails
    }
    return [];
  },

  async createPaymentRequest(payload: {
    amount: number;
    requestAmounts: { accountId: string; amount: number }[];
    beneficiaryId?: string;
    receipts?: any[];
    transactionDate: string;
  }): Promise<string> {
    const response = await apiClient.post('/paymentrequests', {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to submit payment request');
    return response.text();
  },

  async getGuarantorRequests(lastId?: string | null): Promise<PaginatedGuarantorRequestsResponse> {
    const query = lastId ? `?lastId=${encodeURIComponent(lastId)}` : '';
    const response = await apiClient.get(`/users/guarantor/requests${query}`);
    if (!response.ok) throw new Error('Unable to load guarantor requests');
    const data = await response.json();
    return {
      items: data.items || [],
      hasNextPage: Boolean(data.hasNextPage),
      hasPreviousPage: Boolean(data.hasPreviousPage),
      totalItems: data.totalItems ?? (data.items?.length || 0),
      nextCursor: data.nextCursor ?? null,
    };
  },

  async updateGuarantorRequest(requestId: string, status: number): Promise<string> {
    const response = await apiClient.patch(`/users/guarantor/${requestId}/status/${status}`);
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update guarantor request');
    return response.text();
  },

  async getLoanRequests(lastId?: string | null): Promise<PaginatedLoanRequestsResponse> {
    const query = lastId ? `?lastId=${encodeURIComponent(lastId)}` : '';
    const response = await apiClient.get(`/accounts/loan-request${query}`);
    if (!response.ok) throw new Error('Unable to load loan requests');
    const data = await response.json();
    return {
      items: data.items || [],
      hasNextPage: Boolean(data.hasNextPage),
      hasPreviousPage: Boolean(data.hasPreviousPage),
      totalItems: data.totalItems ?? (data.items?.length || 0),
      nextCursor: data.nextCursor ?? null,
    };
  },

  async getLoanDetail(id: string): Promise<LoanDetailDto> {
    const response = await apiClient.get(`/loans/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error('Unable to load loan details');
    return response.json();
  },

  async updateLoanStatus(id: string, status: number): Promise<string> {
    const response = await apiClient.patch(`/loans/update/${encodeURIComponent(id)}/${status}`);
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update loan status');
    return response.text();
  },

  async getLoanActivities(id: string): Promise<LoanActivityDto[]> {
    const response = await apiClient.get(`/loans/${encodeURIComponent(id)}/activities`);
    if (!response.ok) throw new Error((await response.text()) || 'Unable to load loan history');
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  },

  async updateLoanDetails(id: string, payload: UpdateLoanDetailsPayload): Promise<string> {
    const response = await apiClient.patch(`/loans/${encodeURIComponent(id)}/details`, {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update loan request');
    return response.text();
  },

  async replaceGuarantor(id: string, payload: ReplaceGuarantorPayload): Promise<string> {
    const response = await apiClient.post(`/loans/${encodeURIComponent(id)}/guarantors/replace`, {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to replace guarantor');
    return response.text();
  },

  // Base URL already ends in `/api`, so this resolves to
  // GET /api/loans/repayment-schedule/{loanId}
  async getRepaymentSchedule(loanId: string): Promise<RepaymentScheduleDto[]> {
    const response = await apiClient.get(`/loans/repayment-schedule/${encodeURIComponent(loanId)}`);
    if (!response.ok) throw new Error('Unable to load repayment schedule');
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  },

  async getAccountBalance(accountId: string): Promise<AccountBalanceDto | null> {
    const response = await apiClient.get(`/transactions/${accountId}/balance`);
    if (response.status === 404) return null;
    return readJson<AccountBalanceDto>(response);
  },

  async getAccountMemberBalances(accountId: string): Promise<OrgMemberAccountBalanceDto[]> {
    const response = await apiClient.get(`/accounts/${encodeURIComponent(accountId)}/member-balances`);
    if (!response.ok) throw new Error((await response.text()) || 'Unable to load member balances');
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  },

  /**
   * Download the server-generated member-balances file (Excel workbook or PDF)
   * for one account — the same rows as the on-screen balances table.
   * Returns a file in the app's documents directory; callers share or move it
   * with ReportService.saveReportToDevice.
   */
  async downloadAccountBalances(accountId: string, format: 'excel' | 'pdf' = 'excel'): Promise<DownloadedReport> {
    const url = `${process.env.EXPO_PUBLIC_API_BASE_URL ?? ''}/accounts/${encodeURIComponent(accountId)}/member-balances/export?format=${format}`;

    // Fresh token up front (refreshes when expiring); expo-file-system cannot
    // run the apiClient 401-refresh dance itself.
    const [token, deviceId] = await Promise.all([getValidAccessToken(), getOrCreateDeviceId()]);

    const downloadDir = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
    if (!downloadDir) {
      throw new Error('No writable storage is available on this device.');
    }
    const tempUri = `${downloadDir}balances-download.tmp`;

    const result = await FileSystem.downloadAsync(url, tempUri, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Device-Id': deviceId,
        'X-Device-Platform': Platform.OS,
      },
    });

    if (result.status !== 200) {
      await FileSystem.deleteAsync(tempUri, { idempotent: true });
      throw new Error(result.status === 401 || result.status === 403
        ? 'Your session has expired. Please sign in again and retry the export.'
        : 'Unable to export balances. Please try again.');
    }

    const isPdf = format === 'pdf';
    const fileName = fileNameFromHeaders(result.headers ?? {}) ?? `account-balances-${Date.now()}.${isPdf ? 'pdf' : 'xlsx'}`;
    const fileUri = `${downloadDir}${fileName}`;
    await FileSystem.moveAsync({ from: tempUri, to: fileUri });
    const mimeType = mimeTypeFromHeaders(result.headers ?? {}) ?? (isPdf ? PDF_MIME : EXCEL_MIME);
    return { uri: fileUri, fileName, mimeType };
  },

  async getDashboardActivities(): Promise<DashboardStatsDto> {
    return readJson<DashboardStatsDto>(await apiClient.get('/users/activities'));
  },

  /**
   * Paged activity feed. Staff may pass scope 'organization' (every row in
   * the cooperative) or 'personal' (only their own rows); the API ignores an
   * organization scope from other roles.
   */
  async getActivityFeed(params: {
    scope?: ActivityFeedScope;
    cursor?: string | null;
    pageSize?: number;
  } = {}): Promise<ActivityFeedResultDto> {
    const query = new URLSearchParams();
    if (params.scope) query.set('scope', params.scope);
    if (params.cursor) query.set('cursor', params.cursor);
    query.set('pageSize', String(params.pageSize ?? 20));
    const data = await readJson<ActivityFeedResultDto>(
      await apiClient.get(`/users/activities/feed?${query.toString()}`),
    );
    return {
      items: Array.isArray(data.items) ? data.items : [],
      nextCursor: data.nextCursor ?? null,
    };
  },

  async getLoanProducts(): Promise<LoanProductDto[]> {
    return readJson<LoanProductDto[]>(await apiClient.get('/accounts/loan'));
  },

  async getMembers(params: { lastId?: string | null; search?: string } = {}): Promise<PaginatedMembersResponse> {
    const query = new URLSearchParams({ pageSize: '20' });
    if (params.lastId) query.set('lastId', params.lastId);
    if (params.search?.trim()) query.set('search', params.search.trim());
    const response = await apiClient.get(`/users?${query.toString()}`);
    if (!response.ok) throw new Error('Unable to load members');
    const data = await response.json();
    return {
      items: data.items || [],
      hasNextPage: Boolean(data.hasNextPage),
      hasPreviousPage: Boolean(data.hasPreviousPage),
      totalItems: data.totalItems ?? (data.items?.length || 0),
      nextCursor: data.nextCursor ?? null,
    };
  },

  async createMember(payload: {
    userName: string;
    password?: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    address: string;
    gender: string;
    dateOfBirth: string;
    occupation: string;
    nationalId?: string;
    bvn?: string;
    accountNumber?: string;
    bankName?: string;
    memberId?: string;
    status: string;
    membershipType: string;
    role: string[];
    nextOfKinName: string;
    nextOfKinPhone: string;
    nextOfKinEmail?: string;
    nextOfKinAddress?: string;
    profilePicture?: {
      name: string;
      contentType: string;
      fileUrl: string;
    };
  }): Promise<string> {
    const response = await apiClient.post('/users', {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to create member');
    return response.text();
  },

  async getMember(id: string): Promise<MemberDto> {
    const response = await apiClient.get(`/users/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error('Unable to load member details');
    return response.json() as Promise<MemberDto>;
  },

  async updateMember(id: string, payload: {
    membershipId: string;
    firstName: string;
    lastName: string;
    emailAddress: string;
    phoneNumber: string;
    address: string;
    dateOfBirth: string;
    nextOfKin: string;
    nextOfKinPhone?: string;
    nextOfKinEmail?: string;
    nextOfKinAddress?: string;
    bankName?: string;
    accountNumber?: string;
    membershipType: string;
    gender: string;
    role: string;
    occupation: string;
    resendEmail?: boolean;
    profilePicture?: {
      name: string;
      contentType: string;
      fileUrl: string;
    } | null;
  }): Promise<void> {
    const response = await apiClient.patch(`/users/${encodeURIComponent(id)}`, {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update member');
  },

  async getMemberAccounts(id: string): Promise<MemberAccountBalanceDto[]> {
    const response = await apiClient.get(`/users/${encodeURIComponent(id)}/accounts`);
    if (!response.ok) throw new Error('Unable to load member accounts');
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  },

  async getGuarantors(guarantorTypes?: string[]): Promise<GuarantorDto[]> {
    const query = (guarantorTypes ?? [])
      .filter((type) => type != null && type !== '')
      .map((type) => `guarantorTypes=${encodeURIComponent(type)}`)
      .join('&');
    return readJson<GuarantorDto[]>(
      await apiClient.get(query ? `/users/guarantors?${query}` : '/users/guarantors')
    );
  },

  async requestLoan(payload: {
    loanId: string;
    amount: number;
    guarantors: string[];
    preferredStartDate: string;
    comment: string;
    duration: number;
    memberId?: string;
    takenDate?: string;
    interestPrepaid?: boolean;
    adminFeePrepaid?: boolean;
  }): Promise<string> {
    const response = await apiClient.post('/accounts/loan-request', {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to submit loan request');
    return response.text();
  },

  async getOrganizationInfo(): Promise<OrganizationDto | null> {
    const response = await apiClient.get(`/organizations`);
    if (response.status === 404) return null;
    return readJson<OrganizationDto>(response);
  },

  async getAccountTypes(): Promise<AccountTypeDto[]> {
    return readJson<AccountTypeDto[]>(await apiClient.get('/accounts/types'));
  },

  async createLoanAccount(payload: CreateLoanAccountPayload): Promise<string> {
    const response = await apiClient.post('/accounts/loan', {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to create loan account');
    return response.text();
  },

  async createSavingsAccount(payload: CreateSavingsAccountPayload): Promise<string> {
    const response = await apiClient.post('/accounts/savings', {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to create savings account');
    return response.text();
  },

  async createEngagementAccount(payload: CreateEngagementAccountPayload): Promise<string> {
    const response = await apiClient.post('/accounts/engagement', {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to create engagement account');
    return response.text();
  },

  async getAccountDetail(id: string): Promise<AccountDetailDto> {
    const response = await apiClient.get(`/accounts/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error((await response.text()) || 'Unable to load account details');
    return response.json() as Promise<AccountDetailDto>;
  },

  async updateAccount(id: string, payload: UpdateAccountPayload): Promise<string> {
    const response = await apiClient.put(`/accounts/${encodeURIComponent(id)}`, {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update account');
    return response.text();
  },

  async deleteAccount(id: string): Promise<string> {
    const response = await apiClient.delete(`/accounts/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error((await response.text()) || 'Unable to delete account');
    return response.text();
  },

  async setAccountStatus(id: string, isActive: boolean): Promise<string> {
    const response = await apiClient.patch(`/accounts/status/${encodeURIComponent(id)}`, {
      body: JSON.stringify({ isActive }),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update account status');
    return response.text();
  },

  async getOrganizationBankAccounts(includeInactive = true): Promise<OrganizationBankAccountDto[]> {
    const response = await apiClient.get(
      `/organizations/bank-accounts?includeInactive=${includeInactive ? 'true' : 'false'}`
    );
    if (!response.ok) throw new Error((await response.text()) || 'Unable to load bank accounts');
    return response.json() as Promise<OrganizationBankAccountDto[]>;
  },

  async createOrganizationBankAccount(payload: OrganizationBankAccountRequest): Promise<OrganizationBankAccountDto> {
    const response = await apiClient.post('/organizations/bank-accounts', {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to add bank account');
    return response.json() as Promise<OrganizationBankAccountDto>;
  },

  async updateOrganizationBankAccount(id: string, payload: OrganizationBankAccountRequest): Promise<OrganizationBankAccountDto> {
    const response = await apiClient.put(`/organizations/bank-accounts/${encodeURIComponent(id)}`, {
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update bank account');
    return response.json() as Promise<OrganizationBankAccountDto>;
  },

  async setOrganizationBankAccountStatus(id: string, isActive: boolean): Promise<string> {
    const response = await apiClient.patch(`/organizations/bank-accounts/status/${encodeURIComponent(id)}`, {
      body: JSON.stringify({ isActive }),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update bank account status');
    return response.text();
  },

  async deleteOrganizationBankAccount(id: string): Promise<string> {
    const response = await apiClient.delete(`/organizations/bank-accounts/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error((await response.text()) || 'Unable to delete bank account');
    return response.text();
  },

  async updateUserStatus(id: string, isActive: boolean): Promise<string> {
    const response = await apiClient.patch(`/users/status/${encodeURIComponent(id)}`, {
      body: JSON.stringify({ isActive }),
    });
    if (!response.ok) throw new Error((await response.text()) || 'Unable to update user status');
    return response.text();
  },

  async sendPasswordReset(id: string): Promise<string> {
    const response = await apiClient.post(`/users/${encodeURIComponent(id)}/password-reset`);
    if (!response.ok) throw new Error((await response.text()) || 'Unable to send password reset email');
    return response.text();
  },
};
