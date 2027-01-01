import { router, useFocusEffect } from 'expo-router';
import Phone from 'lucide-react-native/icons/phone';
import PhoneIncoming from 'lucide-react-native/icons/phone-incoming';
import PhoneMissed from 'lucide-react-native/icons/phone-missed';
import PhoneOutgoing from 'lucide-react-native/icons/phone-outgoing';
import Users from 'lucide-react-native/icons/users';
import Video from 'lucide-react-native/icons/video';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Avatar, Button, EmptyState, ScreenContainer } from '@/components/ui';
import { formatCallDuration } from '@/features/call/hooks/use-call-timer';
import { useCallStore } from '@/features/call/store/call-store';
import { contentMaxWidth } from '@/features/chat/layout';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';
import type { CallLog } from '@/types';

type CallFilter = 'all' | 'missed';

function isMissedCall(call: CallLog) {
  return (
    call.direction === 'incoming' && (call.status === 'missed' || call.status === 'no_answer')
  );
}

/** "10:30" today, "Hôm qua 10:30" exactly one day ago, otherwise "10/12 10:30". */
function formatCallTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  const clock = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (days <= 0) return clock;
  if (days === 1) return `Hôm qua ${clock}`;
  return `${date.getDate()}/${date.getMonth() + 1} ${clock}`;
}

function statusLabel(call: CallLog) {
  const kindLabel = call.isGroup ? 'Cuộc gọi nhóm' : call.kind === 'video' ? 'Cuộc gọi video' : 'Cuộc gọi thoại';
  switch (call.status) {
    case 'missed':
      return `${kindLabel} nhỡ`;
    case 'no_answer':
      return call.direction === 'incoming' ? 'Cuộc gọi nhỡ' : 'Không trả lời';
    case 'declined':
      return call.direction === 'incoming' ? 'Đã từ chối' : 'Bị từ chối';
    default:
      return call.direction === 'incoming' ? 'Cuộc gọi đến' : 'Cuộc gọi đi';
  }
}

function DirectionIcon({ call }: { call: CallLog }) {
  const missed = isMissedCall(call);
  if (missed) return <PhoneMissed size={16} color={colors.coralSoft} />;
  if (call.status === 'declined') return <PhoneMissed size={16} color={colors.coralSoft} />;
  const Icon = call.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
  return <Icon size={16} color={colors.lime} />;
}

