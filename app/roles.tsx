import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppPalette } from '@/hooks/use-app-palette';
import { AccountService, type UserSearchDto } from '@/services/accountService';
import { RoleService, type PermissionInfoDto, type RoleDto } from '@/services/role-service';

const PERMISSION_GROUPS: { title: string; keys: string[] }[] = [
  { title: 'Members & roles', keys: ['member.view', 'member.add', 'member.edit', 'member.status.change', 'member.password.reset', 'role.assign', 'role.manage'] },
  { title: 'Accounts & balances', keys: ['account.create', 'account.manage', 'account.bank', 'balance.viewall', 'balance.export'] },
  { title: 'Dues', keys: ['dues.post', 'dues.revert', 'dues.deduct', 'dues.deduct.revert'] },
  { title: 'Loans', keys: ['loan.request', 'loan.edit', 'loan.approve', 'loan.repay', 'loan.disburse', 'loan.history.view', 'loan.migrate'] },
  { title: 'Payment requests', keys: ['payreq.raise', 'payreq.approve', 'payreq.reject', 'payreq.reverse', 'receipt.view'] },
  { title: 'Org finance', keys: ['orgfin.submit', 'orgfin.approve', 'orgfin.reject', 'orgfin.revert', 'orgfin.pnl.view', 'orgfin.export'] },
  { title: 'Support & reports', keys: ['ticket.raise', 'ticket.reply', 'ticket.close', 'ticket.view.assigned', 'ticket.view.all', 'migration.upload', 'report.view'] },
];

