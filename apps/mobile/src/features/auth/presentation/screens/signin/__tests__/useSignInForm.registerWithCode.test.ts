import { act, renderHook } from '@testing-library/react-native';
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword } from '@react-native-firebase/auth';
import { smartClient } from '../../../../../../infrastructure/api/client';
import { registerFirebaseUserWithCoachCode } from '../../../../services/registerWithCode';
import { useSignInForm } from '../useSignInForm';

jest.mock('@react-native-firebase/auth', () => ({
  __esModule: true,
  getAuth: () => ({ currentUser: null }),
  signInWithEmailAndPassword: jest.fn(async () => ({
    user: { uid: 'u1', email: 'e@x.com', displayName: 'Ada' },
  })),
  createUserWithEmailAndPassword: jest.fn(async () => ({
    user: { uid: 'u1', email: 'e@x.com', displayName: null },
  })),
  updateProfile: jest.fn(async () => undefined),
  sendEmailVerification: jest.fn(async () => undefined),
  signOut: jest.fn(async () => undefined),
  onAuthStateChanged: jest.fn(() => () => undefined),
}));

jest.mock('../../../../../../infrastructure/api/client', () => ({
  smartClient: { post: jest.fn(async () => ({ data: {} })) },
}));

jest.mock('../../../../../../shared/components/ui/Toast', () => ({ showToast: jest.fn() }));

jest.mock('../../onboardingPending', () => ({
  getPendingOnboarding: jest.fn(async () => null),
  clearPendingOnboarding: jest.fn(async () => undefined),
  savePendingOnboarding: jest.fn(),
}));

jest.mock('../../coachCodeCache', () => ({
  getCachedCoachCode: jest.fn(async () => null),
  cacheCoachCode: jest.fn(),
}));

jest.mock('../../../../services/registerWithCode', () => ({
  registerFirebaseUserWithCoachCode: jest.fn(async () => ({
    userId: 'u1',
    role: 'athlete',
    coachId: 'coach-9',
    coachCodeValid: true,
  })),
}));

const mockRegister = registerFirebaseUserWithCoachCode as jest.MockedFunction<
  typeof registerFirebaseUserWithCoachCode
>;
const mockPost = smartClient.post as jest.MockedFunction<typeof smartClient.post>;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('useSignInForm → register-with-code', () => {
  it('calls register-with-code after signInWithEmailAndPassword, then navigates on coachId', async () => {
    const onCoachLinked = jest.fn();
    const { result } = renderHook(() =>
      useSignInForm({ getOnboardingData: () => undefined, onCoachLinked }),
    );

    act(() => {
      result.current.setEmail('e@x.com');
      result.current.setPassword('password123');
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(expect.anything(), 'e@x.com', 'password123');
    expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }), '');
    expect(onCoachLinked).toHaveBeenCalledTimes(1);
  });

  it('calls register-with-code after createUserWithEmailAndPassword with normalized coachCode', async () => {
    const onCoachLinked = jest.fn();
    const { result } = renderHook(() =>
      useSignInForm({ getOnboardingData: () => undefined, onCoachLinked }),
    );

    act(() => {
      result.current.toggleMode();
      result.current.setEmail('e@x.com');
      result.current.setPassword('password123');
      result.current.setConfirmPassword('password123');
      result.current.setCoachCode(' mr-yh9r ');
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(expect.anything(), 'e@x.com', 'password123');
    expect(sendEmailVerification).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }));
    expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }), 'MR-YH9R');
    expect(onCoachLinked).toHaveBeenCalledTimes(1);
  });

  it('keeps accept-invite + onboarding after register-with-code', async () => {
    const { result } = renderHook(() => useSignInForm({ getOnboardingData: () => undefined }));

    act(() => {
      result.current.toggleMode();
      result.current.setEmail('e@x.com');
      result.current.setPassword('password123');
      result.current.setConfirmPassword('password123');
      result.current.setCoachCode('MR-1');
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(mockPost).toHaveBeenCalledWith('/athlete/onboard', expect.anything());
    expect(mockPost).toHaveBeenCalledWith('/athlete/accept-invite', { code: 'MR-1' });
  });

  it('does not navigate when coachId is null', async () => {
    mockRegister.mockResolvedValueOnce({
      userId: 'u1',
      role: 'athlete',
      coachId: null,
      coachCodeValid: false,
    });
    const onCoachLinked = jest.fn();
    const { result } = renderHook(() =>
      useSignInForm({ getOnboardingData: () => undefined, onCoachLinked }),
    );

    act(() => {
      result.current.setEmail('e@x.com');
      result.current.setPassword('password123');
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(onCoachLinked).not.toHaveBeenCalled();
  });
});
