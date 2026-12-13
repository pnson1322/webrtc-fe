import { router } from 'expo-router';
import Phone from 'lucide-react-native/icons/phone';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Card } from '@/components/ui';
import { isRealCallBackendActive } from '@/services/call';
import { colors, fontFamily, radius } from '@/theme';

import { CallControlBar, CallTopBar } from './components';
import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { useCallStore } from './store/call-store';

export function ReconnectingCallScreen() {
  useCallSessionLifecycle('reconnecting');
  const insets = useSafeAreaInsets();

  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const conversationId = useCallStore((s) => s.conversationId);
  const durationSec = useCallStore((s) => s.durationSec);
  const metrics = useCallStore((s) => s.metrics);
  const reconnectAttempt = useCallStore((s) => s.reconnectAttempt);
  const maxReconnectAttempts = useCallStore((s) => s.maxReconnectAttempts);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const cameraEnabled = useCallStore((s) => s.cameraEnabled);
  const isScreenSharing = useCallStore((s) => s.isScreenSharing);

  const toggleMic = useCallStore((s) => s.toggleMic);
  const toggleCamera = useCallStore((s) => s.toggleCamera);
  const switchCamera = useCallStore((s) => s.switchCamera);
  const startScreenShare = useCallStore((s) => s.startScreenShare);
  const downgradeToVoice = useCallStore((s) => s.downgradeToVoice);
  const completeReconnect = useCallStore((s) => s.completeReconnect);
  const endCurrentCall = useCallStore((s) => s.endCurrentCall);
  const isRealBackend = isRealCallBackendActive();

  const rotation = useSharedValue(0);
  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 1500, easing: Easing.linear }),
      -1,
      false,
    );
  }, [rotation]);

  const spinnerStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  async function handleCompleteReconnect() {
    await completeReconnect();
    const target = useCallStore.getState().phase;
    if (target === 'group') router.replace('/call/group');
    else if (target === 'voice') router.replace('/call/voice');
    else router.replace('/call/video');
  }

  async function handleSwitchToVoice() {
    await downgradeToVoice();
    router.replace('/call/voice');
  }

  async function handleToggleScreenShare() {
    const ok = await startScreenShare();
    if (ok) router.replace('/call/screen-share');
  }

  async function handleEndCall() {
    await endCurrentCall();
    router.replace('/call/ended');
  }

  const progressPct = Math.min(100, Math.round((reconnectAttempt / maxReconnectAttempts) * 100));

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
          buttonSurface="glass"
          infoSurface="glass"
          title={title}
          subtitle={`${formatCallDuration(durationSec)} · Đang kết nối lại…`}
          subtitleTone="coralSoft"
          onMinimize={() =>
            router.push({ pathname: '/chat/[id]', params: { id: conversationId || 'lan-anh' } })
          }
        />
      </View>

      <View style={styles.bannerWrap}>
        <View style={styles.weakBanner}>
          <WifiOff size={18} color={colors.coralSoft} />
          <Text style={styles.weakText}>Mạng yếu · hình ảnh tạm dừng</Text>
        </View>
      </View>

      <View style={styles.center}>
        <View style={styles.dimAvatar}>
          <Avatar name={title} color={peer.avatarColor || colors.sky} size="xl" />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hoàn tất kết nối lại"
          disabled={isRealBackend}
          onPress={isRealBackend ? undefined : () => void handleCompleteReconnect()}
          style={({ pressed }) => [
            styles.cardPressable,
            !isRealBackend && pressed && styles.pressed,
          ]}
        >
          <Card style={styles.reconnectCard}>
            <View style={styles.spinnerCircle}>
              <Animated.View style={spinnerStyle}>
                <RefreshCw size={24} color={colors.lime} />
              </Animated.View>
            </View>

            <Text style={styles.cardTitle}>Đang kết nối lại…</Text>
            <Text style={styles.cardDesc}>
              Mạng đang không ổn định. Cuộc gọi sẽ tự nối lại khi có kết nối — bạn không cần làm
              gì.
            </Text>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
            </View>

            <View style={styles.metricsRow}>
              <Text style={styles.metricItem}>Mất gói {metrics.packetLossPct}%</Text>
              <Text style={styles.metricItem}>Độ trễ {metrics.latencyMs} ms</Text>
              <Text style={styles.metricItem}>
                Lần thử {reconnectAttempt}/{maxReconnectAttempts}
              </Text>
            </View>
          </Card>
        </Pressable>
      </View>

      <View style={styles.switchWrap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chuyển sang gọi thoại"
          onPress={() => void handleSwitchToVoice()}
          style={({ pressed }) => [styles.switchBtn, pressed && styles.pressed]}
        >
          <Phone size={17} color={colors.text} />
          <Text style={styles.switchText}>Chuyển sang gọi thoại</Text>
        </Pressable>
      </View>

      <View style={styles.controlsWrap}>
        <CallControlBar
          micEnabled={micEnabled}
          cameraEnabled={cameraEnabled}
          isScreenSharing={isScreenSharing}
          onToggleMic={() => void toggleMic()}
          onToggleCamera={() => void toggleCamera()}
          onSwitchCamera={() => void switchCamera()}
          onToggleScreenShare={() => void handleToggleScreenShare()}
          onEndCall={() => void handleEndCall()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1E3245',
  },
  headerWrap: {
    paddingHorizontal: 16,
  },
  bannerWrap: {
    paddingTop: 12,
    paddingHorizontal: 16,
  },
  weakBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 106, 85, 0.18)',
  },
  weakText: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
    color: colors.coralSoft,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 18,
  },
  dimAvatar: {
    opacity: 0.35,
  },
  cardPressable: {
    width: '100%',
  },
  reconnectCard: {
    width: '100%',
    backgroundColor: 'rgba(28, 31, 40, 0.94)',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  spinnerCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(200, 245, 66, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 18,
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  cardDesc: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  progressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lime,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginTop: 2,
  },
  metricItem: {
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  switchWrap: {
    alignItems: 'center',
    paddingBottom: 14,
  },
  switchBtn: {
    height: 46,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(7, 8, 11, 0.6)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchText: {
    fontSize: 14,
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  controlsWrap: {
    paddingHorizontal: 14,
  },
  pressed: {
    opacity: 0.78,
  },
});