export default function RolesScreen() {
  const router = useRouter();
  const { colors } = useAppPalette();
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [canManage, setCanManage] = useState(false);

  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [catalog, setCatalog] = useState<Record<string, PermissionInfoDto>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState<UserSearchDto[]>([]);
  const [selectedMember, setSelectedMember] = useState<UserSearchDto | null>(null);
  const [memberRoles, setMemberRoles] = useState<RoleDto[]>([]);
  const [assignRoleId, setAssignRoleId] = useState<string | null>(null);

  const bg = colors.bg;
  const textPrimary = colors.text;
  const textSecondary = colors.muted;
  const cardBg = colors.card;
  const inputBorder = colors.border;
  const inputBg = colors.input;

  const loadRoles = useCallback(async () => {
    try {
      const [roleList, catalogList] = await Promise.all([
        RoleService.getRoles(),
        RoleService.getPermissionCatalog(),
      ]);
      setRoles(roleList);
      setCatalog(Object.fromEntries(catalogList.map((p) => [p.key, p])));
      setError(null);
    } catch (err) {
      console.log('Error loading roles: ', err);
      setError(err instanceof Error ? err.message : 'Unable to load roles.');
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        setError(null);
        const perms = await RoleService.getMyPermissions();
        const ok = perms.includes('role.assign') || perms.includes('role.manage');
        setAuthorized(ok);
        setCanManage(perms.includes('role.manage'));
        if (ok) await loadRoles();
      } catch (err) {
        console.log('An error occurred: ', err);
        setAuthorized(false);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [loadRoles]);

  if (isLoading || authorized === null) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: bg }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!authorized) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: bg }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Ionicons name="lock-closed-outline" size={48} color={textSecondary} />
        <Text style={[styles.deniedText, { color: textPrimary }]}>Not authorized</Text>
        <TouchableOpacity style={[styles.backButton, { backgroundColor: colors.primary }]} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const openEditor = (role: RoleDto) => {
    if (expandedId === role.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(role.id);
    setDraft([...role.permissions]);
    setNotice(null);
  };

  const toggleDraft = (key: string) => {
    setDraft((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const savePermissions = async (role: RoleDto) => {
    setSaving(true);
    setError(null);
    try {
      await RoleService.updatePermissions(role.id, draft);
      setNotice(`Permissions updated for ${role.name}.`);
      await loadRoles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setSaving(false);
    }
  };

  const createRole = async () => {
    if (!newName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await RoleService.createRole(newName.trim());
      setNewName('');
      setNotice('Role created. Open it to attach permissions.');
      await loadRoles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create role.');
    } finally {
      setSaving(false);
    }
  };

  const removeRole = (role: RoleDto) => {
    Alert.alert('Delete role', `Delete "${role.name}"? Members holding it lose those permissions immediately.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await RoleService.deleteRole(role.id);
              setNotice(`Role "${role.name}" deleted.`);
              if (expandedId === role.id) setExpandedId(null);
              await loadRoles();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Unable to delete role.');
            }
          })();
        },
      },
    ]);
  };

  const searchMembers = async () => {
    if (!memberQuery.trim()) return;
    setError(null);
    try {
      setMemberResults(await AccountService.searchMembers(memberQuery.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Member search failed.');
    }
  };

  const pickMember = async (member: UserSearchDto) => {
    setSelectedMember(member);
    setMemberResults([]);
    setMemberQuery('');
    setError(null);
    try {
      const assigned = await RoleService.getUserRoles(member.id);
      setMemberRoles(assigned);
      setAssignRoleId(roles.find((r) => !assigned.some((a) => a.id === r.id))?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load member roles.');
    }
  };

  const assign = async () => {
    if (!selectedMember || !assignRoleId) return;
    setError(null);
    try {
      await RoleService.assignRole(selectedMember.id, assignRoleId);
      setNotice('Role assigned.');
      await pickMember(selectedMember);
      await loadRoles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign role.');
    }
  };

  const revoke = (role: RoleDto) => {
    if (!selectedMember) return;
    Alert.alert('Revoke role', `Revoke "${role.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Revoke',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await RoleService.revokeRole(selectedMember.id, role.id);
              setNotice(`Role "${role.name}" revoked.`);
              await pickMember(selectedMember);
              await loadRoles();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Unable to revoke role.');
            }
          })();
        },
      },
    ]);
  };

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
          <Text style={[styles.title, { color: textPrimary }]}>Roles</Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>Create roles, attach permissions, assign members.</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {error && (
          <View style={[styles.noticeBox, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
            <Text style={[styles.noticeText, { color: '#B91C1C' }]}>{error}</Text>
          </View>
        )}
        {notice && (
          <View style={[styles.noticeBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
            <Text style={[styles.noticeText, { color: '#15803D' }]}>{notice}</Text>
          </View>
        )}

        {canManage && (
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: inputBorder }]}>
            <Text style={[styles.label, { color: textSecondary }]}>New custom role</Text>
            <View style={styles.createRow}>
              <TextInput
                style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
                value={newName}
                onChangeText={setNewName}
                placeholder="e.g. Loan Officer"
                placeholderTextColor={textSecondary}
              />
              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: saving || !newName.trim() ? 0.6 : 1 }]}
                onPress={createRole}
                disabled={saving || !newName.trim()}
              >
                <Text style={styles.primaryButtonText}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {roles.map((role) => (
          <View key={role.id} style={[styles.card, { backgroundColor: cardBg, borderColor: inputBorder }]}>
            <TouchableOpacity style={styles.roleHeader} onPress={() => openEditor(role)}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.roleName, { color: textPrimary }]}>{role.name}</Text>
                <Text style={[styles.roleMeta, { color: textSecondary }]}>
                  {role.permissions.length} permissions · {role.assigneeCount} members{role.isBuiltIn ? ' · Built-in' : ''}
                </Text>
              </View>
              <Ionicons name={expandedId === role.id ? 'chevron-down' : 'chevron-forward'} size={20} color={textSecondary} />
            </TouchableOpacity>
            {expandedId === role.id && (
              <View style={styles.expanded}>
                {PERMISSION_GROUPS.map((group) => (
                  <View key={group.title} style={styles.permGroup}>
                    <Text style={[styles.groupTitle, { color: textPrimary }]}>{group.title}</Text>
                    {group.keys.map((key) => (
                      <TouchableOpacity
                        key={key}
                        style={styles.permRow}
                        disabled={!canManage}
                        onPress={() => toggleDraft(key)}
                      >
                        <Ionicons
                          name={draft.includes(key) ? 'checkbox' : 'square-outline'}
                          size={22}
                          color={draft.includes(key) ? colors.primary : textSecondary}
                          style={{ marginTop: 2 }}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.permKey, { color: textPrimary }]}>
                            {catalog[key]?.label ?? key}
                          </Text>
                          {!!catalog[key]?.description && (
                            <Text style={[styles.permDesc, { color: textSecondary }]}>
                              {catalog[key].description}
                            </Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                ))}
                {canManage && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: saving ? 0.6 : 1 }]}
                      onPress={() => savePermissions(role)}
                      disabled={saving}
                    >
                      <Text style={styles.primaryButtonText}>Save permissions</Text>
                    </TouchableOpacity>
                    {!role.isBuiltIn && (
                      <TouchableOpacity style={[styles.dangerButton, { borderColor: '#DC2626' }]} onPress={() => removeRole(role)}>
                        <Text style={[styles.dangerButtonText, { color: '#DC2626' }]}>Delete</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            )}
          </View>
        ))}

        <View style={[styles.card, { backgroundColor: cardBg, borderColor: inputBorder }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Assign roles to members</Text>
          <View style={styles.createRow}>
            <TextInput
              style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
              value={memberQuery}
              onChangeText={setMemberQuery}
              placeholder="Search name, username, email"
              placeholderTextColor={textSecondary}
              onSubmitEditing={searchMembers}
              returnKeyType="search"
            />
            <TouchableOpacity style={[styles.primaryButton, { backgroundColor: colors.primary }]} onPress={searchMembers}>
              <Text style={styles.primaryButtonText}>Search</Text>
            </TouchableOpacity>
          </View>
          {memberResults.map((m) => (
            <TouchableOpacity key={m.id} style={styles.resultRow} onPress={() => pickMember(m)}>
              <Text style={[styles.resultName, { color: textPrimary }]}>
                {[m.firstName, m.lastName].filter(Boolean).join(' ') || m.membershipId || m.id}
              </Text>
              {!!m.email && <Text style={[styles.resultMeta, { color: textSecondary }]}>{m.email}</Text>}
            </TouchableOpacity>
          ))}
          {selectedMember && (
            <View style={styles.assignBlock}>
              <Text style={[styles.groupTitle, { color: textPrimary }]}>
                Roles for {[selectedMember.firstName, selectedMember.lastName].filter(Boolean).join(' ') || selectedMember.id}
              </Text>
              {memberRoles.length === 0 && (
                <Text style={[styles.roleMeta, { color: textSecondary }]}>No roles assigned (self-service only).</Text>
              )}
              {memberRoles.map((r) => (
                <View key={r.id} style={styles.assignRow}>
                  <Text style={[styles.permKey, { color: textPrimary, flex: 1 }]}>{r.name}</Text>
                  <TouchableOpacity style={[styles.dangerButton, { borderColor: '#DC2626' }]} onPress={() => revoke(r)}>
                    <Text style={[styles.dangerButtonText, { color: '#DC2626' }]}>Revoke</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <Text style={[styles.label, { color: textSecondary, marginTop: 8 }]}>Assign a role</Text>
              <View style={styles.createRow}>
                <View style={[styles.picker, { backgroundColor: inputBg, borderColor: inputBorder }]}>
                  {roles
                    .filter((r) => !memberRoles.some((a) => a.id === r.id))
                    .map((r) => (
                      <TouchableOpacity
                        key={r.id}
                        style={[styles.pickOption, assignRoleId === r.id && { backgroundColor: colors.primarySoft }]}
                        onPress={() => setAssignRoleId(r.id)}
                      >
                        <Text style={[styles.permKey, { color: textPrimary }]}>{r.name}</Text>
                      </TouchableOpacity>
                    ))}
                </View>
                <TouchableOpacity
                  style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: assignRoleId ? 1 : 0.6 }]}
                  onPress={assign}
                  disabled={!assignRoleId}
                >
                  <Text style={styles.primaryButtonText}>Assign</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  deniedText: { fontSize: 18, fontWeight: '700' },
  backButton: { marginTop: 8, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 11 },
  backButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  scrollContent: { padding: 16, paddingBottom: 32, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, gap: 12 },
  headerBack: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14 },
  label: { fontSize: 13, marginBottom: 6 },
  input: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  createRow: { flexDirection: 'row', gap: 8 },
  primaryButton: { borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center', paddingVertical: 10 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  dangerButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  dangerButtonText: { fontSize: 13, fontWeight: '700' },
  roleHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roleName: { fontSize: 16, fontWeight: '700' },
  roleMeta: { fontSize: 12, marginTop: 2 },
  expanded: { marginTop: 12, borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 12, gap: 12 },
  permGroup: { gap: 4 },
  groupTitle: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  permRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 5 },
  permKey: { fontSize: 13, fontWeight: '600' },
  permDesc: { fontSize: 12, marginTop: 1 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  noticeBox: { borderWidth: 1, borderRadius: 12, padding: 12 },
  noticeText: { fontSize: 13 },
  resultRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  resultName: { fontSize: 14, fontWeight: '600' },
  resultMeta: { fontSize: 12 },
  assignBlock: { marginTop: 8, gap: 6 },
  assignRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  picker: { flex: 1, borderWidth: 1, borderRadius: 10, maxHeight: 160 },
  pickOption: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8 },
});
