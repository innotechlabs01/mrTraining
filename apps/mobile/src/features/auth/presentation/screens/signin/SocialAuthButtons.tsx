import React, { useState } from 'react';
import { Platform, Pressable, Text, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Constants from 'expo-constants';
import { getAuth } from '@react-native-firebase/auth';
import { showToast } from '../../../../../shared/components/ui/Toast';
import { signInWithGoogle, signInWithApple } from '../../../../../infrastructure/auth/socialAuth';
import { registerFirebaseUserWithCoachCode } from '../../../services/registerWithCode';
import type { RootStackParamList } from '../../../../../navigation/Navigation';

/** webClientId (Firebase Web OAuth client ID). Env first; app.config.js `extra.googleWebClientId` as fallback. */
function readGoogleWebClientId(): string {
  const fromEnv = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (typeof fromEnv === 'string' && fromEnv.length > 0) return fromEnv;
  const extra: unknown = Constants.expoConfig?.extra;
  if (extra && typeof extra === 'object' && 'googleWebClientId' in extra) {
    const value = extra.googleWebClientId;
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return '';
}

const WEB_CLIENT_ID = readGoogleWebClientId();

export function SocialAuthButtons() {
  const [loading, setLoading] = useState(false);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  /**
   * Shared post-social step: Firebase session is active →
   * POST /api/v1/auth/register-with-code (coachCode from deep-link cache).
   * coachId → straight to AthleteTabs, transparently, no re-ask.
   * onAuthStateChanged also routes; both are idempotent.
   */
  const afterSocialAuth = async () => {
    const user = getAuth().currentUser;
    if (!user) return;
    const registered = await registerFirebaseUserWithCoachCode(user);
    if (registered?.coachId) {
      navigation.replace('AthleteTabs');
    }
  };

  const onGoogle = async () => {
    if (!WEB_CLIENT_ID) {
      showToast('error', 'Error', 'Falta EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID');
      return;
    }
    setLoading(true);
    try {
      await signInWithGoogle(WEB_CLIENT_ID); // Firebase signInWithCredential
      await afterSocialAuth();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed';
      showToast('error', 'Error', msg);
    } finally {
      setLoading(false);
    }
  };

  const onApple = async () => {
    setLoading(true);
    try {
      await signInWithApple(); // Firebase signInWithCredential
      await afterSocialAuth();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Apple sign-in failed';
      showToast('error', 'Error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Pressable style={styles.btn} onPress={onGoogle} disabled={loading}>
        <Text style={styles.txt}>Continuar con Google</Text>
      </Pressable>
      {Platform.OS === 'ios' ? (
        <Pressable style={styles.btn} onPress={onApple} disabled={loading}>
          <Text style={styles.txt}>Continuar con Apple</Text>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  btn: { paddingVertical: 12, borderRadius: 8, borderWidth: 1, alignItems: 'center', marginVertical: 6 },
  txt: { fontWeight: '600' },
});
