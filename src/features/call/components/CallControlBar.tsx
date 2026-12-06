import Mic from 'lucide-react-native/icons/mic';
import MicOff from 'lucide-react-native/icons/mic-off';
import MonitorUp from 'lucide-react-native/icons/monitor-up';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import SwitchCamera from 'lucide-react-native/icons/switch-camera';
import Video from 'lucide-react-native/icons/video';
import VideoOff from 'lucide-react-native/icons/video-off';
import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';

import { CallActionButton } from './CallActionButton';

interface CallControlBarProps {
  micEnabled: boolean;
  cameraEnabled: boolean;
  isScreenSharing: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleScreenShare: () => void;
  onEndCall: () => void;
}

export function CallControlBar({
  micEnabled,
  cameraEnabled,
  isScreenSharing,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
  onToggleScreenShare,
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
        onPress={onToggleCamera}
      />
      <CallActionButton
        icon={SwitchCamera}
        accessibilityLabel="Đổi camera trước sau"
        onPress={onSwitchCamera}
      />
      <CallActionButton
        icon={MonitorUp}
        accessibilityLabel={isScreenSharing ? 'Đang chia sẻ màn hình' : 'Chia sẻ màn hình'}
        variant={isScreenSharing ? 'active' : 'default'}
        onPress={onToggleScreenShare}
      />
      <CallActionButton
        icon={PhoneOff}
        accessibilityLabel="Kết thúc cuộc gọi"
        variant="danger"
        onPress={onEndCall}
      />
    </View>
  );
}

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
