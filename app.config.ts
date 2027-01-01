import type { ConfigContext, ExpoConfig } from 'expo/config';

export default function appConfig({ config }: ConfigContext): ExpoConfig {
  return {
    ...config,
    name: config.name ?? 'WebRTC',
    slug: config.slug ?? 'webrtc-fe',
    android: {
      ...config.android,
      // Not in Git. EAS Build provides the path through a file variable; locally it sits in the root.
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON || './google-services.json',
    },
    extra: {
      ...config.extra,
      apiUrl: process.env.EXPO_PUBLIC_API_URL?.trim() || process.env.API_URL?.trim() || '',
      signalingUrl:
        process.env.EXPO_PUBLIC_SIGNALING_URL?.trim() || process.env.SIGNALING_URL?.trim() || '',
      turnUrl: process.env.EXPO_PUBLIC_TURN_URL?.trim() || process.env.TURN_URL?.trim() || '',
    },
  };
}
