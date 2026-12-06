import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useToast } from '@/context/ToastContext';
import { useAppPalette } from '@/hooks/use-app-palette';
import { getCurrentUserId, getCurrentUserRoles } from '@/services/authService';
import {
  AccountService,
  type LoanActivityDto,
  type LoanDetailDto,
  type MemberDto,
  type RepaymentScheduleDto,
} from '@/services/accountService';

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatMoney(value?: number | null): string {
  if (value === undefined || value === null) return '—';
  return `₦${value.toLocaleString()}`;
}

interface NextStepItem {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}

export default function LoanDetailsScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { isDark, colors, common } = useAppPalette();

  const params = useLocalSearchParams<{
    id?: string;
    applicantName?: string;
    loanName?: string;
    amount?: string;
    status?: string;
    created?: string;
    dueDate?: string;
  }>();

  const loanId = params.id || '';
  const initialAmount = params.amount ? parseFloat(params.amount) : undefined;
  const initialStatus = params.status || '';
  const initialLoanName = params.loanName || '';
  const initialApplicantName = params.applicantName || '';
  const initialCreated = params.created || params.dueDate || '';

  const [loanDetail, setLoanDetail] = useState<LoanDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canCloseLoan, setCanCloseLoan] = useState(false);
  const [canManageLoans, setCanManageLoans] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isActing, setIsActing] = useState(false);

  const [repaymentSchedule, setRepaymentSchedule] = useState<RepaymentScheduleDto[] | null>(null);
  const [isScheduleLoading, setIsScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [activities, setActivities] = useState<LoanActivityDto[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [showEditForm, setShowEditForm] = useState(false);
  const [editAmount, setEditAmount] = useState('');
  const [editComment, setEditComment] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [replacingMemberId, setReplacingMemberId] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberResults, setMemberResults] = useState<MemberDto[]>([]);
  const [isSearchingMembers, setIsSearchingMembers] = useState(false);

  // Theme colors (centralized in constants/app-theme.ts via useAppPalette)
  const bg = colors.bg;
  const textPrimary = colors.text;
  const textSecondary = colors.muted;
  const cardBg = colors.card;
  const inputBg = colors.input;
  const borderColor = colors.border;
  const primary = colors.primary;

  const fetchDetails = React.useCallback(async () => {
    if (!loanId) {
      setError('Missing loan ID');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const detail = await AccountService.getLoanDetail(loanId);
      setLoanDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load loan details');
    } finally {
      setIsLoading(false);
    }
  }, [loanId]);

  useEffect(() => {
    void fetchDetails();
  }, [fetchDetails]);

  const fetchRepaymentSchedule = React.useCallback(async () => {
    if (!loanId) {
      setScheduleError('Missing loan ID');
      return;
    }
    setIsScheduleLoading(true);
    setScheduleError(null);
    try {
      const schedule = await AccountService.getRepaymentSchedule(loanId);
      setRepaymentSchedule(schedule);
      setShowSchedule(true);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Unable to load repayment schedule');
    } finally {
      setIsScheduleLoading(false);
    }
  }, [loanId]);

  const handleScheduleButtonPress = () => {
    if (repaymentSchedule !== null) {
      setShowSchedule((prev) => !prev);
      return;
    }
    void fetchRepaymentSchedule();
  };

  useEffect(() => {
    void getCurrentUserRoles()
      .then((roles) => {
        const privileged = roles.some((role) => ['Admin', 'Accountant', 'Secretary'].includes(role));
        setCanCloseLoan(privileged);
        setCanManageLoans(privileged);
      })
      .catch(() => {
        setCanCloseLoan(false);
        setCanManageLoans(false);
      });
    void getCurrentUserId()
      .then((id) => setCurrentUserId(id))
      .catch(() => setCurrentUserId(null));
  }, []);

  const loanStatusLower = (loanDetail?.status ?? '').toLowerCase();
  const isPending = loanStatusLower === 'pending';
  const isApplicant = !!currentUserId && !!loanDetail?.applicantId &&
    currentUserId.toLowerCase() === loanDetail.applicantId.toLowerCase();

  const toggleHistory = () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next && !historyLoaded && loanId) {
      setIsHistoryLoading(true);
      setHistoryError(null);
      AccountService.getLoanActivities(loanId)
        .then((items) => {
          setActivities(items);
          setHistoryLoaded(true);
        })
        .catch((err) => setHistoryError(err instanceof Error ? err.message : 'Unable to load loan history'))
        .finally(() => setIsHistoryLoading(false));
    }
  };

  const openEditForm = () => {
    setEditAmount(loanDetail?.amount != null ? String(loanDetail.amount) : '');
    setEditComment(loanDetail?.loanPurpose ?? '');
    setEditDuration(loanDetail?.loanDuration != null ? String(loanDetail.loanDuration) : '');
    setShowEditForm(true);
  };

  const handleSaveEdit = () => {
    if (!loanId) return;
    const payload: { amount?: number; comment?: string; duration?: number } = {};
    if (editAmount.trim() !== '') {
      const parsed = Number(editAmount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        showToast('Enter a valid amount.', 'error');
        return;
      }
      payload.amount = parsed;
    }
    if (editComment.trim() !== '') payload.comment = editComment.trim();
    if (editDuration.trim() !== '') {
      const parsed = Number(editDuration);
      if (!Number.isInteger(parsed) || parsed < 1) {
        showToast('Duration must be at least 1 month.', 'error');
        return;
      }
      payload.duration = parsed;
    }
    if (Object.keys(payload).length === 0) {
      showToast('Change at least one field.', 'error');
      return;
    }
    setIsSavingEdit(true);
    AccountService.updateLoanDetails(loanId, payload)
      .then((message) => {
        showToast(message || 'Loan request updated. Guarantors will re-approve changed terms.', 'success');
        setShowEditForm(false);
        setHistoryLoaded(false);
        return fetchDetails();
      })
      .catch((err) => showToast(err instanceof Error ? err.message : 'Unable to update loan request.', 'error'))
      .finally(() => setIsSavingEdit(false));
  };

  const handleMemberSearch = (query: string) => {
    setMemberSearch(query);
    if (!query.trim()) {
      setMemberResults([]);
      return;
    }
    setIsSearchingMembers(true);
    AccountService.getMembers({ search: query })
      .then((res) => setMemberResults(res.items))
      .catch(() => setMemberResults([]))
      .finally(() => setIsSearchingMembers(false));
  };

  const handleReplaceGuarantor = (oldMemberId: string, newMemberId: string, newMemberName: string) => {
    if (!loanId) return;
    Alert.alert(
      'Replace guarantor?',
      `Replace with ${newMemberName}? They will be notified immediately.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          onPress: () => void (async () => {
            try {
              const message = await AccountService.replaceGuarantor(loanId, {
                oldGuarantorMemberId: oldMemberId,
                newGuarantorMemberId: newMemberId,
              });
              showToast(message || 'Guarantor replaced and notified.', 'success');
              setReplacingMemberId(null);
              setMemberSearch('');
              setMemberResults([]);
              setHistoryLoaded(false);
              await fetchDetails();
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Unable to replace guarantor.', 'error');
            }
          })(),
        },
      ]
    );
  };

  const fullyRepaid = (loanDetail?.loanBalance ?? 0) <= 0;
  const closeableStatus = ['disbursed', 'active', 'defaulted'].includes((loanDetail?.status ?? '').toLowerCase());
  const showCloseButton = canCloseLoan && closeableStatus && fullyRepaid;

  const handleLoanAction = (action: 'approve' | 'reject' | 'disburse') => {
    if (!loanId) return;
    const statusMap = { approve: 2, reject: 3, disburse: 4 } as const;
    const labels = { approve: 'Approve', reject: 'Reject', disburse: 'Disburse' } as const;
    Alert.alert(
      `${labels[action]} loan?`,
      `Are you sure you want to ${action} this loan request?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: labels[action],
          style: action === 'reject' ? 'destructive' : 'default',
          onPress: () => void (async () => {
            setIsActing(true);
            try {
              await AccountService.updateLoanStatus(loanId, statusMap[action]);
              showToast(`Loan ${action}d successfully.`, 'success');
              await fetchDetails();
            } catch (err) {
              showToast(err instanceof Error ? err.message : `Unable to ${action} loan.`, 'error');
            } finally {
              setIsActing(false);
            }
          })(),
        },
      ]
    );
  };

  const showApproveActions = canManageLoans && (loanStatusLower === 'pending' || loanStatusLower === 'approved');

  const handleCloseLoan = () => {
    if (!loanId) return;
    Alert.alert(
      'Close loan?',
      'Mark this loan as closed? This is only possible when the outstanding balance is fully repaid.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close Loan',
          onPress: () => void (async () => {
            setIsClosing(true);
            try {
              await AccountService.updateLoanStatus(loanId, 5);
              showToast('Loan closed successfully.', 'success');
              await fetchDetails();
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Unable to close loan.', 'error');
            } finally {
              setIsClosing(false);
            }
          })(),
        },
      ]
    );
  };

  const getScheduleStatusLabel = (status: number): string => {
    switch (status) {
      case 0:
        return 'Pending';
      case 1:
        return 'Partial';
      case 2:
        return 'Paid';
      case 3:
        return 'Overdue';
      default:
        return `Status ${status}`;
    }
  };

  const getScheduleStatusColor = (status: number): string => {
    switch (status) {
      case 1:
        return '#F59E0B';
      case 2:
        return '#10B981';
      case 3:
        return '#EF4444';
      default:
        return textSecondary;
    }
  };

  const getScheduleStatusBg = (status: number): string => {
    switch (status) {
      case 1:
        return isDark ? '#78350F' : '#FEF3C7';
      case 2:
        return isDark ? '#064E3B' : '#D1FAE5';
      case 3:
        return isDark ? '#7F1D1D' : '#FEE2E2';
      default:
        return isDark ? '#2D3748' : '#F3F4F6';
    }
  };

  const guarantors = loanDetail?.guarantors ?? [];
  const transactions = loanDetail?.transactions ?? [];

  const currentStatus = loanDetail?.status || initialStatus || '—';
  const currentAmount = loanDetail?.amount ?? initialAmount;
  const currentLoanName = loanDetail?.loanName || initialLoanName || 'Loan';
  const currentApplicant = loanDetail?.applicantName || initialApplicantName || '—';
  const currentPurpose = loanDetail?.loanPurpose?.trim() ? loanDetail.loanPurpose : null;

  const approvedGuarantorsCount = guarantors.filter(
    (g) => g.status?.toLowerCase() === 'approved'
  ).length;
  const pendingGuarantorsCount = guarantors.filter(
    (g) => g.status?.toLowerCase() === 'pending'
  ).length;
  const hasRejectedGuarantor = guarantors.some(
    (g) => g.status?.toLowerCase() === 'rejected'
  );

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'approved':
      case 'completed':
      case 'closed':
      case 'paid':
        return '#10B981';
      case 'pending':
        return '#F59E0B';
      case 'disbursed':
        return '#3B82F6';
      case 'active':
        return '#8B5CF6';
      case 'rejected':
      case 'failed':
        return '#EF4444';
      default:
        return textSecondary;
    }
  };

  const getStatusBgColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'approved':
      case 'completed':
      case 'closed':
      case 'paid':
        return isDark ? '#064E3B' : '#D1FAE5';
      case 'pending':
        return isDark ? '#78350F' : '#FEF3C7';
      case 'disbursed':
        return isDark ? '#1E3A8A' : '#DBEAFE';
      case 'active':
        return isDark ? '#2E1065' : '#EDE9FE';
      case 'rejected':
      case 'failed':
        return isDark ? '#7F1D1D' : '#FEE2E2';
      default:
        return isDark ? '#2D3748' : '#F3F4F6';
    }
  };

  const getStatusIconName = (status: string): keyof typeof Ionicons.glyphMap => {
    switch (status?.toLowerCase()) {
      case 'approved':
      case 'completed':
      case 'closed':
      case 'paid':
        return 'checkmark-circle';
      case 'pending':
        return 'time-outline';
      case 'disbursed':
        return 'shield-checkmark';
      case 'active':
        return 'pulse-outline';
      case 'rejected':
      case 'failed':
        return 'close-circle';
      default:
        return 'help-circle-outline';
    }
  };

  const allGuarantorsApproved = guarantors.length > 0 && approvedGuarantorsCount === guarantors.length;

  const nextSteps: NextStepItem[] = [
    {
      title: 'Guarantor Approvals',
      description:
        guarantors.length === 0
          ? 'No guarantors listed for this loan.'
          : hasRejectedGuarantor
            ? 'A guarantor has declined this loan request. You will need to select a new guarantor.'
            : pendingGuarantorsCount > 0
              ? `${pendingGuarantorsCount} guarantor${pendingGuarantorsCount > 1 ? 's are' : ' is'} awaiting your reminder to review and approve.`
              : 'All required guarantors have approved your loan application.',
      icon: hasRejectedGuarantor
        ? 'close-circle-outline'
        : pendingGuarantorsCount > 0 || guarantors.length === 0
          ? 'time-outline'
          : 'checkmark-circle-outline',
      color: hasRejectedGuarantor ? '#EF4444' : pendingGuarantorsCount > 0 || guarantors.length === 0 ? '#F59E0B' : '#10B981',
    },
    {
      title: 'Executive Committee Review',
      description: allGuarantorsApproved
        ? 'Guarantors cleared. Executive committee is reviewing credit terms.'
        : 'Committee review begins immediately after all guarantors approve.',
      icon: 'people-outline',
      color: '#3B82F6',
    },
    {
      title: 'Disbursement',
      description: 'Funds will be disbursed directly into your designated cooperative bank account.',
      icon: 'cash-outline',
      color: '#10B981',
    },
  ];

  const handleRemindGuarantor = (guarantorName: string) => {
    showToast(
      `A notification reminder has been queued for ${guarantorName} to approve your loan request.`,
      'info'
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]} edges={['left', 'right', 'bottom']}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Loan Request Details',
          headerTitleStyle: { fontWeight: 'bold' },
          headerTintColor: textPrimary,
          headerStyle: { backgroundColor: bg },
          headerShadowVisible: false,
        }}
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {isLoading && !loanDetail ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={primary} />
            <Text style={[styles.centerStateText, { color: textSecondary }]}>Loading loan details…</Text>
          </View>
        ) : null}

        {error && !loanDetail ? (
          <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor }]}>
            <View style={styles.centerState}>
              <Ionicons name="alert-circle-outline" size={44} color="#EF4444" />
              <Text style={[styles.centerStateTitle, { color: textPrimary }]}>Failed to load loan</Text>
              <Text style={[styles.centerStateText, { color: textSecondary }]}>{error}</Text>
              <TouchableOpacity style={[styles.retryButton, { backgroundColor: primary }]} onPress={() => void fetchDetails()}>
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.backLink} onPress={() => router.back()}>
                <Text style={[styles.backLinkText, { color: primary }]}>Back to loans</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {error && loanDetail ? (
          <View style={[styles.inlineError, { backgroundColor: isDark ? '#7F1D1D' : '#FEE2E2' }]}>
            <Text style={[styles.inlineErrorText, { color: isDark ? '#FECACA' : '#991B1B' }]}>{error}</Text>
          </View>
        ) : null}

        {/* Top Status Card */}
        <View style={[styles.statusHeroCard, { backgroundColor: cardBg, borderColor }]}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.loanTitle, { color: textPrimary }]}>{currentLoanName}</Text>
              <Text style={[styles.loanIdText, { color: textSecondary }]}>Application #{loanId}</Text>
            </View>

            <View style={[styles.statusBadge, { backgroundColor: getStatusBgColor(currentStatus) }]}>
              <Ionicons
                name={getStatusIconName(currentStatus)}
                size={14}
                color={getStatusColor(currentStatus)}
              />
              <Text style={[styles.statusBadgeText, { color: getStatusColor(currentStatus) }]}>
                {currentStatus}
              </Text>
            </View>
          </View>

          <Text style={[styles.amountBig, { color: textPrimary }]}>
            {currentAmount !== undefined ? formatMoney(currentAmount) : '—'}
          </Text>

          <View style={[styles.heroDivider, { backgroundColor: borderColor }]} />

          {/* Quick Metrics */}
          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: textSecondary }]}>APPLICANT</Text>
              <Text style={[styles.metricValue, { color: textPrimary }]} numberOfLines={1}>
                {currentApplicant}
              </Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: textSecondary }]}>REQUESTED</Text>
              <Text style={[styles.metricValue, { color: textPrimary }]}>{formatDate(initialCreated)}</Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: textSecondary }]}>DURATION</Text>
              <Text style={[styles.metricValue, { color: textPrimary }]}>
                {loanDetail?.loanDuration || loanDetail?.repaymentPeriod
                  ? `${loanDetail?.loanDuration || loanDetail?.repaymentPeriod} Months`
                  : '—'}
              </Text>
            </View>
          </View>

          {(loanDetail?.membershipId || loanDetail?.membershipType) && (
            <View style={[styles.membershipRow, { borderTopColor: borderColor }]}>
              <Text style={[styles.membershipText, { color: textSecondary }]}>
                Membership: <Text style={{ color: textPrimary, fontWeight: '700' }}>{loanDetail.membershipId || '—'}</Text>
                {loanDetail.membershipType ? `  •  ${loanDetail.membershipType}` : ''}
              </Text>
              {loanDetail.totalSavings !== undefined ? (
                <Text style={[styles.membershipText, { color: textSecondary }]}>
                  Total savings: <Text style={{ color: textPrimary, fontWeight: '700' }}>{formatMoney(loanDetail.totalSavings)}</Text>
                </Text>
              ) : null}
            </View>
          )}

          {showCloseButton ? (
            <TouchableOpacity
              style={[styles.closeButton, { backgroundColor: '#059669' }]}
              onPress={handleCloseLoan}
              disabled={isClosing}
            >
              {isClosing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-done-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.closeButtonText}>Close Loan</Text>
                </>
              )}
            </TouchableOpacity>
          ) : null}

          {isApplicant && isPending ? (
            <View style={styles.loanActions}>
              <TouchableOpacity
                style={[styles.loanActionButton, { backgroundColor: primary }]}
                onPress={openEditForm}
              >
                <Text style={styles.loanActionText}>Edit Request</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {showEditForm ? (
            <View style={[styles.editCard, { backgroundColor: inputBg, borderColor }]}>
              <Text style={[styles.sectionTitle, { color: textPrimary, marginBottom: 12 }]}>Edit Request</Text>
              <Text style={[styles.editHint, { color: textSecondary }]}>
                Changes to amount or duration reset guarantor approvals.
              </Text>
              <Text style={[styles.inputLabel, { color: textSecondary }]}>Amount (₦)</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: cardBg, borderColor, color: textPrimary }]}
                keyboardType="numeric"
                value={editAmount}
                onChangeText={setEditAmount}
                placeholder="e.g. 500000"
                placeholderTextColor={textSecondary}
              />
              <Text style={[styles.inputLabel, { color: textSecondary }]}>Purpose</Text>
              <TextInput
                style={[styles.textInput, styles.textArea, { backgroundColor: cardBg, borderColor, color: textPrimary }]}
                multiline
                value={editComment}
                onChangeText={setEditComment}
                placeholder="Why do you need this loan?"
                placeholderTextColor={textSecondary}
              />
              <Text style={[styles.inputLabel, { color: textSecondary }]}>Duration (months)</Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: cardBg, borderColor, color: textPrimary }]}
                keyboardType="numeric"
                value={editDuration}
                onChangeText={setEditDuration}
                placeholder="e.g. 12"
                placeholderTextColor={textSecondary}
              />
              <View style={styles.editActions}>
                <TouchableOpacity
                  style={[styles.editCancelButton, { borderColor }]}
                  onPress={() => setShowEditForm(false)}
                  disabled={isSavingEdit}
                >
                  <Text style={[styles.editCancelText, { color: textPrimary }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.editSaveButton, { backgroundColor: primary }, isSavingEdit && styles.disabledButton]}
                  onPress={handleSaveEdit}
                  disabled={isSavingEdit}
                >
                  {isSavingEdit
                    ? <ActivityIndicator size="small" color="#FFFFFF" />
                    : <Text style={styles.editSaveText}>Save Changes</Text>}
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {showApproveActions ? (
            <View style={styles.loanActions}>
              {loanStatusLower === 'pending' ? (
                <TouchableOpacity
                  style={[styles.loanActionButton, { backgroundColor: primary }]}
                  onPress={() => handleLoanAction('approve')}
                  disabled={isActing}
                >
                  {isActing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.loanActionText}>Approve</Text>
                  )}
                </TouchableOpacity>
              ) : null}
              {loanStatusLower === 'approved' ? (
                <TouchableOpacity
                  style={[styles.loanActionButton, { backgroundColor: primary }]}
                  onPress={() => handleLoanAction('disburse')}
                  disabled={isActing}
                >
                  {isActing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.loanActionText}>Disburse</Text>
                  )}
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={[styles.loanActionButton, styles.loanRejectButton, { borderColor: colors.danger }]}
                onPress={() => handleLoanAction('reject')}
                disabled={isActing}
              >
                <Text style={[styles.loanActionText, { color: colors.danger }]}>Reject</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* GUARANTOR APPROVALS SECTION - Main Requirement */}
        <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor }]}>
          <View style={styles.sectionHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: textPrimary }]}>Guarantor Approvals</Text>
              <Text style={[styles.sectionSub, { color: textSecondary }]}>
                {approvedGuarantorsCount} of {guarantors.length} guarantors approved
              </Text>
            </View>

            {guarantors.length > 0 ? (
              <View
                style={[
                  styles.miniProgressBadge,
                  {
                    backgroundColor:
                      approvedGuarantorsCount === guarantors.length
                        ? '#D1FAE5'
                        : hasRejectedGuarantor
                          ? '#FEE2E2'
                          : '#FEF3C7',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.miniProgressText,
                    {
                      color:
                        approvedGuarantorsCount === guarantors.length
                          ? '#064E3B'
                          : hasRejectedGuarantor
                            ? '#991B1B'
                            : '#92400E',
                    },
                  ]}
                >
                  {approvedGuarantorsCount === guarantors.length
                    ? 'All Approved'
                    : hasRejectedGuarantor
                      ? 'Declined by Guarantor'
                      : 'Awaiting Approvals'}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Guarantors List */}
          <View style={styles.guarantorsList}>
            {guarantors.length === 0 ? (
              <View style={[styles.emptyInline, { backgroundColor: inputBg, borderColor }]}>
                <Ionicons name="people-outline" size={22} color={textSecondary} />
                <Text style={[styles.emptyInlineText, { color: textSecondary }]}>
                  {isLoading ? 'Loading guarantors…' : 'No guarantors listed for this loan.'}
                </Text>
              </View>
            ) : null}
            {guarantors.map((guarantor, index) => {
              const gStatus = guarantor.status || 'Pending';
              const isPending = gStatus.toLowerCase() === 'pending';
              const isApproved = gStatus.toLowerCase() === 'approved';
              const isRejected = gStatus.toLowerCase() === 'rejected';

              return (
                <View
                  key={index}
                  style={[
                    styles.guarantorItemCard,
                    {
                      backgroundColor: inputBg,
                      borderColor: isApproved ? '#10B98140' : isRejected ? '#EF444440' : borderColor,
                    },
                  ]}
                >
                  <View style={styles.guarantorLeft}>
                    <View
                      style={[
                        styles.avatarCircle,
                        {
                          backgroundColor: isApproved ? '#10B981' : isRejected ? '#EF4444' : primary,
                        },
                      ]}
                    >
                      <Text style={styles.avatarText}>
                        {(guarantor.guarantorName || 'G').charAt(0).toUpperCase()}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.guarantorName, { color: textPrimary }]}>
                        {guarantor.guarantorName}
                      </Text>
                      <Text style={[styles.guarantorRole, { color: textSecondary }]}>
                        Cooperative Member Guarantor
                      </Text>
                    </View>
                  </View>

                  <View style={styles.guarantorRight}>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusBgColor(gStatus) }]}>
                      <Ionicons
                        name={getStatusIconName(gStatus)}
                        size={12}
                        color={getStatusColor(gStatus)}
                      />
                      <Text style={[styles.statusBadgeText, { color: getStatusColor(gStatus) }]}>
                        {gStatus}
                      </Text>
                    </View>

                    {isPending && (
                      <TouchableOpacity
                        style={common.outlineButton}
                        onPress={() => handleRemindGuarantor(guarantor.guarantorName)}
                      >
                        <Ionicons name="notifications-outline" size={12} color={primary} />
                        <Text style={common.outlineButtonText}>Remind</Text>
                      </TouchableOpacity>
                    )}
                    {isPending && isApplicant && guarantor.guarantorMemberId ? (
                      <TouchableOpacity
                        style={common.outlineButton}
                        onPress={() => {
                          setReplacingMemberId(guarantor.guarantorMemberId as string);
                          setMemberSearch('');
                          setMemberResults([]);
                        }}
                      >
                        <Ionicons name="swap-horizontal-outline" size={12} color={primary} />
                        <Text style={common.outlineButtonText}>Replace</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Replace guarantor search panel */}
        {replacingMemberId !== null ? (
          <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary, marginBottom: 4 }]}>Select Replacement</Text>
            <Text style={[styles.sectionSub, { color: textSecondary, marginBottom: 12 }]}>
              Search members. The new guarantor is notified immediately.
            </Text>
            <TextInput
              style={[styles.textInput, { backgroundColor: inputBg, borderColor, color: textPrimary, marginBottom: 12 }]}
              value={memberSearch}
              onChangeText={handleMemberSearch}
              placeholder="Search by name..."
              placeholderTextColor={textSecondary}
            />
            {isSearchingMembers ? (
              <ActivityIndicator size="small" color={primary} />
            ) : (
              memberResults
                .filter((m) => m.id !== replacingMemberId && m.id !== loanDetail?.applicantId)
                .map((m) => (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.memberResult, { backgroundColor: inputBg, borderColor }]}
                    onPress={() => handleReplaceGuarantor(
                      replacingMemberId,
                      m.id,
                      `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim() || 'New guarantor'
                    )}
                  >
                    <Text style={[styles.memberResultName, { color: textPrimary }]}>
                      {`${m.firstName ?? ''} ${m.lastName ?? ''}`.trim() || 'Unnamed member'}
                    </Text>
                    <Text style={[styles.memberResultSub, { color: textSecondary }]}>
                      {m.membershipId ?? ''}{m.membershipId ? '  •  ' : ''}Member
                    </Text>
                  </TouchableOpacity>
                ))
            )}
            <TouchableOpacity
              style={[styles.editCancelButton, { borderColor, marginTop: 12 }]}
              onPress={() => {
                setReplacingMemberId(null);
                setMemberSearch('');
                setMemberResults([]);
              }}
            >
              <Text style={[styles.editCancelText, { color: textPrimary }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Loan Purpose & Terms */}
        <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary, marginBottom: 12 }]}>
            Loan Purpose & Information
          </Text>

          {currentPurpose ? (
            <View style={[styles.detailBox, { backgroundColor: inputBg, borderColor }]}>
              <Text style={[styles.detailBoxLabel, { color: textSecondary }]}>PURPOSE</Text>
              <Text style={[styles.detailBoxText, { color: textPrimary }]}>"{currentPurpose}"</Text>
            </View>
          ) : null}

          <View style={styles.termsGrid}>
            <View style={[styles.termRow, { borderBottomColor: borderColor }]}>
              <Text style={[styles.termLabel, { color: textSecondary }]}>Interest Rate</Text>
              <Text style={[styles.termValue, { color: textPrimary }]}>
                {loanDetail?.interestRate !== undefined && loanDetail?.interestRate !== null
                  ? `${(loanDetail.interestRate * 100).toFixed(2).replace(/\.?0+$/, '')}%`
                  : '—'}
              </Text>
            </View>

            <View style={[styles.termRow, { borderBottomColor: borderColor }]}>
              <Text style={[styles.termLabel, { color: textSecondary }]}>Interest Type / Strategy</Text>
              <Text style={[styles.termValue, { color: textPrimary }]}>
                {[loanDetail?.interestType, loanDetail?.interestStrategy].filter(Boolean).join(' / ') || '—'}
              </Text>
            </View>

            <View style={[styles.termRow, { borderBottomColor: borderColor }]}>
              <Text style={[styles.termLabel, { color: textSecondary }]}>Total Interest</Text>
              <Text style={[styles.termValue, { color: textPrimary }]}>{formatMoney(loanDetail?.totalInterest)}</Text>
            </View>

            <View style={[styles.termRow, { borderBottomColor: borderColor }]}>
              <Text style={[styles.termLabel, { color: textSecondary }]}>Monthly Repayment</Text>
              <Text style={[styles.termValue, { color: textPrimary }]}>
                {loanDetail?.monthlyRepayment ? formatMoney(loanDetail.monthlyRepayment) : '—'}
              </Text>
            </View>

            <View style={[styles.termRow, { borderBottomColor: borderColor }]}>
              <Text style={[styles.termLabel, { color: textSecondary }]}>Repayment Period</Text>
              <Text style={[styles.termValue, { color: textPrimary }]}>
                {loanDetail?.repaymentPeriod ? `${loanDetail.repaymentPeriod} Months` : '—'}
              </Text>
            </View>

            <View style={[styles.termRow, { borderBottomColor: borderColor }]}>
              <Text style={[styles.termLabel, { color: textSecondary }]}>Processing Fee</Text>
              <Text style={[styles.termValue, { color: textPrimary }]}>{formatMoney(loanDetail?.processingFee)}</Text>
            </View>

            <View style={[styles.termRow, { borderBottomWidth: 0 }]}>
              <Text style={[styles.termLabel, { color: textSecondary }]}>Fee Payment Status</Text>
              <Text
                style={[
                  styles.termValue,
                  {
                    color:
                      loanDetail?.feePaymentStatus?.toLowerCase() === 'approved' ||
                        loanDetail?.feePaymentStatus?.toLowerCase() === 'paid'
                        ? '#10B981'
                        : textPrimary,
                  },
                ]}
              >
                {loanDetail?.feePaymentStatus || '—'}
              </Text>
            </View>
          </View>
        </View>

        {/* Repayment Schedule */}
        <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor }]}>
          <View style={styles.sectionHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: textPrimary }]}>Repayment Schedule</Text>
              <Text style={[styles.sectionSub, { color: textSecondary }]}>
                {repaymentSchedule === null
                  ? 'View installment due dates and amounts for this loan'
                  : `${repaymentSchedule.length} installment${repaymentSchedule.length === 1 ? '' : 's'}`}
              </Text>
            </View>
            {repaymentSchedule !== null && repaymentSchedule.length > 0 ? (
              <TouchableOpacity
                style={[styles.refreshScheduleButton, { borderColor: primary }]}
                onPress={() => void fetchRepaymentSchedule()}
                disabled={isScheduleLoading}
              >
                <Ionicons name="refresh-outline" size={12} color={primary} />
                <Text style={[styles.refreshScheduleButtonText, { color: primary }]}>Refresh</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            style={[
              styles.scheduleButton,
              { backgroundColor: primary },
              (isScheduleLoading || !loanId) && styles.scheduleButtonDisabled,
            ]}
            onPress={handleScheduleButtonPress}
            disabled={isScheduleLoading || !loanId}
            activeOpacity={0.85}
          >
            {isScheduleLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons
                name={repaymentSchedule !== null && showSchedule ? 'chevron-up' : 'calendar-outline'}
                size={16}
                color="#FFFFFF"
              />
            )}
            <Text style={styles.scheduleButtonText}>
              {isScheduleLoading
                ? 'Loading Schedule…'
                : repaymentSchedule === null
                  ? 'View Repayment Schedule'
                  : showSchedule
                    ? 'Hide Repayment Schedule'
                    : 'Show Repayment Schedule'}
            </Text>
          </TouchableOpacity>

          {scheduleError ? (
            <View style={[styles.scheduleErrorBox, { backgroundColor: isDark ? '#7F1D1D' : '#FEE2E2' }]}>
              <Text style={[styles.scheduleErrorText, { color: isDark ? '#FECACA' : '#991B1B' }]}>
                {scheduleError}
              </Text>
              <TouchableOpacity onPress={() => void fetchRepaymentSchedule()}>
                <Text style={[styles.scheduleRetryText, { color: isDark ? '#FECACA' : '#991B1B' }]}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {showSchedule && repaymentSchedule !== null ? (
            repaymentSchedule.length === 0 ? (
              <View style={[styles.emptyInline, { backgroundColor: inputBg, borderColor }]}>
                <Ionicons name="calendar-outline" size={22} color={textSecondary} />
                <Text style={[styles.emptyInlineText, { color: textSecondary }]}>
                  No repayment schedule available for this loan yet.
                </Text>
              </View>
            ) : (
              <View style={styles.scheduleList}>
                {repaymentSchedule.map((item) => (
                  <View
                    key={item.installmentNo}
                    style={[styles.installmentCard, { backgroundColor: inputBg, borderColor }]}
                  >
                    <View style={styles.installmentHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.installmentTitle, { color: textPrimary }]}>
                          Installment #{item.installmentNo}
                        </Text>
                        <Text style={[styles.installmentDueDate, { color: textSecondary }]}>
                          Due {formatDate(item.dueDate)}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: getScheduleStatusBg(item.status) },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            { color: getScheduleStatusColor(item.status) },
                          ]}
                        >
                          {getScheduleStatusLabel(item.status)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.installmentGrid}>
                      <View style={styles.installmentMetric}>
                        <Text style={[styles.metricLabel, { color: textSecondary }]}>PRINCIPAL</Text>
                        <Text style={[styles.installmentMetricValue, { color: textPrimary }]}>
                          {formatMoney(item.principalExpected)}
                        </Text>
                      </View>
                      <View style={styles.installmentMetric}>
                        <Text style={[styles.metricLabel, { color: textSecondary }]}>INTEREST</Text>
                        <Text style={[styles.installmentMetricValue, { color: textPrimary }]}>
                          {formatMoney(item.interestExpected)}
                        </Text>
                      </View>
                      <View style={styles.installmentMetric}>
                        <Text style={[styles.metricLabel, { color: textSecondary }]}>TOTAL EXPECTED</Text>
                        <Text style={[styles.installmentMetricValue, { color: textPrimary }]}>
                          {formatMoney(item.totalExpected)}
                        </Text>
                      </View>
                      <View style={styles.installmentMetric}>
                        <Text style={[styles.metricLabel, { color: textSecondary }]}>AMOUNT PAID</Text>
                        <Text style={[styles.installmentMetricValue, { color: '#10B981' }]}>
                          {formatMoney(item.amountPaid)}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.installmentFooter, { borderTopColor: borderColor }]}>
                      <Text style={[styles.installmentFooterLabel, { color: textSecondary }]}>
                        Balance Remaining
                      </Text>
                      <Text style={[styles.installmentFooterValue, { color: textPrimary }]}>
                        {formatMoney(item.balanceRemaining)}
                      </Text>
                    </View>
                  </View>
                ))}

                <View style={[styles.scheduleTotals, { borderTopColor: borderColor }]}>
                  <View style={styles.scheduleTotalRow}>
                    <Text style={[styles.scheduleTotalLabel, { color: textSecondary }]}>Total Expected</Text>
                    <Text style={[styles.scheduleTotalValue, { color: textPrimary }]}>
                      {formatMoney(repaymentSchedule.reduce((sum, i) => sum + (i.totalExpected || 0), 0))}
                    </Text>
                  </View>
                  <View style={styles.scheduleTotalRow}>
                    <Text style={[styles.scheduleTotalLabel, { color: textSecondary }]}>Total Paid</Text>
                    <Text style={[styles.scheduleTotalValue, { color: '#10B981' }]}>
                      {formatMoney(repaymentSchedule.reduce((sum, i) => sum + (i.amountPaid || 0), 0))}
                    </Text>
                  </View>
                </View>
              </View>
            )
          ) : null}
        </View>

        {/* Transactions */}
        <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary, marginBottom: 12 }]}>Transactions</Text>
          {transactions.length === 0 ? (
            <View style={[styles.emptyInline, { backgroundColor: inputBg, borderColor }]}>
              <Ionicons name="receipt-outline" size={22} color={textSecondary} />
              <Text style={[styles.emptyInlineText, { color: textSecondary }]}>
                {isLoading ? 'Loading transactions…' : 'No transactions for this loan yet.'}
              </Text>
            </View>
          ) : (
            <View style={styles.transactionsList}>
              {transactions.map((tx, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.transactionRow,
                    { borderBottomColor: borderColor, borderBottomWidth: idx === transactions.length - 1 ? 0 : 1 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.transactionName, { color: textPrimary }]}>{tx.transactionName}</Text>
                    <Text style={[styles.transactionDate, { color: textSecondary }]}>{formatDate(tx.date)}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.transactionAmount, { color: textPrimary }]}>{formatMoney(tx.amount)}</Text>
                    <View style={[styles.statusBadge, { backgroundColor: getStatusBgColor(tx.status) }]}>
                      <Text style={[styles.statusBadgeText, { color: getStatusColor(tx.status) }]}>{tx.status}</Text>
                    </View>
                    <Text style={[styles.transactionBalance, { color: textSecondary }]}>
                      Bal: {formatMoney(Math.abs(tx.balance))}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Loan History - lazily loaded only when opened */}
        <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor }]}>
          <View style={styles.sectionHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: textPrimary }]}>Loan History</Text>
              <Text style={[styles.sectionSub, { color: textSecondary }]}>
                Every action on this loan, and who performed it
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.refreshScheduleButton, { borderColor: primary }]}
              onPress={toggleHistory}
              disabled={isHistoryLoading || !loanId}
            >
              <Ionicons
                name={showHistory ? 'chevron-up' : 'time-outline'}
                size={12}
                color={primary}
              />
              <Text style={[styles.refreshScheduleButtonText, { color: primary }]}>
                {showHistory ? 'Hide' : 'Show log'}
              </Text>
            </TouchableOpacity>
          </View>

          {showHistory ? (
            isHistoryLoading ? (
              <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={primary} />
              </View>
            ) : historyError ? (
              <View style={[styles.emptyInline, { backgroundColor: inputBg, borderColor }]}>
                <Text style={[styles.emptyInlineText, { color: textSecondary }]}>{historyError}</Text>
                <TouchableOpacity onPress={toggleHistory}>
                  <Text style={[styles.scheduleRetryText, { color: primary }]}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : activities.length === 0 ? (
              <View style={[styles.emptyInline, { backgroundColor: inputBg, borderColor }]}>
                <Ionicons name="receipt-outline" size={22} color={textSecondary} />
                <Text style={[styles.emptyInlineText, { color: textSecondary }]}>
                  No history recorded for this loan yet.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 14 }}>
                {activities.map((act, idx) => (
                  <View key={idx} style={[styles.historyItem, { borderBottomColor: borderColor, borderBottomWidth: idx === activities.length - 1 ? 0 : 1 }]}>
                    <View style={[styles.stepIconContainer, { backgroundColor: primary + '15' }]}>
                      <Ionicons name="ellipse-outline" size={16} color={primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.stepTitle, { color: textPrimary }]}>{act.activityType}</Text>
                      <Text style={[styles.stepDesc, { color: textSecondary }]}>{act.details}</Text>
                      <Text style={[styles.historyMeta, { color: textSecondary }]}>
                        {act.actorName ? `${act.actorName}  •  ` : ''}{formatDate(act.dateCreated)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )
          ) : null}
        </View>

        {/* Next Steps Guidance (Web flow) */}
        <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary, marginBottom: 14 }]}>Next Steps</Text>

          <View style={styles.stepsList}>
            {nextSteps.map((step, idx) => (
              <View key={idx} style={styles.stepItem}>
                <View style={[styles.stepIconContainer, { backgroundColor: step.color + '15' }]}>
                  <Ionicons name={step.icon} size={20} color={step.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stepTitle, { color: textPrimary }]}>{step.title}</Text>
                  <Text style={[styles.stepDesc, { color: textSecondary }]}>{step.description}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Contextual support entry */}
        <TouchableOpacity
          style={[styles.reportButton, { backgroundColor: cardBg, borderColor }]}
          onPress={() =>
            router.push({
              pathname: '/create-ticket',
              params: {
                category: 'LoanIssue',
                subject: `Issue with Loan ${currentLoanName} (#${loanId.slice(0, 8)})`,
              },
            })
          }
        >
          <Ionicons name="headset-outline" size={20} color={primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.reportTitle, { color: textPrimary }]}>Report an Issue</Text>
            <Text style={[styles.reportSubtitle, { color: textSecondary }]}>
              Get help with this loan from support
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={textSecondary} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingTop: 8,
    paddingBottom: 40,
    gap: 16,
  },
  statusHeroCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  loanTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  loanIdText: {
    fontSize: 12,
    marginTop: 2,
  },
  amountBig: {
    fontSize: 32,
    fontWeight: '800',
    marginVertical: 4,
  },
  heroDivider: {
    height: 1,
    marginVertical: 14,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricItem: {
    flex: 1,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionSub: {
    fontSize: 12,
    marginTop: 2,
  },
  miniProgressBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  miniProgressText: {
    fontSize: 11,
    fontWeight: '700',
  },
  guarantorsList: {
    gap: 10,
  },
  guarantorItemCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  guarantorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  guarantorName: {
    fontSize: 14,
    fontWeight: '700',
  },
  guarantorRole: {
    fontSize: 11,
    marginTop: 2,
  },
  guarantorRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  detailBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  detailBoxLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  detailBoxText: {
    fontSize: 13,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  termsGrid: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    overflow: 'hidden',
  },
  termRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  termLabel: {
    fontSize: 12,
  },
  termValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  centerStateTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 6,
  },
  centerStateText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  retryButton: {
    marginTop: 10,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  backLink: {
    marginTop: 10,
    padding: 6,
  },
  backLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  reportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  reportTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  reportSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  inlineError: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inlineErrorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  membershipRow: {
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
    gap: 4,
  },
  membershipText: {
    fontSize: 12,
  },
  closeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 14,
    gap: 8,
  },
  closeButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  loanActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  loanActionButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loanRejectButton: {
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  loanActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  emptyInline: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    gap: 6,
  },
  historyItem: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    paddingBottom: 14,
  },
  historyMeta: {
    fontSize: 11,
    marginTop: 4,
  },
  editCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginTop: 12,
  },
  editHint: {
    fontSize: 12,
    marginBottom: 12,
    lineHeight: 17,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 4,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  editActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  editCancelButton: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  editCancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  editSaveButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  editSaveText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.6,
  },
  memberResult: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  memberResultName: {
    fontSize: 14,
    fontWeight: '700',
  },
  memberResultSub: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyInlineText: {
    fontSize: 12,
    textAlign: 'center',
  },
  transactionsList: {},
  transactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 10,
  },
  transactionName: {
    fontSize: 13,
    fontWeight: '700',
  },
  transactionDate: {
    fontSize: 11,
    marginTop: 2,
  },
  transactionAmount: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  transactionBalance: {
    fontSize: 11,
    marginTop: 4,
  },
  scheduleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  scheduleButtonDisabled: {
    opacity: 0.6,
  },
  scheduleButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  refreshScheduleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  refreshScheduleButtonText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scheduleErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  scheduleErrorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  scheduleRetryText: {
    fontSize: 12,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  scheduleList: {
    gap: 10,
  },
  installmentCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  installmentHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  installmentTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  installmentDueDate: {
    fontSize: 11,
    marginTop: 2,
  },
  installmentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
  },
  installmentMetric: {
    width: '50%',
    paddingRight: 8,
  },
  installmentMetricValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  installmentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    marginTop: 12,
    paddingTop: 10,
  },
  installmentFooterLabel: {
    fontSize: 12,
  },
  installmentFooterValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  scheduleTotals: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 6,
  },
  scheduleTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scheduleTotalLabel: {
    fontSize: 12,
  },
  scheduleTotalValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  stepsList: {
    gap: 14,
  },
  stepItem: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  stepIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  stepDesc: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
});

