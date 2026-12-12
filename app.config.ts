import type { ConfigContext, ExpoConfig } from 'expo/config';

export default function appConfig({ config }: ConfigContext): ExpoConfig {
  return {
    ...config,
    name: config.name ?? 'WebRTC',
    slug: config.slug ?? 'webrtc-fe',
    extra: {
      ...config.extra,
      apiUrl: process.env.EXPO_PUBLIC_API_URL?.trim() || process.env.API_URL?.trim() || '',
      signalingUrl: process.env.SIGNALING_URL?.trim() ?? '',
      turnUrl: process.env.TURN_URL?.trim() ?? '',
    },
  };
}
