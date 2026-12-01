/**
 * Real `setupAuthInterceptor` verification (not a re-implemented copy):
 *
 * - `getIdToken(user)` fresh per request (no app-level token cache; token never
 *   persisted — covered in firebaseAuth.getIdToken.test).
 * - On HTTP 401, `getIdToken(user, true)` (forceRefresh) and retry exactly once
 *   when the token actually changed.
 */
import type { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import type { CircuitBreaker } from '../resilience';
import { setupAuthInterceptor } from '../client';
import type { User } from '@react-native-firebase/auth';
import { getAuth, getIdToken } from '@react-native-firebase/auth';

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(),
  getIdToken: jest.fn(),
  signOut: jest.fn(async () => {}),
}));

const mockGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const mockGetIdToken = getIdToken as jest.MockedFunction<typeof getIdToken>;

const user = { uid: 'user-1' } as unknown as User;

type RequestInterceptor = (config: InternalAxiosRequestConfig) => Promise<InternalAxiosRequestConfig>;
type ErrorInterceptor = (error: unknown) => Promise<unknown>;

const noopBreaker = {
  allow: () => {},
  recordSuccess: () => {},
  recordFailure: () => {},
  canAttemptNow: () => true,
} as unknown as CircuitBreaker;

function createMockClient() {
  const requestUse = jest.fn();
  const responseUse = jest.fn();
  const callable = jest.fn(async (config: unknown) => ({ status: 200, data: {}, config }));
  const client = Object.assign(callable, {
    interceptors: { request: { use: requestUse }, response: { use: responseUse } },
  });
  return {
    client: client as unknown as AxiosInstance,
    requestUse,
    responseUse,
    callable,
  };
}

function config(overrides: Record<string, unknown> = {}): InternalAxiosRequestConfig {
  return {
    url: '/athletes/me',
    method: 'GET',
    headers: {},
    ...overrides,
  } as InternalAxiosRequestConfig;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAuth.mockReturnValue({ currentUser: user } as never);
  mockGetIdToken.mockResolvedValue('fresh-token');
});

describe('request interceptor — getIdToken(user) fresh per request', () => {
  it('calls getIdToken(user) on every request and attaches a Bearer token', async () => {
    const { client, requestUse } = createMockClient();
    setupAuthInterceptor(client, noopBreaker);
    const requestInterceptor = requestUse.mock.calls[0][0] as RequestInterceptor;

    mockGetIdToken.mockResolvedValueOnce('token-a').mockResolvedValueOnce('token-b');

    const first = await requestInterceptor(config());
    const second = await requestInterceptor(config());

    expect(mockGetIdToken).toHaveBeenCalledTimes(2);
    expect(mockGetIdToken).toHaveBeenNthCalledWith(1, user);
    expect(mockGetIdToken).toHaveBeenNthCalledWith(2, user);
    expect(first.headers.Authorization).toBe('Bearer token-a');
    expect(second.headers.Authorization).toBe('Bearer token-b');
  });

  it('attaches no Authorization header when no token is available', async () => {
    mockGetIdToken.mockRejectedValue(new Error('offline'));
    const { client, requestUse } = createMockClient();
    setupAuthInterceptor(client, noopBreaker);
    const requestInterceptor = requestUse.mock.calls[0][0] as RequestInterceptor;

    const result = await requestInterceptor(config());

    expect(result.headers.Authorization).toBeUndefined();
  });

  it('does not re-attach a token on an already-authorized retry request (_retry)', async () => {
    const { client, requestUse } = createMockClient();
    setupAuthInterceptor(client, noopBreaker);
    const requestInterceptor = requestUse.mock.calls[0][0] as RequestInterceptor;

    const result = await requestInterceptor(
      config({ _retry: true, headers: { Authorization: 'Bearer manually-set' } }),
    );

    expect(mockGetIdToken).not.toHaveBeenCalled();
    expect(result.headers.Authorization).toBe('Bearer manually-set');
  });
});

describe('response interceptor — 401 forceRefresh retry', () => {
  function setup() {
    const mocks = createMockClient();
    setupAuthInterceptor(mocks.client, noopBreaker);
    const errorInterceptor = mocks.responseUse.mock.calls[0][1] as ErrorInterceptor;
    return { ...mocks, errorInterceptor };
  }

  it('on 401 calls getIdToken(user, true) forceRefresh and retries once with the fresh token', async () => {
    const { errorInterceptor, callable } = setup();
    mockGetIdToken.mockResolvedValue('fresh-token');

    const originalRequest = config({ headers: { Authorization: 'Bearer expired-token' } });
    await errorInterceptor({ response: { status: 401 }, config: originalRequest });

    expect(mockGetIdToken).toHaveBeenCalledTimes(1);
    expect(mockGetIdToken).toHaveBeenCalledWith(user, true);
    expect(callable).toHaveBeenCalledTimes(1);
    const retried = callable.mock.calls[0][0] as InternalAxiosRequestConfig & { _retry?: boolean };
    expect(retried.headers.Authorization).toBe('Bearer fresh-token');
    expect(retried._retry).toBe(true);
  });

  it('does NOT retry when force-refreshed token is identical to the failed token', async () => {
    const { errorInterceptor, callable } = setup();
    mockGetIdToken.mockResolvedValue('expired-token');

    await expect(
      errorInterceptor({
        response: { status: 401 },
        config: config({ headers: { Authorization: 'Bearer expired-token' } }),
      }),
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(mockGetIdToken).toHaveBeenCalledWith(user, true);
    expect(callable).not.toHaveBeenCalled();
  });

  it('does NOT retry when getIdToken(user, true) returns null', async () => {
    const { errorInterceptor, callable } = setup();
    mockGetIdToken.mockRejectedValue(new Error('cannot refresh'));

    await expect(
      errorInterceptor({
        response: { status: 401 },
        config: config({ headers: { Authorization: 'Bearer expired-token' } }),
      }),
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(callable).not.toHaveBeenCalled();
  });

  it('retries only once — a second 401 on the retry rejects without looping', async () => {
    const { errorInterceptor, callable } = setup();
    mockGetIdToken.mockResolvedValue('fresh-token');

    // Simulate retry having already been attempted.
    await expect(
      errorInterceptor({
        response: { status: 401 },
        config: config({ _retry: true, headers: { Authorization: 'Bearer fresh-token' } }),
      }),
    ).rejects.toMatchObject({ response: { status: 401 } });

    expect(mockGetIdToken).not.toHaveBeenCalled();
    expect(callable).not.toHaveBeenCalled();
  });

  it('does not trigger forceRefresh for non-401 errors', async () => {
    const { errorInterceptor, callable } = setup();

    await expect(
      errorInterceptor({ response: { status: 403 }, config: config() }),
    ).rejects.toMatchObject({ response: { status: 403 } });

    expect(mockGetIdToken).not.toHaveBeenCalled();
    expect(callable).not.toHaveBeenCalled();
  });
});
