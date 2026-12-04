import { router } from 'expo-router';
import MonitorUp from 'lucide-react-native/icons/monitor-up';
import PhoneCall from 'lucide-react-native/icons/phone-call';
import PhoneIncoming from 'lucide-react-native/icons/phone-incoming';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import PhoneOutgoing from 'lucide-react-native/icons/phone-outgoing';
import RefreshCcw from 'lucide-react-native/icons/refresh-ccw';
import Users from 'lucide-react-native/icons/users';
import Video from 'lucide-react-native/icons/video';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Button } from '@/components/ui';
import { colors } from '@/theme';

type CallScreenProps = Pick<
  Parameters<typeof PlaceholderScreen>[0],
  'title' | 'icon' | 'description' | 'actions' | 'children'
>;

function CallScreen(props: CallScreenProps) {
  return (
    <PlaceholderScreen module="3 · Gọi thoại & video" owner="Người A" backTo="/calls" {...props} />
  );
}

const reconnect = { label: 'Mô phỏng mất kết nối', href: '/call/reconnecting' } as const;
const screenShare = { label: 'Chia sẻ màn hình', href: '/call/screen-share' } as const;
const endCall = { label: 'Kết thúc cuộc gọi', href: '/call/ended' } as const;

export function OutgoingCallScreen() {
  return (
    <CallScreen
      title="Cuộc gọi đi"
      icon={PhoneOutgoing}
      description="Chọn trạng thái kết nối mẫu."
      actions={[
        { label: 'Kết nối cuộc gọi thoại', href: '/call/voice' },
        { label: 'Kết nối cuộc gọi video', href: '/call/video' },
        endCall,
      ]}
    />
  );
}

export function IncomingCallScreen() {
  return (
    <CallScreen
      title="Cuộc gọi đến"
      icon={PhoneIncoming}
      description="Thử các nhánh nhận hoặc từ chối cuộc gọi."
      actions={[
        { label: 'Nhận cuộc gọi thoại', href: '/call/voice' },
        { label: 'Nhận cuộc gọi video', href: '/call/video' },
        { label: 'Từ chối', href: '/call/ended' },
      ]}
    />
  );
}

export function VoiceCallScreen() {
  return (
    <CallScreen
      title="Cuộc gọi thoại"
      icon={PhoneCall}
      description="Trạng thái cuộc gọi đang diễn ra."
      actions={[reconnect, endCall]}
    />
  );
}

export function VideoCallScreen() {
  return (
    <CallScreen
      title="Cuộc gọi video"
      icon={Video}
      description="Trạng thái cuộc gọi video đang diễn ra."
      actions={[screenShare, reconnect, endCall]}
    />
  );
}

export function GroupCallScreen() {
  return (
    <CallScreen
      title="Cuộc gọi nhóm"
      icon={Users}
      description="Nhóm Dự án Q4"
      actions={[screenShare, reconnect, endCall]}
    />
  );
}

export function ReconnectingCallScreen() {
  return (
    <CallScreen
      title="Đang kết nối lại"
      icon={RefreshCcw}
      description="Chọn trạng thái sau khi thử kết nối lại."
      actions={[
        { label: 'Về cuộc gọi thoại', href: '/call/voice' },
        { label: 'Về cuộc gọi video', href: '/call/video' },
        { label: 'Về cuộc gọi nhóm', href: '/call/group' },
        endCall,
      ]}
    />
  );
}

export function ScreenShareCallScreen() {
  return (
    <CallScreen
      title="Chia sẻ màn hình"
      icon={MonitorUp}
      description="Trạng thái chia sẻ màn hình mẫu."
      actions={[
        { label: 'Trở về cuộc gọi video', href: '/call/video' },
        { label: 'Trở về cuộc gọi nhóm', href: '/call/group' },
        endCall,
      ]}
    />
  );
}

export function EndedCallScreen() {
  return (
    <CallScreen title="Kết thúc cuộc gọi" icon={PhoneOff} description="Phiên gọi mẫu đã kết thúc.">
      <Button
        label="Về lịch sử cuộc gọi"
        icon={<PhoneOff color={colors.onLime} size={18} />}
        onPress={() => router.dismissTo('/calls')}
      />
    </CallScreen>
  );
}
