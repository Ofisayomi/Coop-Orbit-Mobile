import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppPalette } from '@/hooks/use-app-palette';
import { RoleService, getIsStaff } from '@/services/role-service';

const ACTIONS: {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
  /** Shown only when the user holds any of these (omitted = all hub staff). */
  permissions?: string[];
}[] = [
    {
      title: 'Members',
      subtitle: 'View every member and their details',
      icon: 'id-card-outline',
      route: '/members',
    },
    {
      title: 'Manage Accounts',
      subtitle: 'View, edit, activate, or delete accounts',
      icon: 'wallet-outline',
      route: '/manage-accounts',
    },
    {
      title: 'Account Balances',
      subtitle: 'Per-member balances on any account, with export',
      icon: 'people-outline',
      route: '/account-balances',
    },
    {
      title: 'Bank Accounts',
      subtitle: 'Accounts members pay into, shown on the payment screen',
      icon: 'business-outline',
      route: '/bank-accounts',
    },
    {
      title: 'Configure Accounts',
      subtitle: 'Loan, savings, and engagement products with eligibility and guarantor rules',
      icon: 'options-outline',
      route: '/configure-accounts',
    },
    {
      title: 'Payment Requests',
      subtitle: 'Review and approve member payment requests',
      icon: 'receipt-outline',
      route: '/payment-requests',
    },
    {
      title: 'Finance',
      subtitle: 'Cooperative income, spending, approvals, and P&L',
      icon: 'briefcase-outline',
      route: '/org-finance',
    },
    {
      title: 'Guarantor Requests',
      subtitle: 'See requests awaiting guarantors',
      icon: 'people-circle-outline',
      route: '/guarantor-requests',
    },
    {
      title: 'Member Support',
      subtitle: 'Respond to member support tickets',
      icon: 'headset-outline',
      route: '/support-tickets',
    },
    {
      title: 'Roles',
      subtitle: 'Create roles, attach permissions, assign members',
      icon: 'key-outline',
      route: '/roles',
      permissions: ['role.assign', 'role.manage'],
    },
  ];

export default function ManageScreen() {
  const router = useRouter();
  const { colors } = useAppPalette();
  const [authorized, setAuthorized] = useState<boolean | null>(null);

  const bg = colors.bg;
  const textPrimary = colors.text;
  const textSecondary = colors.muted;
  const cardBg = colors.card;
  const inputBorder = colors.border;

  const [permissions, setPermissions] = useState<string[]>([]);

  useEffect(() => {
    void getIsStaff()
      .then(setAuthorized)
      .catch(() => setAuthorized(false));
    void RoleService.getMyPermissions()
      .then(setPermissions)
      .catch(() => setPermissions([]));
  }, []);

  const visibleActions = ACTIONS.filter(
    (item) => !item.permissions || item.permissions.some((p) => permissions.includes(p)),
  );

  if (authorized === null) {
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
        <Text style={[styles.deniedSub, { color: textSecondary }]}>Only admins, accountants, and secretaries can manage the cooperative.</Text>
        <TouchableOpacity style={[styles.backButton, { backgroundColor: colors.primary }]} onPress={() => router.back()}>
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
          <Text style={[styles.title, { color: textPrimary }]}>Manage</Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>
            Everything privileged users can configure and review, in one place.
          </Text>
        </View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={{ gap: 12, marginTop: 16 }}>
          {visibleActions.map((item) => (
            <TouchableOpacity
              key={item.title}
              style={[styles.row, { backgroundColor: cardBg, borderColor: inputBorder }]}
              onPress={() => router.push(item.route as never)}
              accessibilityLabel={item.title}
            >
              <View style={[styles.iconContainer, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name={item.icon} size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: textPrimary }]}>{item.title}</Text>
                <Text style={[styles.rowSub, { color: textSecondary }]} numberOfLines={2}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={textSecondary} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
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
  scrollContent: { padding: 16, paddingBottom: 32 },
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
});
