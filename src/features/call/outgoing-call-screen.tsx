import { router } from 'expo-router';
import Lock from 'lucide-react-native/icons/lock';
import Mic from 'lucide-react-native/icons/mic';
import MicOff from 'lucide-react-native/icons/mic-off';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import Video from 'lucide-react-native/icons/video';
import VideoOff from 'lucide-react-native/icons/video-off';
import Volume2 from 'lucide-react-native/icons/volume-2';
import VolumeX from 'lucide-react-native/icons/volume-x';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isRealCallBackendActive } from '@/services/call';
import { callRingtoneService } from '@/services/call-ringtone';
import { colors, fontFamily, radius } from '@/theme';

import {
  CallActionButton,
  CallAvatarRings,
  PermissionDeniedModal,
} from './components';
import { useCallSessionLifecycle } from './hooks/use-call-timer';
import { dismissCallModal } from './navigation';
import { useCallStore } from './store/call-store';

export function OutgoingCallScreen() {
  useCallSessionLifecycle('outgoing');
  const insets = useSafeAreaInsets();

  const phase = useCallStore((s) => s.phase);
  const outgoingStatus = useCallStore((s) => s.outgoingStatus);
  const busyAction = useCallStore((s) => s.busyAction);
  const isGroup = useCallStore((s) => s.isGroup);
  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const conversationId = useCallStore((s) => s.conversationId);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const speakerOn = useCallStore((s) => s.speakerOn);
  const cameraEnabled = useCallStore((s) => s.cameraEnabled);
  const permissionState = useCallStore((s) => s.permissionState);

  const toggleSpeaker = useCallStore((s) => s.toggleSpeaker);
  const toggleMic = useCallStore((s) => s.toggleMic);
  const toggleCamera = useCallStore((s) => s.toggleCamera);
  const connectOutgoingCall = useCallStore((s) => s.connectOutgoingCall);
  const cancelOutgoingCall = useCallStore((s) => s.cancelOutgoingCall);
  const startOutgoingCall = useCallStore((s) => s.startOutgoingCall);
  const resetToIdle = useCallStore((s) => s.resetToIdle);
  const closePermissionModal = useCallStore((s) => s.closePermissionModal);
  const handleRemoteCallEnded = useCallStore((s) => s.handleRemoteCallEnded);

  const isRealBackend = isRealCallBackendActive();
  const isEnding = busyAction === 'ending';

  // Play ringback only once the server confirms the callee is ringing.
  useEffect(() => {
    if (phase !== 'outgoing' || isGroup || outgoingStatus !== 'ringing') return;
    void callRingtoneService.startOutgoingRingback();
    return () => {
      callRingtoneService.stop();
    };
  }, [phase, isGroup, outgoingStatus]);

  // Safety timeout (50s) in case the backend 45s timeout event is lost on a flaky link.
  useEffect(() => {
    if (phase !== 'outgoing' || outgoingStatus !== 'ringing') return;
    const timeoutId = setTimeout(() => {
      const current = useCallStore.getState();
      if (current.phase === 'outgoing' && current.outgoingStatus === 'ringing') {
        void handleRemoteCallEnded(current.callId, 'timeout').then((handled) => {
          if (handled) router.replace('/call/ended');
        });
      }
    }, 50_000);
    return () => {
      clearTimeout(timeoutId);
    };
  }, [phase, outgoingStatus, handleRemoteCallEnded]);

  const dotOpacity = useSharedValue(1);
  useEffect(() => {
    dotOpacity.value = withRepeat(
      withSequence(
        withTiming(0.25, { duration: 650, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 650, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [dotOpacity]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: dotOpacity.value,
  }));

  async function handleDemoConnect(mode?: 'voice' | 'video') {
    await connectOutgoingCall(mode);
    const nextPhase = useCallStore.getState().phase;
    if (nextPhase === 'video') router.replace('/call/video');
    else if (nextPhase === 'group') router.replace('/call/group');
    else if (nextPhase === 'voice') router.replace('/call/voice');
  }

  async function handleCancel() {
    await cancelOutgoingCall();
    dismissCallModal();
  }

  function handleRetryPermission() {
    closePermissionModal();
    if (isRealBackend) {
      resetToIdle();
      void startOutgoingCall({
        conversationId,
        peer,
        kind: permissionState.permission === 'camera' ? 'video' : 'voice',
        isGroup,
        title,
      });
    } else {
      void toggleCamera();
    }
  }

  function handleContinueVoice() {
    closePermissionModal();
    if (isRealBackend) {
      resetToIdle();
      void startOutgoingCall({
        conversationId,
        peer,
        kind: 'voice',
        isGroup,
        title,
      });
    } else {
      void handleDemoConnect('voice');
    }
  }

  const statusText =
    outgoingStatus === 'connecting' ? 'Đang kết nối…' : 'Đang đổ chuông…';

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(54, insets.top + 14),
          paddingBottom: Math.max(40, insets.bottom + 24),
        },
      ]}
    >
      <View style={styles.e2ePill}>
        <Lock size={13} color={colors.textMuted} />
        <Text style={styles.e2eText}>Mã hoá đầu cuối</Text>
      </View>

      <View style={styles.gap64} />

      <CallAvatarRings
        variant="outgoing"
        name={title || peer.displayName}
        color={peer.avatarColor || colors.sky}
        accessibilityLabel={
          isRealBackend
            ? `Đang gọi cho ${title || peer.displayName}`
            : `Kết nối cuộc gọi với ${title || peer.displayName}`
        }
        onPress={isRealBackend ? undefined : () => void handleDemoConnect()}
      />

      <View style={styles.gap24} />

      <Text numberOfLines={1} style={styles.name}>
        {title || peer.displayName}
      </Text>
      <View style={styles.gap6} />

      <View style={styles.statusRow}>
        <Animated.View style={[styles.statusDot, dotStyle]} />
        <Text style={styles.statusText}>{statusText}</Text>
      </View>

      {isRealBackend ? null : (
        <Text style={styles.hintText}>Chạm vào ảnh đại diện để mô phỏng đầu kia nghe máy</Text>
      )}

      <View style={styles.spacer} />

      <View style={styles.controlsRow}>
        <CallActionButton
          icon={speakerOn ? Volume2 : VolumeX}
          label={speakerOn ? 'Loa ngoài' : 'Loa trong'}
          accessibilityLabel={speakerOn ? 'Chuyển sang loa trong' : 'Bật loa ngoài'}
          variant={speakerOn ? 'active' : 'default'}
          size={62}
          disabled={isEnding}
          onPress={() => void toggleSpeaker()}
        />
        <CallActionButton
          icon={micEnabled ? Mic : MicOff}
          label={micEnabled ? 'Tắt mic' : 'Bật mic'}
          accessibilityLabel={micEnabled ? 'Tắt micro' : 'Bật micro'}
          variant={micEnabled ? 'default' : 'muted'}
          size={62}
          disabled={isEnding}
          onPress={() => void toggleMic()}
        />
        <CallActionButton
          icon={cameraEnabled ? Video : VideoOff}
          label={cameraEnabled ? 'Tắt camera' : 'Bật camera'}
          accessibilityLabel={cameraEnabled ? 'Tắt camera' : 'Bật camera'}
          variant={cameraEnabled ? 'active' : 'default'}
          size={62}
          disabled={isEnding || outgoingStatus === 'connecting'}
          onPress={() => void toggleCamera()}
        />
      </View>

      <View style={styles.gap34} />

      <CallActionButton
        icon={PhoneOff}
        accessibilityLabel="Hủy cuộc gọi"
        variant="danger"
        size={74}
        iconSize={30}
        disabled={isEnding}
        onPress={() => void handleCancel()}
      />

      <PermissionDeniedModal
        visible={permissionState.visible}
        permission={permissionState.permission}
        canAskAgain={permissionState.canAskAgain}
        reason={permissionState.reason}
        allowContinueVoice={permissionState.permission === 'camera'}
        onRetry={handleRetryPermission}
        onContinueVoice={handleContinueVoice}
        onCancel={() => {
          closePermissionModal();
          void handleCancel();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  e2ePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  e2eText: {
    fontSize: 12,
    fontFamily: fontFamily.semibold,
    color: colors.textMuted,
  },
  gap64: { height: 48 },
  gap24: { height: 24 },
  gap6: { height: 6 },
  gap34: { height: 34 },
  spacer: { flex: 1 },
  name: {
    fontSize: 32,
    lineHeight: 38,
    fontFamily: fontFamily.extraBold,
    letterSpacing: -0.64,
    color: colors.text,
    textAlign: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.lime,
  },
  statusText: {
    fontSize: 16,
    fontFamily: fontFamily.regular,
    color: colors.lime,
  },
  hintText: {
    marginTop: 10,
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  controlsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
});
