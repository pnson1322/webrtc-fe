import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui';
import { colors, fontFamily, radius } from '@/theme';
import type { Conversation, User } from '@/types';

const groupSizes = { sm: 36, md: 44, lg: 52, xl: 100 } as const;

function initials(name: string) {
  const words = name.trim().split(/\s+/u);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return (
    picked
      .map((word) => Array.from(word)[0] ?? '')
      .join('')
      .toLocaleUpperCase('vi') || '?'
  );
}

function peerOf(conversation: Conversation, selfId: string): User | undefined {
  if (conversation.type === 'group') return undefined;
  return conversation.members.find(({ id }) => id !== selfId);
}

/**
 * Direct conversations use the round avatar with the online dot, groups use the
 * rounded square from the design and show the group avatar when one is set.
 */
export function ConversationAvatar({
  conversation,
  selfId,
  size = 'lg',
}: {
  conversation: Conversation;
  selfId: string;
  size?: keyof typeof groupSizes;
}) {
  const peer = peerOf(conversation, selfId);
  if (peer) {
    return (
      <Avatar
        name={peer.displayName}
        color={peer.avatarColor}
        online={peer.isOnline}
        imageUrl={peer.avatarUrl}
        size={size}
      />
    );
  }
  const side = groupSizes[size];
  return (
    <View
      accessible
      accessibilityLabel={conversation.title}
      style={[styles.group, { width: side, height: side }]}
    >
      {conversation.avatarUrl ? (
        <Image
          key={conversation.avatarUrl}
          source={{ uri: conversation.avatarUrl }}
          style={[styles.image, { width: side, height: side }]}
          contentFit="cover"
        />
      ) : (
        <Text numberOfLines={1} style={[styles.groupLabel, size === 'xl' && styles.groupLabelLarge]}>
          {initials(conversation.title)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lime,
    overflow: 'hidden',
  },
  image: { borderRadius: radius.md },
  groupLabel: {
    fontFamily: fontFamily.extraBold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.onLime,
  },
  groupLabelLarge: { fontSize: 34, lineHeight: 42 },
});
