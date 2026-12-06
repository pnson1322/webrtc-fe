import { router } from 'expo-router';
import Square from 'lucide-react-native/icons/square';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button } from '@/components/ui';
import { webRtcEngine } from '@/services/webrtc-engine';
import { colors, fontFamily, radius } from '@/theme';

import { CallControlBar, CallTopBar, CallVideoSurface } from './components';
import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { useCallStore } from './store/call-store';

const CHART_BARS = [60, 90, 70, 110, 95, 120, 80] as const;

export function ScreenShareCallScreen() {
  useCallSessionLifecycle('screen-share');
  const insets = useSafeAreaInsets();

  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const conversationId = useCallStore((s) => s.conversationId);
  const durationSec = useCallStore((s) => s.durationSec);
  const metrics = useCallStore((s) => s.metrics);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const cameraEnabled = useCallStore((s) => s.cameraEnabled);
  const isScreenSharing = useCallStore((s) => s.isScreenSharing);
  const streamVersion = useCallStore((s) => s.streamVersion);

  const toggleMic = useCallStore((s) => s.toggleMic);
  const toggleCamera = useCallStore((s) => s.toggleCamera);
  const switchCamera = useCallStore((s) => s.switchCamera);
  const stopScreenShare = useCallStore((s) => s.stopScreenShare);
  const endCurrentCall = useCallStore((s) => s.endCurrentCall);

  const displayStream = webRtcEngine.getDisplayStream();
  const hasLiveDisplay = Platform.OS === 'web' && Boolean(displayStream);

  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.3, { duration: 600, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [pulse]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  async function handleStopShare() {
    await stopScreenShare();
    const target = useCallStore.getState().phase;
    router.replace(target === 'group' ? '/call/group' : '/call/video');
  }

  async function handleEndCall() {
    await endCurrentCall();
    router.replace('/call/ended');
  }

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(44, insets.top + 8),
          paddingBottom: Math.max(24, insets.bottom + 14),
        },
      ]}
    >
      <View style={styles.headerWrap}>
        <CallTopBar
          buttonSurface="surface"
          infoSurface="plain"
          title={title}
          subtitle={`${formatCallDuration(durationSec)} · HD · ${metrics.transport.toUpperCase()}`}
          onMinimize={() =>
            router.push({ pathname: '/chat/[id]', params: { id: conversationId || 'lan-anh' } })
          }
          rightSlot={
            <View style={styles.liveBadge}>
              <Animated.View style={[styles.liveDot, dotStyle]} />
              <Text style={styles.liveText}>Đang chia sẻ</Text>
            </View>
          }
        />
      </View>

      <View style={styles.previewWrap}>
        <View style={styles.previewCard}>
          {hasLiveDisplay ? (
            <CallVideoSurface
              stream={displayStream}
              streamVersion={streamVersion}
              videoEnabled
              name={title}
              avatarColor={peer.avatarColor || colors.sky}
              avatarSize={100}
              backgroundColor={colors.surface}
              objectFit="contain"
              muted
            />
          ) : (
            <>
              <View style={styles.windowBar}>
                <View style={[styles.winDot, { backgroundColor: colors.coral }]} />
                <View style={[styles.winDot, { backgroundColor: colors.peach }]} />
                <View style={[styles.winDot, { backgroundColor: colors.mint }]} />
                <View style={styles.urlBar}>
                  <Text numberOfLines={1} style={styles.urlText}>
                    docs.nhom7/thiet-ke-webrtc
                  </Text>
                </View>
              </View>

              <View style={styles.docSection}>
                <View style={styles.docH1} />
                <View style={[styles.docLine, { width: '92%' }]} />
                <View style={[styles.docLine, { width: '80%' }]} />
                <View style={[styles.docLine, { width: '86%' }]} />
                <View style={[styles.docLine, { width: '62%' }]} />
              </View>

              <View style={styles.chartBox}>
                {CHART_BARS.map((height, index) => (
                  <View
                    key={index}
                    style={[
                      styles.chartBar,
                      {
                        height,
                        backgroundColor:
                          index === 5 ? colors.lime : 'rgba(184, 166, 255, 0.5)',
                      },
                    ]}
                  />
                ))}
              </View>

              <View style={[styles.docLine, { width: '74%' }]} />
              <View style={[styles.docLine, { width: '88%' }]} />
            </>
          )}
        </View>

        <View style={styles.viewerRow}>
          <Avatar name={title} color={peer.avatarColor || colors.sky} size="sm" />
          <View style={styles.viewerCopy}>
            <Text style={styles.viewerTitle}>{title} đang xem màn hình của bạn</Text>
            <Text style={styles.viewerSub}>
              Thông báo trên máy bạn sẽ được ẩn khi chia sẻ.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.spacer} />

      <View style={styles.stopWrap}>
        <Button
          label="Dừng chia sẻ"
          variant="danger"
          icon={<Square size={18} color={colors.onLime} fill={colors.onLime} />}
          onPress={() => void handleStopShare()}
          style={styles.stopBtn}
        />
      </View>

      <View style={styles.controlsWrap}>
        <CallControlBar
          micEnabled={micEnabled}
          cameraEnabled={cameraEnabled}
          isScreenSharing={isScreenSharing}
          onToggleMic={() => void toggleMic()}
          onToggleCamera={() => void toggleCamera()}
          onSwitchCamera={() => void switchCamera()}
          onToggleScreenShare={() => void handleStopShare()}
          onEndCall={() => void handleEndCall()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  headerWrap: {
    paddingHorizontal: 16,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.coral,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.onLime,
  },
  liveText: {
    fontSize: 12,
    fontFamily: fontFamily.bold,
    color: colors.onLime,
  },
  previewWrap: {
    paddingTop: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  previewCard: {
    height: 390,
    width: '100%',
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.lime,
    backgroundColor: colors.surface,
    padding: 14,
    gap: 12,
    overflow: 'hidden',
  },
  windowBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  winDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  urlBar: {
    flex: 1,
    height: 22,
    borderRadius: 8,
    backgroundColor: colors.bg,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  urlText: {
    fontSize: 10,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  docSection: {
    gap: 8,
  },
  docH1: {
    width: 180,
    height: 14,
    borderRadius: 4,
    backgroundColor: 'rgba(243, 244, 246, 0.85)',
  },
  docLine: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surface2,
  },
  chartBox: {
    height: 150,
    width: '100%',
    borderRadius: 16,
    backgroundColor: colors.bg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  chartBar: {
    flex: 1,
    borderRadius: 6,
  },
  viewerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  viewerCopy: {
    flex: 1,
  },
  viewerTitle: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
    color: colors.text,
  },
  viewerSub: {
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  spacer: { flex: 1 },
  stopWrap: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  stopBtn: {
    minHeight: 52,
  },
  controlsWrap: {
    paddingHorizontal: 14,
  },
});
