import { cacheCoachCode } from '../../features/auth/presentation/screens/coachCodeCache';
import { cacheCoachCodeFromUrl, extractCoachCodeFromUrl } from '../coachCodeDeepLink';

jest.mock('../../features/auth/presentation/screens/coachCodeCache', () => ({
  cacheCoachCode: jest.fn(),
}));

const mockCacheCoachCode = cacheCoachCode as jest.MockedFunction<typeof cacheCoachCode>;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('extractCoachCodeFromUrl', () => {
  it('reads ?coachCode= from a deep link', () => {
    expect(extractCoachCodeFromUrl('mrtraining://auth?coachCode=MR-YH9R')).toBe('MR-YH9R');
  });

  it('reads ?coachCode= alongside other params', () => {
    expect(extractCoachCodeFromUrl('mrtraining://invite?code=X&coachCode=MR-2')).toBe('MR-2');
  });

  it('reads a bare https link', () => {
    expect(extractCoachCodeFromUrl('https://mobile.innotechlabssas.lat/?coachCode=MR-3')).toBe('MR-3');
  });

  it('decodes URL-encoded values', () => {
    expect(extractCoachCodeFromUrl('mrtraining://a?coachCode=MR%20X')).toBe('MR X');
  });

  it('returns null when param absent', () => {
    expect(extractCoachCodeFromUrl('mrtraining://auth?code=MR-1')).toBeNull();
  });

  it('handles the /--/ expo separator', () => {
    expect(extractCoachCodeFromUrl('exp://localhost/--/auth?coachCode=MR-9')).toBe('MR-9');
  });
});

describe('cacheCoachCodeFromUrl', () => {
  it('caches trimmed ?coachCode= and returns it', () => {
    const res = cacheCoachCodeFromUrl('mrtraining://auth?coachCode=%20MR-1%20');
    expect(res).toBe('MR-1');
    expect(mockCacheCoachCode).toHaveBeenCalledWith('MR-1');
  });

  it('does not cache when param absent', () => {
    expect(cacheCoachCodeFromUrl('mrtraining://auth')).toBeNull();
    expect(mockCacheCoachCode).not.toHaveBeenCalled();
  });

  it('does not cache blank values', () => {
    expect(cacheCoachCodeFromUrl('mrtraining://auth?coachCode=%20%20')).toBeNull();
    expect(mockCacheCoachCode).not.toHaveBeenCalled();
  });
});
