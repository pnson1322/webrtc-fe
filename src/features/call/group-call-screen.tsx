import { router } from 'expo-router';
import MicOff from 'lucide-react-native/icons/mic-off';
import { memo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { webRtcEngine } from '@/services/webrtc-engine';
import { colors, fontFamily, radius } from '@/theme';

import {
  CallControlBar,
  CallTopBar,
  CallVideoSurface,
  PermissionDeniedModal,
} from './components';
import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { minimizeToChat } from './navigation';
import { useCallStore } from './store/call-store';
import type { CallParticipant } from './types';

const GroupCallHeader = memo(function GroupCallHeader({
  onMinimize,
}: {
  onMinimize: () => void;
}) {
  const title = useCallStore((s) => s.title);
  const participantCount = useCallStore((s) => s.participants.length);
  const durationSec = useCallStore((s) => s.durationSec);
  const isConnectingGroup = useCallStore((s) => s.isConnectingGroup);

  const subtitle = isConnectingGroup
    ? 'Đang kết nối phòng họp…'
    : `${formatCallDuration(durationSec)} · ${Math.max(1, participantCount)} người · SFU`;

  return (
    <View style={styles.headerWrap}>
      <CallTopBar
        buttonSurface="glass"
        infoSurface="glass"
        title={title || 'Cuộc gọi nhóm'}
        subtitle={subtitle}
        onMinimize={onMinimize}
      />
    </View>
  );
});

const GroupParticipantTile = memo(function GroupParticipantTile({
  participant,
  localStream,
  cameraEnabled,
  cameraFacing,
  streamVersion,
  isSingle,
}: {
  participant: CallParticipant;
  localStream: unknown;
  cameraEnabled: boolean;
  cameraFacing: 'front' | 'back';
  streamVersion: number;
  isSingle: boolean;
}) {
  const label = participant.isSelf
    ? 'Bạn'
    : participant.isSpeaking
      ? `${participant.user.displayName} · đang nói`
      : participant.user.displayName;

  return (
    <View
      style={[
        styles.tile,
        isSingle && styles.tileSingle,
        { backgroundColor: participant.tileBg },
        participant.isSpeaking && styles.tileSpeaking,
      ]}
    >
      <CallVideoSurface
        stream={
          participant.isSelf
            ? (participant.videoStream ?? localStream)
            : (participant.videoStream ?? null)
        }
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
        {!participant.micEnabled ? (
          <MicOff size={12} color={colors.coralSoft} />
        ) : null}
        <Text
          numberOfLines={1}
          style={[styles.nameText, participant.isSpeaking && styles.speakingNameText]}
        >
          {label}
        </Text>
      </View>
    </View>
  );
});

export function GroupCallScreen() {
  useCallSessionLifecycle('group');
  const insets = useSafeAreaInsets();

  const conversationId = useCallStore((s) => s.conversationId);
  const participants = useCallStore((s) => s.participants);
  const isConnectingGroup = useCallStore((s) => s.isConnectingGroup);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const cameraEnabled = useCallStore((s) => s.cameraEnabled);
  const speakerOn = useCallStore((s) => s.speakerOn);
  const cameraFacing = useCallStore((s) => s.cameraFacing);
  const streamVersion = useCallStore((s) => s.streamVersion);
  const busyAction = useCallStore((s) => s.busyAction);
  const permissionState = useCallStore((s) => s.permissionState);

  const toggleMic = useCallStore((s) => s.toggleMic);
  const toggleCamera = useCallStore((s) => s.toggleCamera);
  const switchCamera = useCallStore((s) => s.switchCamera);
  const toggleSpeaker = useCallStore((s) => s.toggleSpeaker);
  const downgradeToVoice = useCallStore((s) => s.downgradeToVoice);
  const endCurrentCall = useCallStore((s) => s.endCurrentCall);
  const closePermissionModal = useCallStore((s) => s.closePermissionModal);

  const localStream = webRtcEngine.getLocalStream();
  const isSingle = participants.length <= 1;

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
      <GroupCallHeader onMinimize={() => minimizeToChat(conversationId)} />

      {isConnectingGroup && participants.length === 0 ? (
        <View style={styles.connectingState}>
          <ActivityIndicator size="large" color={colors.lime} />
          <Text style={styles.connectingText}>Đang kết nối vào cuộc gọi nhóm…</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.gridScroll}
          contentContainerStyle={styles.gridContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.grid}>
            {participants.map((participant) => (
              <GroupParticipantTile
                key={participant.user.id}
                participant={participant}
                localStream={localStream}
                cameraEnabled={cameraEnabled}
                cameraFacing={cameraFacing}
                streamVersion={streamVersion}
                isSingle={isSingle}
              />
            ))}
          </View>
        </ScrollView>
      )}

      <View style={styles.controlsWrap}>
        <CallControlBar
          micEnabled={micEnabled}
          cameraEnabled={cameraEnabled}
          speakerOn={speakerOn}
          busy={busyAction === 'camera' || busyAction === 'switching-camera'}
          onToggleMic={() => void toggleMic()}
          onToggleCamera={() => void toggleCamera()}
          onSwitchCamera={() => void switchCamera()}
          onToggleSpeaker={() => void toggleSpeaker()}
          onEndCall={() => void handleEndCall()}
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
          void toggleCamera();
        }}
        onContinueVoice={() => {
          closePermissionModal();
          void downgradeToVoice();
        }}
        onCancel={() => {
          closePermissionModal();
          void handleEndCall();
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
  connectingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  connectingText: {
    fontSize: 15,
    fontFamily: fontFamily.semibold,
    color: colors.textMuted,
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
  tileSingle: {
    width: '100%',
    minHeight: 380,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(7, 8, 11, 0.65)',
  },
  nameText: {
    fontSize: 12,
    fontFamily: fontFamily.semibold,
    color: colors.text,
    flexShrink: 1,
  },
  speakingNameText: {
    color: colors.lime,
  },
  controlsWrap: {
    paddingHorizontal: 14,
    paddingTop: 8,
  },
});
