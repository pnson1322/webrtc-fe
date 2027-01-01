import { router, useLocalSearchParams } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Search from 'lucide-react-native/icons/search';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar, EmptyState } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';

import { formatClockTime, formatMessageDay } from './format';
import { contentMaxWidth } from './layout';
import { useChatStore } from './use-chat-store';

export function ChatSearchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const messages = useChatStore((state) => state.messages[id]);
  const loadMessages = useChatStore((state) => state.loadMessages);
  const loadConversations = useChatStore((state) => state.loadConversations);
  const conversation = useChatStore((state) => state.conversations.find((item) => item.id === id));

  useEffect(() => {
    void loadMessages(id);
  }, [id, loadMessages]);

  useEffect(() => {
    if (!conversation) void loadConversations();
  }, [conversation, loadConversations]);

  const results = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('vi');
    if (!needle) return [];
    return (messages ?? [])
      .filter((message) => message.text?.toLocaleLowerCase('vi').includes(needle))
      .reverse();
  }, [messages, query]);

  function senderName(senderId: string) {
    if (user && senderId === user.id) return 'Bạn';
    return (
      conversation?.members.find(({ id: memberId }) => memberId === senderId)?.displayName ?? ''
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))}
          style={styles.round}
        >
          <ArrowLeft size={20} color={colors.text} />
        </Pressable>
        <View style={styles.search}>
          <Search size={18} color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Tìm tin nhắn"
            placeholder="Tìm tin nhắn"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoFocus
            style={styles.input}
          />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {query.trim().length === 0 ? (
          <Text style={styles.hint}>Nhập từ khoá để tìm trong hội thoại này.</Text>
        ) : results.length === 0 ? (
          <EmptyState
            icon={Search}
            title="Không có tin nhắn phù hợp"
            description={`Không tìm thấy tin nhắn nào chứa “${query.trim()}”.`}
          />
        ) : (
          <>
            <Text style={styles.count}>{results.length} tin nhắn</Text>
            {results.map((message) => (
              <Pressable
                key={message.id}
                accessibilityRole="button"
                onPress={() => router.back()}
                style={({ pressed }) => [styles.result, pressed && styles.pressed]}
              >
                <Avatar
                  name={senderName(message.senderId)}
                  color={colors.sky}
                  imageUrl={
                    conversation?.members.find((m) => m.id === message.senderId)?.avatarUrl
                  }
                  size="sm"
                />
                <View style={styles.resultCopy}>
                  <Text style={styles.resultMeta}>
                    {senderName(message.senderId)} · {formatMessageDay(message.createdAt)}{' '}
                    {formatClockTime(message.createdAt)}
                  </Text>
                  <Text numberOfLines={2} style={styles.resultText}>
                    {message.text}
                  </Text>
                </View>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  round: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  search: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  input: { ...typography.body, flex: 1, minWidth: 0, color: colors.text },
  content: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.sm,
  },
  hint: {
    ...typography.bodySmall,
    color: colors.textMuted,
    textAlign: 'center',
    paddingTop: spacing.xxl,
  },
  count: { ...typography.label, color: colors.textMuted, paddingVertical: spacing.sm },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.65 },
  resultCopy: { flex: 1, minWidth: 0, gap: 2 },
  resultMeta: { ...typography.caption, color: colors.textMuted },
  resultText: { ...typography.bodySmall, color: colors.text },
});
