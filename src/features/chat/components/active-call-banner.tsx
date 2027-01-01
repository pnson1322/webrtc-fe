import { router } from 'expo-router';
import Phone from 'lucide-react-native/icons/phone';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useCallStore } from '@/features/call/store/call-store';
import { colors, fontFamily, radius, spacing, typography } from '@/theme';
import type { Conversation } from '@/types';

import { formatCallDuration } from '../format';

interface ActiveCallBannerProps {
  conversation: Conversation;
}

function useElapsedSeconds(startedAt: string, active: boolean, liveSeconds: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  if (active) return liveSeconds;
  return Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
}

/** Lime banner shown when a group call is already running in the inbox. */
export function ActiveCallBanner({ conversation }: ActiveCallBannerProps) {
  const call = conversation.activeCall;
  const joinGroupCall = useCallStore((state) => state.startGroupCall);
  const activeConversationId = useCallStore((state) => state.conversationId);
  const participants = useCallStore((state) => state.participants);
  const durationSec = useCallStore((state) => state.durationSec);
  const phase = useCallStore((state) => state.phase);

  const isThisCall =
    Boolean(call) &&
    phase !== 'idle' &&
    phase !== 'ended' &&
    activeConversationId === conversation.id;
  const elapsed = useElapsedSeconds(call?.startedAt ?? '', isThisCall, durationSec);
  if (!call) return null;
  const count = isThisCall ? participants.length : call.participantCount;

  async function handleJoin() {
    await joinGroupCall({
      conversationId: conversation.id,
      title: conversation.title,
      kind: call?.kind,
    });
    router.push('/call/group');
  }

  return (
    <View style={styles.banner}>
      <View style={styles.icon}>
        <Phone size={18} color={colors.onLime} />
      </View>
      <View style={styles.copy}>
        <Text numberOfLines={1} style={styles.title}>
          {conversation.title} đang gọi
        </Text>
        <Text numberOfLines={1} style={styles.subtitle}>
          {count} người tham gia · {formatCallDuration(elapsed)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tham gia cuộc gọi ${conversation.title}`}
        onPress={() => void handleJoin()}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <Text style={styles.actionLabel}>Tham gia</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.lime,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(18, 20, 10, 0.14)',
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...typography.bodyStrong, color: colors.onLime },
  subtitle: { ...typography.caption, color: colors.onLime, opacity: 0.75 },
  action: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.onLime,
  },
  actionLabel: { ...typography.label, fontFamily: fontFamily.bold, color: colors.text },
  pressed: { opacity: 0.75 },
});
