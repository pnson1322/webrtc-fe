import { router } from 'expo-router';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import Star from 'lucide-react-native/icons/star';
import Video from 'lucide-react-native/icons/video';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, Card } from '@/components/ui';
import { CallSocketError, getCallSocketErrorMessage } from '@/services/calls-socket';
import { colors, fontFamily, radius, spacing } from '@/theme';

import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { useCallStore } from './store/call-store';
import { CALL_FEEDBACK_TAGS } from './types';

export function EndedCallScreen() {
  useCallSessionLifecycle('ended');
  const insets = useSafeAreaInsets();

  const lastSummary = useCallStore((s) => s.lastSummary);
  const peer = useCallStore((s) => s.peer);
  const feedbackStars = useCallStore((s) => s.feedbackStars);
  const feedbackTags = useCallStore((s) => s.feedbackTags);
  const feedbackSubmitted = useCallStore((s) => s.feedbackSubmitted);

  const setFeedbackStars = useCallStore((s) => s.setFeedbackStars);
  const toggleFeedbackTag = useCallStore((s) => s.toggleFeedbackTag);
  const submitFeedback = useCallStore((s) => s.submitFeedback);
  const startOutgoingCall = useCallStore((s) => s.startOutgoingCall);
  const startGroupCall = useCallStore((s) => s.startGroupCall);
  const [callAgainError, setCallAgainError] = useState<string | null>(null);

  const peerName = lastSummary?.peerName ?? peer.displayName;
  const avatarColor = lastSummary?.peerAvatarColor ?? peer.avatarColor ?? colors.sky;
  const kindLabel =
    lastSummary?.isGroup
      ? 'Cuộc gọi nhóm'
      : lastSummary?.kind === 'voice'
        ? 'Cuộc gọi thoại'
        : 'Cuộc gọi video';
  const durationLabel = formatCallDuration(lastSummary?.durationSec ?? 768);
  const resolutionLabel = lastSummary?.resolution ?? 'HD 720p';
  const transportLabel = (lastSummary?.transport ?? 'p2p').toUpperCase();
  const latencyLabel = `${lastSummary?.avgLatencyMs ?? 48} ms`;
  const conversationId = lastSummary?.conversationId ?? 'lan-anh';

  async function handleCallAgain() {
    setCallAgainError(null);
    try {
      if (lastSummary?.isGroup) {
        await startGroupCall({
          conversationId,
          title: peerName,
        });
        router.replace('/call/group');
        return;
      }

      await startOutgoingCall({
        conversationId,
        peer,
        kind: lastSummary?.kind ?? 'video',
        isGroup: false,
        title: peerName,
      });
      router.replace('/call/outgoing');
    } catch (error) {
      if (error instanceof CallSocketError) {
        setCallAgainError(getCallSocketErrorMessage(error.code));
      } else if (error instanceof Error) {
        setCallAgainError(error.message);
      } else {
        setCallAgainError('Unable to start the call.');
      }
    }
  }

  async function handleDone() {
    if (!feedbackSubmitted) {
      await submitFeedback();
    }
    router.dismissTo('/calls');
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: Math.max(52, insets.top + 12),
          paddingBottom: Math.max(30, insets.bottom + 18),
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.chip}>
        <PhoneOff size={14} color={colors.coralSoft} />
        <Text style={styles.chipText}>Cuộc gọi đã kết thúc</Text>
      </View>

      <View style={styles.gap32} />

      <Avatar name={peerName} color={avatarColor} size="xl" />
      <View style={styles.gap16} />

      <Text style={styles.name}>{peerName}</Text>
      <View style={styles.gap4} />
      <Text style={styles.subtitle}>
        {kindLabel} · {durationLabel}
      </Text>

      <View style={styles.gap24} />

      <Card style={styles.statsCard}>
        <View style={[styles.statCol, styles.statDivider]}>
          <Text style={styles.statValue}>{resolutionLabel}</Text>
          <Text style={styles.statLabel}>Chất lượng</Text>
        </View>
        <View style={[styles.statCol, styles.statDivider]}>
          <Text style={[styles.statValue, { color: colors.lime }]}>{transportLabel}</Text>
          <Text style={styles.statLabel}>Kết nối</Text>
        </View>
        <View style={styles.statCol}>
          <Text style={styles.statValue}>{latencyLabel}</Text>
          <Text style={styles.statLabel}>Độ trễ TB</Text>
        </View>
      </Card>

      <View style={styles.gap12} />

      <Card style={styles.ratingCard}>
        <Text style={styles.ratingTitle}>Chất lượng cuộc gọi thế nào?</Text>

        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= feedbackStars;
            return (
              <Pressable
                key={star}
                accessibilityRole="button"
                accessibilityLabel={`Đánh giá ${star} sao`}
                onPress={() => setFeedbackStars(star)}
                style={({ pressed }) => [styles.starBtn, pressed && styles.pressed]}
              >
                <Star
                  size={30}
                  color={active ? colors.lime : colors.border}
                  fill={active ? colors.lime : 'transparent'}
                />
              </Pressable>
            );
          })}
        </View>

        <View style={styles.tagsWrap}>
          {CALL_FEEDBACK_TAGS.map((tag) => {
            const active = feedbackTags.includes(tag);
            return (
              <Pressable
                key={tag}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => toggleFeedbackTag(tag)}
                style={({ pressed }) => [
                  styles.tag,
                  active && styles.tagActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.tagText, active && styles.tagTextActive]}>{tag}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <View style={styles.spacer} />

      {callAgainError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{callAgainError}</Text>
        </View>
      ) : null}

      <View style={styles.actionsRow}>
        <Button
          label="Gọi lại"
          variant="primary"
          icon={<Video size={20} color={colors.onLime} />}
          onPress={() => void handleCallAgain()}
          style={styles.actionBtn}
        />
        <Button
          label="Nhắn tin"
          variant="secondary"
          icon={<MessageCircle size={20} color={colors.text} />}
          onPress={() =>
            router.replace({ pathname: '/chat/[id]', params: { id: conversationId } })
          }
          style={styles.actionBtn}
        />
      </View>

      <View style={styles.gap16} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Xong"
        onPress={() => void handleDone()}
        style={({ pressed }) => [styles.doneBtn, pressed && styles.pressed]}
      >
        <Text style={styles.doneText}>Xong</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  chipText: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
    color: colors.coralSoft,
  },
  gap32: { height: 28 },
  gap24: { height: 24 },
  gap16: { height: 16 },
  gap12: { height: 12 },
  gap4: { height: 4 },
  spacer: { flex: 1, minHeight: 24 },
  name: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: fontFamily.extraBold,
    letterSpacing: -0.56,
    color: colors.text,
  },
  subtitle: {
    fontSize: 15,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  statsCard: {
    width: '100%',
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 16,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  statValue: {
    fontSize: 17,
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  ratingCard: {
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 18,
    alignItems: 'center',
    gap: 14,
  },
  ratingTitle: {
    fontSize: 15,
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  starBtn: {
    padding: 2,
  },
  tagsWrap: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  tag: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagActive: {
    backgroundColor: 'rgba(200, 245, 66, 0.14)',
    borderWidth: 1,
    borderColor: colors.lime,
  },
  tagText: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
    color: colors.textSoft,
  },
  tagTextActive: {
    color: colors.lime,
  },
  errorBanner: {
    width: '100%',
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 106, 85, 0.16)',
    borderWidth: 1,
    borderColor: colors.coralSoft,
  },
  errorText: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
    color: colors.coralSoft,
    textAlign: 'center',
  },
  actionsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    minHeight: 56,
  },
  doneBtn: {
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  doneText: {
    fontSize: 15,
    fontFamily: fontFamily.bold,
    color: colors.textSoft,
  },
  pressed: {
    opacity: 0.72,
  },
});
