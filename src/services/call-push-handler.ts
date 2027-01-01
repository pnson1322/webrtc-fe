import Constants from 'expo-constants';
import { AppState, Linking, Platform, TurboModuleRegistry } from 'react-native';

import {
  CALL_RING_TIMEOUT_MS,
  clearActiveIncomingCall,
  consumePendingIncomingCallAction,
  getActiveIncomingCall,
  getActiveIncomingCallSync,
  isCallIdEnded,
  markCallIdEnded,
  parseCallPushData,
  setActiveIncomingCall,
  setPendingIncomingCallAction,
  type ActiveIncomingCallRecord,
  type GroupCallStartedPushPayload,
  type IncomingCallPushPayload,
  type PendingIncomingCallAction,
} from './call-push-state';
import { callRingtoneService } from './call-ringtone';
import { callTokenProvider } from './call-token-provider';
import { callsSocketClient } from './calls-socket';

type MessagingModule = typeof import('@react-native-firebase/messaging');
type NotifyKitModule = typeof import('react-native-notify-kit');

export const INCOMING_CALL_CHANNEL_ID = 'incoming-calls-v2';
export const MISSED_CALL_CHANNEL_ID = 'missed-calls';
export const CALL_ACTION_ACCEPT = 'call_accept';
export const CALL_ACTION_REJECT = 'call_reject';

/**
 * ROMs that block pushes to closed apps until the user allows autostart, keyed by
 * Build.MANUFACTURER. There is no API to read or grant this, only screens to open.
 */
const AUTOSTART_ACTIVITIES: Record<string, readonly (readonly [string, string])[]> = (() => {
  const xiaomi = [
    ['com.miui.securitycenter', 'com.miui.permcenter.autostart.AutoStartManagementActivity'],
  ] as const;
  const oppo = [
    ['com.coloros.safecenter', 'com.coloros.safecenter.permission.startup.StartupAppListActivity'],
    ['com.coloros.safecenter', 'com.coloros.safecenter.startupapp.StartupAppListActivity'],
    ['com.oppo.safe', 'com.oppo.safe.permission.startup.StartupAppListActivity'],
  ] as const;
  const vivo = [
    ['com.vivo.permissionmanager', 'com.vivo.permissionmanager.activity.BgStartUpManagerActivity'],
    ['com.iqoo.secure', 'com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity'],
    ['com.iqoo.secure', 'com.iqoo.secure.ui.phoneoptimize.BgStartUpManager'],
  ] as const;
  const huawei = [
    [
      'com.huawei.systemmanager',
      'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
    ],
    ['com.huawei.systemmanager', 'com.huawei.systemmanager.optimize.process.ProtectActivity'],
  ] as const;
  const honor = [
    [
      'com.hihonor.systemmanager',
      'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
    ],
    ...huawei,
  ] as const;
  const oneplus = [
    [
      'com.oneplus.security',
      'com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity',
    ],
    ...oppo,
  ] as const;
  return { xiaomi, redmi: xiaomi, poco: xiaomi, oppo, realme: oppo, oneplus, vivo, huawei, honor };
})();

export interface AndroidCallAlertStatus {
  notificationsEnabled: boolean;
  fullScreenIntentSupported: boolean;
  fullScreenIntentEnabled: boolean;
  batteryOptimizationEnabled: boolean;
  powerManagerActivityAvailable: boolean;
  /** The ROM is known to block calls to closed apps until the user allows autostart. */
  needsAutostartPermission: boolean;
  isXiaomi: boolean;
  manufacturer: string;
}

export interface CallPushForegroundCallbacks {
  isBusyWithOtherCall: (callId: string) => boolean;
  isAlreadyHandlingCall: (callId: string) => boolean;
  onIncomingCall: (record: ActiveIncomingCallRecord) => void;
  onCallEnded: (callId: string, reason: string) => void;
  onPendingAction: (pending: PendingIncomingCallAction) => void;
}

