import { Platform } from 'react-native';

export interface AvatarUploadInput {
  uri: string;
  name?: string;
  mimeType?: string;
  base64?: string;
}

const cachedByUri = new Map<string, { name: string; mimeType: string; bytes: Uint8Array }>();
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64(input: string): Uint8Array {
  const clean = input.replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
  const len = clean.length;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((len * 3) / 4) - padding;
  const out = new Uint8Array(Math.max(0, byteLength));

  let offset = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i] ?? '');
    const c1 = BASE64_CHARS.indexOf(clean[i + 1] ?? '');
    const c2 = clean[i + 2] === '=' ? -1 : BASE64_CHARS.indexOf(clean[i + 2] ?? '');
    const c3 = clean[i + 3] === '=' ? -1 : BASE64_CHARS.indexOf(clean[i + 3] ?? '');
    if (c0 < 0 || c1 < 0) break;
    const n = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
    if (offset < out.length) out[offset++] = (n >> 16) & 0xff;
    if (c2 >= 0 && offset < out.length) out[offset++] = (n >> 8) & 0xff;
    if (c3 >= 0 && offset < out.length) out[offset++] = n & 0xff;
  }
  return out;
}

function guessMimeType(name: string, fallback = 'image/jpeg'): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return fallback;
}

/** Keeps decoded bytes for a freshly picked local image so upload skips extra file I/O. */
export function rememberPickedAvatarBytes(uri: string, name: string, mimeType: string, base64: string) {
  if (Platform.OS === 'web') return;
  // Keep cache tiny; only the latest few picked avatars matter.
  if (cachedByUri.size >= 5) {
    const firstKey = cachedByUri.keys().next().value;
    if (firstKey) cachedByUri.delete(firstKey);
  }
  cachedByUri.set(uri, { name, mimeType, bytes: decodeBase64(base64) });
}

/**
 * Builds a multipart FormData payload compatible with Expo SDK 58's global `expo/fetch`.
 * On native, `expo/fetch` rejects legacy `{ uri, name, type }` objects and requires a
 * Blob or an object exposing `bytes(): Promise<Uint8Array>`.
 */
export async function buildAvatarFormData(input: AvatarUploadInput): Promise<FormData> {
  const form = new FormData();
  const name = input.name || input.uri.split('/').pop() || 'avatar.jpg';
  const type = input.mimeType || guessMimeType(name);

  if (Platform.OS === 'web') {
    const response = await fetch(input.uri);
    form.append('file', await response.blob(), name);
    return form;
  }

  let bytes: Uint8Array;
  let fileName = name;
  let mimeType = type;

  if (input.base64) {
    bytes = decodeBase64(input.base64);
  } else {
    const cached = cachedByUri.get(input.uri);
    if (cached) {
      bytes = cached.bytes;
      fileName = input.name || cached.name;
      mimeType = input.mimeType || cached.mimeType;
    } else {
      const response = await fetch(input.uri);
      bytes = new Uint8Array(await response.arrayBuffer());
    }
  }

  const part = {
    name: fileName,
    type: mimeType,
    bytes: async () => bytes,
  };
  form.append('file', part as unknown as Blob);
  return form;
}
