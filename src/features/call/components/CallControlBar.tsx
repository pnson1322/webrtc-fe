import Mic from 'lucide-react-native/icons/mic';
import MicOff from 'lucide-react-native/icons/mic-off';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import SwitchCamera from 'lucide-react-native/icons/switch-camera';
import Video from 'lucide-react-native/icons/video';
import VideoOff from 'lucide-react-native/icons/video-off';
import Volume2 from 'lucide-react-native/icons/volume-2';
import VolumeX from 'lucide-react-native/icons/volume-x';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';

import { CallActionButton } from './CallActionButton';

interface CallControlBarProps {
  micEnabled: boolean;
  cameraEnabled: boolean;
  speakerOn: boolean;
  switchCameraDisabled?: boolean;
  busy?: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleSpeaker: () => void;
  onEndCall: () => void;
}

export const CallControlBar = memo(function CallControlBar({
  micEnabled,
  cameraEnabled,
  speakerOn,
  switchCameraDisabled = false,
  busy = false,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
  onToggleSpeaker,
  onEndCall,
}: CallControlBarProps) {
  return (
    <View style={styles.bar}>
      <CallActionButton
        icon={micEnabled ? Mic : MicOff}
        accessibilityLabel={micEnabled ? 'Tắt micro' : 'Bật micro'}
        variant={micEnabled ? 'default' : 'muted'}
        onPress={onToggleMic}
      />
      <CallActionButton
        icon={cameraEnabled ? Video : VideoOff}
        accessibilityLabel={cameraEnabled ? 'Tắt camera' : 'Bật camera'}
        variant={cameraEnabled ? 'default' : 'muted'}
        disabled={busy}
        onPress={onToggleCamera}
      />
      <CallActionButton
        icon={SwitchCamera}
        accessibilityLabel="Đổi camera trước sau"
        disabled={!cameraEnabled || switchCameraDisabled || busy}
        onPress={onSwitchCamera}
      />
      <CallActionButton
        icon={speakerOn ? Volume2 : VolumeX}
        accessibilityLabel={speakerOn ? 'Tắt loa ngoài' : 'Bật loa ngoài'}
        variant={speakerOn ? 'active' : 'default'}
        onPress={onToggleSpeaker}
      />
      <CallActionButton
        icon={PhoneOff}
        accessibilityLabel="Kết thúc cuộc gọi"
        variant="danger"
        onPress={onEndCall}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    height: 78,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(23, 25, 32, 0.92)',
    borderWidth: 1,
    borderColor: colors.border,
  },
});
