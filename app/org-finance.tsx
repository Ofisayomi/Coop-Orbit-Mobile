import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useToast } from '@/context/ToastContext';
import { useAppPalette } from '@/hooks/use-app-palette';
import { getCurrentUserRoles, PRIVILEGED_MEMBER_ROLES } from '@/services/authService';
import {
  OrgFinanceService,
  type OrgFinanceRequestDto,
  type ProfitAndLossDto,
} from '@/services/org-finance-service';

type Section = 'entries' | 'pnl';
type StatusFilter = 'All' | 'Pending' | 'Approved' | 'Rejected';

const STATUS_FILTERS: StatusFilter[] = ['All', 'Pending', 'Approved', 'Resolved'];

function formatNaira(value: number): string {
  const amount = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `\u20A6${amount.toFixed(2)}`;
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Strict YYYY-MM-DD parse. Returns null instead of throwing on bad input. */
function parseDay(input: string, endOfDay: boolean): string | null {
  const text = input.trim();
  if (!DATE_RE.test(text)) return null;
  const d = new Date(endOfDay ? `${text}T23:59:59` : `${text}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function toFiniteNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

type PnlSectionProps = {
  children: React.ReactNode;
  tint: string;
  textColor: string;
  onRetry: () => void;
};

/**
 * Catches render crashes inside the P&L section and shows a fallback
 * instead of taking down the screen.
 */
class PnlErrorBoundary extends React.Component<PnlSectionProps, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.setState({ hasError: true });
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
    this.props.onRetry();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <View style={{ borderRadius: 14, borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FEF2F2', padding: 16, alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: '#991B1B' }}>Could not display this report</Text>
          <Text style={{ fontSize: 12, color: '#991B1B', textAlign: 'center' }}>Something went wrong while drawing the numbers. Your data is safe — try again.</Text>
          <TouchableOpacity
            style={{ backgroundColor: this.props.tint, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 }}
            onPress={this.handleRetry}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

function toIsoDateInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function OrgFinanceScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { colors } = useAppPalette();
  const bg = colors.bg;
  const textPrimary = colors.text;
  const textSecondary = colors.muted;
  const cardBg = colors.card;
  const inputBorder = colors.border;
  const inputBg = colors.input;
  const primary = colors.primary;

  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [canApprove, setCanApprove] = useState(false);
  const [section, setSection] = useState<Section>('entries');
  const [rows, setRows] = useState<OrgFinanceRequestDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [revertRow, setRevertRow] = useState<OrgFinanceRequestDto | null>(null);
  const [revertReason, setRevertReason] = useState('');

  const [pnlFrom, setPnlFrom] = useState(() => {
    const d = new Date();
    return toIsoDateInput(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [pnlTo, setPnlTo] = useState(() => toIsoDateInput(new Date()));
  const [pnl, setPnl] = useState<ProfitAndLossDto | null>(null);
  const [isPnlLoading, setIsPnlLoading] = useState(false);

  useEffect(() => {
    void getCurrentUserRoles()
      .then((roles) => {
        const privileged = roles.some((role) => PRIVILEGED_MEMBER_ROLES.includes(role));
        setAuthorized(privileged);
        setCanApprove(roles.some((role) => role === 'Admin' || role === 'Accountant'));
      })
      .catch(() => setAuthorized(false));
  }, []);

  const fetchRows = useCallback(async (refreshing = false) => {
    if (refreshing) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);
    try {
      setRows(await OrgFinanceService.getRequests());
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Unable to load entries.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authorized) void fetchRows();
  }, [authorized, fetchRows]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'All') return rows;
    const want = statusFilter === 'Resolved' ? 'Approved' : statusFilter;
    return rows.filter((r) => r.status === want);
  }, [rows, statusFilter]);

  const pendingRows = useMemo(() => rows.filter((r) => r.status === 'Pending'), [rows]);

  const loadPnl = useCallback(async () => {
    const fromIso = parseDay(pnlFrom, false);
    const toIso = parseDay(pnlTo, true);
    if (!fromIso || !toIso) {
      showToast('Enter valid dates as YYYY-MM-DD.', 'error');
      return;
    }
    if (fromIso > toIso) {
      showToast('The from date must be on or before the to date.', 'error');
      return;
    }
    setIsPnlLoading(true);
    try {
      const data = await OrgFinanceService.getProfitAndLoss(fromIso, toIso);
      const line = (l: unknown) => ({
        label: String((l as { label?: unknown })?.label ?? 'Item'),
        amount: toFiniteNumber((l as { amount?: unknown })?.amount),
      });
      setPnl({
        from: typeof data.from === 'string' ? data.from : fromIso,
        to: typeof data.to === 'string' ? data.to : toIso,
        incomeLines: (Array.isArray(data.incomeLines) ? data.incomeLines : []).map(line),
        totalIncome: toFiniteNumber(data.totalIncome),
        expenseLines: (Array.isArray(data.expenseLines) ? data.expenseLines : []).map(line),
        totalExpenses: toFiniteNumber(data.totalExpenses),
        netSurplus: toFiniteNumber(data.netSurplus),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load income and expenses.', 'error');
    } finally {
      setIsPnlLoading(false);
    }
  }, [pnlFrom, pnlTo, showToast]);

  useEffect(() => {
    if (section === 'pnl' && !pnl) void loadPnl();
  }, [loadPnl, pnl, section]);

  const handleApprove = useCallback(async (id: string) => {
    setActingId(id);
    try {
      const message = await OrgFinanceService.approveRequest(id);
      showToast(message || 'Entry approved and posted.', 'success');
      await fetchRows();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not approve entry.', 'error');
    } finally {
      setActingId(null);
    }
  }, [fetchRows, showToast]);

  const handleReject = useCallback(async (id: string) => {
    if (!rejectReason.trim()) {
      showToast('A rejection reason is required.', 'error');
      return;
    }
    setActingId(id);
    try {
      const message = await OrgFinanceService.rejectRequest(id, rejectReason.trim());
      showToast(message || 'Entry rejected.', 'success');
      setRejectId(null);
      setRejectReason('');
      await fetchRows();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reject entry.', 'error');
    } finally {
      setActingId(null);
    }
  }, [fetchRows, rejectReason, showToast]);

  const handleRevert = useCallback(async () => {
    if (!revertRow) return;
    if (!revertReason.trim()) {
      showToast('A reason is required to revert an entry.', 'error');
      return;
    }
    setActingId(revertRow.id);
    try {
      const message = await OrgFinanceService.revertRequest(revertRow.id, revertReason.trim());
      showToast(message || 'Reversal submitted for approval.', 'success');
      setRevertRow(null);
      setRevertReason('');
      await fetchRows();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not revert entry.', 'error');
    } finally {
      setActingId(null);
    }
  }, [fetchRows, revertReason, revertRow, showToast]);

  if (authorized === null) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: bg }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator color={primary} />
      </SafeAreaView>
    );
  }

  if (!authorized) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: bg }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Ionicons name="lock-closed-outline" size={48} color={textSecondary} />
        <Text style={[styles.deniedText, { color: textPrimary }]}>Not authorized</Text>
        <Text style={[styles.deniedSub, { color: textSecondary }]}>Only admins, accountants, and secretaries can view organization finance.</Text>
        <TouchableOpacity style={[styles.backButton, { backgroundColor: primary }]} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]} edges={['top', 'left', 'right', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.headerBack, { borderColor: inputBorder, backgroundColor: cardBg }]}
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={20} color={textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: textPrimary }]}>Finance</Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>Income and spending, with maker-checker approval.</Text>
        </View>
        {section === 'entries' && (
          <TouchableOpacity
            style={[styles.newButton, { backgroundColor: primary }]}
            onPress={() => router.push('/org-finance-new' as never)}
            accessibilityLabel="New org finance entry"
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </View>

      <View style={[styles.tabs, { backgroundColor: cardBg, borderColor: inputBorder }]}>
        {(['entries', 'pnl'] as Section[]).map((s) => (
          <TouchableOpacity
            key={s}
            style={[styles.tab, section === s && { backgroundColor: primary }]}
            onPress={() => setSection(s)}
          >
            <Text style={[styles.tabText, { color: section === s ? '#FFFFFF' : textSecondary }]} numberOfLines={1}>
              {s === 'entries' ? 'Entries' : 'Income & Expenses'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {section === 'pnl' && (
        <Text style={[styles.sectionHint, { color: textSecondary }]}>
          Income in, expenses out — what the cooperative earned and spent.
        </Text>
      )}

      {section === 'entries' ? (
        <FlatList
          data={[{ key: '__header' }, ...filteredRows.map((r) => ({ key: r.id, row: r as OrgFinanceRequestDto }))]}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => void fetchRows(true)} tintColor={primary} />}
          ListEmptyComponent={
            isLoading ? (
              <View style={styles.centeredPad}>
                <ActivityIndicator size="large" color={primary} />
                <Text style={[styles.hint, { color: textSecondary }]}>Loading entries…</Text>
              </View>
            ) : error ? (
              <View style={styles.centeredPad}>
                <Text style={[styles.errorText, { color: textPrimary }]}>{error}</Text>
                <TouchableOpacity style={[styles.retryButton, { backgroundColor: primary }]} onPress={() => void fetchRows()}>
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.centeredPad}>
                <Ionicons name="receipt-outline" size={48} color={textSecondary} />
                <Text style={[styles.hint, { color: textSecondary }]}>No entries yet.</Text>
              </View>
            )
          }
          renderItem={({ item }) => {
            if (item.key === '__header') {
              return (
                <View>
                  {rows.some((r) => r.status === 'Pending') && canApprove && (
                    <View style={[styles.pendingBox, { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' }]}>
                      <Text style={styles.pendingTitle}>
                        Awaiting your approval ({pendingRows.length})
                      </Text>
                    </View>
                  )}
                  <View style={styles.filters}>
                    {STATUS_FILTERS.map((f) => (
                      <TouchableOpacity
                        key={f}
                        style={[styles.chip, { borderColor: inputBorder, backgroundColor: statusFilter === f ? primary : cardBg }]}
                        onPress={() => setStatusFilter(f)}
                      >
                        <Text style={[styles.chipText, { color: statusFilter === f ? '#FFFFFF' : textSecondary }]}>{f}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              );
            }
            const r = (item as { row: OrgFinanceRequestDto }).row;
            const busy = actingId === r.id;
            const statusColor = r.status === 'Approved' ? '#047857' : r.status === 'Rejected' ? '#DC2626' : '#B45309';
            const statusBg = r.status === 'Approved' ? '#D1FAE5' : r.status === 'Rejected' ? '#FEE2E2' : '#FEF3C7';
            return (
              <View style={[styles.card, { backgroundColor: cardBg, borderColor: inputBorder }]}>
                <View style={styles.rowTop}>
                  <View style={[styles.pill, { backgroundColor: r.isIncome ? '#D1FAE5' : '#FEE2E2' }]}>
                    <Text style={[styles.pillText, { color: r.isIncome ? '#047857' : '#DC2626' }]}>
                      {r.isIncome ? 'INCOME' : 'EXPENSE'}
                    </Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: statusBg }]}>
                    <Text style={[styles.pillText, { color: statusColor }]}>{r.status.toUpperCase()}</Text>
                  </View>
                  <Text style={[styles.amount, { color: textPrimary }]}>{formatNaira(r.amount)}</Text>
                </View>
                <Text style={[styles.category, { color: textPrimary }]}>{r.category}</Text>
                <Text style={[styles.desc, { color: textSecondary }]} numberOfLines={2}>{r.description}</Text>
                <Text style={[styles.meta, { color: textSecondary }]}>
                  {new Date(r.effectiveDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
                  {' • '}{r.method}{r.receiptRef ? ` • Ref: ${r.receiptRef}` : ''}
                  {`\nRaised by ${r.requestedByName || 'Unknown'}`}
                  {r.approvedByName ? ` • Approved by ${r.approvedByName}` : ''}
                  {r.rejectionReason ? `\nRejected: ${r.rejectionReason}` : ''}
                </Text>
                {r.status === 'Pending' && canApprove && (
                  rejectId === r.id ? (
                    <View style={{ marginTop: 10 }}>
                      <TextInput
                        style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
                        value={rejectReason}
                        onChangeText={setRejectReason}
                        placeholder="Rejection reason (required)"
                        placeholderTextColor={textSecondary}
                      />
                      <View style={styles.inlineActions}>
                        <TouchableOpacity style={[styles.smallButton, { backgroundColor: '#DC2626' }]} onPress={() => void handleReject(r.id)} disabled={busy}>
                          <Text style={styles.smallButtonText}>Confirm reject</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.smallButton, { backgroundColor: textSecondary }]} onPress={() => { setRejectId(null); setRejectReason(''); }}>
                          <Text style={styles.smallButtonText}>Cancel</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.inlineActions}>
                      <TouchableOpacity style={[styles.smallButton, { backgroundColor: '#047857' }]} onPress={() => void handleApprove(r.id)} disabled={busy}>
                        {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.smallButtonText}>Approve &amp; post</Text>}
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.smallButton, styles.outlineButton, { borderColor: '#DC2626' }]} onPress={() => { setRejectId(r.id); setRejectReason(''); }}>
                        <Text style={[styles.smallButtonText, { color: '#DC2626' }]}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )
                )}
                {r.status === 'Approved' && canApprove && (
                  <View style={styles.inlineActions}>
                    <TouchableOpacity
                      style={[styles.smallButton, styles.outlineButton, { borderColor: '#DC2626' }]}
                      onPress={() => { setRevertRow(r); setRevertReason(''); }}
                    >
                      <Text style={[styles.smallButtonText, { color: '#DC2626' }]}>Request reversal</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          }}
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          <PnlErrorBoundary tint={primary} onRetry={() => void loadPnl()}>
            <View style={[styles.card, { backgroundColor: cardBg, borderColor: inputBorder }]}>
              <View style={styles.pnlRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: textSecondary }]}>From</Text>
                  <TextInput style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]} value={pnlFrom} onChangeText={setPnlFrom} placeholder="YYYY-MM-DD" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: textSecondary }]}>To</Text>
                  <TextInput style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]} value={pnlTo} onChangeText={setPnlTo} placeholder="YYYY-MM-DD" />
                </View>
              </View>
              <TouchableOpacity style={[styles.primaryButton, { backgroundColor: primary, marginTop: 12 }]} onPress={() => void loadPnl()} disabled={isPnlLoading}>
                {isPnlLoading ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Load report</Text>}
              </TouchableOpacity>
            </View>

            {pnl && (
              <View style={[styles.card, { backgroundColor: cardBg, borderColor: inputBorder, marginTop: 12 }]}>
                <Text style={[styles.plHeading, { color: '#047857' }]}>INCOME — {formatNaira(pnl.totalIncome)}</Text>
                {pnl.incomeLines.map((l) => (
                  <View key={l.label} style={styles.plRow}>
                    <Text style={[styles.plLabel, { color: textSecondary }]}>{l.label}</Text>
                    <Text style={[styles.plValue, { color: textPrimary }]}>{formatNaira(l.amount)}</Text>
                  </View>
                ))}
                <Text style={[styles.plHeading, { color: '#DC2626', marginTop: 12 }]}>EXPENDITURE — {formatNaira(pnl.totalExpenses)}</Text>
                {pnl.expenseLines.length === 0 && <Text style={[styles.hint, { color: textSecondary }]}>No expenditure in this period.</Text>}
                {pnl.expenseLines.map((l) => (
                  <View key={l.label} style={styles.plRow}>
                    <Text style={[styles.plLabel, { color: textSecondary }]}>{l.label}</Text>
                    <Text style={[styles.plValue, { color: textPrimary }]}>{formatNaira(l.amount)}</Text>
                  </View>
                ))}
                <View style={[styles.netBox, { backgroundColor: pnl.netSurplus >= 0 ? '#D1FAE5' : '#FEE2E2' }]}>
                  <Text style={styles.netLabel}>NET {pnl.netSurplus >= 0 ? 'SURPLUS' : 'DEFICIT'}</Text>
                  <Text style={[styles.netValue, { color: pnl.netSurplus >= 0 ? '#047857' : '#DC2626' }]}>{formatNaira(pnl.netSurplus)}</Text>
                </View>
              </View>
            )}
          </PnlErrorBoundary>
        </ScrollView>
      )}

      {revertRow !== null && (
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: inputBorder }]}>
            <Text style={[styles.modalTitle, { color: textPrimary }]}>Request reversal</Text>
            <Text style={[styles.modalSub, { color: textSecondary }]}>
              This asks an approver to mirror back {formatNaira(revertRow.amount)} of {revertRow.category}. Nothing changes until approved.
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
              value={revertReason}
              onChangeText={setRevertReason}
              placeholder="Reason (required)"
              placeholderTextColor={textSecondary}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.smallButton, { backgroundColor: textSecondary }]} onPress={() => { setRevertRow(null); setRevertReason(''); }}>
                <Text style={styles.smallButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.smallButton, { backgroundColor: '#DC2626' }]} onPress={() => void handleRevert()} disabled={actingId === revertRow.id}>
                {actingId === revertRow.id
                  ? <ActivityIndicator size="small" color="#FFFFFF" />
                  : <Text style={styles.smallButtonText}>Submit reversal</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  deniedText: { fontSize: 18, fontWeight: '700' },
  deniedSub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  backButton: { marginTop: 8, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 11 },
  backButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, gap: 12 },
  headerBack: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  newButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  tabs: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 12, borderWidth: 1, borderRadius: 12, padding: 4, gap: 4 },
  tab: { flex: 1, borderRadius: 8, paddingVertical: 9, alignItems: 'center' },
  tabText: { fontSize: 13, fontWeight: '700' },
  sectionHint: { fontSize: 12, paddingHorizontal: 16, marginBottom: 8, lineHeight: 17 },
  pendingBox: { borderWidth: 1, borderRadius: 12, padding: 12, marginHorizontal: 16, marginBottom: 4 },
  pendingTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 4 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { fontSize: 12, fontWeight: '700' },
  listContent: { paddingHorizontal: 16, paddingBottom: 32 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontSize: 10, fontWeight: '800' },
  amount: { fontSize: 15, fontWeight: '800', marginLeft: 'auto' },
  category: { fontSize: 14, fontWeight: '700', marginTop: 6 },
  desc: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  meta: { fontSize: 11, marginTop: 4 },
  inlineActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  smallButton: { borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  smallButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  outlineButton: { backgroundColor: 'transparent', borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  inputLabel: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  hint: { fontSize: 13, textAlign: 'center' },
  pnlRow: { flexDirection: 'row', gap: 10 },
  plHeading: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5, marginBottom: 6 },
  plRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  plLabel: { fontSize: 13 },
  plValue: { fontSize: 13, fontWeight: '700' },
  netBox: { borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 12 },
  netLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: '#6B7280' },
  netValue: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  primaryButton: { borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  retryButton: { marginTop: 12, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 11 },
  modalOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  modalCard: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalSub: { fontSize: 13, lineHeight: 19 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
