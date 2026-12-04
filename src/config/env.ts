import Constants from 'expo-constants';

function readExtra(key: string): string {
  const value: unknown = Constants.expoConfig?.extra?.[key];
  return typeof value === 'string' ? value : '';
}

export const env = {
  apiUrl: readExtra('apiUrl'),
  signalingUrl: readExtra('signalingUrl'),
  turnUrl: readExtra('turnUrl'),
};
