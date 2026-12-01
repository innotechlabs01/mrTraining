import { useState } from 'react';
import { confirmPasswordReset, getAuth, sendPasswordResetEmail } from '@react-native-firebase/auth';
import { showToast } from '../../../../../shared/components/ui/Toast';
import { texts } from '../../../../../shared/i18n/texts';
import { resolveAuthError } from './authErrors';

const t = texts.screens.signIn;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ResetStage = 'idle' | 'code_sent';

/**
 * Firebase password reset — isolated state machine.
 *
 * sendCode(email)  → sends Firebase reset email (link contains oobCode)
 * confirm()        → verify oobCode + set new password
 * cancel()         → back to sign-in form
 */
export function usePasswordReset() {
  const [stage, setStage] = useState<ResetStage>('idle');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const sendCode = async (email: string) => {
    if (!email.trim() || !EMAIL_REGEX.test(email.trim())) {
      showToast('error', t.errorTitle, t.invalidEmail);
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(getAuth(), email.trim());
      setStage('code_sent');
      setCode('');
      setNewPassword('');
      showToast('success', t.resetCodeSentTitle, t.resetCodeSentBody);
    } catch (err) {
      const resolved = resolveAuthError(err, 'reset');
      console.error('[Auth] Password reset error:', err);
      showToast(resolved.kind, resolved.title, resolved.message);
    } finally {
      setLoading(false);
    }
  };

  const confirm = async () => {
    if (code.trim().length < 6) {
      showToast('error', t.errorTitle, t.resetCodeInvalid);
      return;
    }
    if (newPassword.length < 8) {
      showToast('error', t.errorTitle, t.passwordTooShort);
      return;
    }
    setLoading(true);
    try {
      await confirmPasswordReset(getAuth(), code.trim(), newPassword);
      setStage('idle');
      setCode('');
      setNewPassword('');
      showToast('success', t.resetSuccessTitle, t.resetSuccessBody);
    } catch (err) {
      const resolved = resolveAuthError(err, 'reset');
      console.error('[Auth] Password reset confirm error:', err);
      showToast(resolved.kind, resolved.title, resolved.message);
    } finally {
      setLoading(false);
    }
  };

  const cancel = () => {
    setStage('idle');
    setCode('');
    setNewPassword('');
  };

  return {
    stage,
    code,
    setCode,
    newPassword,
    setNewPassword,
    loading,
    sendCode,
    confirm,
    cancel,
  };
}
