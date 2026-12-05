/**
 * Centralized auth error mapping — single source of truth for
 * translating Firebase Auth errors into user-facing copy + recovery actions.
 *
 * Usage:
 *   const resolved = resolveAuthError(err);
 *   showToast(resolved.kind, resolved.title, resolved.message);
 *   if (resolved.shouldSignOut) await signOut();
 */

export type AuthErrorResolution = {
  /** Toast kind for showToast. */
  kind: 'error' | 'info' | 'success';
  /** Toast title. */
  title: string;
  /** Toast body, ready to display (already localized ES). */
  message: string;
  /** Stale client session detected — caller should signOut() so user can retry. */
  shouldSignOut: boolean;
  /** Password rejected by breach check — caller should suggest reset flow. */
  shouldOfferReset: boolean;
};

type AuthErrorShape = {
  errors?: Array<{
    code?: string;
    message?: string;
    longMessage?: string;
  }>;
};

const FALLBACK_SIGN_IN = 'No se pudo iniciar sesión. Intenta de nuevo.';
const FALLBACK_SIGN_UP = 'No se pudo crear la cuenta. Intenta de nuevo.';
const FALLBACK_GENERIC = 'Ocurrió un error. Intenta de nuevo.';

function firstCode(err: unknown): string | null {
  const authErr = err as AuthErrorShape;
  return authErr?.errors?.[0]?.code ?? null;
}

function firstMessage(err: unknown): string | null {
  const authErr = err as AuthErrorShape;
  return authErr?.errors?.[0]?.longMessage ?? authErr?.errors?.[0]?.message ?? null;
}

/**
 * Resolve an auth sign-in/sign-up/reset error into display copy + actions.
 * `fallback` picks the default message when no usable error text is provided.
 */
export function resolveAuthError(
  err: unknown,
  context: 'signin' | 'signup' | 'reset' = 'signin',
): AuthErrorResolution {
  const fallback =
    context === 'signin'
      ? FALLBACK_SIGN_IN
      : context === 'signup'
        ? FALLBACK_SIGN_UP
        : FALLBACK_GENERIC;

  const base: AuthErrorResolution = {
    kind: 'error',
    title: 'Error',
    message: (err instanceof Error && err.message) || fallback,
    shouldSignOut: false,
    shouldOfferReset: false,
  };

  const code = firstCode(err);
  const authMessage = firstMessage(err);

  switch (code) {
    case 'form_password_pwned':
      return {
        ...base,
        kind: 'error',
        message:
          'Por seguridad, tu contraseña aparece en filtraciones conocidas. Restablece tu contraseña.',
        shouldOfferReset: true,
      };
    case 'form_password_incorrect':
      return {
        ...base,
        message: authMessage ?? 'Contraseña incorrecta. Intenta de nuevo.',
      };
    case 'session_exists':
      return {
        ...base,
        kind: 'info',
        message: 'Ya tienes una sesión activa.',
        shouldSignOut: true,
      };
    case 'form_identifier_not_found':
      return {
        ...base,
        message: authMessage ?? 'No encontramos una cuenta con ese correo.',
      };
    case 'form_code_incorrect':
      return {
        ...base,
        message: authMessage ?? 'Código incorrecto. Revisa tu correo.',
      };
    case '429':
      return {
        ...base,
        kind: 'info',
        message: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
      };
    default:
      return base;
  }
}
