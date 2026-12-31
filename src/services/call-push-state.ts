import AsyncStorage from '@react-native-async-storage/async-storage';

export type CallPushEventType =
  | 'call:incoming'
  | 'call:ended'
  | 'group-call:started'
  | 'group-call:ended';

export interface IncomingCallPushPayload {
  event: 'call:incoming';
  callId: string;
  type: 'audio' | 'video';
  callerId: string;
  callerUsername: string;
  callerDisplayName: string;
  callerAvatarUrl: string;
}

export interface CallEndedPushPayload {
  event: 'call:ended';
  callId: string;
  reason: string;
}

export interface GroupCallStartedPushPayload {
  event: 'group-call:started';
  callId: string;
  type: 'audio' | 'video';
  groupId: string;
  groupName: string;
  groupAvatarUrl: string;
  startedById: string;
  startedByUsername: string;
  startedByDisplayName: string;
  startedByAvatarUrl: string;
}

export interface GroupCallEndedPushPayload {
  event: 'group-call:ended';
  callId: string;
  groupId: string;
  reason: string;
}

export type ParsedCallPush =
  | IncomingCallPushPayload
  | CallEndedPushPayload
  | GroupCallStartedPushPayload
  | GroupCallEndedPushPayload;

export interface ActiveIncomingCallRecord {
  callId: string;
  isGroup: boolean;
  type: 'audio' | 'video';
  conversationId: string;
  title: string;
  avatarUrl: string;
  callerId: string;
  callerUsername: string;
  callerDisplayName: string;
  callerAvatarUrl: string;
  receivedAtMs: number;
  notificationShown: boolean;
}

export interface PendingIncomingCallAction {
  action: 'open' | 'accept';
  call: ActiveIncomingCallRecord;
  createdAtMs: number;
}

export const CALL_RING_TIMEOUT_MS = 45_000;

const ENDED_CALLS_KEY = 'webrtc.push.ended-calls';
const ACTIVE_INCOMING_KEY = 'webrtc.push.active-incoming';
const PENDING_ACTION_KEY = 'webrtc.push.pending-action';
const CACHED_FID_KEY = 'webrtc.push.cached-fid';

const ENDED_CALL_TTL_MS = 10 * 60 * 1000;
const MAX_ENDED_CALLS = 100;
const PENDING_ACTION_TTL_MS = CALL_RING_TIMEOUT_MS + 10_000;

// In-memory fast caches synced with AsyncStorage for both foreground and headless JS.
const endedCallIdsMemory = new Map<string, number>();
let activeIncomingMemory: ActiveIncomingCallRecord | null = null;
let hasLoadedEndedFromStorage = false;

function readString(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  return typeof value === 'string' ? value : '';
}

export function parseCallPushData(data: Record<string, unknown> | undefined): ParsedCallPush | null {
  if (!data) return null;
  const event = readString(data, 'event');
  const callId = readString(data, 'callId');
  if (!callId) return null;

  if (event === 'call:incoming') {
    const rawType = readString(data, 'type');
    return {
      event: 'call:incoming',
      callId,
      type: rawType === 'video' ? 'video' : 'audio',
      callerId: readString(data, 'callerId'),
      callerUsername: readString(data, 'callerUsername'),
      callerDisplayName: readString(data, 'callerDisplayName'),
      callerAvatarUrl: readString(data, 'callerAvatarUrl'),
    };
  }

  if (event === 'call:ended') {
    return {
      event: 'call:ended',
      callId,
      reason: readString(data, 'reason') || 'ended',
    };
  }

  if (event === 'group-call:started') {
    const rawType = readString(data, 'type');
    return {
      event: 'group-call:started',
      callId,
      type: rawType === 'video' ? 'video' : 'audio',
      groupId: readString(data, 'groupId'),
      groupName: readString(data, 'groupName'),
      groupAvatarUrl: readString(data, 'groupAvatarUrl'),
      startedById: readString(data, 'startedById'),
      startedByUsername: readString(data, 'startedByUsername'),
      startedByDisplayName: readString(data, 'startedByDisplayName'),
      startedByAvatarUrl: readString(data, 'startedByAvatarUrl'),
    };
  }

  if (event === 'group-call:ended') {
    return {
      event: 'group-call:ended',
      callId,
      groupId: readString(data, 'groupId'),
      reason: readString(data, 'reason') || 'ended',
    };
  }

  return null;
}

function pruneEndedMap(now = Date.now()): void {
  for (const [id, ts] of endedCallIdsMemory.entries()) {
    if (now - ts > ENDED_CALL_TTL_MS) {
      endedCallIdsMemory.delete(id);
    }
  }
  if (endedCallIdsMemory.size > MAX_ENDED_CALLS) {
    const entries = [...endedCallIdsMemory.entries()].sort((a, b) => a[1] - b[1]);
    const overflow = entries.length - MAX_ENDED_CALLS;
    for (let i = 0; i < overflow; i += 1) {
      endedCallIdsMemory.delete(entries[i][0]);
    }
  }
}

