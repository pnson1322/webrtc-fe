import { router } from 'expo-router';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Mic from 'lucide-react-native/icons/mic';
import MicOff from 'lucide-react-native/icons/mic-off';
import Pause from 'lucide-react-native/icons/pause';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import Play from 'lucide-react-native/icons/play';
import Video from 'lucide-react-native/icons/video';
import Volume2 from 'lucide-react-native/icons/volume-2';
import VolumeX from 'lucide-react-native/icons/volume-x';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { colors, fontFamily } from '@/theme';

import {
  CallActionButton,
  CallAvatar,
  CallTopBar,
  PermissionDeniedModal,
  SignalQualityPill,
  VoiceActivityWave,
} from './components';
import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { minimizeToChat } from './navigation';
import { useCallStore } from './store/call-store';

const VoiceDurationLabel = memo(function VoiceDurationLabel({ isOnHold }: { isOnHold: boolean }) {
  const durationSec = useCallStore((s) => s.durationSec);
  return (
    <Text style={[styles.timer, isOnHold && styles.timerHold]}>
      {isOnHold ? 'Đang giữ máy' : formatCallDuration(durationSec)}
    </Text>
  );
});

const VoiceWaveSection = memo(function VoiceWaveSection({
  micEnabled,
  isOnHold,
}: {
  micEnabled: boolean;
  isOnHold: boolean;
}) {
  const audioLevel = useCallStore((s) => s.audioLevel);
  return <VoiceActivityWave level={audioLevel} muted={!micEnabled || isOnHold} />;
});

