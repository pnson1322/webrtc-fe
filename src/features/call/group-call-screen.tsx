import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isRealCallBackendActive } from '@/services/call';
import { webRtcEngine } from '@/services/webrtc-engine';
import { colors, fontFamily, radius } from '@/theme';

import {
  CallControlBar,
  CallTopBar,
  CallVideoSurface,
  PermissionDeniedModal,
} from './components';
import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { useCallStore } from './store/call-store';

export function GroupCallScreen() {
  useCallSessionLifecycle('group');
  const insets = useSafeAreaInsets();

  const title = useCallStore((s) => s.title);
  const conversationId = useCallStore((s) => s.conversationId);
  const participants = useCallStore((s) => s.participants);
  const durationSec = useCallStore((s) => s.durationSec);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const cameraEnabled = useCallStore((s) => s.cameraEnabled);
  const cameraFacing = useCallStore((s) => s.cameraFacing);
  const isScreenSharing = useCallStore((s) => s.isScreenSharing);
  const streamVersion = useCallStore((s) => s.streamVersion);
  const permissionModalVisible = useCallStore((s) => s.permissionModalVisible);
  const permissionReason = useCallStore((s) => s.permissionReason);

  const toggleMic = useCallStore((s) => s.toggleMic);
  const toggleCamera = useCallStore((s) => s.toggleCamera);
  const switchCamera = useCallStore((s) => s.switchCamera);
  const startScreenShare = useCallStore((s) => s.startScreenShare);
  const switchLayout = useCallStore((s) => s.switchLayout);
  const rotateActiveSpeaker = useCallStore((s) => s.rotateActiveSpeaker);
  const triggerReconnect = useCallStore((s) => s.triggerReconnect);
  const downgradeToVoice = useCallStore((s) => s.downgradeToVoice);
  const endCurrentCall = useCallStore((s) => s.endCurrentCall);
  const closePermissionModal = useCallStore((s) => s.closePermissionModal);

  const localStream = webRtcEngine.getLocalStream();
  const isRealBackend = isRealCallBackendActive();

  async function handleToggleScreenShare() {
    // LiveKit group call tokens only grant camera and microphone publishing.
    if (isRealBackend) return;
    const ok = await startScreenShare();
    if (ok) {
      router.replace('/call/screen-share');
    }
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
          buttonSurface="glass"
          infoSurface="glass"
          title={title}
          subtitle={`${formatCallDuration(durationSec)} · ${participants.length} người · SFU`}
          onMinimize={() =>
            router.push({ pathname: '/chat/[id]', params: { id: conversationId || 'du-an-q4' } })
          }
          onPressInfo={
            isRealBackend
              ? undefined
              : () => {
                  triggerReconnect();
                  router.replace('/call/reconnecting');
                }
          }
          rightSlot={
            isRealBackend ? undefined : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Chuyển sang xem 1-1"
                onPress={() => {
                  switchLayout('1-1');
                  router.replace('/call/video');
                }}
                style={({ pressed }) => [styles.layoutBtn, pressed && styles.pressed]}
              >
                <Text style={styles.layoutLabel}>Xem 1-1</Text>
              </Pressable>
            )
          }
        />
      </View>

      <ScrollView
        style={styles.gridScroll}
        contentContainerStyle={styles.gridContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.grid}>
          {participants.map((participant) => {
            const label = participant.isSelf
              ? 'Bạn'
              : participant.isSpeaking
                ? `${participant.user.displayName} · đang nói`
                : participant.user.displayName;

            return (
              <Pressable
                key={participant.user.id}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={
                  isRealBackend ? undefined : () => rotateActiveSpeaker(participant.user.id)
                }
                style={[
                  styles.tile,
                  { backgroundColor: participant.tileBg },
                  participant.isSpeaking && styles.tileSpeaking,
                ]}
              >
                <CallVideoSurface
                  stream={participant.isSelf ? (participant.videoStream ?? localStream) : (participant.videoStream ?? null)}
                  streamVersion={streamVersion}
                  videoEnabled={
                    participant.isSelf
                      ? Boolean(cameraEnabled)
                      : Boolean(participant.videoStream && participant.cameraEnabled)
                  }
                  name={participant.isSelf ? 'Bạn' : participant.user.displayName}
                  shortLabel={participant.isSelf ? 'B' : undefined}
                  avatarColor={participant.user.avatarColor || colors.sky}
                  avatarSize={64}
                  backgroundColor={participant.tileBg}
                  mirror={Boolean(participant.isSelf && cameraFacing === 'front')}
                  muted
                />

                <View style={styles.nameBadge}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.nameText,
                      participant.isSpeaking && styles.speakingNameText,
                    ]}
                  >
                    {label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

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

      <PermissionDeniedModal
        visible={permissionModalVisible}
        reason={permissionReason}
        onRetry={() => {
          closePermissionModal();
          void toggleCamera();
        }}
        onContinueVoice={() => {
          closePermissionModal();
          void downgradeToVoice().then(() => router.replace('/call/voice'));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#07080B',
  },
  headerWrap: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  layoutBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(7, 8, 11, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  layoutLabel: {
    fontSize: 12,
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  gridScroll: {
    flex: 1,
  },
  gridContent: {
    flexGrow: 1,
    paddingHorizontal: 8,
    paddingBottom: 12,
  },
  grid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '48.8%',
    minHeight: 260,
    flexGrow: 1,
    borderRadius: 22,
    overflow: 'hidden',
    position: 'relative',
  },
  tileSpeaking: {
    borderWidth: 2,
    borderColor: colors.lime,
  },
  nameBadge: {
    position: 'absolute',
    left: 10,
    bottom: 12,
    maxWidth: '88%',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(7, 8, 11, 0.6)',
  },
  nameText: {
    fontSize: 12,
    fontFamily: fontFamily.semibold,
    color: colors.text,
  },
  speakingNameText: {
    color: colors.lime,
  },
  controlsWrap: {
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  pressed: {
    opacity: 0.72,
  },
});
