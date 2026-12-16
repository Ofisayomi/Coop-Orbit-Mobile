import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { useToast } from '@/context/ToastContext';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AuthError } from '@/services/authService';
import {
  buildUpdatePasswordUrl,
  exchangeCodeForTokens,
  generatePKCE,
  generateState,
  makeAppRedirectUri,
} from '@/services/oauth';

/**
 * Change Password screen.
 *
 * Opens Keycloak's update-password screen (via the `UPDATE_PASSWORD`
 * required action) in an in-app WebView so the password itself is only
 * ever typed into Keycloak. On success Keycloak redirects back to the app
 * with an authorization code; exchanging it refreshes the session tokens
 * (Keycloak may rotate the session on password change) and the user
 * returns to Settings.
 */
const ChangePasswordScreen = () => {
  const router = useRouter();
  const { showToast } = useToast();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const redirectUri = makeAppRedirectUri();
  const oauthStateRef = useRef<string | null>(null);
  const codeVerifierRef = useRef<string | null>(null);
  const isProcessingCallbackRef = useRef(false);

  useEffect(() => {
    const startUpdateFlow = async () => {
      try {
        const { codeVerifier, codeChallenge } = await generatePKCE();
        codeVerifierRef.current = codeVerifier;

        const state = await generateState();
        oauthStateRef.current = state;

        setAuthUrl(buildUpdatePasswordUrl({ state, codeChallenge, redirectUri }));
      } catch (error) {
        console.error('Change password init error:', error);
        setFailed(true);
        showToast(
          error instanceof AuthError ? error.message : 'Could not open the change password page. Please try again.',
          'error',
        );
      }
    };
    void startUpdateFlow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePasswordUpdateCallback = async (code: string) => {
    if (isProcessingCallbackRef.current) return;
    isProcessingCallbackRef.current = true;

    try {
      const verifier = codeVerifierRef.current;
      if (!verifier) throw new Error('Code verifier not found. Please try again.');

      // Refresh the session: Keycloak may rotate/invalidate tokens on password change.
      await exchangeCodeForTokens({ code, codeVerifier: verifier, redirectUri });
      showToast('Your password has been updated.', 'success');
      router.back();
    } catch (error) {
      console.error('Change password callback error:', error);
      isProcessingCallbackRef.current = false;
      showToast(
        error instanceof AuthError ? error.message : 'Password update failed. Please try again.',
        'error',
      );
      router.back();
    }
  };

  const onNavigationStateChange = (navState: { url: string }) => {
    const { url } = navState;
    if (!url.startsWith(redirectUri)) return;

    const parsed = Linking.parse(url);
    const code = parsed.queryParams?.code as string | undefined;
    const state = parsed.queryParams?.state as string | undefined;

    if (code && state && state === oauthStateRef.current) {
      void handlePasswordUpdateCallback(code);
    } else if (parsed.queryParams?.error) {
      showToast(`Password update failed: ${parsed.queryParams.error}`, 'error');
      router.back();
    }
  };

  const keycloakUrl = process.env.EXPO_PUBLIC_KEYCLOAK_URL;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#121212' : '#FFFFFF' }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: isDark ? '#2D3748' : '#E2E8F0' }]}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={26} color={isDark ? '#fff' : '#173581'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#1A202C' }]}>Change Password</Text>
        <View style={{ width: 26 }} />
      </View>

      <Text style={[styles.helperText, { color: isDark ? '#A0AEC0' : '#4A5568' }]}>
        You will be taken to a secure page to update your password.
      </Text>

      {failed ? (
        <View style={styles.centered}>
          <Text style={[styles.errorText, { color: isDark ? '#FC8181' : '#E53E3E' }]}>
            Could not open the change password page.
          </Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => router.back()}>
            <Text style={styles.retryButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      ) : !authUrl || !keycloakUrl ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#173581" />
        </View>
      ) : (
        <WebView
          source={{ uri: authUrl }}
          onNavigationStateChange={onNavigationStateChange}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          sharedCookiesEnabled={true}
          thirdPartyCookiesEnabled={true}
          startInLoadingState={true}
          renderLoading={() => (
            <ActivityIndicator style={styles.webViewLoading} size="large" color="#173581" />
          )}
        />
      )}
    </SafeAreaView>
  );
};

export default ChangePasswordScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  helperText: {
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  errorText: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: '#173581',
    height: 50,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  webViewLoading: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -12,
    marginTop: -12,
  },
});