async function ensureEndedLoaded(): Promise<void> {
  if (hasLoadedEndedFromStorage) return;
  hasLoadedEndedFromStorage = true;
  try {
    const raw = await AsyncStorage.getItem(ENDED_CALLS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    for (const item of parsed) {
      if (
        Array.isArray(item) &&
        typeof item[0] === 'string' &&
        typeof item[1] === 'number' &&
        now - item[1] <= ENDED_CALL_TTL_MS
      ) {
        const existing = endedCallIdsMemory.get(item[0]);
        if (!existing || item[1] > existing) {
          endedCallIdsMemory.set(item[0], item[1]);
        }
      }
    }
  } catch {
    // Ignore storage read errors.
  }
}

/**
 * Persists a finished callId so an out-of-order call:incoming push never rings,
 * even if the Android headless JS process restarts between pushes.
 */
export async function markCallIdEnded(callId: string): Promise<void> {
  if (!callId) return;
  await ensureEndedLoaded();
  const now = Date.now();
  endedCallIdsMemory.set(callId, now);
  pruneEndedMap(now);

  if (activeIncomingMemory?.callId === callId) {
    activeIncomingMemory = null;
  }

  try {
    await AsyncStorage.setItem(ENDED_CALLS_KEY, JSON.stringify([...endedCallIdsMemory.entries()]));
  } catch {
    // Ignore storage write errors.
  }

  try {
    const active = await getActiveIncomingCall();
    if (active?.callId === callId) {
      await AsyncStorage.removeItem(ACTIVE_INCOMING_KEY);
    }
    const pending = await getPendingIncomingCallAction();
    if (pending?.call.callId === callId) {
      await AsyncStorage.removeItem(PENDING_ACTION_KEY);
    }
  } catch {
    // Ignore cleanup errors.
  }
}

export async function isCallIdEnded(callId: string): Promise<boolean> {
  if (!callId) return true;
  await ensureEndedLoaded();
  const ts = endedCallIdsMemory.get(callId);
  if (ts !== undefined && Date.now() - ts <= ENDED_CALL_TTL_MS) {
    return true;
  }
  // Re-read storage in case another headless task instance wrote to it.
  try {
    const raw = await AsyncStorage.getItem(ENDED_CALLS_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return false;
    const now = Date.now();
    for (const item of parsed) {
      if (
        Array.isArray(item) &&
        item[0] === callId &&
        typeof item[1] === 'number' &&
        now - item[1] <= ENDED_CALL_TTL_MS
      ) {
        endedCallIdsMemory.set(item[0], item[1]);
        return true;
      }
    }
  } catch {
    // Ignore storage errors.
  }
  return false;
}

export function isCallIdEndedSync(callId: string): boolean {
  if (!callId) return false;
  const ts = endedCallIdsMemory.get(callId);
  return ts !== undefined && Date.now() - ts <= ENDED_CALL_TTL_MS;
}

export function getActiveIncomingCallSync(): ActiveIncomingCallRecord | null {
  if (!activeIncomingMemory) return null;
  if (Date.now() - activeIncomingMemory.receivedAtMs > CALL_RING_TIMEOUT_MS + 5_000) {
    activeIncomingMemory = null;
    return null;
  }
  return activeIncomingMemory;
}

export async function setActiveIncomingCall(record: ActiveIncomingCallRecord): Promise<void> {
  activeIncomingMemory = record;
  try {
    await AsyncStorage.setItem(ACTIVE_INCOMING_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage errors.
  }
}

export async function getActiveIncomingCall(): Promise<ActiveIncomingCallRecord | null> {
  const mem = getActiveIncomingCallSync();
  if (mem) return mem;
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_INCOMING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveIncomingCallRecord;
    if (
      !parsed ||
      typeof parsed.callId !== 'string' ||
      typeof parsed.receivedAtMs !== 'number' ||
      Date.now() - parsed.receivedAtMs > CALL_RING_TIMEOUT_MS + 5_000
    ) {
      await AsyncStorage.removeItem(ACTIVE_INCOMING_KEY).catch(() => {});
      return null;
    }
    activeIncomingMemory = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export async function clearActiveIncomingCall(callId?: string): Promise<void> {
  if (callId && activeIncomingMemory?.callId !== callId) {
    // Still check AsyncStorage if a different JS instance stored it.
    try {
      const raw = await AsyncStorage.getItem(ACTIVE_INCOMING_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as ActiveIncomingCallRecord;
      if (parsed?.callId === callId) {
        await AsyncStorage.removeItem(ACTIVE_INCOMING_KEY);
      }
    } catch {
      // Ignore storage errors.
    }
    return;
  }
  activeIncomingMemory = null;
  try {
    await AsyncStorage.removeItem(ACTIVE_INCOMING_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export async function setPendingIncomingCallAction(
  action: PendingIncomingCallAction,
): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_ACTION_KEY, JSON.stringify(action));
  } catch {
    // Ignore storage errors.
  }
}

export async function getPendingIncomingCallAction(): Promise<PendingIncomingCallAction | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_ACTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingIncomingCallAction;
    if (
      !parsed ||
      !parsed.call ||
      typeof parsed.call.callId !== 'string' ||
      typeof parsed.createdAtMs !== 'number' ||
      Date.now() - parsed.createdAtMs > PENDING_ACTION_TTL_MS
    ) {
      await AsyncStorage.removeItem(PENDING_ACTION_KEY).catch(() => {});
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function consumePendingIncomingCallAction(): Promise<PendingIncomingCallAction | null> {
  const pending = await getPendingIncomingCallAction();
  if (!pending) return null;
  await AsyncStorage.removeItem(PENDING_ACTION_KEY).catch(() => {});
  return pending;
}

export async function saveCachedFid(fid: string): Promise<void> {
  if (!fid) return;
  try {
    await AsyncStorage.setItem(CACHED_FID_KEY, fid);
  } catch {
    // Ignore storage errors.
  }
}

export async function readCachedFid(): Promise<string | null> {
  try {
    const value = await AsyncStorage.getItem(CACHED_FID_KEY);
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}
