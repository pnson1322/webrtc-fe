import BellOff from 'lucide-react-native/icons/bell-off';
import CheckCheck from 'lucide-react-native/icons/check-check';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui';
import { currentUser } from '@/mocks';
import { colors, spacing, typography } from '@/theme';
import type { Conversation } from '@/types';

import { formatConversationTime, formatMessagePreview } from '../format';
import { ConversationAvatar } from './conversation-avatar';

interface ConversationRowProps {
  conversation: Conversation;
  onPress: () => void;
}

export function ConversationRow({ conversation, onPress }: ConversationRowProps) {
  const last = conversation.lastMessage;
  const preview = formatMessagePreview({
    ...last,
    isMine: last?.senderId === currentUser.id,
  });
  const showSenderPrefix =
    conversation.type === 'group' && last && last.senderId !== currentUser.id;
  const senderName = showSenderPrefix
    ? (conversation.members.find(({ id }) => id === last.senderId)?.displayName ?? '')
    : '';
  const subtitle = senderName ? `${senderName.split(' ').at(-1)}: ${preview}` : preview;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${conversation.title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <ConversationAvatar conversation={conversation} selfId={currentUser.id} />
      <View style={styles.copy}>
        <Text numberOfLines={1} style={styles.title}>
          {conversation.title}
        </Text>
        <View style={styles.previewLine}>
          {last?.status === 'seen' && last.senderId === currentUser.id && (
            <CheckCheck size={14} color={colors.textMuted} />
          )}
          <Text numberOfLines={1} style={styles.subtitle}>
            {subtitle}
          </Text>
        </View>
      </View>
      <View style={styles.meta}>
        <Text style={styles.time}>{formatConversationTime(conversation.updatedAt)}</Text>
        {conversation.muted && <BellOff size={14} color={colors.textMuted} />}
        {conversation.unreadCount > 0 ? (
          <Badge count={conversation.unreadCount} color="lime" />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: spacing.md,
  },
  pressed: { opacity: 0.65 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  title: { ...typography.bodyStrong, color: colors.text },
  previewLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  subtitle: { ...typography.caption, flexShrink: 1, color: colors.textMuted },
  meta: { alignItems: 'flex-end', gap: 6, minHeight: 40, justifyContent: 'space-between' },
  time: { ...typography.caption, color: colors.textMuted },
});
