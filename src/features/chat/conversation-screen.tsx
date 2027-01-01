import { router, useLocalSearchParams } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import Video from 'lucide-react-native/icons/video';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, EmptyState } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { useCallStore } from '@/features/call/store/call-store';
import { currentUser } from '@/mocks';
import { chatService } from '@/services/chat';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';
import type { Message } from '@/types';

import { ActiveCallBanner } from './components/active-call-banner';
import { ChatComposer, type ComposerSend } from './components/chat-composer';
import { DaySeparator, MessageBubble } from './components/message-bubble';
import { formatLastSeen, formatMessageDay } from './format';
import { contentMaxWidth } from './layout';
import { useChatStore } from './use-chat-store';

interface MessageRow {
  key: string;
  day?: string;
  message?: Message;
  showTail: boolean;
}

export function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<MessageRow>>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const { user } = useAuth();
  const self = user ?? currentUser;

  const conversation = useChatStore((state) => state.conversations.find((item) => item.id === id));
  const messages = useChatStore((state) => state.messages[id]);
  const status = useChatStore((state) => state.messagesStatus[id]);
  const error = useChatStore((state) => state.messagesError[id]);
  const loadMessages = useChatStore((state) => state.loadMessages);
  const loadConversation = useChatStore((state) => state.loadConversation);
  const refreshGroupCall = useChatStore((state) => state.refreshGroupCall);
  const sendMessage = useChatStore((state) => state.sendMessage);
  const startRealtime = useChatStore((state) => state.startRealtime);
  const setActiveConversation = useChatStore((state) => state.setActiveConversation);
  const loadMoreMessages = useChatStore((state) => state.loadMoreMessages);
  const hasMore = useChatStore((state) => Boolean(state.messagesCursor[id]));
  const loadingMore = useChatStore((state) => Boolean(state.loadingMore[id]));

  useEffect(() => startRealtime(), [startRealtime]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const startOutgoingCall = useCallStore((state) => state.startOutgoingCall);
  const startGroupCall = useCallStore((state) => state.startGroupCall);

  useEffect(() => {
    setActiveConversation(id);
    void loadMessages(id);
    return () => setActiveConversation(null);
  }, [id, loadMessages, setActiveConversation]);

  // Deep links open this screen without the inbox having loaded the list.
  useEffect(() => {
    if (!conversation) void loadConversation(id);
  }, [conversation, id, loadConversation]);

  // Refresh the active group call banner when opening a group thread.
  const isGroupThread = conversation?.type === 'group';
  useEffect(() => {
    if (isGroupThread) void refreshGroupCall(id);
  }, [isGroupThread, id, refreshGroupCall]);

  // Rows are: a day separator, then the message. Built once per message list.
  const rows = useMemo<MessageRow[]>(() => {
    const items: MessageRow[] = [];
    let lastDay = '';
    (messages ?? []).forEach((message, index) => {
      const day = formatMessageDay(message.createdAt);
      if (day !== lastDay) {
        items.push({ key: `day-${day}-${index}`, day, showTail: false });
        lastDay = day;
      }
      const next = messages?.[index + 1];
      items.push({
        key: message.id,
        message,
        showTail: !next || next.senderId !== message.senderId,
      });
    });
    return items;
  }, [messages]);

  // Inverted FlatList expects newest-first order so offset 0 stays pinned above the composer.
  const invertedRows = useMemo<MessageRow[]>(() => [...rows].reverse(), [rows]);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/chats');
  }

  async function handleSend(payload: ComposerSend) {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    await sendMessage({ conversationId: id, ...payload });
  }

  async function handleVoiceCall() {
    if (!conversation) return;
    if (conversation.type === 'group') {
      await startGroupCall({
        conversationId: id,
        title: conversation.title,
        kind: 'voice',
      });
      router.push('/call/group');
      return;
    }
    const peer = conversation.members.find((member) => member.id !== self.id);
    await startOutgoingCall({
      conversationId: id,
      peer,
      kind: 'voice',
      title: conversation.title,
    });
    router.push('/call/outgoing');
  }

  async function handleVideoCall() {
    if (!conversation) return;
    if (conversation.type === 'group') {
      await startGroupCall({ conversationId: id, title: conversation.title });
      router.push('/call/group');
      return;
    }
    const peer = conversation.members.find((member) => member.id !== self.id);
    await startOutgoingCall({
      conversationId: id,
      peer,
      kind: 'video',
      title: conversation.title,
    });
    router.push('/call/outgoing');
  }

  const peer = conversation?.members.find((member) => member.id !== self.id);
  const presence =
    conversation?.type === 'group'
      ? `${conversation.members.filter((member) => member.isOnline).length} đang hoạt động · ${conversation.members.length} thành viên`
      : peer?.isOnline
        ? 'Đang hoạt động'
        : peer?.lastSeenAt
          ? `Hoạt động ${formatLastSeen(peer.lastSeenAt)}`
          : 'Không hoạt động';

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <View style={[styles.header, { paddingTop: Math.max(insets.top, spacing.md) }]}>
        <View style={styles.headerInner}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={goBack}
            style={({ pressed }) => [styles.round, pressed && styles.pressed]}
          >
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Thông tin hội thoại"
            onPress={() => router.push({ pathname: '/chat/[id]/info', params: { id } })}
            style={styles.headerCopy}
          >
            {conversation && (
              <Avatar
                name={conversation.title}
                color={peer?.avatarColor ?? colors.lime}
                imageUrl={conversation.avatarUrl ?? peer?.avatarUrl}
                online={peer?.isOnline}
                size="md"
              />
            )}
            <View style={styles.headerText}>
              <Text numberOfLines={1} style={styles.headerTitle}>
                {conversation?.title ?? 'Hội thoại'}
              </Text>
              <Text numberOfLines={1} style={styles.headerSubtitle}>
                {presence}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gọi thoại"
            onPress={() => void handleVoiceCall()}
            style={({ pressed }) => [styles.round, pressed && styles.pressed]}
          >
            <Phone size={20} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gọi video"
            onPress={() => void handleVideoCall()}
            style={({ pressed }) => [styles.round, styles.roundLime, pressed && styles.pressed]}
          >
            <Video size={20} color={colors.onLime} />
          </Pressable>
        </View>
      </View>

      {conversation?.type === 'group' && conversation.activeCall && (
        <View style={styles.activeCallWrap}>
          <ActiveCallBanner conversation={conversation} />
        </View>
      )}

      {status === 'loading' && !messages ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.lime} />
        </View>
      ) : status === 'error' ? (
        <View style={styles.center}>
          <EmptyState
            icon={MessageCircle}
            title="Không tải được tin nhắn"
            description={error ?? 'Kiểm tra kết nối rồi thử lại.'}
            action={
              <Button label="Thử lại" variant="secondary" onPress={() => void loadMessages(id)} />
            }
          />
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.center}>
          <EmptyState
            icon={MessageCircle}
            title="Chưa có tin nhắn"
            description="Gửi lời chào đầu tiên để bắt đầu cuộc trò chuyện."
          />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          style={styles.list}
          inverted
          data={invertedRows}
          keyExtractor={(item) => item.key}
          renderItem={({ item }) =>
            item.day ? (
              <DaySeparator day={item.day} />
            ) : item.message ? (
              <MessageBubble
                message={item.message}
                isMine={item.message.senderId === self.id}
                showTail={item.showTail}
              />
            ) : null
          }
          contentContainerStyle={[styles.thread, styles.threadInverted]}
          ListFooterComponent={
            hasMore ? (
              <View style={styles.moreRow}>
                <Button
                  label={loadingMore ? 'Đang tải…' : 'Xem tin nhắn cũ hơn'}
                  variant="ghost"
                  loading={loadingMore}
                  onPress={() => void loadMoreMessages(id)}
                />
              </View>
            ) : undefined
          }
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        />
      )}

      <View
        style={[
          styles.composerWrap,
          { paddingBottom: keyboardVisible ? spacing.sm : Math.max(insets.bottom, spacing.md) },
        ]}
      >
        <ChatComposer onSend={handleSend} hideMediaControls={!chatService.isMock} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingBottom: spacing.sm,
  },
  headerInner: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  headerCopy: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  headerTitle: { ...typography.bodyStrong, color: colors.text },
  headerSubtitle: { ...typography.caption, color: colors.textMuted },
  activeCallWrap: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  round: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  roundLime: { backgroundColor: colors.lime },
  pressed: { opacity: 0.65 },
  list: { flex: 1, minHeight: 0 },
  composerWrap: { backgroundColor: colors.bg },
  thread: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  threadInverted: {
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  moreRow: { alignItems: 'center', paddingBottom: spacing.sm },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xxl },
});
