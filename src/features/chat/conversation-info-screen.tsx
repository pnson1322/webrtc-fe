import { router, useLocalSearchParams } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Camera from 'lucide-react-native/icons/camera';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Pencil from 'lucide-react-native/icons/pencil';
import Phone from 'lucide-react-native/icons/phone';
import Search from 'lucide-react-native/icons/search';
import Trash2 from 'lucide-react-native/icons/trash-2';
import UserMinus from 'lucide-react-native/icons/user-minus';
import UserPlus from 'lucide-react-native/icons/user-plus';
import UserRoundX from 'lucide-react-native/icons/user-round-x';
import Video from 'lucide-react-native/icons/video';
import X from 'lucide-react-native/icons/x';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, Card, Chip, EmptyState, TextField, Toggle } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { InviteParticipantSheet } from '@/features/call/components/InviteParticipantSheet';
import { useCallStore } from '@/features/call/store/call-store';
import { currentUser } from '@/mocks';
import { pickAvatar } from '@/features/settings/pick-avatar';
import { chatService } from '@/services/chat';
import { contactService } from '@/services/contact';
import { toUserFriendlyAvatarError, toUserFriendlyError } from '@/services/user-friendly-error';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';
import type { User } from '@/types';

import { ConfirmSheet } from './components/confirm-sheet';
import { ConversationAvatar } from './components/conversation-avatar';
import { contentMaxWidth } from './layout';
import { useChatStore } from './use-chat-store';

type PendingAction =
  | { type: 'leave' }
  | { type: 'block' }
  | { type: 'unfriend' }
  | { type: 'delete-group' }
  | { type: 'remove-member'; member: User };

