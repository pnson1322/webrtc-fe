import { router } from 'expo-router';
import MicOff from 'lucide-react-native/icons/mic-off';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { webRtcEngine } from '@/services/webrtc-engine';
import { colors, fontFamily, radius } from '@/theme';

import {
  CallControlBar,
  CallTopBar,
  CallVideoSurface,
  DraggableSelfView,
  PermissionDeniedModal,
  SignalQualityPill,
} from './components';
import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { minimizeToChat } from './navigation';
import { useCallStore } from './store/call-store';

const VideoCallHeader = memo(function VideoCallHeader({
  topOffset,
  onMinimize,
}: {
  topOffset: number;
  onMinimize: () => void;
}) {
  const title = useCallStore((s) => s.title);
  const durationSec = useCallStore((s) => s.durationSec);
  const metrics = useCallStore((s) => s.metrics);

  return (
    <View style={[styles.headerOverlay, { top: topOffset }]}>
      <CallTopBar
        buttonSurface="glass"
        infoSurface="glass"
        title={title}
        subtitle={`${formatCallDuration(durationSec)} · ${metrics.resolution} · ${metrics.transport.toUpperCase()}`}
        onMinimize={onMinimize}
        rightSlot={
          <SignalQualityPill
            label={metrics.qualityLabel}
            tone={metrics.packetLossPct > 8 ? 'weak' : 'good'}
          />
        }
      />
    </View>
  );
});

export function VideoCallScreen() {
  useCallSessionLifecycle('video');
  const insets = useSafeAreaInsets();

  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const conversationId = useCallStore((s) => s.conversationId);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const cameraEnabled = useCallStore((s) => s.cameraEnabled);
  const speakerOn = useCallStore((s) => s.speakerOn);
  const remoteMicEnabled = useCallStore((s) => s.remoteMicEnabled);
  const remoteCameraEnabled = useCallStore((s) => s.remoteCameraEnabled);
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

  const topOffset = Math.max(44, insets.top + 8);
  const remoteStream = webRtcEngine.getRemoteStream();
  const localStream = webRtcEngine.getLocalStream();

  async function handleEndCall() {
    await endCurrentCall();
    router.replace('/call/ended');
  }

  return (
    <View style={styles.container}>
      <CallVideoSurface
        stream={remoteStream}
        streamVersion={streamVersion}
        videoEnabled={Boolean(remoteStream) && remoteCameraEnabled}
        name={title || peer.displayName}
        avatarColor={peer.avatarColor || colors.sky}
        avatarSize={130}
        backgroundColor="#1E3245"
        muted
        style={StyleSheet.absoluteFill}
      />

      <DraggableSelfView
        stream={localStream}
        streamVersion={streamVersion}
        cameraEnabled={cameraEnabled}
        cameraFacing={cameraFacing}
        userName="Bạn"
        avatarColor={colors.lilac}
        topOffset={topOffset + 68}
      />

      <VideoCallHeader
        topOffset={topOffset}
        onMinimize={() => minimizeToChat(conversationId)}
      />

      {!remoteMicEnabled ? (
        <View style={[styles.remoteMutedBanner, { top: topOffset + 68 }]}>
          <MicOff size={14} color={colors.coralSoft} />
          <Text style={styles.remoteMutedText}>{title || peer.displayName} đang tắt mic</Text>
        </View>
      ) : null}

      <View
        style={[
          styles.controlsOverlay,
          { bottom: Math.max(24, insets.bottom + 14) },
        ]}
      >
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
  headerOverlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 20,
  },
  remoteMutedBanner: {
    position: 'absolute',
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(7, 8, 11, 0.65)',
    zIndex: 15,
  },
  remoteMutedText: {
    fontSize: 12,
    fontFamily: fontFamily.semibold,
    color: colors.coralSoft,
  },
  controlsOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 20,
  },
});