let cachedMessaging: MessagingModule | null | undefined;
let cachedNotifyKit: NotifyKitModule | null | undefined;
let backgroundHandlersRegistered = false;
let channelsCreated = false;
let foregroundCallbacks: CallPushForegroundCallbacks | null = null;
const autoDismissTimers = new Map<string, ReturnType<typeof setTimeout>>();

function loadMessaging(): MessagingModule | null {
  if (Platform.OS !== 'android') return null;
  if (cachedMessaging !== undefined) return cachedMessaging;
  // Check TurboModule registration before require() so old dev builds / Expo Go
  // do not throw inside @react-native-firebase/app's top-level event emitter init.
  if (!TurboModuleRegistry.get('NativeRNFBTurboApp')) {
    if (__DEV__) {
      console.warn(
        '[CallPush] NativeRNFBTurboApp chưa có trong bản build này. Hãy rebuild Android dev-client/APK để bật nhận cuộc gọi qua FCM.',
      );
    }
    cachedMessaging = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-firebase/messaging') as MessagingModule;
    cachedMessaging = typeof mod?.getMessaging === 'function' ? mod : null;
    return cachedMessaging;
  } catch {
    cachedMessaging = null;
    return null;
  }
}

function loadNotifyKit(): NotifyKitModule | null {
  if (Platform.OS !== 'android') return null;
  if (cachedNotifyKit !== undefined) return cachedNotifyKit;
  if (!TurboModuleRegistry.get('NotifeeApiModule')) {
    if (__DEV__) {
      console.warn(
        '[CallPush] NotifeeApiModule chưa có trong bản build này. Hãy rebuild Android dev-client/APK để bật thông báo cuộc gọi toàn màn hình.',
      );
    }
    cachedNotifyKit = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-notify-kit') as NotifyKitModule;
    cachedNotifyKit = mod?.default ? mod : null;
    return cachedNotifyKit;
  } catch {
    cachedNotifyKit = null;
    return null;
  }
}

function clearAutoDismissTimer(callId: string): void {
  const timer = autoDismissTimers.get(callId);
  if (timer) {
    clearTimeout(timer);
    autoDismissTimers.delete(callId);
  }
}

function scheduleAutoDismissTimer(callId: string): void {
  clearAutoDismissTimer(callId);
  const timer = setTimeout(() => {
    autoDismissTimers.delete(callId);
    void cancelIncomingCallNotification(callId);
    void clearActiveIncomingCall(callId);
    callRingtoneService.stop();
  }, CALL_RING_TIMEOUT_MS);
  autoDismissTimers.set(callId, timer);
}

export async function ensureAndroidCallChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsCreated) return;
  const nk = loadNotifyKit();
  if (!nk) return;

  const { default: notifee, AndroidImportance, AndroidVisibility } = nk;

  await Promise.all([
    notifee.createChannel({
      id: INCOMING_CALL_CHANNEL_ID,
      name: 'Cuộc gọi đến',
      description: 'Hiển thị toàn màn hình và đổ chuông khi có cuộc gọi đến',
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      bypassDnd: true,
      lights: true,
      vibration: true,
      vibrationPattern: [1, 800, 600, 800],
      sound: 'ringtone',
    }),
    notifee.createChannel({
      id: MISSED_CALL_CHANNEL_ID,
      name: 'Cuộc gọi nhỡ',
      description: 'Thông báo cuộc gọi nhỡ hoặc khi đang bận',
      importance: AndroidImportance.DEFAULT,
      visibility: AndroidVisibility.PUBLIC,
    }),
  ]);

  channelsCreated = true;
}

function buildRecordFromDirect(payload: IncomingCallPushPayload): ActiveIncomingCallRecord {
  const displayName = payload.callerDisplayName || payload.callerUsername || 'Cuộc gọi đến';
  return {
    callId: payload.callId,
    isGroup: false,
    type: payload.type,
    conversationId: payload.callerId,
    title: displayName,
    avatarUrl: payload.callerAvatarUrl,
    callerId: payload.callerId,
    callerUsername: payload.callerUsername,
    callerDisplayName: displayName,
    callerAvatarUrl: payload.callerAvatarUrl,
    receivedAtMs: Date.now(),
    notificationShown: false,
  };
}