export function ConversationInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const self = user ?? currentUser;

  const conversation = useChatStore((state) => state.conversations.find((item) => item.id === id));
  const loadConversation = useChatStore((state) => state.loadConversation);
  const friends = useChatStore((state) => state.friends);
  const loadFriends = useChatStore((state) => state.loadFriends);
  const setMuted = useChatStore((state) => state.setMuted);
  const leaveConversation = useChatStore((state) => state.leaveConversation);
  const removeConversation = useChatStore((state) => state.removeConversation);
  const addMembers = useChatStore((state) => state.addMembers);
  const renameGroup = useChatStore((state) => state.renameGroup);
  const deleteGroup = useChatStore((state) => state.deleteGroup);
  const removeGroupMember = useChatStore((state) => state.removeGroupMember);
  const setGroupAvatar = useChatStore((state) => state.setGroupAvatar);
  const deleteGroupAvatar = useChatStore((state) => state.deleteGroupAvatar);
  const startGroupCall = useCallStore((state) => state.startGroupCall);
  const startOutgoingCall = useCallStore((state) => state.startOutgoingCall);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [renameVisible, setRenameVisible] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);

  // The backend has no media endpoint, so this lists what the thread already loaded.
  const loadedMessages = useChatStore((state) => state.messages[id]);
  const media = useMemo(
    () => (loadedMessages ?? []).filter((message) => message.mediaUrl),
    [loadedMessages],
  );

  // Deep links open this screen without the inbox having loaded the list.
  useEffect(() => {
    if (!conversation) void loadConversation(id);
  }, [conversation, id, loadConversation]);

  const isGroup = conversation?.type === 'group';
  const peer = conversation?.members.find((member) => member.id !== self.id);
  const isFriend = Boolean(!isGroup && peer && friends.some((f) => f.id === peer.id));
  const isOwner = Boolean(isGroup && conversation?.adminIds?.includes(self.id));
  // Any member can add their friends to a group; 1:1 chats have no group endpoint.
  const canAddMembers = Boolean(isGroup);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/chat/[id]', params: { id } });
  }

  function openRename() {
    setRenameValue(conversation?.title ?? '');
    setRenameError(null);
    setRenameVisible(true);
  }

  async function handleRename() {
    if (!conversation || submitting) return;
    const name = renameValue.trim();
    if (name.length < 1 || name.length > 100) {
      setRenameError('Tên nhóm phải từ 1 đến 100 ký tự.');
      return;
    }
    setSubmitting(true);
    const updated = await renameGroup(conversation.id, name);
    setSubmitting(false);
    if (!updated) {
      setRenameError('Không đổi tên nhóm được. Hãy thử lại.');
      return;
    }
    setRenameVisible(false);
  }

  async function handlePickGroupAvatar(source: 'camera' | 'library') {
    if (!conversation || avatarBusy) return;
    setAvatarPickerOpen(false);
    setActionError(null);
    setAvatarError(null);
    try {
      const picked = await pickAvatar(source);
      if (!picked) return;
      setAvatarBusy(true);
      const updated = await setGroupAvatar(conversation.id, picked);
      if (!updated) {
        setAvatarError(
          useChatStore.getState().groupError ?? 'Không cập nhật được ảnh nhóm. Hãy thử lại.',
        );
      }
    } catch (error) {
      if (__DEV__) console.warn('[group-avatar] pick failed:', error);
      setAvatarError(toUserFriendlyAvatarError(error, 'Không cập nhật được ảnh nhóm.'));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleDeleteGroupAvatar() {
    if (!conversation || avatarBusy) return;
    setAvatarPickerOpen(false);
    setActionError(null);
    setAvatarError(null);
    setAvatarBusy(true);
    const updated = await deleteGroupAvatar(conversation.id);
    setAvatarBusy(false);
    if (!updated) {
      setAvatarError(
        useChatStore.getState().groupError ?? 'Không xoá được ảnh nhóm. Hãy thử lại.',
      );
    }
  }

  async function handleLeave() {
    if (!conversation) return;
    setPendingAction(null);
    setActionError(null);
    try {
      await leaveConversation(conversation.id);
      router.replace('/chats');
    } catch (error) {
      setActionError(toUserFriendlyError(error, 'Không rời hội thoại được.'));
    }
  }

  async function handleDeleteGroup() {
    if (!conversation) return;
    setPendingAction(null);
    setActionError(null);
    const deleted = await deleteGroup(conversation.id);
    if (deleted) router.replace('/chats');
    else setActionError('Không xoá nhóm được. Hãy thử lại.');
  }

  async function handleRemoveMember(member: User) {
    if (!conversation) return;
    setPendingAction(null);
    setActionError(null);
    const updated = await removeGroupMember(conversation.id, member.id);
    if (!updated) setActionError('Không xoá thành viên được. Hãy thử lại.');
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
      setActionError(toUserFriendlyError(error, 'Không chặn được người dùng này.'));
    }
  }

  async function handleUnfriend() {
    if (!peer) return;
    setPendingAction(null);
    setActionError(null);
    try {
      await contactService.removeFriend(peer.id);
      await loadFriends();
    } catch (error) {
      setActionError(toUserFriendlyError(error, 'Không huỷ kết bạn được. Hãy thử lại.'));
    }
  }

  async function handleCall(kind: 'voice' | 'video') {
    if (!conversation) return;
    if (isGroup) {
      await startGroupCall({ conversationId: conversation.id, title: conversation.title, kind });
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
          <View style={styles.avatarWrap}>
            <ConversationAvatar conversation={conversation} selfId={self.id} size="xl" />
            {avatarBusy && (
              <View style={styles.avatarLoading}>
                <ActivityIndicator color={colors.lime} />
              </View>
            )}
            {isOwner && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đổi ảnh nhóm"
                disabled={avatarBusy}
                onPress={() => setAvatarPickerOpen((open) => !open)}
                style={({ pressed }) => [styles.cameraBadge, pressed && styles.pressed]}
              >
                <Camera size={16} color={colors.onLime} />
              </Pressable>
            )}
          </View>
          {avatarError && (
            <Text accessibilityLiveRegion="polite" style={styles.avatarError}>
              {avatarError}
            </Text>
          )}
          {isOwner && avatarPickerOpen && (
            <View style={styles.avatarMenu}>
              <Button
                label="Chụp ảnh"
                variant="secondary"
                disabled={avatarBusy}
                onPress={() => void handlePickGroupAvatar('camera')}
              />
              <Button
                label="Chọn từ thư viện"
                variant="secondary"
                disabled={avatarBusy}
                onPress={() => void handlePickGroupAvatar('library')}
              />
              {conversation.avatarUrl && (
                <Button
                  label="Xoá ảnh nhóm"
                  variant="ghost"
                  disabled={avatarBusy}
                  onPress={() => void handleDeleteGroupAvatar()}
                />
              )}
            </View>
          )}
          <Text style={styles.name}>{conversation.title}</Text>
          <Text style={styles.meta}>
            {isGroup
              ? `${conversation.members.length} thành viên · ${onlineCount} đang hoạt động`
              : peer?.isOnline
                ? 'Đang hoạt động'
                : 'Không hoạt động'}
          </Text>
          {isOwner && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đổi tên nhóm"
              onPress={openRename}
              style={({ pressed }) => [styles.renameButton, pressed && styles.pressed]}
            >
              <Pencil size={14} color={colors.lime} />
              <Text style={styles.renameLabel}>Đổi tên nhóm</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.quickActions}>
          <QuickAction
            icon={Phone}
            label={isGroup ? 'Gọi nhóm' : 'Gọi thoại'}
            onPress={() => void handleCall('voice')}
          />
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
          {canAddMembers && (
            <QuickAction icon={UserPlus} label="Thêm người" onPress={() => setInviteVisible(true)} />
          )}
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
                imageUrl={member.avatarUrl}
                online={member.isOnline}
                size="sm"
              />
              <Text numberOfLines={1} style={styles.memberName}>
                {member.id === self.id ? 'Bạn' : member.displayName}
              </Text>
              {conversation.adminIds?.includes(member.id) && <Chip label="Trưởng nhóm" />}
              {isOwner && member.id !== self.id && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xoá ${member.displayName} khỏi nhóm`}
                  onPress={() => setPendingAction({ type: 'remove-member', member })}
                  style={({ pressed }) => [styles.memberAction, pressed && styles.pressed]}
                >
                  <UserMinus size={18} color={colors.coralSoft} />
                </Pressable>
              )}
            </View>
          ))}
          {canAddMembers && (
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
          {(isGroup || chatService.isMock) && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPendingAction({ type: 'leave' })}
              style={({ pressed }) => [styles.leaveRow, pressed && styles.pressed]}
            >
              <Trash2 size={18} color={colors.coralSoft} />
              <Text style={styles.leaveLabel}>
                {isGroup ? 'Rời khỏi nhóm' : 'Xoá cuộc trò chuyện'}
              </Text>
            </Pressable>
          )}
          {isOwner && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPendingAction({ type: 'delete-group' })}
              style={({ pressed }) => [styles.leaveRow, pressed && styles.pressed]}
            >
              <Trash2 size={18} color={colors.coralSoft} />
              <Text style={styles.leaveLabel}>Giải tán nhóm</Text>
            </Pressable>
          )}
        </Card>

        {!isGroup && peer && (
          <View style={styles.dangerActions}>
            {isFriend && (
              <Button
                label="Huỷ kết bạn"
                variant="secondary"
                icon={<UserMinus size={18} color={colors.text} />}
                onPress={() => setPendingAction({ type: 'unfriend' })}
              />
            )}
            <Button
              label="Chặn người dùng"
              variant="secondary"
              icon={<UserRoundX size={18} color={colors.text} />}
              onPress={() => setPendingAction({ type: 'block' })}
            />
          </View>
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
          setActionError(null);
          void addMembers(
            conversation.id,
            users.map((user) => user.id),
          ).then((updated) => {
            if (!updated) {
              setActionError(
                useChatStore.getState().groupError ?? 'Không thêm thành viên được. Hãy thử lại.',
              );
            }
          });
        }}
      />

      <Modal
        visible={renameVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.renameCard}>
            <View style={styles.renameHeader}>
              <Text style={styles.renameTitle}>Đổi tên nhóm</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                onPress={() => setRenameVisible(false)}
              >
                <X size={18} color={colors.text} />
              </Pressable>
            </View>
            <TextField
              label="Tên nhóm"
              placeholder="Tên nhóm"
              value={renameValue}
              onChangeText={(value) => {
                setRenameValue(value);
                setRenameError(null);
              }}
              maxLength={100}
              error={renameError ?? undefined}
              autoFocus
            />
            <View style={styles.renameActions}>
              <Button
                label="Lưu"
                loading={submitting}
                disabled={submitting || !renameValue.trim()}
                onPress={() => void handleRename()}
              />
              <Button
                label="Huỷ"
                variant="secondary"
                disabled={submitting}
                onPress={() => setRenameVisible(false)}
              />
            </View>
          </Card>
        </View>
      </Modal>

      <ConfirmSheet
        visible={pendingAction !== null}
        title={
          pendingAction?.type === 'block'
            ? `Chặn ${peer?.displayName}?`
            : pendingAction?.type === 'unfriend'
              ? `Huỷ kết bạn với ${peer?.displayName}?`
              : pendingAction?.type === 'delete-group'
                ? 'Giải tán nhóm?'
                : pendingAction?.type === 'remove-member'
                  ? `Xoá ${pendingAction.member.displayName} khỏi nhóm?`
                  : isGroup
                    ? 'Rời khỏi nhóm?'
                    : 'Xoá cuộc trò chuyện?'
        }
        description={
          pendingAction?.type === 'block'
            ? 'Người này sẽ không thể nhắn tin hay gọi cho bạn, và cuộc trò chuyện sẽ bị xoá khỏi danh sách.'
            : pendingAction?.type === 'unfriend'
              ? 'Hai người sẽ không còn là bạn bè. Bạn có thể gửi lời mời kết bạn lại sau này.'
              : pendingAction?.type === 'delete-group'
                ? 'Nhóm và toàn bộ tin nhắn sẽ bị xoá với tất cả thành viên. Thao tác này không thể hoàn tác.'
                : pendingAction?.type === 'remove-member'
                  ? `${pendingAction.member.displayName} sẽ không còn truy cập được nhóm này nữa.`
                  : isGroup
                    ? 'Bạn sẽ không nhận được tin nhắn mới từ nhóm này nữa.'
                    : 'Cuộc trò chuyện sẽ bị xoá khỏi danh sách của bạn.'
        }
        confirmLabel={
          pendingAction?.type === 'block'
            ? 'Chặn'
            : pendingAction?.type === 'unfriend'
              ? 'Huỷ kết bạn'
              : pendingAction?.type === 'delete-group'
                ? 'Giải tán'
                : pendingAction?.type === 'remove-member'
                  ? 'Xoá thành viên'
                  : isGroup
                    ? 'Rời nhóm'
                    : 'Xoá'
        }
        onCancel={() => setPendingAction(null)}
        onConfirm={() =>
          void (pendingAction?.type === 'block'
            ? handleBlock()
            : pendingAction?.type === 'unfriend'
              ? handleUnfriend()
              : pendingAction?.type === 'delete-group'
                ? handleDeleteGroup()
                : pendingAction?.type === 'remove-member'
                  ? handleRemoveMember(pendingAction.member)
                  : handleLeave())
        }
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
  dangerActions: { gap: spacing.sm },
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
  avatarWrap: { position: 'relative' },
  avatarLoading: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11, 12, 16, 0.55)',
  },
  avatarError: {
    ...typography.caption,
    color: colors.coralSoft,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  cameraBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lime,
    borderWidth: 4,
    borderColor: colors.bg,
  },
  avatarMenu: { alignSelf: 'stretch', gap: spacing.sm },
  name: { ...typography.title, color: colors.text, textAlign: 'center' },
  meta: { ...typography.bodySmall, color: colors.lime, textAlign: 'center' },
  renameButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  renameLabel: { ...typography.caption, color: colors.lime },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickAction: {
    flex: 1,
    minWidth: '20%',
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
  member: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  memberName: { ...typography.body, flex: 1, color: colors.text },
  memberAction: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  renameCard: { width: '100%', maxWidth: 360, gap: spacing.md },
  renameHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  renameTitle: { ...typography.heading, color: colors.text },
  renameActions: { gap: spacing.sm, marginTop: spacing.xs },
});
