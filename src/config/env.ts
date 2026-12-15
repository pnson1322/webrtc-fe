import Constants from 'expo-constants';

function readExtra(key: string): string {
  const value: unknown = Constants.expoConfig?.extra?.[key];
  return typeof value === 'string' ? value : '';
}

export const env = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL?.trim() || readExtra('apiUrl'),
  webApiProxy: process.env.EXPO_PUBLIC_WEB_API_PROXY === '1',
  signalingUrl: readExtra('signalingUrl'),
  turnUrl: readExtra('turnUrl'),
};
