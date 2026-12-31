import { Platform } from 'react-native';

import { env } from '@/config/env';
import { colors } from '@/theme';
import type { User } from '@/types';

import { ApiError } from './api-client';
import { authApi, type ApiUserProfile } from './auth-api';
import {
  SessionExpiredError,
  type ApiSession,
  type AuthService,
  type AuthTokens,
  type Session,
} from './auth-contract';
import { apiSessionStorage } from './session-storage';

export interface ApiAccess {
  readonly generation: number;
  readonly revision: number;
  readonly accessToken: string;
}

let generation = 0;
let revision = 0;
let sessionTasks = Promise.resolve();
const sessionEndListeners = new Set<() => void>();

export function subscribeToApiSessionEnd(listener: () => void) {
  sessionEndListeners.add(listener);
  return () => {
    sessionEndListeners.delete(listener);
  };
}

function advanceSession() {
  generation += 1;
  for (const listener of sessionEndListeners) {
    try {
      listener();
    } catch {
      console.warn('Không hoàn tất được một thao tác dọn dẹp phiên.');
    }
  }
}

// Keep token rotation and storage writes in order without serializing protected requests.
function runSessionTask<T>(task: () => Promise<T>): Promise<T> {
  const result = sessionTasks.then(task);
  sessionTasks = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function toUser(profile: ApiUserProfile): User {
  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.displayName,
    username: profile.username,
    phone: profile.phone ?? undefined,
    avatarUrl: profile.avatarUrl ?? undefined,
    avatarColor: colors.lime,
    isOnline: true,
  };
}

async function getSession(): Promise<ApiSession | null> {
  const value = await apiSessionStorage.read();
  if (!value) return null;
  try {
    const { apiUrl, session } = JSON.parse(value) as { apiUrl: string; session: ApiSession };
    return apiUrl === env.apiUrl && session?.accessToken && session.refreshToken && session.user?.id
      ? session
      : null;
  } catch {
    return null;
  }
}

async function saveSession(session: ApiSession): Promise<ApiSession> {
  await apiSessionStorage.write(JSON.stringify({ apiUrl: env.apiUrl, session }));
  return session;
}

async function clearSession() {
  await apiSessionStorage.clear();
  advanceSession();
}

async function requireSession(expectedGeneration = generation, expectedUser?: Session) {
  const current = await getSession();
  if (
    !current ||
    expectedGeneration !== generation ||
    (expectedUser && (!('accessToken' in expectedUser) || expectedUser.user.id !== current.user.id))
  ) {
    throw new SessionExpiredError();
  }
  return current;
}

function toAccess(session: ApiSession): ApiAccess {
  return { generation, revision, accessToken: session.accessToken };
}

export function getApiAccess(expectedGeneration?: number): Promise<ApiAccess> {
  return runSessionTask(async () => toAccess(await requireSession(expectedGeneration)));
}

