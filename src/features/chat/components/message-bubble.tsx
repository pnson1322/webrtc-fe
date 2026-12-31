import { Image } from 'expo-image';
import Phone from 'lucide-react-native/icons/phone';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';
import type { Message } from '@/types';

import { formatClockTime, formatDuration } from '../format';
import { VoiceBubble } from './voice-bubble';

interface MessageBubbleProps {
  message: Message;
  isMine: boolean;
  showTail: boolean;
}

function CallLogBubble({ message }: { message: Message }) {
  return (
    <View style={styles.callRow}>
      <View style={styles.callIcon}>
        <Phone size={16} color={colors.sky} />
      </View>
      <View style={styles.callCopy}>
        <Text style={styles.callTitle}>{message.text ?? 'Cuộc gọi'}</Text>
        <Text style={styles.callMeta}>
          {formatClockTime(message.createdAt)}
          {message.durationSec ? ` · ${formatDuration(message.durationSec)}` : ''}
        </Text>
      </View>
      <View style={styles.callAgain}>
        <Text style={styles.callAgainLabel}>Gọi lại</Text>
      </View>
    </View>
  );
}

export function MessageBubble({ message, isMine, showTail }: MessageBubbleProps) {
  if (message.type === 'call_log') {
    return (
      <View style={styles.dayless}>
        <CallLogBubble message={message} />
      </View>
    );
  }

  return (
    <View style={[styles.container, isMine ? styles.containerMine : styles.containerTheirs]}>
      <View
        style={[
          styles.bubble,
          isMine ? styles.bubbleMine : styles.bubbleTheirs,
          !showTail && (isMine ? styles.tailMine : styles.tailTheirs),
          message.type === 'image' && styles.bubbleMedia,
        ]}
      >
        {message.type === 'text' && (
          <Text style={[styles.text, isMine && styles.textMine]}>{message.text}</Text>
        )}
        {message.type === 'image' &&
          (message.mediaUrl ? (
            <Image source={message.mediaUrl} style={styles.image} contentFit="cover" />
          ) : (
            <View
              style={[styles.image, { backgroundColor: message.mediaColor ?? colors.lilac }]}
              accessible
              accessibilityLabel="Ảnh đã gửi"
            />
          ))}
        {message.type === 'voice' && (
          <VoiceBubble durationSec={message.durationSec ?? 0} isMine={isMine} />
        )}
        {message.status === 'failed' && <Text style={styles.failed}>Gửi thất bại</Text>}
      </View>
      {isMine && message.status === 'seen' && (
        <Text style={styles.seen}>Đã xem {formatClockTime(message.createdAt)}</Text>
      )}
    </View>
  );
}

/** Date separator between message groups. */
export function DaySeparator({ day }: { day: string }) {
  return (
    <View style={styles.day}>
      <Text style={styles.dayLabel}>{day}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4, maxWidth: '82%' },
  containerMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  containerTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { paddingHorizontal: spacing.lg, paddingVertical: 10, borderRadius: radius.lg },
  bubbleTheirs: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg },
  bubbleMine: { backgroundColor: colors.lime },
  tailMine: { borderBottomRightRadius: radius.sm },
  tailTheirs: { borderBottomLeftRadius: radius.sm },
  bubbleMedia: { padding: 4, overflow: 'hidden' },
  text: { ...typography.body, color: colors.text },
  textMine: { color: colors.onLime },
  image: { width: 220, height: 160, maxWidth: '100%', borderRadius: radius.md },
  failed: { ...typography.caption, color: colors.coral, marginTop: 2 },
  seen: { ...typography.caption, color: colors.textMuted },
  dayless: { alignSelf: 'stretch' },
  day: { alignItems: 'center', paddingVertical: spacing.sm },
  dayLabel: {
    ...typography.caption,
    color: colors.textMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  callRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  callIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(124, 196, 255, 0.16)',
  },
  callCopy: { flex: 1, minWidth: 0, gap: 2 },
  callTitle: { ...typography.bodyStrong, color: colors.text },
  callMeta: { ...typography.caption, color: colors.textMuted },
  callAgain: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  callAgainLabel: { ...typography.caption, color: colors.text },
});
