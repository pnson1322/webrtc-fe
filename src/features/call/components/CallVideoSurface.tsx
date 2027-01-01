import { createElement, memo, useCallback, type ComponentType } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fontFamily } from '@/theme';

import { CallAvatar } from './CallAvatar';

interface StreamLike {
  getVideoTracks?: () => { enabled: boolean }[];
  toURL?: () => string;
}

interface NativeRtcViewProps {
  streamURL: string;
  objectFit?: 'cover' | 'contain';
  mirror?: boolean;
  zOrder?: number;
  style?: StyleProp<ViewStyle>;
}

function loadNativeRtcView(): ComponentType<NativeRtcViewProps> | null {
  if (Platform.OS === 'web') return null;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@livekit/react-native-webrtc') as {
      RTCView?: ComponentType<NativeRtcViewProps>;
    };
    return mod?.RTCView ?? null;
  } catch {
    return null;
  }
}

const NativeRtcView = loadNativeRtcView();

interface CallVideoSurfaceProps {
  stream: unknown;
  streamVersion: number;
  videoEnabled: boolean;
  name: string;
  avatarColor: string;
  avatarSize: 36 | 48 | 64 | 100 | 130 | 136 | 150;
  shortLabel?: string;
  caption?: string;
  backgroundColor: string;
  mirror?: boolean;
  muted?: boolean;
  objectFit?: 'cover' | 'contain';
  zOrder?: number;
  style?: StyleProp<ViewStyle>;
}

export const CallVideoSurface = memo(function CallVideoSurface({
  stream,
  streamVersion,
  videoEnabled,
  name,
  avatarColor,
  avatarSize,
  shortLabel,
  caption,
  backgroundColor,
  mirror = false,
  muted = true,
  objectFit = 'cover',
  zOrder = 0,
  style,
}: CallVideoSurfaceProps) {
  // Tracks are added to the same stream object, so reads from it must not be cached by reference.
  'use no memo';

  const streamObj = stream as StreamLike | null | undefined;
  const hasEnabledTrack = Boolean(
    streamObj?.getVideoTracks && streamObj.getVideoTracks().some((t) => t.enabled),
  );
  const hasLiveWebVideo = Platform.OS === 'web' && videoEnabled && hasEnabledTrack;

  const nativeStreamUrl =
    Platform.OS !== 'web' && videoEnabled && hasEnabledTrack && typeof streamObj?.toURL === 'function'
      ? streamObj.toURL()
      : '';

  const attachVideoElement = useCallback(
    (node: unknown) => {
      if (Platform.OS !== 'web' || !node) return;
      const el = node as { srcObject?: unknown };
      el.srcObject = hasLiveWebVideo ? stream : null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasLiveWebVideo, stream, streamVersion],
  );

  if (hasLiveWebVideo) {
    return (
      <View style={[styles.container, { backgroundColor }, style]}>
        {createElement('video', {
          ref: attachVideoElement,
          autoPlay: true,
          playsInline: true,
          muted,
          style: {
            width: '100%',
            height: '100%',
            objectFit,
            transform: mirror ? 'scaleX(-1)' : undefined,
          },
        })}
      </View>
    );
  }

  if (NativeRtcView && nativeStreamUrl) {
    return (
      <View style={[styles.container, { backgroundColor }, style]}>
        <NativeRtcView
          streamURL={nativeStreamUrl}
          objectFit={objectFit}
          mirror={mirror}
          zOrder={zOrder}
          style={styles.nativeVideo}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, styles.fallback, { backgroundColor }, style]}>
      <CallAvatar
        name={name}
        color={avatarColor}
        size={avatarSize}
        shortLabel={shortLabel}
      />
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  nativeVideo: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fontFamily.regular,
    color: colors.text,
  },
});