function isUnauthorized(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

export function refreshApiAccess(
  rejected: ApiAccess,
  options?: { preserveSessionOnUnauthorized?: boolean },
): Promise<ApiAccess> {
  return runSessionTask(async () => {
    const current = await requireSession(rejected.generation);
    if (rejected.revision !== revision) return toAccess(current);
    try {
      const tokens = await authApi.refresh(current.refreshToken);
      const renewed = await saveSession({ ...current, ...tokens });
      revision += 1;
      return toAccess(renewed);
    } catch (error) {
      if (!isUnauthorized(error)) throw error;
      if (options?.preserveSessionOnUnauthorized) {
        throw error;
      }
      await clearSession();
      throw new SessionExpiredError();
    }
  });
}

async function invalidateIfCurrent(rejected: ApiAccess) {
  await runSessionTask(async () => {
    if (rejected.generation === generation && rejected.revision === revision) await clearSession();
  });
}

export async function withApiAccess<T>(
  request: (token: string) => Promise<T>,
  expectedUser?: Session,
): Promise<{ data: T; access: ApiAccess }> {
  let access = await runSessionTask(async () =>
    toAccess(await requireSession(undefined, expectedUser)),
  );
  let data: T;
  try {
    data = await request(access.accessToken);
  } catch (error) {
    if (!isUnauthorized(error)) throw error;
    access = await refreshApiAccess(access);
    try {
      data = await request(access.accessToken);
    } catch (retryError) {
      if (!isUnauthorized(retryError)) throw retryError;
      await invalidateIfCurrent(access);
      throw new SessionExpiredError();
    }
  }
  if (access.generation !== generation) throw new SessionExpiredError();
  return { data, access };
}

async function createSession(tokens: AuthTokens, hasProfile: boolean): Promise<ApiSession> {
  const profile = await authApi.getProfile(tokens.accessToken);
  const session = await saveSession({
    ...tokens,
    user: toUser(profile),
    hasProfile,
    hasCompletedPermissions: false,
  });
  advanceSession();
  return session;
}

function saveProfile(access: ApiAccess, profile: ApiUserProfile, completed = false) {
  return runSessionTask(async () => {
    const current = await requireSession(access.generation);
    return saveSession({
      ...current,
      user: toUser(profile),
      hasProfile: current.hasProfile || completed,
    });
  });
}

async function toAvatarForm(imageUri: string) {
  const form = new FormData();
  if (Platform.OS === 'web') {
    form.append('file', await (await fetch(imageUri)).blob(), 'avatar.jpg');
  } else {
    // React Native reads the file from its uri when it sends the request.
    form.append('file', { uri: imageUri, name: 'avatar.jpg', type: 'image/jpeg' } as never);
  }
  return form;
}

const avatarErrors: Record<number, string> = {
  400: 'Chỉ dùng được ảnh JPEG, PNG hoặc WebP.',
  413: 'Ảnh lớn hơn 5 MB. Hãy chọn ảnh khác.',
  502: 'Chưa lưu được ảnh đại diện. Hãy thử lại.',
  503: 'Chưa đổi được ảnh đại diện lúc này. Hãy thử lại sau.',
};

export const apiAuthService: AuthService = {
  login: (credentials) =>
    runSessionTask(async () => {
      if (!('email' in credentials)) throw new Error('Máy chủ hiện hỗ trợ đăng nhập bằng email.');
      let tokens: AuthTokens;
      try {
        tokens = await authApi.signIn(credentials);
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
          return { purpose: 'verify-email', email: credentials.email };
        }
        throw error;
      }
      return createSession(tokens, true);
    }),
  async register(input) {
    if (!('email' in input)) throw new Error('Máy chủ hiện hỗ trợ đăng ký bằng email.');
    await authApi.register(input);
    return { purpose: 'verify-email', email: input.email, sentAt: Date.now() };
  },
  async loginWithGoogle() {
    throw new Error('Vui lòng đăng nhập bằng email để tiếp tục.');
  },
  async sendResetCode() {
    throw new Error('Máy chủ chưa hỗ trợ gửi mã đặt lại mật khẩu.');
  },
  verifyOtp: (challenge, code) =>
    runSessionTask(async () => {
      if (challenge.purpose !== 'verify-email') throw new Error('Hãy yêu cầu mã xác minh email.');
      const tokens = await authApi.verifyEmail(challenge.email, code);
      const session = await createSession(tokens, false);
      return { purpose: 'sign-in', session };
    }),
  async resendVerification(challenge) {
    if (challenge.purpose !== 'verify-email') throw new Error('Hãy nhập email cần xác minh.');
    await authApi.resendVerification(challenge.email);
  },
  async resetPassword() {
    throw new Error('Máy chủ chưa hỗ trợ đặt lại mật khẩu.');
  },
  async completeProfile(expected, profile) {
    if (!profile) {
      return runSessionTask(async () => {
        const current = await requireSession(undefined, expected);
        return saveSession({ ...current, hasProfile: true });
      });
    }
    const { displayName, username, phone } = profile;
    const { access, data } = await withApiAccess(
      (token) =>
        authApi.updateProfile(token, {
          displayName,
          username,
          // undefined keeps the current phone; null clears it on the backend.
          ...(phone !== undefined ? { phone } : {}),
        }),
      expected,
    );
    return saveProfile(access, data, true);
  },
  async setAvatar(expected, imageUri) {
    let result: { data: string | null; access: ApiAccess };
    try {
      result = await withApiAccess(async (token) => {
        if (!imageUri) return (await authApi.removeAvatar(token), null);
        return (await authApi.setAvatar(token, await toAvatarForm(imageUri))).avatarUrl;
      }, expected);
    } catch (error) {
      const message = error instanceof ApiError ? avatarErrors[error.status] : undefined;
      throw message ? new Error(message) : error;
    }
    const { access, data: avatarUrl } = result;
    return runSessionTask(async () => {
      const current = await requireSession(access.generation);
      const user = { ...current.user, avatarUrl: avatarUrl ?? undefined };
      return saveSession({ ...current, user });
    });
  },
  completePermissions: (expected) =>
    runSessionTask(async () => {
      const session = await requireSession(undefined, expected);
      return saveSession({ ...session, hasCompletedPermissions: true });
    }),
  logout: () =>
    runSessionTask(async () => {
      const session = await getSession();
      if (session) await authApi.signOut(session.refreshToken);
      await clearSession();
    }),
  getSession,
  async restoreSession() {
    try {
      const { access, data } = await withApiAccess(authApi.getProfile);
      return saveProfile(access, data);
    } catch (error) {
      if (error instanceof SessionExpiredError) return null;
      if (error instanceof TypeError || (error instanceof ApiError && error.status >= 500)) {
        return getSession();
      }
      throw error;
    }
  },
};