function buildRecordFromGroup(payload: GroupCallStartedPushPayload): ActiveIncomingCallRecord {
  const starterName =
    payload.startedByDisplayName || payload.startedByUsername || 'Thành viên nhóm';
  const groupName = payload.groupName || starterName;
  return {
    callId: payload.callId,
    isGroup: true,
    type: payload.type,
    conversationId: payload.groupId,
    title: groupName,
    avatarUrl: payload.groupAvatarUrl,
    callerId: payload.startedById,
    callerUsername: payload.startedByUsername,
    callerDisplayName: starterName,
    callerAvatarUrl: payload.startedByAvatarUrl,
    receivedAtMs: Date.now(),
    notificationShown: false,
  };
}

function recordToNotificationData(record: ActiveIncomingCallRecord): Record<string, string> {
  return {
    event: record.isGroup ? 'group-call:started' : 'call:incoming',
    callId: record.callId,
    isGroup: record.isGroup ? '1' : '0',
    type: record.type,
    conversationId: record.conversationId,
    title: record.title,
    avatarUrl: record.avatarUrl,
    callerId: record.callerId,
    callerUsername: record.callerUsername,
    callerDisplayName: record.callerDisplayName,
    callerAvatarUrl: record.callerAvatarUrl,
  };
}

function parseRecordFromNotificationData(
  data: Record<string, unknown> | undefined,
): ActiveIncomingCallRecord | null {
  if (!data) return null;
  const callId = typeof data.callId === 'string' ? data.callId : '';
  if (!callId) return null;

  const isGroup = data.isGroup === '1' || data.event === 'group-call:started';
  const rawType = typeof data.type === 'string' ? data.type : 'audio';
  const type: 'audio' | 'video' = rawType === 'video' ? 'video' : 'audio';

  if (typeof data.conversationId === 'string' && typeof data.title === 'string') {
    return {
      callId,
      isGroup,
      type,
      conversationId: data.conversationId,
      title: data.title,
      avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
      callerId: typeof data.callerId === 'string' ? data.callerId : '',
      callerUsername: typeof data.callerUsername === 'string' ? data.callerUsername : '',
      callerDisplayName: typeof data.callerDisplayName === 'string' ? data.callerDisplayName : '',
      callerAvatarUrl: typeof data.callerAvatarUrl === 'string' ? data.callerAvatarUrl : '',
      receivedAtMs: Date.now(),
      notificationShown: true,
    };
  }

  const parsed = parseCallPushData(data);
  if (parsed?.event === 'call:incoming') return buildRecordFromDirect(parsed);
  if (parsed?.event === 'group-call:started') return buildRecordFromGroup(parsed);
  return null;
}

async function displayFullScreenIncomingNotification(
  record: ActiveIncomingCallRecord,
): Promise<void> {
  const nk = loadNotifyKit();
  if (!nk) return;

  await ensureAndroidCallChannels();

  const { default: notifee, AndroidCategory, AndroidImportance, AndroidVisibility } = nk;
  const kindLabel = record.type === 'video' ? 'video' : 'thoại';
  const body = record.isGroup
    ? `${record.callerDisplayName} bắt đầu cuộc gọi nhóm ${kindLabel}`
    : `Cuộc gọi ${kindLabel} đến`;

  await notifee.displayNotification({
    id: record.callId,
    title: record.title,
    body,
    data: recordToNotificationData(record),
    android: {
      channelId: INCOMING_CALL_CHANNEL_ID,
      importance: AndroidImportance.HIGH,
      category: AndroidCategory.CALL,
      visibility: AndroidVisibility.PUBLIC,
      ongoing: true,
      autoCancel: false,
      loopSound: true,
      lightUpScreen: true,
      timeoutAfter: CALL_RING_TIMEOUT_MS,
      vibrationPattern: [1, 800, 600, 800],
      sound: 'ringtone',
      pressAction: {
        id: 'default',
        launchActivity: 'default',
      },
      fullScreenAction: {
        id: 'default',
        launchActivity: 'default',
      },
      actions: [
        {
          title: record.isGroup ? 'Bỏ qua' : 'Từ chối',
          pressAction: {
            id: CALL_ACTION_REJECT,
          },
        },
        {
          title: 'Nghe máy',
          pressAction: {
            id: CALL_ACTION_ACCEPT,
            launchActivity: 'default',
          },
        },
      ],
    },
  });
}

