import { smartClient } from '@infrastructure/api/client';
import { cacheCoachCode, getCachedCoachCode } from '@features/auth/presentation/screens/coachCodeCache';
import {
  buildRegisterWithCodeBody,
  normalizeCoachCode,
  postRegisterWithCode,
  registerFirebaseUserWithCoachCode,
  resolveCoachCode,
  type FirebaseAuthUser,
  type RegisterWithCodeResult,
} from '../registerWithCode';

jest.mock('@infrastructure/api/client', () => ({
  smartClient: { post: jest.fn() },
}));

jest.mock('@features/auth/presentation/screens/coachCodeCache', () => ({
  cacheCoachCode: jest.fn(),
  getCachedCoachCode: jest.fn(),
}));

const mockPost = smartClient.post as jest.MockedFunction<typeof smartClient.post>;
const mockCacheCoachCode = cacheCoachCode as jest.MockedFunction<typeof cacheCoachCode>;
const mockGetCachedCoachCode = getCachedCoachCode as jest.MockedFunction<typeof getCachedCoachCode>;

const USER: FirebaseAuthUser = {
  uid: 'fb-uid-1',
  email: 'athlete@example.com',
  displayName: 'Ada Lovelace',
};

const RESULT: RegisterWithCodeResult = {
  userId: 'user-1',
  role: 'athlete',
  coachId: 'coach-9',
  coachCodeValid: true,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetCachedCoachCode.mockResolvedValue(null);
  mockPost.mockResolvedValue({ data: RESULT } as never);
});

describe('normalizeCoachCode', () => {
  it('trims and upper-cases', () => {
    expect(normalizeCoachCode('  mr-yh9r ')).toBe('MR-YH9R');
  });
});

describe('buildRegisterWithCodeBody', () => {
  it('maps Firebase user to snake_case body', () => {
    expect(buildRegisterWithCodeBody(USER, 'MR-YH9R')).toEqual({
      firebase_uid: 'fb-uid-1',
      email: 'athlete@example.com',
      display_name: 'Ada Lovelace',
      coach_code: 'MR-YH9R',
    });
  });

  it('defaults missing email/display_name to empty strings', () => {
    expect(
      buildRegisterWithCodeBody({ uid: 'u', email: null, displayName: null }, null),
    ).toEqual({
      firebase_uid: 'u',
      email: '',
      display_name: '',
      coach_code: '',
    });
  });

  it('trims email and display name', () => {
    const body = buildRegisterWithCodeBody(
      { uid: 'u', email: '  a@b.com ', displayName: '  Ada  ' },
      null,
    );
    expect(body.email).toBe('a@b.com');
    expect(body.display_name).toBe('Ada');
  });
});

describe('resolveCoachCode', () => {
  it('prefers an explicit trimmed code over cache', async () => {
    mockGetCachedCoachCode.mockResolvedValue('CACHED');
    await expect(resolveCoachCode(' explicit ')).resolves.toBe('EXPLICIT');
    expect(mockGetCachedCoachCode).not.toHaveBeenCalled();
  });

  it('falls back to the cached deep-link code', async () => {
    mockGetCachedCoachCode.mockResolvedValue(' mr-cached ');
    await expect(resolveCoachCode()).resolves.toBe('MR-CACHED');
  });

  it('returns null when nothing is available', async () => {
    await expect(resolveCoachCode('   ')).resolves.toBeNull();
  });
});

describe('postRegisterWithCode', () => {
  it('POSTs to /auth/register-with-code and returns data', async () => {
    const body = buildRegisterWithCodeBody(USER, 'MR-YH9R');
    const res = await postRegisterWithCode(body);
    expect(mockPost).toHaveBeenCalledWith('/auth/register-with-code', body);
    expect(res).toEqual(RESULT);
  });
});

describe('registerFirebaseUserWithCoachCode', () => {
  it('sends firebase_uid, email, display_name, coach_code and returns coachId', async () => {
    const res = await registerFirebaseUserWithCoachCode(USER, 'mr-yh9r');
    expect(mockPost).toHaveBeenCalledWith('/auth/register-with-code', {
      firebase_uid: 'fb-uid-1',
      email: 'athlete@example.com',
      display_name: 'Ada Lovelace',
      coach_code: 'MR-YH9R',
    });
    expect(res?.coachId).toBe('coach-9');
  });

  it('uses cached coach code when no explicit code is given', async () => {
    mockGetCachedCoachCode.mockResolvedValue('MR-CACHED');
    await registerFirebaseUserWithCoachCode(USER);
    expect(mockPost).toHaveBeenCalledWith(
      '/auth/register-with-code',
      expect.objectContaining({ coach_code: 'MR-CACHED' }),
    );
  });

  it('caches the resolved coach code', async () => {
    await registerFirebaseUserWithCoachCode(USER, 'mr-yh9r');
    expect(mockCacheCoachCode).toHaveBeenCalledWith('MR-YH9R');
  });

  it('still calls the endpoint with empty coach_code when no code exists', async () => {
    await registerFirebaseUserWithCoachCode(USER);
    expect(mockPost).toHaveBeenCalledWith(
      '/auth/register-with-code',
      expect.objectContaining({ coach_code: '' }),
    );
    expect(mockCacheCoachCode).not.toHaveBeenCalled();
  });

  it('returns null and never throws on backend/transport failure', async () => {
    mockPost.mockRejectedValue(new Error('boom'));
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(registerFirebaseUserWithCoachCode(USER, 'CODE')).resolves.toBeNull();
    spy.mockRestore();
  });

  it('returns null when coachId is null', async () => {
    mockPost.mockResolvedValue({
      data: { ...RESULT, coachId: null, coachCodeValid: false },
    } as never);
    const res = await registerFirebaseUserWithCoachCode(USER, 'BAD');
    expect(res?.coachId).toBeNull();
  });
});
