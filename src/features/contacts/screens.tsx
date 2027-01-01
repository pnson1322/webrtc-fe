import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Check from 'lucide-react-native/icons/check';
import Link2 from 'lucide-react-native/icons/link-2';
import Lock from 'lucide-react-native/icons/lock';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import NotepadText from 'lucide-react-native/icons/notepad-text';
import Search from 'lucide-react-native/icons/search';
import SearchX from 'lucide-react-native/icons/search-x';
import UserPlus from 'lucide-react-native/icons/user-plus';
import UserRoundX from 'lucide-react-native/icons/user-round-x';
import X from 'lucide-react-native/icons/x';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Avatar, Badge, Button, Card, EmptyState, ScreenContainer } from '@/components/ui';
import { formatConversationTime, formatLastSeen } from '@/features/chat/format';
import { contentMaxWidth } from '@/features/chat/layout';
import { useCallStore } from '@/features/call/store/call-store';
import { ConfirmSheet } from '@/features/chat/components/confirm-sheet';
import { useChatStore } from '@/features/chat/use-chat-store';
import { chatService } from '@/services/chat';
import { chatApi, type ApiGroupListItem } from '@/services/chat-api';
import {
  contactService,
  type ContactSearchResult,
  type FriendRelationship,
} from '@/services/contact';
import { toUserFriendlyError } from '@/services/user-friendly-error';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';
import type { FriendRequest, User } from '@/types';

function errorMessage(error: unknown) {
  return toUserFriendlyError(error, 'Đã có lỗi xảy ra. Hãy thử lại.');
}

/** Small pill action used for "Đồng ý", "Kết bạn", "Nhắn tin"... */
function PillButton({
  label,
  onPress,
  variant = 'lime',
  icon,
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'lime' | 'surface' | 'dim';
  icon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-busy={loading}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        variant === 'lime' && styles.pillLime,
        variant === 'surface' && styles.pillSurface,
        variant === 'dim' && styles.pillDim,
        (pressed || disabled || loading) && styles.dimmed,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'lime' ? colors.onLime : colors.text} />
      ) : (
        icon
      )}
      <Text
        style={[
          styles.pillLabel,
          variant === 'lime' ? styles.pillLabelLime : styles.pillLabelLight,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Circular icon action (message / call / decline) on a contact row. */
function CircleButton({
  label,
  onPress,
  icon,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  icon: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.circleButton, (pressed || disabled) && styles.dimmed]}
    >
      {icon}
    </Pressable>
  );
}

function friendStatus(friend: User) {
  if (friend.isOnline) return { text: 'Đang hoạt động', active: true };
  const lastSeen = formatLastSeen(friend.lastSeenAt);
  if (lastSeen) return { text: `Hoạt động ${lastSeen}`, active: false };
  return { text: `@${friend.username}`, active: false };
}

function groupLetter(displayName: string) {
  const first = displayName.trim().split(/\s+/u)[0]?.[0] ?? '?';
  return first.toLocaleUpperCase('vi');
}

