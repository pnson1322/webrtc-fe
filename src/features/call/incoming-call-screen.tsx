import { router } from 'expo-router';
import Clock from 'lucide-react-native/icons/clock';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import Video from 'lucide-react-native/icons/video';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { callNotificationsService } from '@/services/call-notifications';
import { callRingtoneService } from '@/services/call-ringtone';
import { colors, fontFamily, radius, spacing } from '@/theme';

import { CallAvatarRings, PermissionDeniedModal } from './components';
import { useCallSessionLifecycle } from './hooks/use-call-timer';
import { useCallStore } from './store/call-store';

export function IncomingCallScreen() {
  useCallSessionLifecycle('incoming');
  const insets = useSafeAreaInsets();

  const phase = useCallStore((s) => s.phase);
  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const kind = useCallStore((s) => s.kind);
  const isGroup = useCallStore((s) => s.isGroup);
  const conversationId = useCallStore((s) => s.conversationId);
  const reminderNotice = useCallStore((s) => s.reminderNotice);
  const permissionModalVisible = useCallStore((s) => s.permissionModalVisible);
  const permissionReason = useCallStore((s) => s.permissionReason);

  const acceptIncomingCall = useCallStore((s) => s.acceptIncomingCall);
  const declineIncomingCall = useCallStore((s) => s.declineIncomingCall);
  const setReminderNotice = useCallStore((s) => s.setReminderNotice);
  const closePermissionModal = useCallStore((s) => s.closePermissionModal);

  const glowScale = useSharedValue(0.95);
  useEffect(() => {
    glowScale.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.95, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [glowScale]);

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: glowScale.value }],
  }));

  useEffect(() => {
    if (phase !== 'incoming') return;
    void callRingtoneService.startIncomingRingtone();
    return () => {
      callRingtoneService.stop();
      void callNotificationsService.dismissIncomingCallNotification();
    };
  }, [phase]);

  // Per backend rules, incoming 1:1 and group calls ring for 30 seconds before timing out.
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      const current = useCallStore.getState();
      if (current.phase === 'incoming') {
        void declineIncomingCall().then(() => router.dismissTo('/chats'));
      }
    }, 30_000);
    return () => {
      clearTimeout(timeoutId);
    };
  }, [declineIncomingCall]);

  async function handleAccept(mode: 'video' | 'voice') {
    await acceptIncomingCall(mode);
    const state = useCallStore.getState();
    if (!state.permissionModalVisible) {
      if (isGroup || state.phase === 'group') {
        router.replace('/call/group');
      } else {
        router.replace(mode === 'video' ? '/call/video' : '/call/voice');
      }
    }
  }

  async function handleDecline() {
    await declineIncomingCall();
    router.dismissTo('/chats');
  }

  async function handleQuickChat() {
    await declineIncomingCall();
    router.replace({ pathname: '/chat/[id]', params: { id: conversationId || 'lan-anh' } });
  }

  async function handleRemindLater() {
    const scheduled = await callNotificationsService.scheduleCallbackReminder({
      callerName: title,
      conversationId: conversationId || peer.id,
      kind,
    });
    setReminderNotice(
      scheduled
        ? 'Đã đặt nhắc gọi lại sau 15 phút.'
        : 'Chưa cấp quyền thông báo để đặt lời nhắc.',
    );
    setTimeout(() => {
      setReminderNotice(null);
      void declineIncomingCall().then(() => router.dismissTo('/calls'));
    }, 900);
  }

  const TypeIcon = kind === 'video' ? Video : Phone;

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(52, insets.top + 12),
          paddingBottom: Math.max(36, insets.bottom + 20),
        },
      ]}
    >
      <Animated.View pointerEvents="none" style={[styles.glow, glowStyle]} />

      <View style={styles.typePill}>
        <TypeIcon size={14} color={colors.peach} />
        <Text style={styles.typeText}>
          {kind === 'video' ? 'Cuộc gọi video đến' : 'Cuộc gọi thoại đến'}
        </Text>
      </View>

      <View style={styles.gap52} />

      <CallAvatarRings
        variant="incoming"
        name={title}
        color={peer.avatarColor || colors.peach}
      />

      <View style={styles.gap26} />

      <Text style={styles.callerName}>{title}</Text>
      <View style={styles.gap6} />
      <Text style={styles.subtitle}>
        WebRTC · {kind === 'video' ? 'Video HD' : 'Âm thanh HD'}
      </Text>

      {reminderNotice ? (
        <View style={styles.reminderPill}>
          <Text style={styles.reminderText}>{reminderNotice}</Text>
        </View>
      ) : null}

      <View style={styles.spacer} />

      <View style={styles.quickReplies}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nhắn tin nhanh"
          onPress={() => void handleQuickChat()}
          style={({ pressed }) => [styles.quickButton, pressed && styles.pressed]}
        >
          <MessageCircle size={20} color={colors.textSoft} />
          <Text style={styles.quickLabel}>Nhắn tin</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chỉ nghe thoại"
          onPress={() => void handleAccept('voice')}
          style={({ pressed }) => [styles.quickButton, pressed && styles.pressed]}
        >
          <Phone size={20} color={colors.textSoft} />
          <Text style={styles.quickLabel}>Chỉ nghe</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nhắc tôi sau"
          onPress={handleRemindLater}
          style={({ pressed }) => [styles.quickButton, pressed && styles.pressed]}
        >
          <Clock size={20} color={colors.textSoft} />
          <Text style={styles.quickLabel}>Nhắc tôi sau</Text>
        </Pressable>
      </View>

      <View style={styles.gap26} />

      <View style={styles.answerRow}>
        <Button
          label="Từ chối"
          variant="danger"
          icon={<PhoneOff size={22} color={colors.onLime} />}
          onPress={() => void handleDecline()}
          style={styles.answerBtn}
        />
        <Button
          label="Nghe máy"
          variant="primary"
          icon={<TypeIcon size={22} color={colors.onLime} />}
          onPress={() => void handleAccept(kind)}
          style={styles.answerBtn}
        />
      </View>

      <PermissionDeniedModal
        visible={permissionModalVisible}
        reason={permissionReason}
        onRetry={() => {
          closePermissionModal();
          void handleAccept('video');
        }}
        onContinueVoice={() => {
          closePermissionModal();
          void handleAccept('voice');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
    overflow: 'hidden',
  },
  glow: {
    position: 'absolute',
    top: 140,
    width: 500,
    height: 500,
    borderRadius: 250,
    backgroundColor: 'rgba(255, 184, 107, 0.09)',
  },
  typePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  typeText: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
    color: colors.peach,
  },
  gap52: { height: 44 },
  gap26: { height: 26 },
  gap6: { height: 6 },
  spacer: { flex: 1 },
  callerName: {
    fontSize: 34,
    lineHeight: 40,
    fontFamily: fontFamily.extraBold,
    letterSpacing: -0.68,
    color: colors.text,
  },
  subtitle: {
    fontSize: 15,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  reminderPill: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(200, 245, 66, 0.14)',
    borderWidth: 1,
    borderColor: colors.lime,
  },
  reminderText: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
    color: colors.lime,
  },
  quickReplies: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  quickButton: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickLabel: {
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textSoft,
  },
  answerRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 12,
  },
  answerBtn: {
    flex: 1,
    minHeight: 64,
  },
  pressed: {
    opacity: 0.72,
  },
});