/**
 * Rings for a call that arrived over the socket while the app is in the background, without
 * waiting for the FCM push, which some vendor ROMs delay or drop. Uses the same notification id
 * as the push, so receiving both never shows two alerts.
 */
export async function ringActiveIncomingCallInBackground(callId: string): Promise<boolean> {
  if (Platform.OS !== 'android' || !loadNotifyKit()) return false;
  const record = getActiveIncomingCallSync();
  if (!record || record.callId !== callId) return false;

  const shown = { ...record, notificationShown: true };
  await setActiveIncomingCall(shown);
  try {
    await displayFullScreenIncomingNotification(shown);
  } catch {
    await setActiveIncomingCall(record);
    return false;
  }

  if (await isCallIdEnded(callId)) {
    // The caller hung up while the notification was being posted.
    await cancelIncomingCallNotification(callId);
    await clearActiveIncomingCall(callId);
  } else {
    scheduleAutoDismissTimer(callId);
  }
  return true;
}

async function displaySilentMissedCallNotification(
  record: ActiveIncomingCallRecord,
  body: string,
): Promise<void> {
  const nk = loadNotifyKit();
  if (!nk) return;

  await ensureAndroidCallChannels();
  const { default: notifee, AndroidImportance, AndroidVisibility } = nk;

  await notifee.displayNotification({
    id: `missed-${record.callId}`,
    title: record.title,
    body,
    android: {
      channelId: MISSED_CALL_CHANNEL_ID,
      importance: AndroidImportance.DEFAULT,
      visibility: AndroidVisibility.PUBLIC,
      autoCancel: true,
      pressAction: {
        id: 'default',
        launchActivity: 'default',
      },
    },
  });
}

export async function cancelIncomingCallNotification(callId?: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  const nk = loadNotifyKit();
  if (!nk) return;

  const targetId = callId || getActiveIncomingCallSync()?.callId;
  if (!targetId) return;

  clearAutoDismissTimer(targetId);
  await nk.default.cancelNotification(targetId).catch(() => {});
}

async function rejectDirectCallInBackground(callId: string): Promise<void> {
  let openedSocketHere = false;
  try {
    const token = await callTokenProvider.ensureFreshAccessToken({
      preserveSessionOnUnauthorized: true,
    });
    if (!token) return;

    if (!callsSocketClient.isConnected()) {
      openedSocketHere = true;
      await callsSocketClient.connect();
    }

    await callsSocketClient.reject(callId);
  } catch {
    // Per backend rules, ignore errors when rejecting in background; caller will time out.
  } finally {
    if (openedSocketHere && AppState.currentState !== 'active') {
      callsSocketClient.disconnect();
    }
  }
}

