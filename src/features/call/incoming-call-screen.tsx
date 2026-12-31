import { router } from 'expo-router';
import Clock from 'lucide-react-native/icons/clock';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import Users from 'lucide-react-native/icons/users';
import Video from 'lucide-react-native/icons/video';
import { useEffect, useRef } from 'react';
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
import { dismissCallModal, minimizeToChat } from './navigation';
import { useCallStore } from './store/call-store';

export function IncomingCallScreen() {
  useCallSessionLifecycle('incoming');
  const insets = useSafeAreaInsets();
  const reminderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const phase = useCallStore((s) => s.phase);
  const busyAction = useCallStore((s) => s.busyAction);
  const title = useCallStore((s) => s.title);
  const peer = useCallStore((s) => s.peer);
  const kind = useCallStore((s) => s.kind);
  const isGroup = useCallStore((s) => s.isGroup);
  const conversationId = useCallStore((s) => s.conversationId);
  const reminderNotice = useCallStore((s) => s.reminderNotice);
  const permissionState = useCallStore((s) => s.permissionState);

  const acceptIncomingCall = useCallStore((s) => s.acceptIncomingCall);
  const declineIncomingCall = useCallStore((s) => s.declineIncomingCall);
  const silenceIncomingGroupRing = useCallStore((s) => s.silenceIncomingGroupRing);
  const handleRemoteCallEnded = useCallStore((s) => s.handleRemoteCallEnded);
  const setReminderNotice = useCallStore((s) => s.setReminderNotice);
  const closePermissionModal = useCallStore((s) => s.closePermissionModal);

  const isBusy = busyAction === 'accepting' || busyAction === 'ending';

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
      if (reminderTimerRef.current) {
        clearTimeout(reminderTimerRef.current);
        reminderTimerRef.current = null;
      }
    };
  }, [phase]);

  // Per backend rules:
  // - Group calls ring locally for 45s; declining/timeout only silences locally (never sends reject).
  // - 1:1 calls time out on the backend at 45s with reason='timeout'; use a 50s client fallback
  //   that marks timeout locally instead of sending call:reject (which would wrongly mark 'rejected').
  useEffect(() => {
    if (phase !== 'incoming') return;
    const delayMs = isGroup ? 45_000 : 50_000;
    const timeoutId = setTimeout(() => {
      const current = useCallStore.getState();
      if (current.phase !== 'incoming') return;
      if (current.isGroup) {
        silenceIncomingGroupRing();
        dismissCallModal();
      } else {
        void handleRemoteCallEnded(current.callId, 'timeout').then((handled) => {
          if (handled) router.replace('/call/ended');
        });
      }
    }, delayMs);
    return () => {
      clearTimeout(timeoutId);
    };
  }, [phase, isGroup, silenceIncomingGroupRing, handleRemoteCallEnded]);

  async function handleAccept(mode: 'video' | 'voice') {
    if (isBusy) return;
    await acceptIncomingCall(mode);
    const state = useCallStore.getState();
    if (state.permissionState.visible || state.phase === 'ended' || state.phase === 'incoming') {
      return;
    }
    if (state.phase === 'group' || isGroup) {
      router.replace('/call/group');
    } else {
      router.replace(mode === 'video' ? '/call/video' : '/call/voice');
    }
  }

  async function handleDecline() {
    if (isBusy) return;
    await declineIncomingCall();
    dismissCallModal();
  }

  async function handleQuickChat() {
    if (isBusy) return;
    const targetId = conversationId || peer.id;
    await declineIncomingCall();
    minimizeToChat(targetId);
  }

  async function handleRemindLater() {
    if (isBusy) return;
    const scheduled = await callNotificationsService.scheduleCallbackReminder({
      callerName: title || peer.displayName,
      conversationId: conversationId || peer.id,
      kind,
    });
    setReminderNotice(
      scheduled
        ? 'Đã đặt nhắc gọi lại sau 15 phút.'
        : 'Chưa cấp quyền thông báo để đặt lời nhắc.',
    );
    if (reminderTimerRef.current) clearTimeout(reminderTimerRef.current);
    reminderTimerRef.current = setTimeout(() => {
      setReminderNotice(null);
      void declineIncomingCall().then(() => dismissCallModal());
    }, 900);
  }

  const TypeIcon = isGroup ? Users : kind === 'video' ? Video : Phone;
  const pillLabel = isGroup
    ? kind === 'video'
      ? 'Cuộc gọi nhóm video đến'
      : 'Cuộc gọi nhóm thoại đến'
    : kind === 'video'
      ? 'Cuộc gọi video đến'
      : 'Cuộc gọi thoại đến';
  const subtitle = isGroup
    ? `${peer.displayName} đang gọi trong nhóm`
    : kind === 'video'
      ? 'Cuộc gọi video'
      : 'Cuộc gọi thoại';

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
        <Text style={styles.typeText}>{pillLabel}</Text>
      </View>

      <View style={styles.gap52} />

      <CallAvatarRings
        variant="incoming"
        name={title || peer.displayName}
        color={peer.avatarColor || colors.peach}
      />

      <View style={styles.gap26} />

      <Text numberOfLines={2} style={styles.callerName}>
        {title || peer.displayName}
      </Text>
      <View style={styles.gap6} />
      <Text style={styles.subtitle}>{subtitle}</Text>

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
          disabled={isBusy}
          onPress={() => void handleQuickChat()}
          style={({ pressed }) => [styles.quickButton, (pressed || isBusy) && styles.pressed]}
        >
          <MessageCircle size={20} color={colors.textSoft} />
          <Text style={styles.quickLabel}>Nhắn tin</Text>
        </Pressable>

        {kind === 'video' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chỉ nghe thoại"
            disabled={isBusy}
            onPress={() => void handleAccept('voice')}
            style={({ pressed }) => [styles.quickButton, (pressed || isBusy) && styles.pressed]}
          >
            <Phone size={20} color={colors.textSoft} />
            <Text style={styles.quickLabel}>Chỉ nghe</Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nhắc tôi sau"
          disabled={isBusy}
          onPress={() => void handleRemindLater()}
          style={({ pressed }) => [styles.quickButton, (pressed || isBusy) && styles.pressed]}
        >
          <Clock size={20} color={colors.textSoft} />
          <Text style={styles.quickLabel}>Nhắc tôi sau</Text>
        </Pressable>
      </View>

      <View style={styles.gap26} />

      <View style={styles.answerRow}>
        <Button
          label={isGroup ? 'Bỏ qua' : 'Từ chối'}
          variant="danger"
          disabled={isBusy}
          loading={busyAction === 'ending'}
          icon={<PhoneOff size={22} color={colors.onLime} />}
          onPress={() => void handleDecline()}
          style={styles.answerBtn}
        />
        <Button
          label="Nghe máy"
          variant="primary"
          disabled={isBusy}
          loading={busyAction === 'accepting'}
          icon={<TypeIcon size={22} color={colors.onLime} />}
          onPress={() => void handleAccept(kind)}
          style={styles.answerBtn}
        />
      </View>

      <PermissionDeniedModal
        visible={permissionState.visible}
        permission={permissionState.permission}
        canAskAgain={permissionState.canAskAgain}
        reason={permissionState.reason}
        allowContinueVoice={permissionState.permission === 'camera'}
        onRetry={() => {
          closePermissionModal();
          void handleAccept(kind);
        }}
        onContinueVoice={() => {
          closePermissionModal();
          void handleAccept('voice');
        }}
        onCancel={() => {
          closePermissionModal();
          void handleDecline();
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
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    textAlign: 'center',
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