export function VoiceCallScreen() {
  useCallSessionLifecycle('voice');
  const insets = useSafeAreaInsets();

  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const conversationId = useCallStore((s) => s.conversationId);
  const metrics = useCallStore((s) => s.metrics);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const remoteMicEnabled = useCallStore((s) => s.remoteMicEnabled);
  const speakerOn = useCallStore((s) => s.speakerOn);
  const isOnHold = useCallStore((s) => s.isOnHold);
  const busyAction = useCallStore((s) => s.busyAction);
  const permissionState = useCallStore((s) => s.permissionState);

  const toggleMic = useCallStore((s) => s.toggleMic);
  const toggleSpeaker = useCallStore((s) => s.toggleSpeaker);
  const toggleHold = useCallStore((s) => s.toggleHold);
  const upgradeToVideo = useCallStore((s) => s.upgradeToVideo);
  const endCurrentCall = useCallStore((s) => s.endCurrentCall);
  const closePermissionModal = useCallStore((s) => s.closePermissionModal);

  const isEnding = busyAction === 'ending';

  async function handleUpgradeVideo() {
    const ok = await upgradeToVideo();
    if (ok) {
      router.replace('/call/video');
    }
  }

  async function handleEndCall() {
    await endCurrentCall();
    router.replace('/call/ended');
  }

  function handleMinimizeToChat() {
    minimizeToChat(conversationId);
  }

  return (
    <View style={[styles.container, { paddingTop: Math.max(44, insets.top + 8) }]}>
      <View style={styles.topBarWrap}>
        <CallTopBar
          buttonSurface="surface"
          onMinimize={handleMinimizeToChat}
          rightSlot={
            <SignalQualityPill
              label={`${metrics.qualityLabel} · ${metrics.transport.toUpperCase()}`}
              tone={metrics.packetLossPct > 8 ? 'weak' : 'good'}
            />
          }
        />
      </View>

      <View style={styles.center}>
        <CallAvatar
          name={title || peer.displayName}
          color={peer.avatarColor || colors.sky}
          size={150}
        />
        <View style={styles.gap28} />
        <Text numberOfLines={1} style={styles.name}>
          {title || peer.displayName}
        </Text>
        <View style={styles.gap4} />
        <VoiceDurationLabel isOnHold={isOnHold} />
        {!remoteMicEnabled ? (
          <View style={styles.mutedBadge}>
            <MicOff size={13} color={colors.coralSoft} />
            <Text style={styles.mutedBadgeText}>Đầu dây bên kia đang tắt mic</Text>
          </View>
        ) : null}
        <View style={styles.gap26} />
        <VoiceWaveSection micEnabled={micEnabled} isOnHold={isOnHold} />
      </View>

      <View
        style={[
          styles.controlPanel,
          { paddingBottom: Math.max(28, insets.bottom + 18) },
        ]}
      >
        <View style={styles.row}>
          <CallActionButton
            icon={micEnabled ? Mic : MicOff}
            label={micEnabled ? 'Tắt mic' : 'Bật mic'}
            accessibilityLabel={micEnabled ? 'Tắt micro' : 'Bật micro'}
            variant={micEnabled ? 'default' : 'muted'}
            size={58}
            disabled={isEnding}
            onPress={() => void toggleMic()}
          />
          <CallActionButton
            icon={speakerOn ? Volume2 : VolumeX}
            label={speakerOn ? 'Loa ngoài' : 'Loa trong'}
            accessibilityLabel={speakerOn ? 'Chuyển sang loa trong' : 'Bật loa ngoài'}
            variant={speakerOn ? 'active' : 'default'}
            size={58}
            disabled={isEnding}
            onPress={() => void toggleSpeaker()}
          />
          <CallActionButton
            icon={Video}
            label="Chuyển video"
            accessibilityLabel="Chuyển sang cuộc gọi video"
            size={58}
            disabled={isEnding || busyAction === 'camera'}
            onPress={() => void handleUpgradeVideo()}
          />
        </View>

        <View style={styles.rowSecondary}>
          <CallActionButton
            icon={MessageCircle}
            label="Nhắn tin"
            accessibilityLabel="Mở khung chat"
            size={58}
            disabled={isEnding}
            onPress={handleMinimizeToChat}
          />
          <CallActionButton
            icon={isOnHold ? Play : Pause}
            label={isOnHold ? 'Tiếp tục' : 'Giữ máy'}
            accessibilityLabel={isOnHold ? 'Tiếp tục cuộc gọi' : 'Giữ máy'}
            variant={isOnHold ? 'active' : 'default'}
            size={58}
            disabled={isEnding}
            onPress={() => void toggleHold()}
          />
        </View>

        <Button
          label="Kết thúc"
          variant="danger"
          disabled={isEnding}
          loading={isEnding}
          icon={<PhoneOff size={22} color={colors.onLime} />}
          onPress={() => void handleEndCall()}
          style={styles.endBtn}
        />
      </View>

      <PermissionDeniedModal
        visible={permissionState.visible}
        permission={permissionState.permission}
        canAskAgain={permissionState.canAskAgain}
        reason={permissionState.reason}
        allowContinueVoice={permissionState.permission === 'camera'}
        onRetry={() => {
          closePermissionModal();
          void handleUpgradeVideo();
        }}
        onContinueVoice={closePermissionModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topBarWrap: {
    paddingHorizontal: 16,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  gap28: { height: 24 },
  gap4: { height: 4 },
  gap26: { height: 22 },
  name: {
    fontSize: 32,
    lineHeight: 38,
    fontFamily: fontFamily.extraBold,
    letterSpacing: -0.64,
    color: colors.text,
    textAlign: 'center',
  },
  timer: {
    fontSize: 18,
    fontFamily: fontFamily.semibold,
    letterSpacing: 0.72,
    color: colors.lime,
  },
  timerHold: {
    color: colors.peach,
  },
  mutedBadge: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 106, 85, 0.14)',
  },
  mutedBadgeText: {
    fontSize: 12,
    fontFamily: fontFamily.semibold,
    color: colors.coralSoft,
  },
  controlPanel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 22,
    paddingHorizontal: 22,
    gap: 22,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  rowSecondary: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: '14%',
  },
  endBtn: {
    minHeight: 60,
  },
});