async function handleIncomingPush(record: ActiveIncomingCallRecord): Promise<void> {
  const { callId } = record;

  // 1. Out-of-order protection: never ring for a call whose end event already arrived.
  if (await isCallIdEnded(callId)) {
    await displaySilentMissedCallNotification(record, 'Bạn vừa có cuộc gọi nhỡ');
    return;
  }

  // 2. Deduplicate when socket and push both deliver the same callId.
  const activeRecord = await getActiveIncomingCall();
  const isDuplicatePush = activeRecord?.callId === callId;
  const alreadyHandlingInUi = foregroundCallbacks?.isAlreadyHandlingCall(callId) ?? false;

  if (isDuplicatePush || alreadyHandlingInUi) {
    // If the app is in background/locked and no notification has been posted yet, post it now.
    if (AppState.currentState !== 'active' && !activeRecord?.notificationShown) {
      record.notificationShown = true;
      await setActiveIncomingCall(record);
      await displayFullScreenIncomingNotification(record);
      scheduleAutoDismissTimer(callId);
    }
    return;
  }

  // 3. Do not ring when already inside another call (especially group calls).
  if (foregroundCallbacks?.isBusyWithOtherCall(callId)) {
    await displaySilentMissedCallNotification(
      record,
      record.isGroup
        ? `${record.callerDisplayName} vừa bắt đầu cuộc gọi nhóm`
        : 'Bạn vừa có cuộc gọi nhỡ khi đang bận',
    );
    return;
  }

  // 4. Present ringing UI (foreground) or full-screen ringing notification (background/killed).
  const isForegroundUiReady = AppState.currentState === 'active' && Boolean(foregroundCallbacks);
  if (isForegroundUiReady && foregroundCallbacks) {
    await setActiveIncomingCall({ ...record, notificationShown: false });
    scheduleAutoDismissTimer(callId);
    foregroundCallbacks.onIncomingCall(record);
    return;
  }

  record.notificationShown = true;
  await setActiveIncomingCall(record);
  await displayFullScreenIncomingNotification(record);
  scheduleAutoDismissTimer(callId);
}

async function handleEndedPush(callId: string, reason: string): Promise<void> {
  await markCallIdEnded(callId);
  await cancelIncomingCallNotification(callId);
  await clearActiveIncomingCall(callId);
  callRingtoneService.stop();
  foregroundCallbacks?.onCallEnded(callId, reason);
}

/**
 * Handles FCM data messages for incoming/ended 1:1 and group calls.
 * Safe to invoke from both setBackgroundMessageHandler and foreground onMessage.
 */
export async function handleCallPush(data: Record<string, unknown> | undefined): Promise<void> {
  if (Platform.OS !== 'android') return;

  const parsed = parseCallPushData(data);
  if (!parsed) return;

  if (parsed.event === 'call:incoming') {
    await handleIncomingPush(buildRecordFromDirect(parsed));
    return;
  }

  if (parsed.event === 'group-call:started') {
    await handleIncomingPush(buildRecordFromGroup(parsed));
    return;
  }

  if (parsed.event === 'call:ended' || parsed.event === 'group-call:ended') {
    await handleEndedPush(parsed.callId, parsed.reason);
  }
}

async function handleNotifyKitEvent(
  eventType: number,
  detail: {
    notification?: { id?: string; data?: Record<string, unknown> };
    pressAction?: { id?: string };
  },
): Promise<void> {
  const nk = loadNotifyKit();
  if (!nk) return;

  const { EventType } = nk;
  const record = parseRecordFromNotificationData(detail.notification?.data);
  if (!record) return;

  const actionId = detail.pressAction?.id;

  if (eventType === EventType.ACTION_PRESS && actionId === CALL_ACTION_REJECT) {
    callRingtoneService.stop();
    await cancelIncomingCallNotification(record.callId);
    await markCallIdEnded(record.callId);
    await clearActiveIncomingCall(record.callId);
    foregroundCallbacks?.onCallEnded(record.callId, 'rejected');

    // Per backend rules: declining a group call only silences locally.
    if (!record.isGroup) {
      await rejectDirectCallInBackground(record.callId);
    }
    return;
  }

  if (eventType === EventType.ACTION_PRESS && actionId === CALL_ACTION_ACCEPT) {
    callRingtoneService.stop();
    await cancelIncomingCallNotification(record.callId);
    await clearActiveIncomingCall(record.callId);

    if (await isCallIdEnded(record.callId)) {
      return;
    }

    const pending: PendingIncomingCallAction = {
      action: 'accept',
      call: record,
      createdAtMs: Date.now(),
    };
    await setPendingIncomingCallAction(pending);

    if (foregroundCallbacks) {
      const consumed = await consumePendingIncomingCallAction();
      if (consumed) foregroundCallbacks.onPendingAction(consumed);
    }
    return;
  }

  if (eventType === EventType.PRESS) {
    if (await isCallIdEnded(record.callId)) {
      await cancelIncomingCallNotification(record.callId);
      return;
    }

    const pending: PendingIncomingCallAction = {
      action: 'open',
      call: record,
      createdAtMs: Date.now(),
    };
    await setPendingIncomingCallAction(pending);

    if (foregroundCallbacks) {
      const consumed = await consumePendingIncomingCallAction();
      if (consumed) foregroundCallbacks.onPendingAction(consumed);
    }
  }
}

