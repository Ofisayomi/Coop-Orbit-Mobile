import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { jwtDecode } from 'jwt-decode';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import {
  AccountService,
  type ActivityFeedItemDto,
  type ActivityFeedScope,
} from '@/services/accountService';
import { getValidAccessToken, logout } from '@/services/authService';

interface AccessTokenClaims {
  realm_access?: { roles?: string[] };
  resource_access?: Record<string, { roles?: string[] }>;
}

type ScopeView = ActivityFeedScope;

function iconForActivityType(activityType: string): keyof typeof Ionicons.glyphMap {
  const type = activityType.toLowerCase();
  if (type.includes('loan')) return 'cash-outline';
  if (type.includes('payment')) return 'card-outline';
  if (type.includes('saving') || type.includes('deposit') || type.includes('withdrawal')) return 'wallet-outline';
  if (type.includes('member') || type.includes('guarantor')) return 'people-outline';
  if (type.includes('reconcil')) return 'checkmark-done-outline';
  if (type.includes('interest')) return 'trending-up-outline';
  return 'receipt-outline';
}

export default function ActivityLogScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [items, setItems] = useState<ActivityFeedItemDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [canViewOrganization, setCanViewOrganization] = useState(false);
  const [scopeView, setScopeView] = useState<ScopeView>('organization');
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bg = isDark ? '#121212' : '#F8F9FB';
  const cardBg = isDark ? '#1E1E1E' : '#FFFFFF';
  const textPrimary = isDark ? '#FFFFFF' : '#1A202C';
  const textSecondary = isDark ? '#A0AEC0' : '#718096';
  const border = isDark ? '#2D3748' : '#E2E8F0';
  const primary = '#173581';

  const effectiveScope: ScopeView = canViewOrganization ? scopeView : 'personal';

  const loadPage = useCallback(
    async (cursor: string | null, append: boolean) => {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }
      setError(null);
      try {
        const data = await AccountService.getActivityFeed({
          scope: effectiveScope,
          cursor,
          pageSize: 20,
        });
        setItems((current) => (append ? [...current, ...data.items] : data.items));
        setNextCursor(data.nextCursor ?? null);
      } catch {
        if (!append) setItems([]);
        setError('Unable to load the activity log. Pull down to try again.');
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
        setIsRefreshing(false);
      }
    },
    [effectiveScope],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getValidAccessToken();
        const claims = jwtDecode<AccessTokenClaims>(token);
        const roles = [
          ...(claims.realm_access?.roles ?? []),
          ...Object.values(claims.resource_access ?? {}).flatMap((client) => client.roles ?? []),
        ];
        if (!cancelled) {
          // Same staff set as the transaction history screen; the API re-checks.
          setCanViewOrganization(
            roles.some((role) => ['Admin', 'Accountant', 'Secretary'].includes(role)),
          );
        }
      } catch {
        if (!cancelled) {
          setCanViewOrganization(false);
          await logout().catch(() => undefined);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void loadPage(null, false), 0);
    return () => clearTimeout(timer);
  }, [loadPage]);

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    void loadPage(null, false);
  }, [loadPage]);

  const handleLoadMore = useCallback(() => {
    if (!nextCursor || isLoadingMore || isLoading) return;
    void loadPage(nextCursor, true);
  }, [nextCursor, isLoadingMore, isLoading, loadPage]);

  const renderItem = useCallback(
    ({ item }: { item: ActivityFeedItemDto }) => (
      <View style={[styles.row, { backgroundColor: cardBg, borderColor: border }]}>
        <View style={[styles.iconWrap, { backgroundColor: isDark ? '#1A2744' : '#EBF8FF' }]}>
          <Ionicons name={iconForActivityType(item.activityType)} size={20} color={isDark ? '#7AA2FF' : primary} />
        </View>
        <View style={styles.rowBody}>
          <Text style={[styles.rowType, { color: textPrimary }]}>{item.activityType}</Text>
          <Text style={[styles.rowDetails, { color: textSecondary }]}>{item.details}</Text>
          <Text style={[styles.rowDate, { color: textSecondary }]}>
            {new Date(item.dateCreated).toLocaleDateString('en-NG', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
        </View>
      </View>
    ),
    [cardBg, border, isDark, textPrimary, textSecondary],
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]} edges={['left', 'right', 'bottom']}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Activity Log',
          headerTitleStyle: { fontWeight: 'bold' },
          headerTintColor: textPrimary,
          headerStyle: { backgroundColor: bg },
          headerShadowVisible: false,
        }}
      />
      <View style={styles.content}>
        <Text style={[styles.subtitle, { color: textSecondary }]}>
          {effectiveScope === 'organization'
            ? 'Every activity across your cooperative, newest first.'
            : 'Your own activity, newest first.'}
        </Text>

        {canViewOrganization && (
          <View style={[styles.segmented, { borderColor: border, backgroundColor: cardBg }]}>
            {(
              [
                { key: 'organization', label: 'Whole organization' },
                { key: 'personal', label: 'My activity only' },
              ] as { key: ScopeView; label: string }[]
            ).map((option) => (
              <TouchableOpacity
                key={option.key}
                accessibilityRole="button"
                accessibilityState={{ selected: effectiveScope === option.key }}
                onPress={() => setScopeView(option.key)}
                style={[styles.segment, effectiveScope === option.key && { backgroundColor: primary }]}>
                <Text
                  style={[
                    styles.segmentText,
                    { color: effectiveScope === option.key ? '#FFFFFF' : textSecondary },
                  ]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {isLoading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={isDark ? '#7AA2FF' : primary} />
            <Text style={[styles.hint, { color: textSecondary }]}>Loading activity…</Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderItem}
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor={isDark ? '#7AA2FF' : primary}
                colors={[isDark ? '#7AA2FF' : primary]}
              />
            }
            ListEmptyComponent={
              error ? (
                <View style={styles.centered}>
                  <Text style={[styles.hint, { color: '#DC2626' }]}>{error}</Text>
                  <TouchableOpacity onPress={() => void loadPage(null, false)}>
                    <Text style={[styles.retry, { color: isDark ? '#7AA2FF' : primary }]}>Try again</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.centered}>
                  <Text style={[styles.hint, { color: textSecondary }]}>No activity yet.</Text>
                </View>
              )
            }
            ListFooterComponent={
              isLoadingMore ? (
                <View style={styles.footerLoading}>
                  <ActivityIndicator size="small" color={isDark ? '#7AA2FF' : primary} />
                </View>
              ) : null
            }
            contentContainerStyle={items.length === 0 ? { flexGrow: 1 } : undefined}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, padding: 20 },
  subtitle: { fontSize: 13, marginBottom: 12 },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, overflow: 'hidden', marginBottom: 14 },
  segment: { flex: 1, paddingVertical: 10, alignItems: 'center' },
  segmentText: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 10 },
  iconWrap: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, gap: 2 },
  rowType: { fontSize: 13, fontWeight: '700' },
  rowDetails: { fontSize: 13, lineHeight: 18 },
  rowDate: { fontSize: 11, marginTop: 2 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 48 },
  hint: { fontSize: 13 },
  retry: { fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
  footerLoading: { paddingVertical: 16, alignItems: 'center' },
});
