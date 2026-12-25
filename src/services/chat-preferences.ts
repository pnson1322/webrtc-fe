import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Per-account chat preferences that the backend does not store yet.
 * Muting is local only: other devices and the server do not know about it.
 */
function storageKey(userId: string) {
  return `webrtc.chat.muted.${userId}`;
}

async function readMuted(userId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export const chatPreferences = {
  readMuted,
  async setMuted(userId: string, conversationId: string, muted: boolean): Promise<void> {
    const current = new Set(await readMuted(userId));
    if (muted) current.add(conversationId);
    else current.delete(conversationId);
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify([...current]));
  },
};
