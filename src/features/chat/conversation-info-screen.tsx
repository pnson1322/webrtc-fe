import { router, useLocalSearchParams } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import Search from 'lucide-react-native/icons/search';
import Trash2 from 'lucide-react-native/icons/trash-2';
import UserPlus from 'lucide-react-native/icons/user-plus';
import UserRoundX from 'lucide-react-native/icons/user-round-x';
import Video from 'lucide-react-native/icons/video';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, Card, Chip, EmptyState, Toggle } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { InviteParticipantSheet } from '@/features/call/components/InviteParticipantSheet';
import { useCallStore } from '@/features/call/store/call-store';
import { currentUser } from '@/mocks';
import { contactService } from '@/services/contact';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';

import { ConfirmSheet } from './components/confirm-sheet';
import { ConversationAvatar } from './components/conversation-avatar';
import { contentMaxWidth } from './layout';
import { useChatStore } from './use-chat-store';

export function ConversationInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const self = user ?? currentUser;

  const conversation = useChatStore((state) => state.conversations.find((item) => item.id === id));
  const loadConversations = useChatStore((state) => state.loadConversations);
  const setMuted = useChatStore((state) => state.setMuted);
  const leaveConversation = useChatStore((state) => state.leaveConversation);
  const removeConversation = useChatStore((state) => state.removeConversation);
  const addMembers = useChatStore((state) => state.addMembers);
  const startGroupCall = useCallStore((state) => state.startGroupCall);
  const startOutgoingCall = useCallStore((state) => state.startOutgoingCall);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [pendingAction, setPendingAction] = useState<'leave' | 'block' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // The backend has no media endpoint, so this lists what the thread already loaded.
  const loadedMessages = useChatStore((state) => state.messages[id]);
  const media = useMemo(
    () => (loadedMessages ?? []).filter((message) => message.mediaUrl),
    [loadedMessages],
  );

  // Deep links open this screen without the inbox having loaded the list.
  useEffect(() => {
    if (!conversation) void loadConversations();
  }, [conversation, loadConversations]);

  const isGroup = conversation?.type === 'group';
  const peer = conversation?.members.find((member) => member.id !== self.id);
  const isAdmin = useMemo(
    () => Boolean(conversation?.adminIds?.includes(self.id)) || !isGroup,
    [conversation, isGroup, self.id],
  );

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/chat/[id]', params: { id } });
  }

  async function handleLeave() {
    if (!conversation) return;
    setPendingAction(null);
    setActionError(null);
    try {
      await leaveConversation(conversation.id);
      router.replace('/chats');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Không rời hội thoại được.');
    }
  }

  async function handleBlock() {
    if (!peer) return;
    setPendingAction(null);
    setActionError(null);
    try {
      await contactService.block(peer.id);
      // Blocking is a backend change; the 1:1 thread itself cannot be deleted.
      removeConversation(conversation!.id);
      router.replace('/chats');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Không chặn được người dùng này.');
    }
  }

  async function handleCall(kind: 'voice' | 'video') {
    if (!conversation) return;
    if (isGroup) {
      await startGroupCall({ conversationId: conversation.id, title: conversation.title });
      router.push('/call/group');
      return;
    }
    await startOutgoingCall({
      conversationId: conversation.id,
      peer,
      kind,
      title: conversation.title,
    });
    router.push('/call/outgoing');
  }

  if (!conversation) {
    return (
      <View style={[styles.screen, { paddingTop: Math.max(insets.top, spacing.md) }]}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={goBack}
            style={styles.round}
          >
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Thông tin hội thoại</Text>
        </View>
        <EmptyState
          icon={MessageCircle}
          title="Không tìm thấy hội thoại"
          description="Hội thoại này có thể đã bị xoá. Quay lại danh sách để chọn hội thoại khác."
          action={<Button label="Về danh sách" variant="secondary" onPress={goBack} />}
        />
      </View>
    );
  }

  const onlineCount = conversation.members.filter((member) => member.isOnline).length;

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top, spacing.md) }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={goBack}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
        >
          <ArrowLeft size={20} color={colors.text} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Thông tin hội thoại
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, spacing.xxxl) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.identity}>
          <ConversationAvatar conversation={conversation} selfId={self.id} size="xl" />
          <Text style={styles.name}>{conversation.title}</Text>
          <Text style={styles.meta}>
            {isGroup
              ? `${conversation.members.length} thành viên · ${onlineCount} đang hoạt động`
              : peer?.isOnline
                ? 'Đang hoạt động'
                : 'Không hoạt động'}
          </Text>
        </View>

        <View style={styles.quickActions}>
          <QuickAction icon={Phone} label="Gọi nhóm" onPress={() => void handleCall('voice')} />
          <QuickAction icon={Video} label="Video" onPress={() => void handleCall('video')} />
          <QuickAction
            icon={Search}
            label="Tìm tin"
            onPress={() =>
              router.push({
                pathname: '/chat/[id]/search',
                params: { id: conversation.id },
              })
            }
          />
          <QuickAction icon={UserPlus} label="Thêm người" onPress={() => setInviteVisible(true)} />
        </View>

        <Card style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Ảnh, video & tệp</Text>
            {media.length > 0 && <Text style={styles.sectionLink}>{media.length} mục</Text>}
          </View>
          {media.length === 0 ? (
            <Text style={styles.rowDescription}>Chưa có ảnh hay tệp nào trong hội thoại này.</Text>
          ) : (
            <View style={styles.mediaRow}>
              {media.slice(0, 4).map((item) => (
                <View key={item.id} style={[styles.media, { backgroundColor: item.mediaColor }]} />
              ))}
            </View>
          )}
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Thành viên</Text>
          {conversation.members.map((member) => (
            <View key={member.id} style={styles.member}>
              <Avatar
                name={member.displayName}
                color={member.avatarColor}
                online={member.isOnline}
                size="sm"
              />
              <Text numberOfLines={1} style={styles.memberName}>
                {member.id === self.id ? 'Bạn' : member.displayName}
              </Text>
              {conversation.adminIds?.includes(member.id) && <Chip label="Quản trị" />}
            </View>
          ))}
          {isAdmin && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Thêm thành viên"
              onPress={() => setInviteVisible(true)}
              style={({ pressed }) => [styles.member, pressed && styles.pressed]}
            >
              <View style={styles.addIcon}>
                <UserPlus size={18} color={colors.lime} />
              </View>
              <Text style={styles.addLabel}>Thêm thành viên</Text>
            </Pressable>
          )}
        </Card>

        <Card style={styles.section}>
          <View style={styles.toggleRow}>
            <View style={styles.toggleCopy}>
              <Text style={styles.rowTitle}>Tắt thông báo</Text>
              <Text style={styles.rowDescription}>Không nhận thông báo từ hội thoại này</Text>
            </View>
            <Toggle
              label="Tắt thông báo"
              value={Boolean(conversation.muted)}
              onValueChange={(value) => void setMuted(conversation.id, value)}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setPendingAction('leave')}
            style={({ pressed }) => [styles.leaveRow, pressed && styles.pressed]}
          >
            <Trash2 size={18} color={colors.coralSoft} />
            <Text style={styles.leaveLabel}>
              {isGroup ? 'Rời khỏi nhóm' : 'Xoá cuộc trò chuyện'}
            </Text>
          </Pressable>
        </Card>

        {!isGroup && peer && (
          <Button
            label="Chặn người dùng"
            variant="secondary"
            icon={<UserRoundX size={18} color={colors.text} />}
            onPress={() => setPendingAction('block')}
          />
        )}
        {actionError && (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {actionError}
          </Text>
        )}
      </ScrollView>

      <InviteParticipantSheet
        visible={inviteVisible}
        existingIds={conversation.members.map((member) => member.id)}
        onClose={() => setInviteVisible(false)}
        onInvite={(users) => {
          setInviteVisible(false);
          void addMembers(
            conversation.id,
            users.map((user) => user.id),
          );
        }}
      />

      <ConfirmSheet
        visible={pendingAction !== null}
        title={
          pendingAction === 'block'
            ? `Chặn ${peer?.displayName}?`
            : isGroup
              ? 'Rời khỏi nhóm?'
              : 'Xoá cuộc trò chuyện?'
        }
        description={
          pendingAction === 'block'
            ? 'Người này sẽ không thể nhắn tin hay gọi cho bạn, và cuộc trò chuyện sẽ bị xoá khỏi danh sách.'
            : isGroup
              ? 'Bạn sẽ không nhận được tin nhắn mới từ nhóm này nữa.'
              : 'Cuộc trò chuyện sẽ bị xoá khỏi danh sách của bạn.'
        }
        confirmLabel={pendingAction === 'block' ? 'Chặn' : isGroup ? 'Rời nhóm' : 'Xoá'}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void (pendingAction === 'block' ? handleBlock() : handleLeave())}
      />
    </View>
  );
}

