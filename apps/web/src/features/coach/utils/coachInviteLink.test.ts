import { buildCoachDownloadLink, COACH_CODE_QUERY_PARAM, DOWNLOAD_PATH } from './coachInviteLink';

describe('buildCoachDownloadLink', () => {
  it('builds download?coachCode=<code> against the default base', () => {
    expect(buildCoachDownloadLink('MR-AB12', { baseUrl: 'https://mr-training.vercel.app' })).toBe(
      'https://mr-training.vercel.app/download?coachCode=MR-AB12',
    );
  });

  it('exposes download path + coachCode param names', () => {
    expect(DOWNLOAD_PATH).toBe('download');
    expect(COACH_CODE_QUERY_PARAM).toBe('coachCode');
  });

  it('returns empty string for blank codes', () => {
    expect(buildCoachDownloadLink('   ')).toBe('');
    expect(buildCoachDownloadLink('')).toBe('');
  });

  it('trims surrounding whitespace on the code', () => {
    expect(buildCoachDownloadLink('  MR-XY99  ', { baseUrl: 'https://app.example' })).toBe(
      'https://app.example/download?coachCode=MR-XY99',
    );
  });

  it('URL-encodes the code', () => {
    expect(buildCoachDownloadLink('a b&c', { baseUrl: 'https://app.example' })).toBe(
      'https://app.example/download?coachCode=a%20b%26c',
    );
  });

  it('normalizes trailing slashes and target suffixes on the base', () => {
    expect(buildCoachDownloadLink('MR-1', { baseUrl: 'https://app.example/' })).toBe(
      'https://app.example/download?coachCode=MR-1',
    );
    expect(buildCoachDownloadLink('MR-1', { baseUrl: 'https://app.example/download' })).toBe(
      'https://app.example/download?coachCode=MR-1',
    );
    expect(buildCoachDownloadLink('MR-1', { baseUrl: 'https://app.example/invite' })).toBe(
      'https://app.example/download?coachCode=MR-1',
    );
  });

  it('falls back to the public default origin', () => {
    const prevApp = process.env.NEXT_PUBLIC_APP_URL;
    const prevInvite = process.env.NEXT_PUBLIC_WEB_INVITE_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.NEXT_PUBLIC_WEB_INVITE_URL;
    try {
      expect(buildCoachDownloadLink('MR-1')).toBe('https://mr-training.vercel.app/download?coachCode=MR-1');
    } finally {
      if (prevApp !== undefined) process.env.NEXT_PUBLIC_APP_URL = prevApp;
      if (prevInvite !== undefined) process.env.NEXT_PUBLIC_WEB_INVITE_URL = prevInvite;
    }
  });
});
