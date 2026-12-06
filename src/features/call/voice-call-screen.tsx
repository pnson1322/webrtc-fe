import { router } from 'expo-router';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Mic from 'lucide-react-native/icons/mic';
import MicOff from 'lucide-react-native/icons/mic-off';
import Pause from 'lucide-react-native/icons/pause';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import Play from 'lucide-react-native/icons/play';
import UserPlus from 'lucide-react-native/icons/user-plus';
import Video from 'lucide-react-native/icons/video';
import Volume2 from 'lucide-react-native/icons/volume-2';
import VolumeX from 'lucide-react-native/icons/volume-x';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { colors, fontFamily } from '@/theme';

import {
  CallActionButton,
  CallAvatar,
  CallTopBar,
  InviteParticipantSheet,
  PermissionDeniedModal,
  SignalQualityPill,
  VoiceActivityWave,
} from './components';
import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { useCallStore } from './store/call-store';

export function VoiceCallScreen() {
  useCallSessionLifecycle('voice');
  const insets = useSafeAreaInsets();
  const [inviteOpen, setInviteOpen] = useState(false);

  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const conversationId = useCallStore((s) => s.conversationId);
  const participants = useCallStore((s) => s.participants);
  const durationSec = useCallStore((s) => s.durationSec);
  const audioLevel = useCallStore((s) => s.audioLevel);
  const metrics = useCallStore((s) => s.metrics);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const speakerOn = useCallStore((s) => s.speakerOn);
  const isOnHold = useCallStore((s) => s.isOnHold);
  const permissionModalVisible = useCallStore((s) => s.permissionModalVisible);
  const permissionReason = useCallStore((s) => s.permissionReason);

  const toggleMic = useCallStore((s) => s.toggleMic);
  const toggleSpeaker = useCallStore((s) => s.toggleSpeaker);
  const toggleHold = useCallStore((s) => s.toggleHold);
  const upgradeToVideo = useCallStore((s) => s.upgradeToVideo);
  const inviteFriends = useCallStore((s) => s.inviteFriends);
  const triggerReconnect = useCallStore((s) => s.triggerReconnect);
  const endCurrentCall = useCallStore((s) => s.endCurrentCall);
  const closePermissionModal = useCallStore((s) => s.closePermissionModal);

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
    router.push({ pathname: '/chat/[id]', params: { id: conversationId || 'lan-anh' } });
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
              onPress={() => {
                triggerReconnect();
                router.replace('/call/reconnecting');
              }}
            />
          }
        />
      </View>

      <View style={styles.center}>
        <CallAvatar name={title} color={peer.avatarColor || colors.sky} size={150} />
        <View style={styles.gap28} />
        <Text style={styles.name}>{title}</Text>
        <View style={styles.gap4} />
        <Text style={[styles.timer, isOnHold && styles.timerHold]}>
          {isOnHold ? 'Đang giữ máy' : formatCallDuration(durationSec)}
        </Text>
        <View style={styles.gap26} />
        <VoiceActivityWave level={audioLevel} muted={!micEnabled || isOnHold} />
      </View>

      <View
        style={[
          styles.controlPanel,
          { paddingBottom: Math.max(28, insets.bottom + 18) },
        ]}
      >
        <View style={styles.row}>
          <CallActionButton
            icon={micEnabled ? MicOff : Mic}
            label={micEnabled ? 'Tắt mic' : 'Bật mic'}
            accessibilityLabel={micEnabled ? 'Tắt micro' : 'Bật micro'}
            variant={micEnabled ? 'default' : 'muted'}
            size={58}
            onPress={() => void toggleMic()}
          />
          <CallActionButton
            icon={speakerOn ? Volume2 : VolumeX}
            label="Loa ngoài"
            accessibilityLabel={speakerOn ? 'Tắt loa ngoài' : 'Bật loa ngoài'}
            variant={speakerOn ? 'active' : 'default'}
            size={58}
            onPress={() => void toggleSpeaker()}
          />
          <CallActionButton
            icon={Video}
            label="Chuyển video"
            accessibilityLabel="Chuyển sang cuộc gọi video"
            size={58}
            onPress={() => void handleUpgradeVideo()}
          />
        </View>

        <View style={styles.row}>
          <CallActionButton
            icon={UserPlus}
            label="Thêm người"
            accessibilityLabel="Thêm người vào cuộc gọi"
            size={58}
            onPress={() => setInviteOpen(true)}
          />
          <CallActionButton
            icon={MessageCircle}
            label="Nhắn tin"
            accessibilityLabel="Mở khung chat"
            size={58}
            onPress={handleMinimizeToChat}
          />
          <CallActionButton
            icon={isOnHold ? Play : Pause}
            label={isOnHold ? 'Tiếp tục' : 'Giữ máy'}
            accessibilityLabel={isOnHold ? 'Tiếp tục cuộc gọi' : 'Giữ máy'}
            variant={isOnHold ? 'active' : 'default'}
            size={58}
            onPress={() => void toggleHold()}
          />
        </View>

        <Button
          label="Kết thúc"
          variant="danger"
          icon={<PhoneOff size={22} color={colors.onLime} />}
          onPress={() => void handleEndCall()}
          style={styles.endBtn}
        />
      </View>

      <InviteParticipantSheet
        visible={inviteOpen}
        existingIds={participants.map((p) => p.user.id)}
        onClose={() => setInviteOpen(false)}
        onInvite={(selected) => {
          setInviteOpen(false);
          void inviteFriends(selected).then(() => {
            if (useCallStore.getState().isGroup) {
              router.replace('/call/group');
            }
          });
        }}
      />

      <PermissionDeniedModal
        visible={permissionModalVisible}
        reason={permissionReason}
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
  endBtn: {
    minHeight: 60,
  },
});
