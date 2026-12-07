import { useEffect, useState } from 'react';
import { createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendEmailVerification, signInWithEmailAndPassword, signOut, updateProfile, type User } from '@react-native-firebase/auth';
import { smartClient as apiClient } from '../../../../../infrastructure/api/client';
import { showToast } from '../../../../../shared/components/ui/Toast';
import {
  clearPendingOnboarding,
  getPendingOnboarding,
  savePendingOnboarding,
  type OnboardingPayload,
} from '../onboardingPending';
import { getCachedCoachCode, cacheCoachCode } from '../coachCodeCache';
import { registerFirebaseUserWithCoachCode } from '../../../services/registerWithCode';
import { texts } from '../../../../../shared/i18n/texts';
import { resolveAuthError } from './authErrors';

const t = texts.screens.signIn;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SignInMode = 'signin' | 'signup';

type UseSignInFormOptions = {
  initialCode?: string | undefined;
  initialMode?: SignInMode | undefined;
  getOnboardingData: () => OnboardingPayload | undefined;
  /**
   * Called when register-with-code returns a `coachId`
   * (coach linked) → navigate straight to AthleteTabs, no re-ask.
   */
  onCoachLinked?: () => void;
};

/**
 * Email/password sign-in + sign-up form state, Firebase-backed.
 *
 * Concerns kept OUT of this hook (single responsibility):
 * - Password reset flow → usePasswordReset()
 * - Error copy/mapping → authErrors.resolveAuthError()
 * - Session routing on auth success → SignInScreen redirect effect
 */
export function useSignInForm({
  initialCode,
  initialMode,
  getOnboardingData,
  onCoachLinked,
}: UseSignInFormOptions) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [coachCode, setCoachCode] = useState(initialCode ?? '');
  const [mode, setMode] = useState<SignInMode>(initialMode ?? 'signin');
  const [loading, setLoading] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(!!getAuth().currentUser);

  useEffect(() => onAuthStateChanged(getAuth(), (u: User | null) => setIsSignedIn(!!u)), []);

  // Returning athletes do not need to retype the invite code; auto-fill from cache.
  useEffect(() => {
    let mounted = true;
    getCachedCoachCode().then((cached) => {
      if (mounted && cached && !coachCode) {
        setCoachCode(cached);
      }
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const postOnboard = async (onboarding: OnboardingPayload | null | undefined) => {
    try {
      await apiClient.post('/athlete/onboard', {
        sports: onboarding?.sports ?? [],
        modality: onboarding?.modality ?? '',
        experienceLevel: onboarding?.experienceLevel ?? '',
        goal: onboarding?.goal ?? '',
        sessionsPerWeek: onboarding?.sessionsPerWeek ?? 0,
        sessionDuration: onboarding?.sessionDuration ?? 0,
        equipment: onboarding?.equipment ?? '',
        athleteRoutineAccepted: onboarding?.athleteRoutineAccepted ?? true,
      });
    } catch (err) {
      console.error('[Auth] onboard failed:', err);
    }
  };

  const flushPendingOnboarding = async () => {
    const pending = await getPendingOnboarding();
    if (!pending) return;
    await postOnboard(pending);
    await clearPendingOnboarding();
  };

  const acceptInviteIfPresent = async (normalizedCode: string) => {
    if (!normalizedCode) return;
    try {
      await apiClient.post('/athlete/accept-invite', { code: normalizedCode });
    } catch (err) {
      console.error('[Auth] accept-invite failed:', err);
    }
  };

  /** Post-session-success side effects shared by sign-in and sign-up. */
  const afterSessionActive = async (normalizedCode: string, flushOnboarding: boolean) => {
    if (normalizedCode) cacheCoachCode(normalizedCode);
    if (flushOnboarding) {
      await flushPendingOnboarding();
    } else {
      const onboarding = getOnboardingData();
      await postOnboard(onboarding);
    }
    await acceptInviteIfPresent(normalizedCode);
  };

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      showToast('error', t.errorTitle, t.completeAllFields);
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      showToast('error', t.errorTitle, t.invalidEmail);
      return;
    }
    if (password.length < 8) {
      showToast('error', t.errorTitle, t.passwordTooShort);
      return;
    }
    if (mode === 'signup' && confirmPassword !== password) {
      showToast('error', t.errorTitle, t.passwordsMismatch);
      return;
    }
    if (mode === 'signup' && !coachCode.trim()) {
      showToast('error', t.errorTitle, t.coachCodeMissing);
      return;
    }

    const normalizedCode = coachCode.trim().toUpperCase();

    if (mode === 'signin') {
      if (isSignedIn) {
        showToast('info', t.errorTitle, 'Ya tienes una sesión activa.');
        return;
      }
      setLoading(true);
      try {
        const credential = await signInWithEmailAndPassword(getAuth(), email.trim(), password);
        // register-with-code first: provision/link coach server-side.
        const registered = await registerFirebaseUserWithCoachCode(credential.user, normalizedCode);
        await afterSessionActive(normalizedCode, true);
        if (registered?.coachId) onCoachLinked?.();
      } catch (err: unknown) {
        const resolved = resolveAuthError(err, 'signin');
        console.error('[Auth] Sign-in error:', err);
        showToast(resolved.kind, resolved.title, resolved.message);
        if (resolved.shouldSignOut && !isSignedIn) {
          try {
            await signOut(getAuth());
            showToast('info', t.errorTitle, 'Sesión restaurada. Intenta de nuevo.');
          } catch (soErr) {
            console.error('[Auth] signOut recovery failed:', soErr);
          }
        }
      } finally {
        setLoading(false);
      }
    } else {
      setLoading(true);
      try {
        const credential = await createUserWithEmailAndPassword(getAuth(), email.trim(), password);
        if (fullName.trim()) {
          const cu = getAuth().currentUser;
          if (cu) { await updateProfile(cu, { displayName: fullName.trim() }); }
        }
        const createdUser = getAuth().currentUser ?? credential.user;
        // Backend enforces email_verified=true (security F1); trigger verification email on fresh sign-up.
        if (createdUser && !createdUser.emailVerified) {
          sendEmailVerification(createdUser)
            .then(() => {
              showToast('info', 'Verifica tu correo', 'Te enviamos un enlace de verificación a tu correo.');
            })
            .catch((veErr: unknown) => {
              console.warn('[Auth] sendEmailVerification failed:', veErr);
            });
        }
        // register-with-code first: provision/link coach server-side.
        const registered = await registerFirebaseUserWithCoachCode(
          createdUser,
          normalizedCode,
        );
        await afterSessionActive(normalizedCode, false);
        if (registered?.coachId) onCoachLinked?.();
      } catch (err: unknown) {
        const resolved = resolveAuthError(err, 'signup');
        console.error('[Auth] Sign-up error:', err);
        showToast(resolved.kind, resolved.title, resolved.message);
        // Buffer onboarding data for later if sign-up didn't complete.
        const onboarding = getOnboardingData();
        if (onboarding) {
          savePendingOnboarding(onboarding);
        }
      } finally {
        setLoading(false);
      }
    }
  };

  const toggleMode = () => setMode(mode === 'signin' ? 'signup' : 'signin');
  const isLoaded = true;

  return {
    email,
    setEmail,
    password,
    setPassword,
    fullName,
    setFullName,
    confirmPassword,
    setConfirmPassword,
    coachCode,
    setCoachCode,
    mode,
    toggleMode,
    loading,
    isLoaded,
    handleSubmit,
    isSignedIn,
  };
}
