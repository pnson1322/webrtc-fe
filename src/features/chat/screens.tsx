import { router, useLocalSearchParams } from 'expo-router';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import MessagesSquare from 'lucide-react-native/icons/messages-square';
import Users from 'lucide-react-native/icons/users';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Avatar, Badge, Card, ListRow } from '@/components/ui';
import { mockConversations, mockMessages } from '@/mocks';
import { colors } from '@/theme';

type ChatScreenProps = Pick<
  Parameters<typeof PlaceholderScreen>[0],
  'title' | 'icon' | 'description' | 'actions' | 'backTo' | 'tab' | 'children'
>;

function ChatScreen(props: ChatScreenProps) {
  return <PlaceholderScreen module="2 · Trò chuyện" owner="Người B" {...props} />;
}

export function ChatsScreen() {
  return (
    <ChatScreen title="Trò chuyện" tab actions={[{ label: 'Trò chuyện mới', href: '/chat/new' }]}>
      <Card>
        {mockConversations.map((conversation, index) => (
          <ListRow
            key={conversation.id}
            title={conversation.title}
            subtitle={conversation.lastMessage?.text}
            leading={
              conversation.type === 'group' ? (
                <Avatar name={conversation.title} color={colors.mint} />
              ) : (
                <Avatar name={conversation.title} color={colors.lilac} online />
              )
            }
            divider={index < mockConversations.length - 1}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: conversation.id } })}
          >
            {conversation.unreadCount > 0 ? (
              <Badge count={conversation.unreadCount} color="lime" />
            ) : (
              <ChevronRight color={colors.textMuted} size={18} />
            )}
          </ListRow>
        ))}
      </Card>
    </ChatScreen>
  );
}

export function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversation = mockConversations.find((item) => item.id === id);
  const message = mockMessages.find((item) => item.conversationId === id);

  return (
    <ChatScreen
      title="Khung chat"
      backTo="/chats"
      icon={MessagesSquare}
      description={conversation?.title ?? 'Hội thoại mẫu'}
      actions={[
        { label: 'Thông tin hội thoại', href: { pathname: '/chat/[id]/info', params: { id } } },
        { label: 'Cuộc gọi đi', href: '/call/outgoing' },
        ...(conversation?.type === 'group'
          ? [{ label: 'Cuộc gọi nhóm', href: '/call/group' as const }]
          : []),
      ]}
    >
      {message && (
        <Card>
          <ListRow title="Tin nhắn mẫu" subtitle={message.text} />
        </Card>
      )}
    </ChatScreen>
  );
}

export function ConversationInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversation = mockConversations.find((item) => item.id === id);

  return (
    <ChatScreen
      title="Thông tin hội thoại"
      backTo={{ pathname: '/chat/[id]', params: { id } }}
      icon={Users}
      description={conversation?.title ?? 'Thành viên và tùy chọn hội thoại.'}
    >
      {conversation && (
        <Card>
          {conversation.members.map((member, index) => (
            <ListRow
              key={member.id}
              title={member.displayName}
              subtitle={`@${member.username}`}
              leading={
                <Avatar
                  name={member.displayName}
                  color={member.avatarColor}
                  online={member.isOnline}
                />
              }
              divider={index < conversation.members.length - 1}
            />
          ))}
        </Card>
      )}
    </ChatScreen>
  );
}

export function NewChatScreen() {
  return (
    <ChatScreen
      title="Trò chuyện mới"
      backTo="/chats"
      icon={MessageCircle}
      description="Chọn bạn bè để mở hội thoại mẫu."
      actions={[
        { label: 'Nhắn cho Lan Anh', href: { pathname: '/chat/[id]', params: { id: 'lan-anh' } } },
        { label: 'Tìm kiếm người dùng', href: '/user-search' },
      ]}
    />
  );
}
