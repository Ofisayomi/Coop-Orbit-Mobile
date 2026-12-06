import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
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
  AccountService,
  type AccountDto,
  type OrgMemberAccountBalanceDto,
} from '@/services/accountService';
import { ReportService } from '@/services/report-service';

const LISTABLE_TYPES = ['loan', 'savings', 'engagement'];

function formatNaira(value: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(value);
}

export default function AccountBalancesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ accountId?: string }>();
  const { showToast } = useToast();
  const { colors, common } = useAppPalette();

  const bg = colors.bg;
  const textPrimary = colors.text;
  const textSecondary = colors.muted;
  const cardBg = colors.card;
  const inputBorder = colors.border;
  const inputBg = colors.input;
  const primary = colors.primary;

  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [rows, setRows] = useState<OrgMemberAccountBalanceDto[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  useEffect(() => {
    void getCurrentUserRoles()
      .then((roles) => setAuthorized(roles.some((role) => PRIVILEGED_MEMBER_ROLES.includes(role))))
      .catch(() => setAuthorized(false));
  }, []);

  const loadAccounts = useCallback(async () => {
    try {
      const all = await AccountService.getAccounts(undefined, true);
      const listed = all.filter(
        (a) => a.isActive !== false && LISTABLE_TYPES.includes((a.accountType || '').toLowerCase()),
      );
      setAccounts(listed);
      setSelectedAccountId((prev) => {
        if (prev && listed.some((a) => a.id === prev)) return prev;
        const fromParams = typeof params.accountId === 'string' ? params.accountId : undefined;
        if (fromParams && listed.some((a) => a.id === fromParams)) return fromParams;
        const engagement = listed.find((a) => (a.accountType || '').toLowerCase() === 'engagement');
        return (engagement ?? listed[0])?.id ?? null;
      });
    } catch {
      setError('Unable to load accounts.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadRows = useCallback(async (accountId: string | null, refreshing = false) => {
    if (!accountId) {
      setRows([]);
      return;
    }
    if (refreshing) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);
    try {
      setRows(await AccountService.getAccountMemberBalances(accountId));
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Unable to load member balances.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authorized !== true) return;
    void loadAccounts();
  }, [authorized, loadAccounts]);

  useEffect(() => {
    if (authorized !== true) return;
    void loadRows(selectedAccountId, false);
  }, [authorized, selectedAccountId, loadRows]);

  const onRefresh = useCallback(() => {
    void loadRows(selectedAccountId, true);
  }, [loadRows, selectedAccountId]);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? null;
  const isEngagement = (selectedAccount?.accountType || '').toLowerCase() === 'engagement';

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.firstName} ${r.lastName}`.toLowerCase().includes(q) ||
      r.membershipId.toLowerCase().includes(q) ||
      r.email.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const total = useMemo(() => rows.reduce((sum, r) => sum + r.balance, 0), [rows]);

  const handleExport = useCallback(async (format: 'excel' | 'pdf') => {
    if (!selectedAccountId || exporting) return;
    setExporting(format);
    try {
      const report = await AccountService.downloadAccountBalances(selectedAccountId, format);
      const outcome = await ReportService.saveReportToDevice(report);
      showToast(
        outcome === 'saved'
          ? `Saved ${report.fileName} to the chosen folder.`
          : outcome === 'shared'
            ? 'Share sheet opened — pick where to keep the file.'
            : 'Export ready, share was dismissed.',
        outcome === 'dismissed' ? 'info' : 'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to export balances.', 'error');
    } finally {
      setExporting(null);
    }
  }, [exporting, selectedAccountId, showToast]);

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
        <Text style={[styles.deniedSub, { color: textSecondary }]}>Only admins, accountants, and secretaries can view balances.</Text>
        <TouchableOpacity style={[common.primaryButton, styles.backButton]} onPress={() => router.back()}>
          <Text style={common.primaryButtonText}>Go Back</Text>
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
          <Text style={[styles.title, { color: textPrimary }]}>Account Balances</Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>
            {selectedAccount ? `${selectedAccount.accountName} • ${filteredRows.length} members • ${formatNaira(total)}` : 'Pick an account'}
          </Text>
        </View>
      </View>

      <View style={styles.accountChips}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={accounts}
          keyExtractor={(a) => a.id}
          contentContainerStyle={styles.chipsContent}
          renderItem={({ item }) => {
            const selected = item.id === selectedAccountId;
            return (
              <TouchableOpacity
                onPress={() => setSelectedAccountId(item.id)}
                style={[
                  styles.chip,
                  { borderColor: selected ? primary : inputBorder, backgroundColor: selected ? primary : cardBg },
                ]}
              >
                <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : textSecondary }]} numberOfLines={1}>
                  {item.accountName}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      <View style={[styles.toolbar, { backgroundColor: cardBg, borderColor: inputBorder }]}>
        <TextInput
          style={[styles.searchInput, { color: textPrimary }]}
          placeholder="Search members…"
          placeholderTextColor={textSecondary}
          value={search}
          onChangeText={setSearch}
        />
        <TouchableOpacity
          style={[styles.exportButton, { backgroundColor: primary }, (exporting !== null || !selectedAccountId) && styles.disabledButton]}
          onPress={() => void handleExport('excel')}
          disabled={exporting !== null || !selectedAccountId}
        >
          {exporting === 'excel'
            ? <ActivityIndicator size="small" color="#FFFFFF" />
            : <Ionicons name="document-text-outline" size={16} color="#FFFFFF" />}
          <Text style={styles.exportButtonText}>Excel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.exportButton, { backgroundColor: '#C2410C' }, (exporting !== null || !selectedAccountId) && styles.disabledButton]}
          onPress={() => void handleExport('pdf')}
          disabled={exporting !== null || !selectedAccountId}
        >
          {exporting === 'pdf'
            ? <ActivityIndicator size="small" color="#FFFFFF" />
            : <Ionicons name="document-outline" size={16} color="#FFFFFF" />}
          <Text style={styles.exportButtonText}>PDF</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={primary} />
          <Text style={[styles.hint, { color: textSecondary }]}>Loading balances…</Text>
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Ionicons name="alert-circle-outline" size={48} color="#EF4444" />
          <Text style={[styles.centeredTitle, { color: textPrimary }]}>Failed to load balances</Text>
          <Text style={[styles.hint, { color: textSecondary }]}>{error}</Text>
          <TouchableOpacity style={[common.primaryButton, styles.retryButton]} onPress={() => void loadRows(selectedAccountId, false)}>
            <Text style={common.primaryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredRows}
          keyExtractor={(item) => item.memberId}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={primary} />}
          ListEmptyComponent={
            <View style={styles.centered}>
              <Ionicons name="people-outline" size={48} color={textSecondary} />
              <Text style={[styles.hint, { color: textSecondary }]}>
                {search.trim() ? 'No members match your search.' : 'No members found.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const fullName = `${item.firstName} ${item.lastName}`.trim() || 'Unnamed member';
            const owes = isEngagement && item.balance > 0;
            return (
              <View style={[styles.row, { backgroundColor: cardBg, borderColor: inputBorder }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowName, { color: textPrimary }]} numberOfLines={1}>{fullName}</Text>
                  <Text style={[styles.rowSub, { color: textSecondary }]} numberOfLines={1}>
                    {item.membershipId} • {item.membershipType || '—'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.rowBalance, { color: owes ? '#EF4444' : textPrimary }]}>
                    {owes ? `Owes ${formatNaira(item.balance)}` : formatNaira(item.balance)}
                  </Text>
                  <Text style={[styles.rowSub, { color: textSecondary }]}>
                    {item.hasAccount ? 'Has account' : 'No account'}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  centerTitle: { fontSize: 16, fontWeight: '700' },
  hint: { fontSize: 13, textAlign: 'center' },
  retryButton: { marginTop: 8 },
  deniedText: { fontSize: 18, fontWeight: '700' },
  deniedSub: { fontSize: 13, textAlign: 'center' },
  backButton: { marginTop: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 12,
  },
  headerBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  accountChips: { marginBottom: 4 },
  chipsContent: { paddingHorizontal: 16, gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: 200,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginVertical: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
  },
  searchInput: { flex: 1, fontSize: 14, paddingHorizontal: 8 },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  exportButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  disabledButton: { opacity: 0.6 },
  listContent: { paddingHorizontal: 16, paddingBottom: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    gap: 8,
  },
  rowName: { fontSize: 14, fontWeight: '700' },
  rowSub: { fontSize: 11, marginTop: 2 },
  rowBalance: { fontSize: 13, fontWeight: '700' },
});