export function ContactsScreen() {
  const [friends, setFriends] = useState<User[]>([]);
  const [groupList, setGroupList] = useState<ApiGroupListItem[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [showOutgoing, setShowOutgoing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  /** Người đang chờ xác nhận chặn; chặn hủy luôn kết bạn và lời mời. */
  const [pendingBlock, setPendingBlock] = useState<User | null>(null);
  /** Bạn bè đang chờ xác nhận hủy kết bạn. */
  const [pendingUnfriend, setPendingUnfriend] = useState<User | null>(null);

  const createConversation = useChatStore((state) => state.createConversation);
  const loadFriendStrip = useChatStore((state) => state.loadFriends);
  const startOutgoingCall = useCallStore((state) => state.startOutgoingCall);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [friendList, incoming, sent, groupsData] = await Promise.all([
        contactService.listFriends(),
        contactService.listRequests(),
        contactService.listOutgoingRequests().catch(() => [] as FriendRequest[]),
        chatService.isMock
          ? Promise.resolve([] as ApiGroupListItem[])
          : chatApi.listGroups({ page: 1, limit: 50 }).catch(() => [] as ApiGroupListItem[]),
      ]);
      setFriends(friendList);
      setGroupList(groupsData);
      setRequests(incoming.filter((request) => request.status === 'pending'));
      setOutgoing(sent.filter((request) => request.status === 'pending'));
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const groups = useMemo(() => {
    const sorted = [...friends].sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'vi'),
    );
    const byLetter = new Map<string, User[]>();
    for (const friend of sorted) {
      const letter = groupLetter(friend.displayName);
      byLetter.set(letter, [...(byLetter.get(letter) ?? []), friend]);
    }
    return [...byLetter.entries()];
  }, [friends]);

  function setBusy(id: string, busy: boolean) {
    setBusyIds((previous) => {
      const next = new Set(previous);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function respond(request: FriendRequest, status: 'accepted' | 'declined') {
    setBusy(request.id, true);
    setError(null);
    try {
      await contactService.respondRequest(request.id, status);
      setRequests((previous) => previous.filter((item) => item.id !== request.id));
      if (status === 'accepted') {
        await Promise.all([load(), loadFriendStrip()]);
      }
    } catch (respondError) {
      setError(errorMessage(respondError));
    } finally {
      setBusy(request.id, false);
    }
  }

  async function messageFriend(friend: User) {
    if (busyIds.has(friend.id)) return;
    setBusy(friend.id, true);
    try {
      const conversation = await createConversation([friend.id]);
      if (conversation) {
        router.push({ pathname: '/chat/[id]', params: { id: conversation.id } });
      } else {
        setError('Không mở được cuộc trò chuyện. Hãy thử lại.');
      }
    } finally {
      setBusy(friend.id, false);
    }
  }

  async function callFriend(friend: User) {
    if (busyIds.has(friend.id)) return;
    setBusy(friend.id, true);
    try {
      await startOutgoingCall({
        conversationId: friend.id,
        peer: friend,
        kind: 'voice',
        title: friend.displayName,
      });
      router.push('/call/outgoing');
    } catch (callError) {
      setError(errorMessage(callError));
    } finally {
      setBusy(friend.id, false);
    }
  }

  async function handleUnfriend() {
    const person = pendingUnfriend;
    if (!person) return;
    setPendingUnfriend(null);
    setBusy(person.id, true);
    setError(null);
    try {
      await contactService.removeFriend(person.id);
      setFriends((previous) => previous.filter((friend) => friend.id !== person.id));
      await loadFriendStrip();
    } catch (unfriendError) {
      setError(errorMessage(unfriendError));
    } finally {
      setBusy(person.id, false);
    }
  }

  async function cancelOutgoing(request: FriendRequest) {
    const person = request.to;
    setBusy(request.id, true);
    setError(null);
    try {
      await contactService.cancelRequest(person.id);
      setOutgoing((previous) => previous.filter((item) => item.to.id !== person.id));
    } catch (cancelError) {
      setError(errorMessage(cancelError));
    } finally {
      setBusy(request.id, false);
    }
  }

  async function handleBlock() {
    const person = pendingBlock;
    if (!person) return;
    setPendingBlock(null);
    setBusy(person.id, true);
    setError(null);
    try {
      await contactService.block(person.id);
      // Optimistically drop them, then resync from the backend (blocking also
      // ends the friendship/requests, and unblocking will not restore them).
      setFriends((previous) => previous.filter((friend) => friend.id !== person.id));
      setRequests((previous) =>
        previous.filter((request) => request.from.id !== person.id),
      );
      setOutgoing((previous) => previous.filter((request) => request.to.id !== person.id));
      await Promise.all([load(), loadFriendStrip()]);
    } catch (blockError) {
      setError(errorMessage(blockError));
    } finally {
      setBusy(person.id, false);
    }
  }

  return (
    <ScreenContainer scroll contentStyle={styles.scrollContent}>
      <View style={styles.inner}>
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" style={styles.screenTitle}>
            Danh bạ
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tìm kiếm người dùng"
            onPress={() => router.push('/user-search')}
            style={({ pressed }) => [styles.addButton, pressed && styles.dimmed]}
          >
            <UserPlus size={22} color={colors.onLime} />
          </Pressable>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <PillButton label="Thử lại" variant="surface" onPress={() => void load()} />
          </View>
        )}

        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={colors.lime} />
            <Text style={styles.mutedText}>Đang tải danh bạ…</Text>
          </View>
        ) : (
          <>
            {requests.length > 0 && (
              <Card style={styles.requestsCard}>
                <View style={styles.requestsHeader}>
                  <Text style={styles.requestsTitle}>Lời mời kết bạn</Text>
                  <Badge count={requests.length} color="lime" />
                </View>
                {requests.map((request) => {
                  const person = request.from;
                  const busy = busyIds.has(request.id);
                  return (
                    <View key={request.id} style={styles.requestRow}>
                      <Avatar
                        name={person.displayName}
                        color={person.avatarColor}
                        imageUrl={person.avatarUrl}
                        size="md"
                      />
                      <View style={styles.rowCopy}>
                        <Text numberOfLines={1} style={styles.rowTitle}>
                          {person.displayName}
                        </Text>
                        <Text numberOfLines={1} style={styles.rowSubtitle}>
                          {request.mutualCount > 0
                            ? `${request.mutualCount} bạn chung`
                            : `@${person.username}`}
                          {request.createdAt ? ` · ${formatConversationTime(request.createdAt)}` : ''}
                        </Text>
                      </View>
                      <PillButton
                        label="Đồng ý"
                        loading={busy}
                        disabled={busy}
                        onPress={() => void respond(request, 'accepted')}
                      />
                      <CircleButton
                        label={`Từ chối lời mời của ${person.displayName}`}
                        disabled={busy}
                        onPress={() => void respond(request, 'declined')}
                        icon={<X size={18} color={colors.text} />}
                      />
                      <CircleButton
                        label={`Chặn ${person.displayName}`}
                        disabled={busy}
                        onPress={() => setPendingBlock(person)}
                        icon={<UserRoundX size={18} color={colors.coralSoft} />}
                      />
                    </View>
                  );
                })}
              </Card>
            )}

            {outgoing.length > 0 && (
              <Card style={styles.requestsCard}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Lời mời đã gửi"
                  onPress={() => setShowOutgoing((previous) => !previous)}
                  style={styles.requestsHeader}
                >
                  <Text style={styles.requestsTitle}>Lời mời đã gửi</Text>
                  <View style={styles.outgoingHeaderRight}>
                    <Badge count={outgoing.length} color="lime" />
                    <Text style={styles.outgoingToggle}>
                      {showOutgoing ? 'Ẩn' : 'Xem'}
                    </Text>
                  </View>
                </Pressable>
                {showOutgoing &&
                  outgoing.map((request) => {
                    const person = request.to;
                    const busy = busyIds.has(request.id);
                    return (
                      <View key={request.id} style={styles.requestRow}>
                        <Avatar
                          name={person.displayName}
                          color={person.avatarColor}
                          imageUrl={person.avatarUrl}
                          size="md"
                        />
                        <View style={styles.rowCopy}>
                          <Text numberOfLines={1} style={styles.rowTitle}>
                            {person.displayName}
                          </Text>
                          <Text numberOfLines={1} style={styles.rowSubtitle}>
                            {`@${person.username}`}
                            {request.createdAt ? ` · ${formatConversationTime(request.createdAt)}` : ''}
                          </Text>
                        </View>
                        <PillButton
                          label="Huỷ lời mời"
                          variant="surface"
                          loading={busy}
                          disabled={busy}
                          onPress={() => void cancelOutgoing(request)}
                        />
                      </View>
                    );
                  })}
              </Card>
            )}

            {groupList.length > 0 && (
              <Card style={styles.requestsCard}>
                <View style={styles.requestsHeader}>
                  <Text style={styles.requestsTitle}>Nhóm của bạn</Text>
                  <Badge count={groupList.length} color="lime" />
                </View>
                {groupList.map((group) => (
                  <Pressable
                    key={group.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Mở nhóm ${group.name}`}
                    onPress={() =>
                      router.push({ pathname: '/chat/[id]', params: { id: group.id } })
                    }
                    style={({ pressed }) => [styles.requestRow, pressed && styles.pressed]}
                  >
                    <Avatar
                      name={group.name}
                      color={colors.sky}
                      imageUrl={group.avatarUrl ?? undefined}
                      size="md"
                    />
                    <View style={styles.rowCopy}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {group.name}
                      </Text>
                      <Text numberOfLines={1} style={styles.rowSubtitle}>
                        {`${group.memberCount} thành viên${group.myRole === 'owner' ? ' · Trưởng nhóm' : ''}`}
                      </Text>
                    </View>
                    <MessageCircle size={18} color={colors.textMuted} />
                  </Pressable>
                ))}
              </Card>
            )}

            {friends.length === 0 ? (
              <EmptyState
                icon={UserPlus}
                title="Chưa có bạn bè nào"
                description="Tìm kiếm người dùng bằng email hoặc số điện thoại để bắt đầu kết bạn."
                action={
                  <Button
                    label="Tìm bạn bè"
                    icon={<Search size={18} color={colors.onLime} />}
                    onPress={() => router.push('/user-search')}
                  />
                }
              />
            ) : (
              groups.map(([letter, members]) => (
                <View key={letter} style={styles.group}>
                  <Text style={styles.groupLetter}>{letter}</Text>
                  {members.map((friend) => {
                    const status = friendStatus(friend);
                    const busy = busyIds.has(friend.id);
                    return (
                      <View key={friend.id} style={styles.friendRow}>
                        <Avatar
                          name={friend.displayName}
                          color={friend.avatarColor}
                          imageUrl={friend.avatarUrl}
                          size="md"
                          online={friend.isOnline}
                        />
                        <View style={styles.rowCopy}>
                          <Text numberOfLines={1} style={styles.rowTitle}>
                            {friend.displayName}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={[styles.rowSubtitle, status.active && styles.activeStatus]}
                          >
                            {status.text}
                          </Text>
                        </View>
                        <CircleButton
                          label={`Nhắn tin với ${friend.displayName}`}
                          disabled={busy}
                          onPress={() => void messageFriend(friend)}
                          icon={<MessageCircle size={20} color={colors.text} />}
                        />
                        <CircleButton
                          label={`Gọi cho ${friend.displayName}`}
                          disabled={busy}
                          onPress={() => void callFriend(friend)}
                          icon={<Phone size={20} color={colors.lime} />}
                        />
                        <CircleButton
                          label={`Huỷ kết bạn với ${friend.displayName}`}
                          disabled={busy}
                          onPress={() => setPendingUnfriend(friend)}
                          icon={<NotepadText size={18} color={colors.textMuted} />}
                        />
                        <CircleButton
                          label={`Chặn ${friend.displayName}`}
                          disabled={busy}
                          onPress={() => setPendingBlock(friend)}
                          icon={<UserRoundX size={18} color={colors.coralSoft} />}
                        />
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </>
        )}
      </View>
      <ConfirmSheet
        visible={pendingUnfriend !== null}
        title={`Huỷ kết bạn với ${pendingUnfriend?.displayName ?? ''}?`}
        description="Hai người sẽ không còn là bạn bè. Bạn có thể gửi lời mời kết bạn lại sau này."
        confirmLabel="Huỷ kết bạn"
        onCancel={() => setPendingUnfriend(null)}
        onConfirm={() => void handleUnfriend()}
      />
      <ConfirmSheet
        visible={pendingBlock !== null}
        title={`Chặn ${pendingBlock?.displayName ?? ''}?`}
        description="Người này sẽ không thể nhắn tin hay gọi cho bạn. Việc chặn sẽ hủy kết bạn và các lời mời giữa hai người; bỏ chặn sau này cũng không khôi phục lại."
        confirmLabel="Chặn"
        onCancel={() => setPendingBlock(null)}
        onConfirm={() => void handleBlock()}
      />
    </ScreenContainer>
  );
}

function contactDetail(user: User) {
  if (user.email) return user.email;
  if (user.phone) return user.phone;
  return `@${user.username}`;
}

export function UserSearchScreen() {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [results, setResults] = useState<ContactSearchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const [copied, setCopied] = useState(false);
  /** Người đang chờ xác nhận chặn; chặn hủy luôn kết bạn và lời mời. */
  const [pendingBlock, setPendingBlock] = useState<User | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const createConversation = useChatStore((state) => state.createConversation);
  const loadFriendStrip = useChatStore((state) => state.loadFriends);
  const currentUser = useChatStore((state) => state.currentUser);
  const startRealtime = useChatStore((state) => state.startRealtime);

  useEffect(() => startRealtime(), [startRealtime]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    const needle = query.trim();
    if (needle.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setLoading(true);
      contactService
        .searchUsersDetailed(needle)
        .then((found) => {
          if (cancelled) return;
          setResults(found);
          setError(null);
        })
        .catch((searchError: unknown) => {
          if (cancelled) return;
          setResults([]);
          setError(errorMessage(searchError));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const inviteLink = currentUser
    ? `app.link/moi/${currentUser.username}`
    : 'app.link/moi';

  function setBusy(id: string, busy: boolean) {
    setBusyIds((previous) => {
      const next = new Set(previous);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function updateRelationship(userId: string, relationship: FriendRelationship) {
    setResults((previous) =>
      previous?.map((result) =>
        result.user.id === userId ? { ...result, relationship } : result,
      ) ?? previous,
    );
  }

  async function sendRequest(user: User) {
    setBusy(user.id, true);
    setError(null);
    try {
      await contactService.sendRequest(user.id);
      updateRelationship(user.id, 'request_sent');
    } catch (sendError) {
      setError(errorMessage(sendError));
    } finally {
      setBusy(user.id, false);
    }
  }

  async function cancelRequest(user: User) {
    setBusy(user.id, true);
    setError(null);
    try {
      await contactService.cancelRequest(user.id);
      updateRelationship(user.id, 'none');
    } catch (cancelError) {
      setError(errorMessage(cancelError));
    } finally {
      setBusy(user.id, false);
    }
  }

  /** Chặn hủy luôn kết bạn/lời mời nên người bị chặn biến mất khỏi kết quả. */
  async function handleBlock() {
    const person = pendingBlock;
    if (!person) return;
    setPendingBlock(null);
    setBusy(person.id, true);
    setError(null);
    try {
      await contactService.block(person.id);
      setResults((previous) =>
        previous?.filter((result) => result.user.id !== person.id) ?? previous,
      );
    } catch (blockError) {
      setError(errorMessage(blockError));
    } finally {
      setBusy(person.id, false);
    }
  }

  async function respondToRequest(user: User, status: 'accepted' | 'declined') {
    setBusy(user.id, true);
    setError(null);
    try {
      await contactService.respondRequest(user.id, status);
      updateRelationship(user.id, status === 'accepted' ? 'friends' : 'none');
      if (status === 'accepted') {
        void loadFriendStrip();
      }
    } catch (respondError) {
      setError(errorMessage(respondError));
    } finally {
      setBusy(user.id, false);
    }
  }

  async function messageUser(user: User) {
    setBusy(user.id, true);
    try {
      const conversation = await createConversation([user.id]);
      if (conversation) {
        router.push({ pathname: '/chat/[id]', params: { id: conversation.id } });
      } else {
        setError('Không mở được cuộc trò chuyện. Hãy thử lại.');
      }
    } finally {
      setBusy(user.id, false);
    }
  }

  async function copyInviteLink() {
    try {
      await Clipboard.setStringAsync(`https://${inviteLink}`);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Không sao chép được liên kết. Hãy thử lại.');
    }
  }

  function renderAction(result: ContactSearchResult) {
    const { user, relationship } = result;
    const busy = busyIds.has(user.id);
    const blockButton = (
      <CircleButton
        label={`Chặn ${user.displayName}`}
        disabled={busy}
        onPress={() => setPendingBlock(user)}
        icon={<UserRoundX size={16} color={colors.coralSoft} />}
      />
    );
    switch (relationship) {
      case 'friends':
        return (
          <>
            <PillButton
              label="Nhắn tin"
              variant="surface"
              loading={busy}
              disabled={busy}
              onPress={() => void messageUser(user)}
            />
            {blockButton}
          </>
        );
      case 'request_sent':
        return (
          <>
            <PillButton
              label="Đã gửi"
              variant="dim"
              icon={<Check size={15} color={colors.lime} />}
              loading={busy}
              disabled={busy}
              onPress={() => void cancelRequest(user)}
            />
            {blockButton}
          </>
        );
      case 'request_received':
        return (
          <View style={styles.resultActions}>
            <PillButton
              label="Đồng ý"
              loading={busy}
              disabled={busy}
              onPress={() => void respondToRequest(user, 'accepted')}
            />
            <CircleButton
              label={`Từ chối lời mời của ${user.displayName}`}
              disabled={busy}
              onPress={() => void respondToRequest(user, 'declined')}
              icon={<X size={16} color={colors.text} />}
            />
            {blockButton}
          </View>
        );
      default:
        return (
          <>
            <PillButton
              label="Kết bạn"
              icon={<UserPlus size={15} color={colors.onLime} />}
              loading={busy}
              disabled={busy}
              onPress={() => void sendRequest(user)}
            />
            {blockButton}
          </>
        );
    }
  }

  const searched = query.trim().length >= 2;
  const searching = searched && (loading || results === null);
  const noResults = searched && !loading && results !== null && results.length === 0 && !error;
  const hasResults = searched && results !== null && results.length > 0;

  return (
    <ScreenContainer scroll contentStyle={styles.scrollContent}>
      <View style={styles.inner}>
        <View style={styles.searchHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.circleButton, pressed && styles.dimmed]}
          >
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <View style={[styles.searchField, focused && styles.searchFieldFocused]}>
            <Search size={18} color={colors.lime} />
            <TextInput
              accessibilityLabel="Tìm kiếm người dùng"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Tên, email hoặc số điện thoại"
              placeholderTextColor={colors.textMuted}
              returnKeyType="search"
              selectionColor={colors.lime}
              style={styles.searchInput}
              value={query}
              onBlur={() => setFocused(false)}
              onChangeText={setQuery}
              onFocus={() => setFocused(true)}
            />
            {query.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xóa nội dung tìm kiếm"
                onPress={() => setQuery('')}
                style={({ pressed }) => [
                  styles.clearButton,
                  pressed && styles.dimmed,
                ]}
              >
                <X size={15} color={colors.text} />
              </Pressable>
            )}
          </View>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {searching ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={colors.lime} />
            <Text style={styles.mutedText}>Đang tìm kiếm…</Text>
          </View>
        ) : noResults ? (
          <>
            <Text style={styles.resultCount}>0 kết quả</Text>
            <EmptyState
              icon={SearchX}
              title="Không tìm thấy người dùng"
              description="Kiểm tra lại email hoặc số điện thoại. Cũng có thể người này chưa bật “Cho phép tìm tôi”."
            />
            <Card style={styles.inviteCard}>
              <Text style={styles.inviteTitle}>Mời bạn bè sử dụng ứng dụng</Text>
              <Text style={styles.inviteSubtitle}>
                Gửi link mời qua tin nhắn hoặc email.
              </Text>
              <View style={styles.inviteRow}>
                <View style={styles.inviteLink}>
                  <Link2 size={16} color={colors.textMuted} />
                  <Text numberOfLines={1} style={styles.inviteLinkText}>
                    {inviteLink}
                  </Text>
                </View>
                <PillButton
                  label={copied ? 'Đã sao chép' : 'Sao chép'}
                  icon={copied ? <Check size={15} color={colors.onLime} /> : undefined}
                  onPress={() => void copyInviteLink()}
                />
              </View>
            </Card>
          </>
        ) : hasResults && results ? (
          <>
            <Text style={styles.resultCount}>{results.length} kết quả</Text>
            {results.map((result) => (
              <Card key={result.user.id} style={styles.resultCard}>
                <Avatar
                  name={result.user.displayName}
                  color={result.user.avatarColor}
                  imageUrl={result.user.avatarUrl}
                  size="md"
                />
                <View style={styles.rowCopy}>
                  <Text numberOfLines={1} style={styles.rowTitle}>
                    {result.user.displayName}
                  </Text>
                  <Text numberOfLines={1} style={styles.rowSubtitle}>
                    {contactDetail(result.user)}
                  </Text>
                </View>
                {renderAction(result)}
              </Card>
            ))}
            <View style={styles.privacyHint}>
              <Lock size={18} color={colors.textMuted} />
              <Text style={styles.privacyText}>
                Chỉ người dùng cho phép tìm bằng email/số điện thoại mới hiện trong kết quả.
              </Text>
            </View>
          </>
        ) : (
          <EmptyState
            icon={Search}
            title="Tìm kiếm người dùng"
            description="Nhập tên, email hoặc số điện thoại của bạn bè để tìm và gửi lời mời kết bạn."
          />
        )}
      </View>
      <ConfirmSheet
        visible={pendingBlock !== null}
        title={`Chặn ${pendingBlock?.displayName ?? ''}?`}
        description="Người này sẽ không thể nhắn tin hay gọi cho bạn. Việc chặn sẽ hủy kết bạn và các lời mời giữa hai người; bỏ chặn sau này cũng không khôi phục lại."
        confirmLabel="Chặn"
        onCancel={() => setPendingBlock(null)}
        onConfirm={() => void handleBlock()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingTop: spacing.lg, paddingBottom: spacing.xxxl },
  inner: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    gap: spacing.md,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  screenTitle: { ...typography.title, color: colors.text },
  addButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestsCard: { gap: spacing.md, paddingVertical: spacing.lg },
  requestsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  requestsTitle: { ...typography.bodyStrong, color: colors.text },
  outgoingHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  outgoingToggle: { ...typography.caption, color: colors.lime },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  group: { gap: spacing.xs },
  groupLetter: {
    ...typography.label,
    color: colors.lime,
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.sm,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowSubtitle: { ...typography.caption, color: colors.textMuted },
  activeStatus: { color: colors.lime },
  circleButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  pillLime: { backgroundColor: colors.lime },
  pillSurface: { backgroundColor: colors.surface2 },
  pillDim: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  pillLabel: { ...typography.label },
  pillLabelLime: { color: colors.onLime },
  pillLabelLight: { color: colors.text },
  dimmed: { opacity: 0.65 },
  centerState: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
  mutedText: { ...typography.body, color: colors.textMuted },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  errorText: { ...typography.bodySmall, color: colors.coralSoft, flex: 1 },
  searchHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  searchField: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
  },
  searchFieldFocused: { borderColor: colors.lime },
  searchInput: { ...typography.body, color: colors.text, flex: 1, minWidth: 0, paddingVertical: 0 },
  clearButton: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultCount: { ...typography.label, color: colors.textMuted },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  resultActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  privacyHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.xs,
  },
  privacyText: { ...typography.bodySmall, color: colors.textMuted, flex: 1 },
  inviteCard: { gap: spacing.sm },
  inviteTitle: { ...typography.bodyStrong, color: colors.text },
  inviteSubtitle: { ...typography.bodySmall, color: colors.textMuted },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  inviteLink: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    backgroundColor: colors.bg,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
  },
  inviteLinkText: { ...typography.bodySmall, color: colors.textSoft },
  pressed: { opacity: 0.65 },
});
