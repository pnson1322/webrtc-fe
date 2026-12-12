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

function toUser(profile: ApiUserProfile): User {
  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.displayName,
    username: profile.username,
    phone: profile.phone ?? undefined,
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

// Session mutations run in order because a successful refresh invalidates the previous token.
let sessionTasks = Promise.resolve();
function runSessionTask<T>(task: () => Promise<T>): Promise<T> {
  const result = sessionTasks.then(task);
  sessionTasks = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function unauthorized(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

async function expireSession(): Promise<never> {
  await apiSessionStorage.clear();
  throw new SessionExpiredError();
}

async function withAccessToken<T>(
  session: ApiSession,
  request: (token: string) => Promise<T>,
): Promise<{ session: ApiSession; data: T }> {
  try {
    return { session, data: await request(session.accessToken) };
  } catch (error) {
    if (!unauthorized(error)) throw error;
  }

  let tokens: AuthTokens;
  try {
    tokens = await authApi.refresh(session.refreshToken);
  } catch (error) {
    if (unauthorized(error)) return expireSession();
    throw error;
  }
  const renewed = await saveSession({ ...session, ...tokens });
  try {
    return { session: renewed, data: await request(renewed.accessToken) };
  } catch (error) {
    if (unauthorized(error)) return expireSession();
    throw error;
  }
}

async function requireSession(expected: Session): Promise<ApiSession> {
  const current = await getSession();
  if (!current || !('accessToken' in expected) || current.user.id !== expected.user.id) {
    throw new SessionExpiredError();
  }
  return current;
}

async function createSession(tokens: AuthTokens, hasProfile: boolean): Promise<ApiSession> {
  const profile = await authApi.getProfile(tokens.accessToken);
  return saveSession({
    ...tokens,
    user: toUser(profile),
    hasProfile,
    hasCompletedPermissions: false,
  });
}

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
    throw new Error('Máy chủ chưa hỗ trợ đăng nhập bằng Google.');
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
  completeProfile: (expected, profile) =>
    runSessionTask(async () => {
      const current = await requireSession(expected);
      if (!profile) return saveSession({ ...current, hasProfile: true });
      const { displayName, username } = profile;
      const { session, data } = await withAccessToken(current, (token) =>
        authApi.updateProfile(token, { displayName, username }),
      );
      return saveSession({ ...session, user: toUser(data), hasProfile: true });
    }),
  completePermissions: (expected) =>
    runSessionTask(async () => {
      const session = await requireSession(expected);
      return saveSession({ ...session, hasCompletedPermissions: true });
    }),
  logout: () =>
    runSessionTask(async () => {
      const session = await getSession();
      if (session) await authApi.signOut(session.refreshToken);
      await apiSessionStorage.clear();
    }),
  getSession,
  restoreSession: () =>
    runSessionTask(async () => {
      const current = await getSession();
      if (!current) return null;
      try {
        const { session, data } = await withAccessToken(current, authApi.getProfile);
        return saveSession({ ...session, user: toUser(data) });
      } catch (error) {
        if (error instanceof SessionExpiredError) return null;
        if (error instanceof TypeError || (error instanceof ApiError && error.status >= 500)) {
          return getSession();
        }
        throw error;
      }
    }),
};
