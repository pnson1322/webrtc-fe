import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isRealCallBackendActive } from '@/services/call';
import { webRtcEngine } from '@/services/webrtc-engine';
import { colors, fontFamily, radius } from '@/theme';

import {
  CallControlBar,
  CallTopBar,
  CallVideoSurface,
  DraggableSelfView,
  PermissionDeniedModal,
} from './components';
import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { useCallStore } from './store/call-store';

export function VideoCallScreen() {
  useCallSessionLifecycle('video');
  const insets = useSafeAreaInsets();

  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const conversationId = useCallStore((s) => s.conversationId);
  const durationSec = useCallStore((s) => s.durationSec);
  const metrics = useCallStore((s) => s.metrics);
  const micEnabled = useCallStore((s) => s.micEnabled);
  const cameraEnabled = useCallStore((s) => s.cameraEnabled);
  const remoteCameraEnabled = useCallStore((s) => s.remoteCameraEnabled);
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
  const triggerReconnect = useCallStore((s) => s.triggerReconnect);
  const downgradeToVoice = useCallStore((s) => s.downgradeToVoice);
  const endCurrentCall = useCallStore((s) => s.endCurrentCall);
  const closePermissionModal = useCallStore((s) => s.closePermissionModal);

  const topOffset = Math.max(44, insets.top + 8);
  const remoteStream = webRtcEngine.getRemoteStream();
  const localStream = webRtcEngine.getLocalStream();
  const isRealBackend = isRealCallBackendActive();

  async function handleToggleScreenShare() {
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
    <View style={styles.container}>
      <CallVideoSurface
        stream={remoteStream}
        streamVersion={streamVersion}
        videoEnabled={Boolean(remoteStream) && remoteCameraEnabled}
        name={title}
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

      <View style={[styles.headerOverlay, { top: topOffset }]}>
        <CallTopBar
          buttonSurface="glass"
          infoSurface="glass"
          title={title}
          subtitle={`${formatCallDuration(durationSec)} · HD · ${metrics.transport.toUpperCase()}`}
          onMinimize={() =>
            router.push({ pathname: '/chat/[id]', params: { id: conversationId || 'lan-anh' } })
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
                accessibilityLabel="Chuyển sang xem nhóm"
                onPress={() => {
                  switchLayout('group');
                  router.replace('/call/group');
                }}
                style={({ pressed }) => [styles.layoutBtn, pressed && styles.pressed]}
              >
                <Text style={styles.layoutLabel}>Xem nhóm</Text>
              </Pressable>
            )
          }
        />
      </View>

      <View
        style={[
          styles.controlsOverlay,
          { bottom: Math.max(24, insets.bottom + 14) },
        ]}
      >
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
  headerOverlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 20,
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
  controlsOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 20,
  },
  pressed: {
    opacity: 0.72,
  },
});
