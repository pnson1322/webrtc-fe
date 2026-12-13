import { router } from 'expo-router';
import Phone from 'lucide-react-native/icons/phone';
import PhoneIncoming from 'lucide-react-native/icons/phone-incoming';
import PhoneOutgoing from 'lucide-react-native/icons/phone-outgoing';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import Users from 'lucide-react-native/icons/users';
import Video from 'lucide-react-native/icons/video';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Button,
  Card,
  Chip,
  Header,
  ListRow,
  ScreenContainer,
} from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { formatCallDuration } from '@/features/call/hooks/use-call-timer';
import { useCallStore } from '@/features/call/store/call-store';
import { lanAnh, thuHa } from '@/mocks';
import { isRealCallBackendActive } from '@/services/call';
import { callsApi, type BackendGroupDto } from '@/services/calls-api';
import {
  CallSocketError,
  callsSocketClient,
  getCallSocketErrorMessage,
} from '@/services/calls-socket';
import { colors, radius, spacing, typography } from '@/theme';
import type { CallKind, User } from '@/types';

export function CallsScreen() {
  const { user: currentUser } = useAuth();
  const callHistory = useCallStore((s) => s.callHistory);
  const refreshCallHistory = useCallStore((s) => s.refreshCallHistory);
  const startOutgoingCall = useCallStore((s) => s.startOutgoingCall);
  const simulateIncomingCall = useCallStore((s) => s.simulateIncomingCall);
  const startGroupCall = useCallStore((s) => s.startGroupCall);

  const isRealBackend = isRealCallBackendActive();
  const [friends, setFriends] = useState<User[]>([]);
  const [groups, setGroups] = useState<BackendGroupDto[]>([]);
  const [socketConnected, setSocketConnected] = useState(callsSocketClient.isConnected());
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);

  const loadDirectoryAndHistory = useCallback(async () => {
    setCallError(null);
    if (isRealBackend) {
      setLoadingDirectory(true);
      try {
        const [friendList, groupList] = await Promise.all([
          callsApi.listFriends(),
          callsApi.listGroups(),
        ]);
        setFriends(friendList);
        setGroups(groupList);
      } catch (error) {
        setCallError(
          error instanceof Error ? error.message : 'Failed to load friends and groups.',
        );
      } finally {
        setLoadingDirectory(false);
      }
    }
    await refreshCallHistory().catch(() => {});
  }, [isRealBackend, refreshCallHistory]);

  useEffect(() => {
    let active = true;
    async function syncOnMount() {
      if (isRealBackend) {
        try {
          const [friendList, groupList] = await Promise.all([
            callsApi.listFriends(),
            callsApi.listGroups(),
          ]);
          if (active) {
            setFriends(friendList);
            setGroups(groupList);
          }
        } catch (error) {
          if (active) {
            setCallError(
              error instanceof Error ? error.message : 'Failed to load friends and groups.',
            );
          }
        }
      }
      await refreshCallHistory().catch(() => {});
    }
    void syncOnMount();
    return () => {
      active = false;
    };
  }, [isRealBackend, refreshCallHistory]);

  useEffect(() => {
    if (!isRealBackend) return;
    const unsubConnect = callsSocketClient.onConnect(() => setSocketConnected(true));
    const unsubDisconnect = callsSocketClient.onDisconnect(() => setSocketConnected(false));
    return () => {
      unsubConnect();
      unsubDisconnect();
    };
  }, [isRealBackend]);

  function formatError(error: unknown): string {
    if (error instanceof CallSocketError) {
      return getCallSocketErrorMessage(error.code);
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Unable to start the call.';
  }

  async function handleRealDirectCall(friend: User, kind: CallKind) {
    setCallError(null);
    try {
      await startOutgoingCall({
        conversationId: friend.id,
        peer: friend,
        kind,
        selfUser: currentUser ?? undefined,
      });
      router.push('/call/outgoing');
    } catch (error) {
      setCallError(formatError(error));
    }
  }

  async function handleRealGroupCall(group: BackendGroupDto) {
    setCallError(null);
    try {
      await startGroupCall({
        conversationId: group.id,
        title: group.name,
        selfUser: currentUser ?? undefined,
      });
      router.push('/call/group');
    } catch (error) {
      setCallError(formatError(error));
    }
  }

  async function handleMockOutgoing() {
    await startOutgoingCall({
      conversationId: 'lan-anh',
      peer: { ...lanAnh, avatarColor: colors.sky },
      kind: 'voice',
    });
    router.push('/call/outgoing');
  }

  function handleMockIncoming() {
    simulateIncomingCall({
      conversationId: 'thu-ha',
      peer: { ...thuHa, avatarColor: colors.peach },
      kind: 'video',
    });
    router.push('/call/incoming');
  }

  async function handleMockGroup() {
    await startGroupCall({
      conversationId: 'du-an-q4',
      title: 'Nhóm Dự án Q4',
    });
    router.push('/call/group');
  }

  return (
    <ScreenContainer scroll contentStyle={styles.content}>
      <Header
        title="Calls"
        right={
          <View style={styles.headerRight}>
            <Chip
              label={
                isRealBackend
                  ? socketConnected
                    ? 'Live · Connected'
                    : 'Live · Connecting'
                  : 'Demo'
              }
            />
            {isRealBackend ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Refresh calls"
                onPress={() => void loadDirectoryAndHistory()}
                style={({ pressed }) => [styles.iconAction, pressed && styles.pressed]}
              >
                <RefreshCw size={16} color={colors.text} />
              </Pressable>
            ) : null}
          </View>
        }
      />

      {callError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{callError}</Text>
        </View>
      ) : null}

      {isRealBackend ? (
        <>
          <Text style={styles.sectionTitle}>
            Friends ({friends.length}){loadingDirectory ? ' · Loading...' : ''}
          </Text>
          <Card>
            {friends.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text style={styles.emptyText}>No accepted friends found.</Text>
              </View>
            ) : (
              friends.map((friend, index) => (
                <ListRow
                  key={friend.id}
                  title={friend.displayName}
                  subtitle={`@${friend.username}`}
                  leading={
                    <Avatar name={friend.displayName} color={friend.avatarColor} size="md" />
                  }
                  divider={index < friends.length - 1}
                >
                  <View style={styles.callActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Voice call ${friend.displayName}`}
                      onPress={() => void handleRealDirectCall(friend, 'voice')}
                      style={({ pressed }) => [styles.callIconBtn, pressed && styles.pressed]}
                    >
                      <Phone size={18} color={colors.lime} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Video call ${friend.displayName}`}
                      onPress={() => void handleRealDirectCall(friend, 'video')}
                      style={({ pressed }) => [styles.callIconBtn, pressed && styles.pressed]}
                    >
                      <Video size={18} color={colors.lime} />
                    </Pressable>
                  </View>
                </ListRow>
              ))
            )}
          </Card>

          <Text style={styles.sectionTitle}>Groups ({groups.length})</Text>
          <Card>
            {groups.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text style={styles.emptyText}>No groups found.</Text>
              </View>
            ) : (
              groups.map((group, index) => (
                <ListRow
                  key={group.id}
                  title={group.name}
                  subtitle="LiveKit SFU Group Call"
                  leading={<Avatar name={group.name} color={colors.mint} size="md" />}
                  divider={index < groups.length - 1}
                  onPress={() => void handleRealGroupCall(group)}
                >
                  <View style={styles.callIconBtn}>
                    <Users size={18} color={colors.lime} />
                  </View>
                </ListRow>
              ))
            )}
          </Card>
        </>
      ) : (
        <View style={styles.quickActions}>
          <Button
            label="Cuộc gọi đi"
            icon={<PhoneOutgoing size={18} color={colors.onLime} />}
            onPress={() => void handleMockOutgoing()}
          />
          <View style={styles.quickRow}>
            <Button
              label="Cuộc gọi đến"
              variant="secondary"
              icon={<PhoneIncoming size={18} color={colors.text} />}
              onPress={handleMockIncoming}
              style={styles.halfBtn}
            />
            <Button
              label="Cuộc gọi nhóm"
              variant="secondary"
              icon={<Users size={18} color={colors.text} />}
              onPress={() => void handleMockGroup()}
              style={styles.halfBtn}
            />
          </View>
        </View>
      )}

      <Text style={styles.sectionTitle}>Recent History</Text>

      <Card>
        {callHistory.length === 0 ? (
          <View style={styles.emptyRow}>
            <Text style={styles.emptyText}>No recent calls yet.</Text>
          </View>
        ) : (
          callHistory.map((call, index) => {
            const Icon = call.kind === 'video' ? Video : Phone;
            const title = 'groupId' in call.peer ? call.peer.title : call.peer.displayName;
            const avatarColor = 'groupId' in call.peer ? colors.mint : call.peer.avatarColor;
            const directionLabel = call.direction === 'incoming' ? 'Incoming' : 'Outgoing';
            const durationLabel =
              call.durationSec > 0
                ? ` · ${formatCallDuration(call.durationSec)}`
                : ` · ${call.status}`;
            const qualityLabel = call.quality
              ? ` · ${call.quality.transport.toUpperCase()}`
              : '';

            return (
              <ListRow
                key={call.id}
                title={title}
                subtitle={`${directionLabel}${durationLabel}${qualityLabel}`}
                leading={<Avatar name={title} color={avatarColor} size="md" />}
                divider={index < callHistory.length - 1}
                onPress={() => {
                  if ('groupId' in call.peer) {
                    if (isRealBackend) {
                      void handleRealGroupCall({
                        id: call.peer.groupId,
                        name: call.peer.title,
                        createdAt: call.startedAt,
                      });
                    } else {
                      void handleMockGroup();
                    }
                  } else if (isRealBackend) {
                    void handleRealDirectCall(call.peer, call.kind);
                  } else {
                    void startOutgoingCall({
                      conversationId: call.peer.id,
                      peer: call.peer,
                      kind: call.kind,
                    }).then(() => router.push('/call/outgoing'));
                  }
                }}
              >
                <Icon color={colors.lime} size={20} />
              </ListRow>
            );
          })
        )}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconAction: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 106, 85, 0.16)',
    borderWidth: 1,
    borderColor: colors.coralSoft,
  },
  errorText: {
    ...typography.caption,
    color: colors.coralSoft,
  },
  callActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  callIconBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.textMuted,
  },
  quickActions: {
    gap: spacing.sm,
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  halfBtn: {
    flex: 1,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.72,
  },
});
