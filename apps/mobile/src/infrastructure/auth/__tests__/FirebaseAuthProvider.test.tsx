/**
 * FirebaseAuthProvider — session restoration via `onAuthStateChanged`.
 *
 * On mount it subscribes to `onAuthStateChanged(getAuth(), cb)`. The Firebase
 * SDK restores any persisted session (nothing is re-hydrated from MMKV by this
 * app) and invokes `cb(user)`; `user` becomes the context value and `loaded`
 * flips true. `cb(null)` means no session. Unsubscribes on unmount.
 */
import React from 'react';
import { Text } from 'react-native';
import { render, screen, waitFor } from '@testing-library/react-native';
import type { User } from '@react-native-firebase/auth';
import { getAuth, onAuthStateChanged } from '@react-native-firebase/auth';
import { FirebaseAuthProvider, useFirebaseUser } from '../FirebaseAuthProvider';

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(() => ({})),
  onAuthStateChanged: jest.fn(),
}));

const mockOnAuthStateChanged = onAuthStateChanged as jest.MockedFunction<typeof onAuthStateChanged>;

function Probe() {
  const { user, loaded } = useFirebaseUser();
  return <Text testID="probe">{`${loaded ? 'loaded' : 'loading'}:${user?.uid ?? 'anon'}`}</Text>;
}

const restoredUser = { uid: 'restored-user-1' } as unknown as User;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('FirebaseAuthProvider', () => {
  it('starts unloaded, then restores session from onAuthStateChanged', async () => {
    const emitRef: { current: ((u: User | null) => void) | null } = { current: null };
    mockOnAuthStateChanged.mockImplementation(((_auth: unknown, cb: (u: User | null) => void) => {
      emitRef.current = cb;
      return () => {};
    }) as never);

    render(
      <FirebaseAuthProvider>
        <Probe />
      </FirebaseAuthProvider>,
    );

    expect(screen.getByTestId('probe').props.children).toBe('loading:anon');
    expect(mockOnAuthStateChanged).toHaveBeenCalledWith(getAuth(), expect.any(Function));

    // Firebase SDK restores persisted session asynchronously and emits it.
    emitRef.current?.(restoredUser);

    await waitFor(() => expect(screen.getByTestId('probe').props.children).toBe('loaded:restored-user-1'));
  });

  it('marks loaded with no user when onAuthStateChanged emits null (no session)', async () => {
    mockOnAuthStateChanged.mockImplementation(((_auth: unknown, cb: (u: User | null) => void) => {
      cb(null);
      return () => {};
    }) as never);

    render(
      <FirebaseAuthProvider>
        <Probe />
      </FirebaseAuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('probe').props.children).toBe('loaded:anon'));
  });

  it('unsubscribes onAuthStateChanged on unmount', () => {
    const unsubscribe = jest.fn();
    mockOnAuthStateChanged.mockReturnValue(unsubscribe);

    const { unmount } = render(
      <FirebaseAuthProvider>
        <Probe />
      </FirebaseAuthProvider>,
    );

    unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
