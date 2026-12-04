import Phone from 'lucide-react-native/icons/phone';
import Video from 'lucide-react-native/icons/video';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Card, ListRow } from '@/components/ui';
import { mockCallLogs } from '@/mocks';
import { colors } from '@/theme';

export function CallsScreen() {
  return (
    <PlaceholderScreen
      title="Cuộc gọi"
      tab
      module="4 · Lịch sử cuộc gọi"
      owner="Người A"
      actions={[
        { label: 'Cuộc gọi đi', href: '/call/outgoing' },
        { label: 'Cuộc gọi đến', href: '/call/incoming' },
        { label: 'Cuộc gọi nhóm', href: '/call/group' },
      ]}
    >
      <Card>
        {mockCallLogs.map((call, index) => {
          const Icon = call.kind === 'video' ? Video : Phone;
          const title = 'groupId' in call.peer ? call.peer.title : call.peer.displayName;
          const subtitle = call.direction === 'incoming' ? 'Cuộc gọi đến' : 'Cuộc gọi đi';

          return (
            <ListRow
              key={call.id}
              title={title}
              subtitle={subtitle}
              leading={<Icon color={colors.lime} size={20} />}
              divider={index < mockCallLogs.length - 1}
            />
          );
        })}
      </Card>
    </PlaceholderScreen>
  );
}
