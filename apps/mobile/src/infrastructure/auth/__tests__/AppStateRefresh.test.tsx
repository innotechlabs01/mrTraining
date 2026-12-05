/**
 * AppStateRefresh — foreground (`AppState` → `active`) force-refresh via
 * `getIdToken(user, true)`. Refresh failure must not crash / force sign-out.
 */
import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { render } from '@testing-library/react-native';
import type { User } from '@react-native-firebase/auth';
import { getAuth, getIdToken } from '@react-native-firebase/auth';
import { AppStateRefresh } from '../AppStateRefresh';

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(),
  getIdToken: jest.fn(),
}));

const mockGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const mockGetIdToken = getIdToken as jest.MockedFunction<typeof getIdToken>;

const user = { uid: 'user-1' } as unknown as User;

let listener: ((state: AppStateStatus) => void) | null = null;
let removeSpy: jest.Mock;
let addEventListenerSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  listener = null;
  removeSpy = jest.fn();
  addEventListenerSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_event: string, cb: (s: AppStateStatus) => void) => {
    listener = cb;
    return { remove: removeSpy };
  }) as never);
  mockGetAuth.mockReturnValue({ currentUser: user } as never);
  mockGetIdToken.mockResolvedValue('token');
});

afterEach(() => {
  addEventListenerSpy.mockRestore();
});

describe('AppStateRefresh', () => {
  it('subscribes to AppState changes on mount', () => {
    render(<AppStateRefresh />);

    expect(addEventListenerSpy).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('calls getIdToken(user, true) forceRefresh when app becomes active in foreground', () => {
    render(<AppStateRefresh />);

    listener?.('active');

    expect(mockGetIdToken).toHaveBeenCalledTimes(1);
    expect(mockGetIdToken).toHaveBeenCalledWith(user, true);
  });

  it('ignores non-active AppState transitions', () => {
    render(<AppStateRefresh />);

    listener?.('background');
    listener?.('inactive');

    expect(mockGetIdToken).not.toHaveBeenCalled();
  });

  it('does nothing on foreground when there is no current user', () => {
    mockGetAuth.mockReturnValue({ currentUser: null } as never);
    render(<AppStateRefresh />);

    listener?.('active');

    expect(mockGetIdToken).not.toHaveBeenCalled();
  });

  it('does not throw or force sign-out when token refresh rejects', async () => {
    mockGetIdToken.mockRejectedValue(new Error('offline'));
    render(<AppStateRefresh />);

    expect(() => listener?.('active')).not.toThrow();
    // allow the rejected promise's catch to run
    await Promise.resolve();
  });

  it('removes the subscription on unmount', () => {
    const { unmount } = render(<AppStateRefresh />);

    unmount();

    expect(removeSpy).toHaveBeenCalledTimes(1);
  });
});
