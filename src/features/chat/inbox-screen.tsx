import { router } from 'expo-router';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Plus from 'lucide-react-native/icons/plus';
import Search from 'lucide-react-native/icons/search';
import SearchX from 'lucide-react-native/icons/search-x';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, EmptyState } from '@/components/ui';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';
import type { Conversation, User } from '@/types';

import { ActiveCallBanner } from './components/active-call-banner';
import { ConversationRow } from './components/conversation-row';
import { FriendStrip } from './components/friend-strip';
import { contentMaxWidth, useResponsiveLayout } from './layout';
import { useChatStore } from './use-chat-store';

export function InboxScreen() {
  const insets = useSafeAreaInsets();
  const { isMobile } = useResponsiveLayout();
  const [query, setQuery] = useState('');

  const conversations = useChatStore((state) => state.conversations);
  const status = useChatStore((state) => state.conversationsStatus);
  const error = useChatStore((state) => state.conversationsError);
  const friends = useChatStore((state) => state.friends);
  const loadConversations = useChatStore((state) => state.loadConversations);
  const loadMoreConversations = useChatStore((state) => state.loadMoreConversations);
  const createConversation = useChatStore((state) => state.createConversation);
  const startRealtime = useChatStore((state) => state.startRealtime);
  const loadFriends = useChatStore((state) => state.loadFriends);
  const currentUser = useChatStore((state) => state.currentUser);
  const conversationsCursor = useChatStore((state) => state.conversationsCursor);
  const loadingMoreConversations = useChatStore((state) => state.loadingMoreConversations);

  useEffect(() => startRealtime(), [startRealtime]);

  useEffect(() => {
    void loadFriends();
    void loadConversations();
  }, [loadFriends, loadConversations]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('vi');
    if (!needle) return conversations;
    return conversations.filter(
      (conversation) =>
        conversation.title.toLocaleLowerCase('vi').includes(needle) ||
        conversation.members.some((member) =>
          member.displayName.toLocaleLowerCase('vi').includes(needle),
        ),
    );
  }, [conversations, query]);

  const activeCall = conversations.find((conversation) => conversation.activeCall);
  const isLoading = status === 'loading' && conversations.length === 0;
  const hasMore = Boolean(conversationsCursor) && !query.trim();

  function openConversation(conversation: Conversation) {
    router.push({ pathname: '/chat/[id]', params: { id: conversation.id } });
  }

  async function messageFriend(friend: User) {
    const conversation = await createConversation([friend.id]);
    if (conversation) openConversation(conversation);
  }

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>
          Trò chuyện
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Trò chuyện mới"
          onPress={() => router.push('/chat/new')}
          style={({ pressed }) => [styles.newButton, pressed && styles.pressed]}
        >
          <Plus size={22} color={colors.onLime} />
        </Pressable>
      </View>

      <View style={styles.search}>
        <Search size={18} color={colors.textMuted} />
        <TextInput
          accessibilityLabel="Tìm cuộc trò chuyện"
          placeholder="Tìm cuộc trò chuyện"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          style={styles.searchInput}
        />
      </View>

      {!query && (
        <FriendStrip friends={friends} onPressFriend={(friend) => void messageFriend(friend)} />
      )}

      {!query && activeCall && <ActiveCallBanner conversation={activeCall} />}
    </View>
  );

  let body;
  if (isLoading) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={colors.lime} />
        <Text style={styles.centerText}>Đang tải cuộc trò chuyện…</Text>
      </View>
    );
  } else if (status === 'error') {
    body = (
      <EmptyState
        icon={SearchX}
        title="Không tải được cuộc trò chuyện"
        description={error ?? 'Kiểm tra kết nối rồi thử lại.'}
        action={
          <Button label="Thử lại" variant="secondary" onPress={() => void loadConversations()} />
        }
      />
    );
  } else if (conversations.length === 0) {
    body = (
      <EmptyState
        icon={MessageCircle}
        title="Chưa có cuộc trò chuyện nào"
        description="Kết bạn rồi bắt đầu nhắn tin, gọi thoại hoặc gọi video — tất cả đều được mã hoá đầu cuối."
        action={
          <View style={styles.emptyActions}>
            <Button
              label="Bắt đầu trò chuyện"
              icon={<Plus size={18} color={colors.onLime} />}
              onPress={() => router.push('/chat/new')}
            />
            <Button
              label="Tìm bạn bè"
              variant="ghost"
              icon={<Search size={18} color={colors.lime} />}
              onPress={() => router.push('/user-search')}
            />
          </View>
        }
      />
    );
  } else if (filtered.length === 0) {
    body = (
      <EmptyState
        icon={SearchX}
        title="Không tìm thấy cuộc trò chuyện"
        description={`Không có kết quả cho “${query.trim()}”. Thử tên khác.`}
        action={<Button label="Xoá tìm kiếm" variant="secondary" onPress={() => setQuery('')} />}
      />
    );
  } else {
    body = (
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ConversationRow
            conversation={item}
            selfId={currentUser?.id ?? ''}
            onPress={() => openConversation(item)}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListFooterComponent={
          hasMore ? (
            <View style={styles.moreRow}>
              <Button
                label={loadingMoreConversations ? 'Đang tải…' : 'Xem thêm cuộc trò chuyện'}
                variant="ghost"
                loading={loadingMoreConversations}
                onPress={() => void loadMoreConversations()}
              />
            </View>
          ) : undefined
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    );
  }

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top, spacing.xl),
          paddingBottom: Math.max(insets.bottom, spacing.lg),
        },
      ]}
    >
      <View style={[styles.column, !isMobile && styles.columnWide]}>
        {header}
        {body}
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
  },
  columnWide: { maxWidth: 560 },
  headerBlock: { gap: spacing.lg, paddingBottom: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...typography.display, color: colors.text },
  newButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lime,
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
  searchInput: {
    ...typography.body,
    flex: 1,
    minWidth: 0,
    color: colors.text,
  },
  listContent: { paddingBottom: spacing.xxl },
  moreRow: { alignItems: 'center', paddingVertical: spacing.sm },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  center: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
  centerText: { ...typography.bodySmall, color: colors.textMuted },
  emptyActions: { width: '100%', gap: spacing.sm, alignItems: 'stretch' },
});
