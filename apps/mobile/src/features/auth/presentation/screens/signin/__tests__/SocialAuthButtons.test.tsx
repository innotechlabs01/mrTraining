import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { signInWithGoogle } from '../../../../../../infrastructure/auth/socialAuth';
import { registerFirebaseUserWithCoachCode } from '../../../../services/registerWithCode';

const mockReplace = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ replace: mockReplace }),
}));

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: () => ({ currentUser: { uid: 'u1', email: 'e@x.com', displayName: 'Ada' } }),
}));

jest.mock('../../../../../../infrastructure/auth/socialAuth', () => ({
  signInWithGoogle: jest.fn(async () => ({ uid: 'u1' })),
  signInWithApple: jest.fn(async () => ({ uid: 'u1' })),
}));

jest.mock('../../../../services/registerWithCode', () => ({
  registerFirebaseUserWithCoachCode: jest.fn(async () => ({
    userId: 'u1',
    role: 'athlete',
    coachId: 'coach-9',
    coachCodeValid: true,
  })),
}));

jest.mock('../../../../../../shared/components/ui/Toast', () => ({ showToast: jest.fn() }));

const mockRegister = registerFirebaseUserWithCoachCode as jest.MockedFunction<
  typeof registerFirebaseUserWithCoachCode
>;

process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client-id';

// SocialAuthButtons reads WEB_CLIENT_ID at module scope; require after env is set.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SocialAuthButtons } = require('../SocialAuthButtons') as typeof import('../SocialAuthButtons');

beforeEach(() => {
  jest.clearAllMocks();
});

describe('SocialAuthButtons', () => {
  it('calls register-with-code after Google sign-in and navigates to AthleteTabs on coachId', async () => {
    const { getByText } = render(<SocialAuthButtons />);
    fireEvent.press(getByText('Continuar con Google'));

    await waitFor(() => expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' })));
    expect(signInWithGoogle).toHaveBeenCalledWith('web-client-id');
    expect(mockReplace).toHaveBeenCalledWith('AthleteTabs');
  });

  it('does not navigate when no coachId is returned', async () => {
    mockRegister.mockResolvedValueOnce({
      userId: 'u1',
      role: 'athlete',
      coachId: null,
      coachCodeValid: false,
    });
    const { getByText } = render(<SocialAuthButtons />);
    fireEvent.press(getByText('Continuar con Google'));

    await waitFor(() => expect(mockRegister).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