/**
 * Registers FCM setBackgroundMessageHandler and NotifyKit onBackgroundEvent.
 * MUST be called at module load before AppRegistry.registerComponent (expo-router/entry).
 */
export function registerIncomingCallBackgroundHandlers(): void {
  if (Platform.OS !== 'android' || backgroundHandlersRegistered) return;
  backgroundHandlersRegistered = true;

  const messagingMod = loadMessaging();
  if (messagingMod) {
    try {
      messagingMod.setBackgroundMessageHandler(messagingMod.getMessaging(), async (message) => {
        await handleCallPush(message.data);
      });
    } catch {
      // Ignore if native Firebase module is unavailable (e.g. Expo Go).
    }
  }

  const nk = loadNotifyKit();
  if (nk) {
    try {
      nk.default.onBackgroundEvent(async ({ type, detail }) => {
        await handleNotifyKitEvent(type, detail);
      });
    } catch {
      // Ignore if native NotifyKit module is unavailable.
    }
  }
}

/**
 * Subscribes foreground FCM messages and NotifyKit foreground/initial events.
 * Call once from CallSessionBridge while the user is authenticated.
 */
export function attachCallPushForegroundHandlers(
  callbacks: CallPushForegroundCallbacks,
): () => void {
  if (Platform.OS !== 'android') return () => {};

  foregroundCallbacks = callbacks;
  void ensureAndroidCallChannels();

  const cleanups: (() => void)[] = [];

  const messagingMod = loadMessaging();
  if (messagingMod) {
    try {
      const unsubMessage = messagingMod.onMessage(messagingMod.getMessaging(), (message) => {
        void handleCallPush(message.data);
      });
      cleanups.push(unsubMessage);
    } catch {
      // Ignore when native module is absent.
    }
  }

  const nk = loadNotifyKit();
  if (nk) {
    try {
      const unsubForeground = nk.default.onForegroundEvent(({ type, detail }) => {
        void handleNotifyKitEvent(type, detail);
      });
      cleanups.push(unsubForeground);

      void nk.default.getInitialNotification().then(async (initial) => {
        if (!initial) return;
        const record = parseRecordFromNotificationData(initial.notification.data);
        if (!record) return;
        if (await isCallIdEnded(record.callId)) {
          await cancelIncomingCallNotification(record.callId);
          return;
        }
        const actionId = initial.pressAction?.id;
        if (actionId === CALL_ACTION_REJECT) return;

        callbacks.onPendingAction({
          action: actionId === CALL_ACTION_ACCEPT ? 'accept' : 'open',
          call: record,
          createdAtMs: Date.now(),
        });
      });
    } catch {
      // Ignore when native module is absent.
    }
  }

  return () => {
    if (foregroundCallbacks === callbacks) {
      foregroundCallbacks = null;
    }
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}

/** Checks and clears any pending incoming call action saved while the app was cold-starting. */
export async function flushPendingIncomingCallAction(): Promise<PendingIncomingCallAction | null> {
  if (Platform.OS !== 'android') return null;
  const pending = await consumePendingIncomingCallAction();
  if (!pending) return null;
  if (await isCallIdEnded(pending.call.callId)) {
    await cancelIncomingCallNotification(pending.call.callId);
    return null;
  }
  return pending;
}

export async function getAndroidCallAlertStatus(): Promise<AndroidCallAlertStatus | null> {
  if (Platform.OS !== 'android') return null;
  const nk = loadNotifyKit();
  if (!nk) return null;

  const { default: notifee, AndroidNotificationSetting, AuthorizationStatus } = nk;

  try {
    const [settings, batteryOptimizationEnabled, powerManagerInfo] = await Promise.all([
      notifee.getNotificationSettings(),
      notifee.isBatteryOptimizationEnabled().catch(() => false),
      notifee.getPowerManagerInfo().catch(() => ({ activity: null, manufacturer: '' })),
    ]);

    const fsi = settings.android.fullScreenIntent;
    const notificationsEnabled =
      settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
      settings.authorizationStatus === AuthorizationStatus.PROVISIONAL;

    const manufacturer = powerManagerInfo.manufacturer ?? '';
    const autostartTargets = AUTOSTART_ACTIVITIES[manufacturer.toLowerCase()];

    return {
      notificationsEnabled,
      fullScreenIntentSupported: fsi !== AndroidNotificationSetting.NOT_SUPPORTED,
      fullScreenIntentEnabled:
        fsi === undefined ||
        fsi === AndroidNotificationSetting.NOT_SUPPORTED ||
        fsi === AndroidNotificationSetting.ENABLED,
      batteryOptimizationEnabled,
      powerManagerActivityAvailable: Boolean(autostartTargets || powerManagerInfo.activity),
      needsAutostartPermission: Boolean(autostartTargets),
      isXiaomi: autostartTargets !== undefined && autostartTargets === AUTOSTART_ACTIVITIES.xiaomi,
      manufacturer,
    };
  } catch {
    return null;
  }
}

export async function openAndroidFullScreenIntentSettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const packageName = Constants.expoConfig?.android?.package || 'com.webrtcfe.app';

  if (Platform.Version >= 34) {
    try {
      const IntentLauncher = await import('expo-intent-launcher');
      await IntentLauncher.startActivityAsync(
        'android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT',
        { data: `package:${packageName}` },
      );
      return;
    } catch {
      // Fallback below.
    }
  }

  const nk = loadNotifyKit();
  if (nk) {
    await nk.default.openNotificationSettings(INCOMING_CALL_CHANNEL_ID).catch(() => {
      void Linking.openSettings();
    });
    return;
  }
  await Linking.openSettings();
}

export async function openAndroidBatteryOptimizationSettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const nk = loadNotifyKit();
  if (nk) {
    await nk.default.openBatteryOptimizationSettings().catch(() => {
      void Linking.openSettings();
    });
    return;
  }
  await Linking.openSettings();
}

async function openFirstAvailableActivity(
  targets: readonly (readonly [packageName: string, className: string])[],
): Promise<boolean> {
  const IntentLauncher = await import('expo-intent-launcher');
  for (const [packageName, className] of targets) {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.MAIN', {
        packageName,
        className,
      });
      return true;
    } catch {
      // This ROM version does not ship that screen, try the next one.
    }
  }
  return false;
}

/** Opens the vendor screen that lets the app be started by a push after it was closed. */
export async function openAndroidPowerManagerSettings(manufacturer: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  const targets = AUTOSTART_ACTIVITIES[manufacturer.toLowerCase()];
  if (targets) {
    if (!(await openFirstAvailableActivity(targets))) await Linking.openSettings();
    return;
  }
  const nk = loadNotifyKit();
  if (nk) {
    await nk.default.openPowerManagerSettings().catch(() => {
      void openAndroidBatteryOptimizationSettings();
    });
    return;
  }
  await openAndroidBatteryOptimizationSettings();
}

/** MIUI/HyperOS: "Show on Lock screen" and "Open new windows while running in the background". */
export async function openXiaomiPermissionSettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const packageName = Constants.expoConfig?.android?.package || 'com.webrtcfe.app';
  try {
    const IntentLauncher = await import('expo-intent-launcher');
    await IntentLauncher.startActivityAsync('miui.intent.action.APP_PERM_EDITOR', {
      packageName: 'com.miui.securitycenter',
      className: 'com.miui.permcenter.permissions.PermissionsEditorActivity',
      extra: { extra_pkgname: packageName },
    });
  } catch {
    await Linking.openSettings();
  }
}

export async function openAndroidNotificationSettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const nk = loadNotifyKit();
  try {
    if (!nk) throw new Error('NotifyKit unavailable');
    await nk.default.openNotificationSettings();
  } catch {
    await Linking.openSettings();
  }
}
