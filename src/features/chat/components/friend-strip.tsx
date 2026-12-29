import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui';
import { colors, spacing, typography } from '@/theme';
import type { User } from '@/types';

interface FriendStripProps {
  friends: User[];
  onPressFriend: (friend: User) => void;
}

/** Horizontally scrolling friends above the conversation list. */
export function FriendStrip({ friends, onPressFriend }: FriendStripProps) {
  if (friends.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}
      accessibilityLabel="Bạn bè"
    >
      {friends.map((friend) => (
        <Pressable
          key={friend.id}
          accessibilityRole="button"
          accessibilityLabel={`Nhắn cho ${friend.displayName}`}
          onPress={() => onPressFriend(friend)}
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        >
          <View style={styles.ring}>
            <Avatar
            name={friend.displayName}
            color={friend.avatarColor}
            imageUrl={friend.avatarUrl}
            size="lg"
          />
          </View>
          <Text numberOfLines={1} style={styles.name}>
            {friend.displayName.split(' ').at(-1)}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { gap: spacing.md, paddingVertical: 2 },
  item: { alignItems: 'center', gap: 6, width: 56 },
  ring: { borderRadius: 999 },
  pressed: { opacity: 0.65 },
  name: { ...typography.caption, color: colors.textSoft, textAlign: 'center' },
});