export function CallsScreen() {
  const callHistory = useCallStore((state) => state.callHistory);
  const refreshCallHistory = useCallStore((state) => state.refreshCallHistory);
  const startOutgoingCall = useCallStore((state) => state.startOutgoingCall);
  const startGroupCall = useCallStore((state) => state.startGroupCall);
  const phase = useCallStore((state) => state.phase);

  const [filter, setFilter] = useState<CallFilter>('all');
  const [loading, setLoading] = useState(true);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const previousPhase = useRef(phase);

  const refresh = useCallback(async () => {
    try {
      await refreshCallHistory();
    } catch {
      // The store keeps the last known history when the refresh fails.
    } finally {
      setLoading(false);
    }
  }, [refreshCallHistory]);

  // Refresh on mount and whenever the tab regains focus (e.g. after a call).
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // A call that just ended appends a log server-side; reload once it finishes.
  useEffect(() => {
    const ended = phase === 'ended' && previousPhase.current !== 'ended';
    previousPhase.current = phase;
    if (ended) void refresh();
  }, [phase, refresh]);

  const sorted = useMemo(
    () => [...callHistory].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [callHistory],
  );
  const missedCount = useMemo(() => sorted.filter(isMissedCall).length, [sorted]);
  const visible = useMemo(
    () => (filter === 'missed' ? sorted.filter(isMissedCall) : sorted),
    [filter, sorted],
  );

  function setBusy(id: string, busy: boolean) {
    setBusyIds((previous) => {
      const next = new Set(previous);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function callBack(call: CallLog) {
    if (busyIds.has(call.id)) return;
    setBusy(call.id, true);
    try {
      if ('groupId' in call.peer) {
        await startGroupCall({
          conversationId: call.peer.groupId,
          title: call.peer.title,
          kind: call.kind,
        });
        router.push('/call/group');
      } else {
        await startOutgoingCall({
          conversationId: call.peer.id,
          peer: call.peer,
          kind: call.kind,
          title: call.peer.displayName,
        });
        router.push('/call/outgoing');
      }
    } catch {
      // The call store surfaces failures on the outgoing screen.
    } finally {
      setBusy(call.id, false);
    }
  }

  const missed = filter === 'missed';

  return (
    <ScreenContainer scroll contentStyle={styles.scrollContent}>
      <View style={styles.inner}>
        <Text accessibilityRole="header" style={styles.screenTitle}>
          Cuộc gọi
        </Text>

        <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Lọc cuộc gọi">
          <Pressable
            accessibilityRole="tab"
            aria-selected={filter === 'all'}
            onPress={() => setFilter('all')}
            style={({ pressed }) => [
              styles.tab,
              filter === 'all' && styles.tabSelected,
              pressed && styles.dimmed,
            ]}
          >
            <Text style={[styles.tabLabel, filter === 'all' && styles.tabLabelSelected]}>
              Tất cả
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            aria-selected={filter === 'missed'}
            onPress={() => setFilter('missed')}
            style={({ pressed }) => [
              styles.tab,
              filter === 'missed' && styles.tabSelected,
              pressed && styles.dimmed,
            ]}
          >
            <Text style={[styles.tabLabel, filter === 'missed' && styles.tabLabelSelected]}>
              Gọi nhỡ
            </Text>
            {missedCount > 0 && (
              <View style={styles.missedBadge}>
                <Text style={styles.missedBadgeText}>{missedCount > 99 ? '99+' : missedCount}</Text>
              </View>
            )}
          </Pressable>
        </View>

        {loading && sorted.length === 0 ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={colors.lime} />
            <Text style={styles.mutedText}>Đang tải lịch sử cuộc gọi…</Text>
          </View>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={missed ? PhoneMissed : Phone}
            title={missed ? 'Không có cuộc gọi nhỡ nào' : 'Chưa có cuộc gọi nào'}
            description={
              missed
                ? 'Bạn không bỏ lỡ cuộc gọi nào. Các cuộc gọi nhỡ sẽ hiện ở đây.'
                : 'Các cuộc gọi thoại, gọi video và gọi nhóm của bạn sẽ hiện ở đây.'
            }
            action={
              <Button
                label="Gọi cho bạn bè"
                icon={<Phone size={18} color={colors.onLime} />}
                onPress={() => router.push('/contacts')}
              />
            }
          />
        ) : (
          <View style={styles.list}>
            {visible.map((call) => {
              const title = 'groupId' in call.peer ? call.peer.title : call.peer.displayName;
              const avatarColor = 'groupId' in call.peer ? colors.mint : call.peer.avatarColor;
              const missedCall = isMissedCall(call);
              const time = formatCallTime(call.startedAt);
              const duration =
                call.status === 'completed' && call.durationSec > 0
                  ? formatCallDuration(call.durationSec)
                  : null;
              const subtitle = [statusLabel(call), duration, time].filter(Boolean).join(' · ');
              const KindIcon = call.kind === 'video' ? Video : Phone;
              const busy = busyIds.has(call.id);

              return (
                <Pressable
                  key={call.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Gọi lại cho ${title}`}
                  aria-disabled={busy}
                  disabled={busy}
                  onPress={() => void callBack(call)}
                  style={({ pressed }) => [styles.row, pressed && styles.dimmed]}
                >
                  <Avatar
                    name={title}
                    color={avatarColor}
                    imageUrl={'groupId' in call.peer ? undefined : call.peer.avatarUrl}
                    size="md"
                  />
                  <View style={styles.rowCopy}>
                    <Text
                      numberOfLines={1}
                      style={[styles.rowTitle, missedCall && styles.missedTitle]}
                    >
                      {title}
                    </Text>
                    <View style={styles.subtitleRow}>
                      <DirectionIcon call={call} />
                      {call.isGroup && <Users size={14} color={colors.textMuted} />}
                      <Text
                        numberOfLines={1}
                        style={[styles.rowSubtitle, missedCall && styles.missedSubtitle]}
                      >
                        {subtitle}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.kindBubble}>
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.lime} />
                    ) : (
                      <KindIcon size={20} color={missedCall ? colors.coralSoft : colors.lime} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingTop: spacing.lg, paddingBottom: spacing.xxxl },
  inner: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    gap: spacing.lg,
  },
  screenTitle: { ...typography.title, color: colors.text },
  tabs: { flexDirection: 'row', gap: spacing.sm },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  tabSelected: { backgroundColor: colors.text },
  tabLabel: { ...typography.link, color: colors.textMuted },
  tabLabelSelected: { color: colors.bg },
  missedBadge: {
    minWidth: 22,
    minHeight: 22,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missedBadgeText: { ...typography.label, color: colors.onLime },
  list: { gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 72,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  missedTitle: { color: colors.coralSoft },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rowSubtitle: { ...typography.caption, color: colors.textMuted, flexShrink: 1 },
  missedSubtitle: { color: colors.coralSoft },
  kindBubble: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  centerState: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
  mutedText: { ...typography.body, color: colors.textMuted },
  dimmed: { opacity: 0.65 },
});
