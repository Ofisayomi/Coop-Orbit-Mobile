import * as FileSystem from 'expo-file-system/legacy';
import { jwtDecode } from 'jwt-decode';
import { Platform, Share } from 'react-native';

import { getValidAccessToken } from './authService';
import { getOrCreateDeviceId } from './device';
import { apiClient } from './http-client';

export type ReportScope = 'Organization' | 'Personal';

export interface ReportMonthlyPoint {
  month: string;
  label: string;
  credits: number;
  debits: number;
  net: number;
}

export interface ReportBreakdown {
  label: string;
  amount: number;
  count: number;
}

export interface ReportMember {
  memberId: string;
  memberName: string;
  credits: number;
  debits: number;
  net: number;
  transactionCount: number;
}

export interface ReportTransaction {
  id: string;
  referenceNo: string;
  description: string;
  transactionType: string;
  status: string;
  amount: number;
  isDebit: boolean;
  transactionDate: string;
  beneficiaryId?: string | null;
  beneficiaryName?: string | null;
  accountId: string;
  accountName?: string | null;
}

export type ReportExportFormat = 'excel' | 'pdf';

export interface ReportSummary {
  scope: ReportScope;
  canViewOrganization: boolean;
  organizationId: string;
  memberId?: string | null;
  memberName?: string | null;
  memberMembershipId?: string | null;
  from: string;
  to: string;
  totalCredits: number;
  totalDebits: number;
  netMovement: number;
  transactionCount: number;
  totalSavingsBalance: number;
  memberCount: number;
  loanCount: number;
  activeLoanCount: number;
  totalLoansRequested: number;
  totalLoansOutstanding: number;
  paymentRequestCount: number;
  totalPaymentRequested: number;
  pendingPaymentAmount: number;
  monthlySeries: ReportMonthlyPoint[];
  transactionTypeBreakdown: ReportBreakdown[];
  accountBreakdown: ReportBreakdown[];
  memberBreakdown: ReportMember[];
  recentTransactions: ReportTransaction[];
}

export interface ReportQueryParams {
  from?: string;
  to?: string;
  /** Honoured only for Admin/Accountant; the API ignores it for other roles. */
  memberId?: string;
}

interface AccessTokenClaims {
  sub?: string;
  realm_access?: { roles?: string[] };
  resource_access?: Record<string, { roles?: string[] }>;
}

export interface CurrentReportUser {
  userId: string | null;
  roles: string[];
  /** Only Admin and Accountant may see organization-wide reports. */
  canViewOrganization: boolean;
}

const ORGANIZATION_ROLES = ['Admin', 'Accountant'];

export async function getCurrentReportUser(): Promise<CurrentReportUser> {
  try {
    const token = await getValidAccessToken();
    const claims = jwtDecode<AccessTokenClaims>(token);
    // The API authorizes from realm roles only; mirror that exactly so the
    // toggle never promises an organization view the API will not grant.
    const roles = [...(claims.realm_access?.roles ?? [])];
    return {
      userId: claims.sub ?? null,
      roles,
      // API matches roles case-insensitively; mirror that here.
      canViewOrganization: roles.some((role) =>
        ORGANIZATION_ROLES.some((orgRole) => orgRole.toLowerCase() === role.toLowerCase()),
      ),
    };
  } catch {
    return { userId: null, roles: [], canViewOrganization: false };
  }
}

export interface DownloadedReport {
  uri: string;
  fileName: string;
  mimeType: string;
}

export const EXCEL_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const PDF_MIME = 'application/pdf';

export function mimeTypeFromHeaders(headers: Record<string, string>): string | null {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === 'content-type');
  const mime = entry?.[1]?.split(';')[0]?.trim().toLowerCase();
  return mime ? mime : null;
}

export function fileNameFromHeaders(headers: Record<string, string>): string | null {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === 'content-disposition');
  const match = entry?.[1].match(/filename="?([^";]+)"?/i);
  const name = match?.[1]?.trim();
  return name ? name : null;
}

export const ReportService = {
  async getReportSummary(params: ReportQueryParams = {}): Promise<ReportSummary> {
    const query = new URLSearchParams();
    if (params.from) query.set('from', params.from);
    if (params.to) query.set('to', params.to);
    if (params.memberId) query.set('memberId', params.memberId);

    const suffix = query.toString() ? `?${query.toString()}` : '';
    const response = await apiClient.get(`/reports/summary${suffix}`);
    if (!response.ok) {
      throw new Error((await response.text()) || 'Unable to load report');
    }
    return response.json() as Promise<ReportSummary>;
  },

  /**
   * Download the server-generated report file (Excel workbook or PDF) for the
   * same scope and date range as the on-screen report. The API applies the
   * same visibility rules, so the file never contains rows the viewer is not
   * allowed to see. Saved into the app's documents directory; callers share
   * or move it from there.
   */
  async downloadReport(params: ReportQueryParams = {}, format: ReportExportFormat = 'excel'): Promise<DownloadedReport> {
    const query = new URLSearchParams();
    query.set('format', format);
    if (params.from) query.set('from', params.from);
    if (params.to) query.set('to', params.to);
    if (params.memberId) query.set('memberId', params.memberId);

    const base = process.env.EXPO_PUBLIC_API_BASE_URL ?? '';
    const url = `${base}/reports/export?${query.toString()}`;

    // Fresh token up front (refreshes when expiring); expo-file-system cannot
    // run the apiClient 401-refresh dance itself.
    const [token, deviceId] = await Promise.all([getValidAccessToken(), getOrCreateDeviceId()]);

    const downloadDir = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
    if (!downloadDir) {
      throw new Error('No writable storage is available on this device.');
    }
    const tempUri = `${downloadDir}report-download.tmp`;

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
        : 'Unable to export the report. Please try again.');
    }

    const fileName = fileNameFromHeaders(result.headers ?? {}) ?? `financial-report-${Date.now()}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
    const fileUri = `${downloadDir}${fileName}`;
    await FileSystem.moveAsync({ from: tempUri, to: fileUri });
    const mimeType = mimeTypeFromHeaders(result.headers ?? {}) ?? (format === 'pdf' ? PDF_MIME : EXCEL_MIME);
    return { uri: fileUri, fileName, mimeType };
  },

  /**
   * Let the user keep the exported file outside the app. Android writes through
   * the Storage Access Framework so the user picks the destination; iOS opens
   * the share sheet (Save to Files, AirDrop, ...). Works for both Excel and PDF.
   */
  async saveReportToDevice(report: DownloadedReport): Promise<'saved' | 'shared' | 'dismissed'> {
    if (Platform.OS === 'android') {
      const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (permissions.granted) {
        const base64 = await FileSystem.readAsStringAsync(report.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const destination = await FileSystem.StorageAccessFramework.createFileAsync(
          permissions.directoryUri,
          report.fileName,
          report.mimeType,
        );
        await FileSystem.writeAsStringAsync(destination, base64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        return 'saved';
      }
    }
    await Share.share(
      Platform.OS === 'ios' ? { url: report.uri } : { message: report.fileName, url: report.uri },
    );
    return 'shared';
  },
};
