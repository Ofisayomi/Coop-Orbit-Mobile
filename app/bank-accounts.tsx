import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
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
  type OrganizationBankAccountDto,
} from '@/services/accountService';

const BankAccountsScreen = () => {
  const router = useRouter();
  const { showToast } = useToast();
  const { colors, common } = useAppPalette();

  const bg = colors.bg;
  const textPrimary = colors.text;
  const textSecondary = colors.muted;
  const cardBg = colors.card;
  const inputBg = colors.input;
  const inputBorder = colors.border;
  const primary = colors.primary;

  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [accounts, setAccounts] = useState<OrganizationBankAccountDto[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<OrganizationBankAccountDto | null>(null);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    void getCurrentUserRoles()
      .then((roles) => {
        const allowed = roles.some((role) => PRIVILEGED_MEMBER_ROLES.includes(role));
        setAuthorized(allowed);
        if (!allowed) showToast('Only admins, accountants, and secretaries can manage bank accounts.', 'error');
      })
      .catch(() => setAuthorized(false));
  }, [showToast]);

  const fetchAccounts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await AccountService.getOrganizationBankAccounts(true);
      setAccounts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load bank accounts');
      setAccounts([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authorized === true) void fetchAccounts();
  }, [authorized, fetchAccounts]);

  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    void fetchAccounts();
  }, [fetchAccounts]);

  const openCreate = () => {
    setEditing(null);
    setBankName('');
    setAccountNumber('');
    setDescription('');
    setShowForm(true);
  };

  const openEdit = (account: OrganizationBankAccountDto) => {
    setEditing(account);
    setBankName(account.bankName);
    setAccountNumber(account.accountNumber);
    setDescription(account.description ?? '');
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!bankName.trim() || !accountNumber.trim()) {
      showToast('Bank name and account number are required.', 'warning');
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
      };
      if (editing) {
        const updated = await AccountService.updateOrganizationBankAccount(editing.id, payload);
        setAccounts((prev) => prev.map((a) => (a.id === editing.id ? updated : a)));
        showToast('Bank account updated.', 'success');
      } else {
        const created = await AccountService.createOrganizationBankAccount(payload);
        setAccounts((prev) => [created, ...prev]);
        showToast('Bank account added.', 'success');
      }
      setShowForm(false);
      setEditing(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save bank account.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleActive = async (account: OrganizationBankAccountDto) => {
    setBusyId(account.id);
    try {
      await AccountService.setOrganizationBankAccountStatus(account.id, !account.isActive);
      setAccounts((prev) => prev.map((a) => (a.id === account.id ? { ...a, isActive: !a.isActive } : a)));
      showToast(`Account ${!account.isActive ? 'activated' : 'deactivated'}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update account status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = (account: OrganizationBankAccountDto) => {
    Alert.alert(
      'Delete bank account?',
      `"${account.bankName}" (${account.accountNumber}) will be permanently removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void deleteAccount(account),
        },
      ]
    );
  };

  const deleteAccount = async (account: OrganizationBankAccountDto) => {
    setBusyId(account.id);
    try {
      await AccountService.deleteOrganizationBankAccount(account.id);
      setAccounts((prev) => prev.filter((a) => a.id !== account.id));
      showToast('Bank account deleted.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete bank account.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const copyAccountNumber = async (account: OrganizationBankAccountDto) => {
    try {
      await Share.share({ message: account.accountNumber, title: 'Account number' });
    } catch {
      showToast('Could not share the account number.', 'error');
    }
  };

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
        <TouchableOpacity style={[common.primaryButton, styles.backButton]} onPress={() => router.back()}>
          <Text style={common.primaryButtonText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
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
          <Text style={[styles.title, { color: textPrimary }]}>Bank Accounts</Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>
            Accounts members pay into
          </Text>
        </View>
        <TouchableOpacity
          onPress={openCreate}
          style={[styles.addButton, { backgroundColor: primary }]}
          accessibilityLabel="Add bank account"
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={primary} />}
      >
        {isLoading && !isRefreshing ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="large" color={primary} />
            <Text style={[styles.emptyText, { color: textSecondary }]}>Loading bank accounts…</Text>
          </View>
        ) : error ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="alert-circle-outline" size={48} color={colors.danger} />
            <Text style={[styles.emptyText, { color: textPrimary }]}>Failed to load bank accounts</Text>
            <Text style={[styles.emptySubText, { color: textSecondary }]}>{error}</Text>
            <TouchableOpacity style={[common.primaryButton, styles.retryButton]} onPress={() => void fetchAccounts()}>
              <Text style={common.primaryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : accounts.length > 0 ? (
          <View style={[styles.list, { backgroundColor: cardBg }]}>
            {accounts.map((account, index) => (
              <View
                key={account.id}
                style={[
                  styles.row,
                  { borderBottomColor: inputBorder },
                  index === accounts.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={styles.rowMain}>
                  <View style={[styles.iconWrap, { backgroundColor: primary + '15' }]}>
                    <Ionicons name="business-outline" size={20} color={primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowName, { color: textPrimary }]} numberOfLines={1}>
                      {account.bankName}
                    </Text>
                    <Text style={[styles.rowNumber, { color: textPrimary }]} selectable>
                      {account.accountNumber}
                    </Text>
                    {account.description ? (
                      <Text style={[styles.rowDesc, { color: textSecondary }]} numberOfLines={2}>
                        {account.description}
                      </Text>
                    ) : null}
                    <View style={[styles.badge, { backgroundColor: account.isActive ? primary + '15' : inputBorder }]}>
                      <Text style={[styles.badgeText, { color: account.isActive ? primary : textSecondary }]}>
                        {account.isActive ? 'Active' : 'Inactive'}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.rowActions}>
                  <TouchableOpacity
                    onPress={() => void copyAccountNumber(account)}
                    accessibilityLabel={`Copy ${account.bankName} account number`}
                  >
                    <Ionicons name="copy-outline" size={20} color={primary} />
                  </TouchableOpacity>
                  <Switch
                    value={account.isActive}
                    disabled={busyId === account.id}
                    onValueChange={() => void toggleActive(account)}
                    trackColor={{ false: '#CBD5E0', true: '#90CDF4' }}
                    thumbColor={account.isActive ? primary : '#F7FAFC'}
                    ios_backgroundColor="#CBD5E0"
                  />
                  <TouchableOpacity
                    onPress={() => openEdit(account)}
                    disabled={busyId === account.id}
                    accessibilityLabel={`Edit ${account.bankName}`}
                  >
                    <Ionicons name="create-outline" size={20} color={primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => confirmDelete(account)}
                    disabled={busyId === account.id}
                    accessibilityLabel={`Delete ${account.bankName}`}
                  >
                    {busyId === account.id
                      ? <ActivityIndicator size="small" color={primary} />
                      : <Ionicons name="trash-outline" size={20} color={colors.danger} />}
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <Ionicons name="business-outline" size={48} color={textSecondary} />
            <Text style={[styles.emptyText, { color: textSecondary }]}>No bank accounts yet</Text>
            <Text style={[styles.emptySubText, { color: textSecondary }]}>
              Add the accounts members should transfer to.
            </Text>
            <TouchableOpacity style={[common.primaryButton, styles.retryButton]} onPress={openCreate}>
              <Text style={common.primaryButtonText}>Add Account</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <Modal visible={showForm} transparent animationType="slide" onRequestClose={() => setShowForm(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalScrollContent}
            >
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: textPrimary }]}>
                  {editing ? 'Edit Bank Account' : 'Add Bank Account'}
                </Text>
                <TouchableOpacity onPress={() => setShowForm(false)}>
                  <Ionicons name="close" size={22} color={textSecondary} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.label, { color: textPrimary }]}>Bank Name *</Text>
              <TextInput
                style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
                placeholder="e.g. First Bank of Nigeria"
                placeholderTextColor={textSecondary}
                value={bankName}
                onChangeText={setBankName}
                editable={!isSaving}
                returnKeyType="next"
              />

              <Text style={[styles.label, { color: textPrimary }]}>Account Number *</Text>
              <TextInput
                style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
                placeholder="e.g. 2034567890"
                placeholderTextColor={textSecondary}
                value={accountNumber}
                onChangeText={setAccountNumber}
                keyboardType="numeric"
                editable={!isSaving}
                returnKeyType="next"
              />

              <Text style={[styles.label, { color: textPrimary }]}>Description / Purpose</Text>
              <TextInput
                style={[styles.input, styles.multiline, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
                placeholder="e.g. Main contributions account"
                placeholderTextColor={textSecondary}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
                editable={!isSaving}
                returnKeyType="done"
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.cancelButton, { borderColor: inputBorder }]}
                  onPress={() => setShowForm(false)}
                  disabled={isSaving}
                >
                  <Text style={[styles.cancelText, { color: textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveButton, { backgroundColor: primary }, isSaving && styles.disabledButton]}
                  onPress={() => void handleSave()}
                  disabled={isSaving}
                >
                  {isSaving
                    ? <ActivityIndicator size="small" color="#FFFFFF" />
                    : <Text style={styles.saveText}>{editing ? 'Save Changes' : 'Add Account'}</Text>}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

export default BankAccountsScreen;

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 8 },
  deniedText: { fontSize: 20, fontWeight: '700', marginTop: 12 },
  backButton: { marginTop: 16, paddingHorizontal: 24 },
  retryButton: { marginTop: 12, paddingHorizontal: 24 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, gap: 12 },
  headerBack: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  addButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { padding: 16, paddingBottom: 32 },
  list: { borderRadius: 12, overflow: 'hidden' },
  row: { paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: 1 },
  rowMain: { flexDirection: 'row', gap: 10 },
  iconWrap: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 15, fontWeight: '700' },
  rowNumber: { fontSize: 15, fontWeight: '600', fontFamily: 'monospace', marginTop: 2 },
  rowDesc: { fontSize: 12, marginTop: 4 },
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  rowActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 16, marginTop: 10 },
  emptyContainer: { paddingVertical: 40, justifyContent: 'center', alignItems: 'center' },
  emptyText: { marginTop: 12, fontSize: 14, fontWeight: '500' },
  emptySubText: { marginTop: 4, fontSize: 12, textAlign: 'center', paddingHorizontal: 24 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32, maxHeight: '85%' },
  modalScrollContent: { paddingBottom: 8 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 20 },
  cancelButton: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  cancelText: { fontSize: 14, fontWeight: '600' },
  saveButton: { flex: 1, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  saveText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  disabledButton: { opacity: 0.6 },
});
