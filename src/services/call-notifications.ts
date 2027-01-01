import { AppState, Platform } from 'react-native';

import type { CallKind } from '@/types';

import {
  cancelIncomingCallNotification,
  ringActiveIncomingCallInBackground,
} from './call-push-handler';
import { getActiveIncomingCallSync } from './call-push-state';

const INCOMING_CHANNEL_ID = 'incoming-calls-fallback';
const REMINDER_CHANNEL_ID = 'call-reminders';

export type CallNotificationAction =
  | { type: 'incoming-call'; callId: string }
  | { type: 'call-reminder'; conversationId: string };

class CallNotificationsService {
  private channelsReady = false;
  private activeIncomingNotificationId: string | null = null;
  private handlerConfigured = false;

  private async loadModule() {
    if (Platform.OS === 'web') return null;
    return import('expo-notifications');
  }

  private async ensureChannels(): Promise<void> {
    if (Platform.OS !== 'android' || this.channelsReady) return;
    const Notifications = await this.loadModule();
    if (!Notifications) return;

    await Promise.all([
      Notifications.setNotificationChannelAsync(INCOMING_CHANNEL_ID, {
        name: 'Cuộc gọi đến',
        importance: Notifications.AndroidImportance.MAX,
        bypassDnd: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        enableVibrate: true,
        vibrationPattern: [0, 800, 600, 800],
        enableLights: true,
        sound: 'default',
        audioAttributes: {
          usage: Notifications.AndroidAudioUsage.NOTIFICATION_RINGTONE,
          contentType: Notifications.AndroidAudioContentType.SONIFICATION,
        },
      }),
      Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
        name: 'Nhắc gọi lại',
        importance: Notifications.AndroidImportance.HIGH,
        enableVibrate: true,
        sound: 'default',
      }),
    ]);

    this.channelsReady = true;
  }

  async presentIncomingCallNotificationIfBackgrounded(input: {
    callId: string;
    callerName: string;
    kind: CallKind;
    isGroup: boolean;
  }): Promise<void> {
    if (Platform.OS === 'web' || AppState.currentState === 'active') return;
    // Skip duplicate expo-notifications banner when NotifyKit already posted the full-screen call alert.
    const active = getActiveIncomingCallSync();
    if (Platform.OS === 'android' && active?.callId === input.callId && active.notificationShown) {
      return;
    }
    if (await ringActiveIncomingCallInBackground(input.callId)) return;

    const Notifications = await this.loadModule();
    if (!Notifications) return;

    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;

    await this.ensureChannels();
    await this.dismissIncomingCallNotification();

    const kindText = input.kind === 'video' ? 'video' : 'thoại';
    const body = input.isGroup
      ? `Cuộc gọi nhóm ${kindText} đang đến — chạm để mở`
      : `Cuộc gọi ${kindText} đến — chạm để trả lời`;

    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: input.callerName,
          body,
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.MAX,
          interruptionLevel: 'timeSensitive',
          data: {
            type: 'incoming-call',
            callId: input.callId,
          },
        },
        trigger: Platform.OS === 'android' ? { channelId: INCOMING_CHANNEL_ID } : null,
      });
      this.activeIncomingNotificationId = id;
    } catch {
      // Ignore notification scheduling failures.
    }
  }

  async dismissIncomingCallNotification(callId?: string): Promise<void> {
    if (Platform.OS === 'web') return;
    await cancelIncomingCallNotification(callId);

    const id = this.activeIncomingNotificationId;
    if (!id) return;
    this.activeIncomingNotificationId = null;

    const Notifications = await this.loadModule();
    if (!Notifications) return;
    await Notifications.dismissNotificationAsync(id).catch(() => {});
  }

  async scheduleCallbackReminder(input: {
    callerName: string;
    conversationId: string;
    kind: CallKind;
    delaySeconds?: number;
  }): Promise<boolean> {
    if (Platform.OS === 'web') return false;

    const Notifications = await this.loadModule();
    if (!Notifications) return false;

    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) {
      perm = await Notifications.requestPermissionsAsync();
    }
    if (!perm.granted) return false;

    await this.ensureChannels();

    const kindText = input.kind === 'video' ? 'video' : 'thoại';
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Nhắc gọi lại cho ${input.callerName}`,
          body: `Đã qua 15 phút kể từ cuộc gọi ${kindText} đến.`,
          sound: 'default',
          data: {
            type: 'call-reminder',
            conversationId: input.conversationId,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: input.delaySeconds ?? 15 * 60,
          repeats: false,
          ...(Platform.OS === 'android' ? { channelId: REMINDER_CHANNEL_ID } : {}),
        },
      });
      return true;
    } catch {
      return false;
    }
  }

  subscribeNotificationResponses(
    onAction: (payload: CallNotificationAction) => void,
  ): () => void {
    if (Platform.OS === 'web') return () => {};

    let disposed = false;
    let subscription: { remove: () => void } | null = null;

    void this.loadModule().then((Notifications) => {
      if (!Notifications || disposed) return;

      if (!this.handlerConfigured) {
        this.handlerConfigured = true;
        Notifications.setNotificationHandler({
          handleNotification: async (notification) => {
            const data = notification.request.content.data as Record<string, unknown> | undefined;
            const isIncomingCall = data?.type === 'incoming-call';
            return {
              shouldShowBanner: !isIncomingCall,
              shouldShowList: true,
              shouldPlaySound: !isIncomingCall,
              shouldSetBadge: false,
            };
          },
        });
      }

      subscription = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as
          | Record<string, unknown>
          | undefined;
        if (data?.type === 'incoming-call' && typeof data.callId === 'string') {
          onAction({ type: 'incoming-call', callId: data.callId });
        } else if (data?.type === 'call-reminder' && typeof data.conversationId === 'string') {
          onAction({ type: 'call-reminder', conversationId: data.conversationId });
        }
      });
    });

    return () => {
      disposed = true;
      subscription?.remove();
    };
  }
}

export const callNotificationsService = new CallNotificationsService();
