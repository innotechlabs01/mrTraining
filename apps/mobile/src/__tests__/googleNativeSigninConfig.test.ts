import fs from 'fs';
import path from 'path';

import appConfig from '../../app.json';
import packageJson from '../../package.json';

const MOBILE_ROOT = path.resolve(__dirname, '../..');
const ENV_NAME = 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID';

type ResolvedConfig = { extra?: Record<string, unknown> };
type ConfigFactory = (input: { config: unknown }) => ResolvedConfig;

function resolveConfig(): ResolvedConfig {
  let resolved: ResolvedConfig | undefined;
  jest.isolateModules(() => {
    const factory = jest.requireActual('../../app.config.js') as ConfigFactory;
    resolved = factory({ config: appConfig.expo });
  });
  if (!resolved) throw new Error('app.config.js did not resolve a config');
  return resolved;
}

describe('Google native Firebase sign-in config (T-001.16)', () => {
  const previous = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  afterEach(() => {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    else process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = previous;
  });

  it('ships @react-native-google-signin + @react-native-firebase/auth', () => {
    const deps = packageJson.dependencies;
    expect(Object.keys(deps)).toEqual(
      expect.arrayContaining(['@react-native-google-signin/google-signin', '@react-native-firebase/auth']),
    );
  });

  it('exposes extra.googleWebClientId from EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID', () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = '1234567890-web.apps.googleusercontent.com';
    expect(resolveConfig().extra?.googleWebClientId).toBe('1234567890-web.apps.googleusercontent.com');
  });

  it('sets extra.googleWebClientId to null when EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is unset', () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    expect(resolveConfig().extra?.googleWebClientId).toBeNull();
  });

  it('documents EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in the tracked QA env file', () => {
    const envQa = fs.readFileSync(path.join(MOBILE_ROOT, '.env.qa'), 'utf8');
    expect(envQa).toMatch(new RegExp(`^${ENV_NAME}=`, 'm'));
  });

  it('wires QA Firebase googleServicesFile via app.config.js', () => {
    const appConfigSource = fs.readFileSync(path.join(MOBILE_ROOT, 'app.config.js'), 'utf8');
    expect(appConfigSource).toContain('googleServicesFile');
    expect(appConfigSource).toContain('./google-services.qa.json');
    expect(appConfigSource).toContain('./GoogleService-Info.qa.plist');
    expect(appConfigSource).toContain('@react-native-firebase/app');
  });

  it('has versioned QA Firebase config files for Android + iOS with OAuth clients synced', () => {
    const androidPath = path.join(MOBILE_ROOT, 'google-services.qa.json');
    const iosPath = path.join(MOBILE_ROOT, 'GoogleService-Info.qa.plist');
    const easPath = path.join(MOBILE_ROOT, 'eas.json');

    expect(fs.existsSync(androidPath)).toBe(true);
    expect(fs.existsSync(iosPath)).toBe(true);

    const androidJson = JSON.parse(fs.readFileSync(androidPath, 'utf8')) as {
      client?: Array<{
        oauth_client?: Array<{ client_id?: string; client_type?: number }>;
      }>;
    };
    const oauthClients = androidJson.client?.[0]?.oauth_client ?? [];
    const webClient = oauthClients.find((c) => c.client_type === 3);
    const androidClients = oauthClients.filter((c) => c.client_type === 1);

    expect(webClient?.client_id).toMatch(/\.apps\.googleusercontent\.com$/);
    expect(androidClients.length).toBeGreaterThanOrEqual(1);

    const easJson = JSON.parse(fs.readFileSync(easPath, 'utf8')) as {
      build?: { qa?: { env?: Record<string, string> } };
    };
    expect(easJson.build?.qa?.env?.[ENV_NAME]).toBe(webClient?.client_id);

    const iosPlist = fs.readFileSync(iosPath, 'utf8');
    expect(iosPlist).toContain('<key>CLIENT_ID</key>');
    expect(iosPlist).toContain('<key>REVERSED_CLIENT_ID</key>');
    expect(iosPlist).toContain('com.googleusercontent.apps.');
  });
});
