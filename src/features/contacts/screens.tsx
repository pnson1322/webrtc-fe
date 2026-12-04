import Search from 'lucide-react-native/icons/search';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Avatar, Card, ListRow } from '@/components/ui';
import { mockFriends } from '@/mocks';

export function ContactsScreen() {
  return (
    <PlaceholderScreen
      title="Danh bạ"
      module="4 · Danh bạ"
      owner="Người B"
      tab
      actions={[{ label: 'Tìm kiếm người dùng', href: '/user-search' }]}
    >
      <Card>
        {mockFriends.map((friend, index) => (
          <ListRow
            key={friend.id}
            title={friend.displayName}
            subtitle={`@${friend.username}`}
            leading={
              <Avatar
                name={friend.displayName}
                color={friend.avatarColor}
                online={friend.isOnline}
              />
            }
            divider={index < mockFriends.length - 1}
          />
        ))}
      </Card>
    </PlaceholderScreen>
  );
}

export function UserSearchScreen() {
  return (
    <PlaceholderScreen
      title="Tìm kiếm người dùng"
      module="4 · Danh bạ"
      owner="Người B"
      backTo="/contacts"
      icon={Search}
      description="Kết quả tìm kiếm và lời mời kết bạn sẽ hiển thị tại đây."
      actions={[{ label: 'Trò chuyện mới', href: '/chat/new' }]}
    />
  );
}
