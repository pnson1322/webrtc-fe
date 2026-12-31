import { Platform, TurboModuleRegistry } from 'react-native';

import { withApiAccess } from './api-auth-service';
import { isApiAuthEnabled } from './auth';
import { authApi } from './auth-api';
import { readCachedFid, saveCachedFid } from './call-push-state';

type MessagingModule = typeof import('@react-native-firebase/messaging');

let cachedMessagingModule: MessagingModule | null | undefined;
let latestFid: string | null = null;
let unsubscribeOnRegistered: (() => void) | null = null;
let inFlightSync: Promise<void> | null = null;
let queuedFid: string | null = null;

function loadMessagingModule(): MessagingModule | null {
  // Per backend docs, FCM call push registration currently targets Android only.
  if (Platform.OS !== 'android') return null;
  if (cachedMessagingModule !== undefined) return cachedMessagingModule;
  if (!TurboModuleRegistry.get('NativeRNFBTurboApp')) {
    cachedMessagingModule = null;
    return null;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-firebase/messaging') as MessagingModule;
    cachedMessagingModule = typeof mod?.getMessaging === 'function' ? mod : null;
    return cachedMessagingModule;
  } catch {
    cachedMessagingModule = null;
    return null;
  }
}

async function sendFidToServer(fid: string): Promise<void> {
  if (!isApiAuthEnabled || !fid) return;

  queuedFid = fid;
  if (inFlightSync) {
    await inFlightSync;
    return;
  }

  const run = async () => {
    while (queuedFid) {
      const nextFid = queuedFid;
      queuedFid = null;
      try {
        await withApiAccess((token) => authApi.setPushDevice(token, nextFid));
      } catch (error) {
        if (__DEV__) {
          console.warn('Không thể đăng ký FID nhận cuộc gọi:', error);
        }
      }
    }
  };

  inFlightSync = run().finally(() => {
    inFlightSync = null;
  });
  await inFlightSync;
}

/**
 * Ensures we are subscribed to Firebase Installation ID (FID) registration events
 * and triggers register(messaging). Safe to call repeatedly across sign-in/re-open.
 */
export async function syncPushDeviceWithBackend(): Promise<void> {
  if (Platform.OS !== 'android' || !isApiAuthEnabled) return;

  const mod = loadMessagingModule();
  if (!mod) return;

  if (!unsubscribeOnRegistered) {
    try {
      const messaging = mod.getMessaging();
      unsubscribeOnRegistered = mod.onRegistered(messaging, (fid: string) => {
        if (!fid) return;
        latestFid = fid;
        void saveCachedFid(fid);
        void sendFidToServer(fid);
      });
    } catch (error) {
      if (__DEV__) {
        console.warn('Không thể lắng nghe FID từ Firebase Messaging:', error);
      }
    }
  }

  // Send cached FID right away (important after sign-in, which clears the old FID on server).
  const fidToSend = latestFid ?? (await readCachedFid());
  if (fidToSend) {
    latestFid = fidToSend;
    void sendFidToServer(fidToSend);
  }

  try {
    const messaging = mod.getMessaging();
    await mod.register(messaging);
  } catch (error) {
    if (__DEV__) {
      console.warn('Không thể gọi register() trên Firebase Messaging:', error);
    }
  }
}

export function stopPushDeviceListener(): void {
  if (unsubscribeOnRegistered) {
    unsubscribeOnRegistered();
    unsubscribeOnRegistered = null;
  }
  queuedFid = null;
}

export function getLatestRegisteredFid(): string | null {
  return latestFid;
}
