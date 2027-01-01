import { router } from 'expo-router';
import Check from 'lucide-react-native/icons/check';
import Search from 'lucide-react-native/icons/search';
import UserRoundPlus from 'lucide-react-native/icons/user-round-plus';
import X from 'lucide-react-native/icons/x';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, EmptyState } from '@/components/ui';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';
import type { User } from '@/types';

import { contentMaxWidth } from './layout';
import { useChatStore } from './use-chat-store';

export function NewChatScreen() {
  const insets = useSafeAreaInsets();
  const friends = useChatStore((state) => state.friends);
  const loadFriends = useChatStore((state) => state.loadFriends);
  const createConversation = useChatStore((state) => state.createConversation);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [groupMode, setGroupMode] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  const selected = useMemo(
    () =>
      selectedIds
        .map((id) => friends.find((friend) => friend.id === id))
        .filter((friend): friend is User => Boolean(friend)),
    [friends, selectedIds],
  );

  const results = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('vi');
    if (!needle) return friends;
    return friends.filter(
      (friend) =>
        friend.displayName.toLocaleLowerCase('vi').includes(needle) ||
        friend.username.toLocaleLowerCase('vi').includes(needle),
    );
  }, [friends, query]);

  function toggle(friend: User) {
    setSelectedIds((previous) =>
      previous.includes(friend.id)
        ? previous.filter((id) => id !== friend.id)
        : [...previous, friend.id],
    );
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/chats');
  }

  async function handleCreate() {
    if (selected.length === 0 || submitting) return;
    const wantsGroup = groupMode || selected.length > 1;
    // POST /api/groups needs a name and at least two friends.
    if (wantsGroup && selected.length < 2) {
      setError('Nhóm cần ít nhất 2 người bạn.');
      return;
    }
    if (wantsGroup && !groupName.trim()) {
      setError('Hãy nhập tên nhóm.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const conversation = await createConversation(
      selected.map((friend) => friend.id),
      wantsGroup ? groupName.trim() : undefined,
    );
    setSubmitting(false);
    if (!conversation) {
      setError('Không tạo được cuộc trò chuyện. Hãy thử lại.');
      return;
    }
    router.replace({ pathname: '/chat/[id]', params: { id: conversation.id } });
  }

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top, spacing.md),
          paddingBottom: Math.max(insets.bottom, spacing.lg),
        },
      ]}
    >
      <View style={styles.column}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            Trò chuyện mới
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={goBack}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <X size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.search}>
          <Search size={18} color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Tìm bạn bè theo tên"
            placeholder="Tìm bạn bè theo tên"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            style={styles.searchInput}
          />
          {query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xoá tìm kiếm"
              onPress={() => setQuery('')}
              hitSlop={8}
            >
              <X size={16} color={colors.textMuted} />
            </Pressable>
          )}
        </View>

        {selected.length > 0 && (
          <View style={styles.chips}>
            {selected.map((friend) => (
              <Pressable
                key={friend.id}
                accessibilityRole="button"
                accessibilityLabel={`Bỏ chọn ${friend.displayName}`}
                onPress={() => toggle(friend)}
                style={styles.chip}
              >
                <Avatar
                  name={friend.displayName}
                  color={friend.avatarColor}
                  imageUrl={friend.avatarUrl}
                  size="sm"
                />
                <Text numberOfLines={1} style={styles.chipLabel}>
                  {friend.displayName}
                </Text>
                <X size={14} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tạo nhóm mới"
          accessibilityState={{ selected: groupMode }}
          onPress={() => setGroupMode((previous) => !previous)}
          style={({ pressed }) => [
            styles.newGroup,
            groupMode && styles.newGroupActive,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.newGroupIcon}>
            <UserRoundPlus size={20} color={colors.onLime} />
          </View>
          <Text style={styles.newGroupLabel}>Tạo nhóm mới</Text>
        </Pressable>

        {groupMode && (
          <TextInput
            accessibilityLabel="Tên nhóm"
            placeholder="Tên nhóm"
            placeholderTextColor={colors.textMuted}
            value={groupName}
            onChangeText={setGroupName}
            maxLength={100}
            style={styles.groupName}
          />
        )}

        <Text style={styles.sectionLabel}>Bạn bè</Text>

        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {results.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Không tìm thấy bạn bè"
              description={`Không có ai khớp với “${query.trim()}”. Thử tên khác hoặc tìm người dùng mới.`}
              action={
                <Button
                  label="Tìm kiếm người dùng"
                  variant="secondary"
                  onPress={() => router.push('/user-search')}
                />
              }
            />
          ) : (
            results.map((friend) => {
              const isSelected = selectedIds.includes(friend.id);
              return (
                <Pressable
                  key={friend.id}
                  accessibilityRole="checkbox"
                  accessibilityLabel={friend.displayName}
                  accessibilityState={{ checked: isSelected }}
                  onPress={() => toggle(friend)}
                  style={({ pressed }) => [
                    styles.friend,
                    isSelected && styles.friendSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Avatar
                    name={friend.displayName}
                    color={friend.avatarColor}
                    imageUrl={friend.avatarUrl}
                    online={friend.isOnline}
                  />
                  <View style={styles.friendCopy}>
                    <Text numberOfLines={1} style={styles.friendName}>
                      {friend.displayName}
                    </Text>
                    <Text numberOfLines={1} style={styles.friendStatus}>
                      {friend.isOnline ? 'Đang hoạt động' : 'Không hoạt động'}
                    </Text>
                  </View>
                  <View style={[styles.check, isSelected && styles.checkSelected]}>
                    {isSelected && <Check size={14} color={colors.onLime} />}
                  </View>
                </Pressable>
              );
            })
          )}
        </ScrollView>

        {error && (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </Text>
        )}

        <Button
          label={
            selected.length > 1
              ? `Tạo nhóm (${selected.length} người)`
              : selected.length === 1
                ? 'Bắt đầu trò chuyện'
                : 'Chọn bạn bè để bắt đầu'
          }
          disabled={selected.length === 0}
          loading={submitting}
          onPress={() => void handleCreate()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.lg,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...typography.title, color: colors.text },
  close: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.65 },
  search: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: { ...typography.body, flex: 1, minWidth: 0, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: 4,
    paddingRight: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    maxWidth: '100%',
  },
  chipLabel: { ...typography.label, flexShrink: 1, color: colors.text },
  newGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  newGroupIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lime,
  },
  newGroupLabel: { ...typography.bodyStrong, color: colors.text },
  newGroupActive: { borderWidth: 1, borderColor: colors.lime },
  groupName: {
    ...typography.body,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  sectionLabel: { ...typography.label, color: colors.textMuted },
  list: { paddingBottom: spacing.md, gap: 2 },
  friend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  friendSelected: { backgroundColor: colors.surface },
  friendCopy: { flex: 1, minWidth: 0, gap: 2 },
  friendName: { ...typography.bodyStrong, color: colors.text },
  friendStatus: { ...typography.caption, color: colors.textMuted },
  check: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSelected: { backgroundColor: colors.lime, borderColor: colors.lime },
  error: { ...typography.bodySmall, color: colors.coralSoft },
});
