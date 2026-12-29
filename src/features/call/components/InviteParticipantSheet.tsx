import Check from 'lucide-react-native/icons/check';
import X from 'lucide-react-native/icons/x';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, Card, IconButton, ListRow, TextField } from '@/components/ui';
import { useChatStore } from '@/features/chat/use-chat-store';
import { colors, radius, spacing, typography } from '@/theme';
import type { User } from '@/types';

interface InviteParticipantSheetProps {
  visible: boolean;
  existingIds: string[];
  onClose: () => void;
  onInvite: (users: User[]) => void;
}

export function InviteParticipantSheet({
  visible,
  existingIds,
  onClose,
  onInvite,
}: InviteParticipantSheetProps) {
  const friends = useChatStore((state) => state.friends);
  const loadFriends = useChatStore((state) => state.loadFriends);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (visible) void loadFriends();
  }, [visible, loadFriends]);

  const candidates = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    return friends.filter(
      (friend) =>
        !existingIds.includes(friend.id) &&
        (!q ||
          friend.displayName.toLocaleLowerCase('vi').includes(q) ||
          friend.username.toLocaleLowerCase('vi').includes(q)),
    );
  }, [existingIds, friends, query]);

  function toggleUser(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleConfirm() {
    const picked = friends.filter((f) => selectedIds.includes(f.id));
    setSelectedIds([]);
    setQuery('');
    onInvite(picked);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Card style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Thêm người vào cuộc gọi</Text>
            <IconButton icon={X} label="Đóng" onPress={onClose} />
          </View>
          <TextField
            label="Tìm bạn bè"
            placeholder="Nhập tên hoặc @username"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
          <ScrollView style={styles.list}>
            {candidates.length === 0 ? (
              <Text style={styles.empty}>Không còn bạn bè phù hợp để mời thêm.</Text>
            ) : (
              candidates.map((friend, index) => {
                const selected = selectedIds.includes(friend.id);
                return (
                  <ListRow
                    key={friend.id}
                    title={friend.displayName}
                    subtitle={`@${friend.username}`}
                    leading={
                      <Avatar
                        name={friend.displayName}
                        color={friend.avatarColor}
                        imageUrl={friend.avatarUrl}
                        online={friend.isOnline}
                      />
                    }
                    divider={index < candidates.length - 1}
                    onPress={() => toggleUser(friend.id)}
                  >
                    <Pressable
                      onPress={() => toggleUser(friend.id)}
                      style={[styles.checkbox, selected && styles.checkboxActive]}
                    >
                      {selected ? <Check size={14} color={colors.onLime} /> : null}
                    </Pressable>
                  </ListRow>
                );
              })
            )}
          </ScrollView>
          <Button
            label={
              selectedIds.length > 0
                ? `Mời (${selectedIds.length}) vào cuộc gọi nhóm`
                : 'Chọn bạn bè để mời'
            }
            disabled={selectedIds.length === 0}
            onPress={handleConfirm}
          />
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  sheet: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.md,
    maxHeight: '78%',
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...typography.heading,
    color: colors.text,
  },
  list: {
    maxHeight: 280,
  },
  empty: {
    ...typography.bodySmall,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: colors.lime,
    borderColor: colors.lime,
  },
});
