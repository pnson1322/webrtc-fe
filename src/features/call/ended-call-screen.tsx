import { router } from 'expo-router';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import Video from 'lucide-react-native/icons/video';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, Card } from '@/components/ui';
import { colors, fontFamily, radius, spacing } from '@/theme';

import { formatCallDuration, useCallSessionLifecycle } from './hooks/use-call-timer';
import { dismissCallModal, minimizeToChat } from './navigation';
import { useCallStore } from './store/call-store';

function getEndReasonInfo(reason: string | null): { chip: string; detail: string } {
  switch (reason) {
    case 'busy':
      return {
        chip: 'Người nhận đang bận',
        detail: 'Người nhận hiện đang trong một cuộc gọi khác. Hãy thử gọi lại sau ít phút.',
      };
    case 'unavailable':
      return {
        chip: 'Người nhận không trực tuyến',
        detail: 'Ứng dụng của người nhận chưa mở hoặc đang mất mạng nên không thể đổ chuông.',
      };
    case 'timeout':
      return {
        chip: 'Không có phản hồi',
        detail: 'Cuộc gọi đã hết thời gian đổ chuông 30 giây mà không có ai nghe máy.',
      };
    case 'rejected':
      return {
        chip: 'Cuộc gọi bị từ chối',
        detail: 'Người nhận đã từ chối cuộc gọi này.',
      };
    case 'cancelled':
      return {
        chip: 'Cuộc gọi đã hủy',
        detail: 'Cuộc gọi đã được hủy trước khi kết nối.',
      };
    case 'connection_lost':
      return {
        chip: 'Mất kết nối cuộc gọi',
        detail: 'Đường truyền mạng bị gián đoạn quá lâu nên cuộc gọi đã tự kết thúc.',
      };
    case 'not_friends':
      return {
        chip: 'Chưa kết bạn với người nhận',
        detail: 'Bạn chỉ có thể gọi cho những người đang là bạn bè.',
      };
    case 'already_in_call':
      return {
        chip: 'Đang trong cuộc gọi khác',
        detail: 'Vui lòng kết thúc cuộc gọi hiện tại trước khi bắt đầu cuộc gọi mới.',
      };
    case 'group_not_found':
      return {
        chip: 'Không tìm thấy nhóm',
        detail: 'Nhóm không tồn tại hoặc bạn không còn là thành viên.',
      };
    case 'call_full':
      return {
        chip: 'Cuộc gọi nhóm đã đầy (20/20)',
        detail: 'Cuộc gọi nhóm đã đạt số người tham gia tối đa.',
      };
    case 'not_configured':
      return {
        chip: 'Máy chủ chưa bật gọi nhóm',
        detail: 'Dịch vụ LiveKit chưa được cấu hình trên máy chủ.',
      };
    case 'session_replaced':
      return {
        chip: 'Tài khoản mở trên thiết bị khác',
        detail: 'Phiên cuộc gọi trên máy này đã dừng vì tài khoản vừa kết nối ở thiết bị khác.',
      };
    default:
      return {
        chip: 'Cuộc gọi đã kết thúc',
        detail: 'Cuộc gọi đã được đóng và lưu vào lịch sử trò chuyện.',
      };
  }
}

export function EndedCallScreen() {
  useCallSessionLifecycle('ended');
  const insets = useSafeAreaInsets();

  const lastSummary = useCallStore((s) => s.lastSummary);
  const endReason = useCallStore((s) => s.endReason);
  const peer = useCallStore((s) => s.peer);
  const startOutgoingCall = useCallStore((s) => s.startOutgoingCall);
  const startGroupCall = useCallStore((s) => s.startGroupCall);
  const resetToIdle = useCallStore((s) => s.resetToIdle);

  const peerName = lastSummary?.peerName || peer.displayName || 'Người dùng';
  const avatarColor = lastSummary?.peerAvatarColor || peer.avatarColor || colors.sky;
  const kind = lastSummary?.kind ?? 'voice';
  const isGroup = Boolean(lastSummary?.isGroup);
  const wasConnected = Boolean(lastSummary?.wasConnected && (lastSummary?.durationSec ?? 0) > 0);
  const conversationId = lastSummary?.conversationId ?? '';
  const reasonInfo = getEndReasonInfo(lastSummary?.endReason ?? endReason);

  const kindLabel = isGroup
    ? 'Cuộc gọi nhóm'
    : kind === 'voice'
      ? 'Cuộc gọi thoại'
      : 'Cuộc gọi video';

  const subtitle = wasConnected
    ? `${kindLabel} · ${formatCallDuration(lastSummary?.durationSec ?? 0)}`
    : kindLabel;

  const resolutionLabel = lastSummary?.resolution ?? (kind === 'video' ? 'HD 720p' : 'Opus');
  const transportLabel = (lastSummary?.transport ?? (isGroup ? 'sfu' : 'p2p')).toUpperCase();
  const latencyLabel =
    (lastSummary?.avgLatencyMs ?? 0) > 0 ? `${lastSummary?.avgLatencyMs} ms` : '—';

  const CallAgainIcon = kind === 'video' ? Video : Phone;

  async function handleCallAgain() {
    if (!conversationId) {
      resetToIdle();
      dismissCallModal();
      return;
    }

    resetToIdle();
    if (isGroup) {
      await startGroupCall({
        conversationId,
        title: peerName,
        kind,
      });
      router.replace('/call/group');
      return;
    }

    await startOutgoingCall({
      conversationId,
      peer,
      kind,
      title: peerName,
    });
    router.replace('/call/outgoing');
  }

  function handleMessage() {
    resetToIdle();
    minimizeToChat(conversationId);
  }

  function handleDone() {
    resetToIdle();
    dismissCallModal();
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
        <Text style={styles.chipText}>{reasonInfo.chip}</Text>
      </View>

      <View style={styles.gap32} />

      <Avatar name={peerName} color={avatarColor} size="xl" />
      <View style={styles.gap16} />

      <Text numberOfLines={2} style={styles.name}>
        {peerName}
      </Text>
      <View style={styles.gap4} />
      <Text style={styles.subtitle}>{subtitle}</Text>

      <View style={styles.gap24} />

      {wasConnected ? (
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
      ) : (
        <Card style={styles.infoCard}>
          <Text style={styles.infoText}>{reasonInfo.detail}</Text>
        </Card>
      )}

      <View style={styles.spacer} />

      <View style={styles.actionsRow}>
        {conversationId ? (
          <Button
            label="Gọi lại"
            variant="primary"
            icon={<CallAgainIcon size={20} color={colors.onLime} />}
            onPress={() => void handleCallAgain()}
            style={styles.actionBtn}
          />
        ) : null}
        {conversationId ? (
          <Button
            label="Nhắn tin"
            variant="secondary"
            icon={<MessageCircle size={20} color={colors.text} />}
            onPress={handleMessage}
            style={styles.actionBtn}
          />
        ) : null}
      </View>

      <View style={styles.gap16} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Xong"
        onPress={handleDone}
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
  gap4: { height: 4 },
  spacer: { flex: 1, minHeight: 24 },
  name: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: fontFamily.extraBold,
    letterSpacing: -0.56,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    textAlign: 'center',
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
  infoCard: {
    width: '100%',
    paddingHorizontal: 18,
    paddingVertical: 18,
    alignItems: 'center',
  },
  infoText: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fontFamily.regular,
    color: colors.textSoft,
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
