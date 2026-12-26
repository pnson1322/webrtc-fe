import Constants from 'expo-constants';

function readExtra(key: string): string {
  const value: unknown = Constants.expoConfig?.extra?.[key];
  return typeof value === 'string' ? value : '';
}

const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim() || readExtra('apiUrl');

export const env = {
  apiUrl,
  webApiProxy: process.env.EXPO_PUBLIC_WEB_API_PROXY === '1',
  signalingUrl:
    process.env.EXPO_PUBLIC_SIGNALING_URL?.trim() || readExtra('signalingUrl') || apiUrl,
  turnUrl: process.env.EXPO_PUBLIC_TURN_URL?.trim() || readExtra('turnUrl'),
};