function QuickAction({
  icon: Icon,
  label,
  onPress,
}: {
  icon: typeof Phone;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}
    >
      <Icon size={20} color={colors.lime} />
      <Text numberOfLines={1} style={styles.quickLabel}>
        {label}
      </Text>
    </Pressable>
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
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerTitle: { ...typography.heading, flex: 1, color: colors.text },
  round: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.65 },
  content: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
    paddingTop: spacing.md,
  },
  identity: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  name: { ...typography.title, color: colors.text, textAlign: 'center' },
  meta: { ...typography.bodySmall, color: colors.lime, textAlign: 'center' },
  quickActions: { flexDirection: 'row', gap: spacing.sm },
  quickAction: {
    flex: 1,
    minHeight: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  quickLabel: { ...typography.caption, color: colors.textSoft, textAlign: 'center' },
  section: { gap: spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { ...typography.bodyStrong, color: colors.text },
  sectionLink: { ...typography.caption, color: colors.lime },
  mediaRow: { flexDirection: 'row', gap: spacing.sm },
  media: { flex: 1, aspectRatio: 1, borderRadius: radius.md },
  mediaMore: {
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaMoreLabel: { ...typography.bodyStrong, color: colors.textSoft },
  member: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  memberName: { ...typography.body, flex: 1, color: colors.text },
  addIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  addLabel: { ...typography.body, color: colors.lime },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  toggleCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowDescription: { ...typography.caption, color: colors.textMuted },
  leaveRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  leaveLabel: { ...typography.bodyStrong, color: colors.coralSoft },
  error: { ...typography.bodySmall, color: colors.coralSoft },
});
