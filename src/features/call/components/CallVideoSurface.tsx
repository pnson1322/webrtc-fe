import { createElement, useCallback } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fontFamily } from '@/theme';

import { CallAvatar } from './CallAvatar';

interface StreamLike {
  getVideoTracks?: () => { enabled: boolean }[];
}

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
  style?: StyleProp<ViewStyle>;
}

export function CallVideoSurface({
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
  style,
}: CallVideoSurfaceProps) {
  const streamObj = stream as StreamLike | null | undefined;
  const hasLiveVideo =
    Platform.OS === 'web' &&
    videoEnabled &&
    Boolean(streamObj?.getVideoTracks && streamObj.getVideoTracks().some((t) => t.enabled));

  const attachVideoElement = useCallback(
    (node: unknown) => {
      if (Platform.OS !== 'web' || !node) return;
      const el = node as { srcObject?: unknown };
      el.srcObject = hasLiveVideo ? stream : null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasLiveVideo, stream, streamVersion],
  );

  if (hasLiveVideo) {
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
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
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
