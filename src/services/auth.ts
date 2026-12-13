import { env } from '@/config/env';
import { authMockAdapter } from '@/mocks/auth-adapter';
import { colors } from '@/theme';

import { createApiClient } from './api-client';
import type {
  AuthChallenge,
  Credentials,
  LoginResult,
  Session,
  VerifyOtpResult,
} from './auth-contract';
import { callTokenProvider } from './call-token-provider';
import { callsApi } from './calls-api';
import { sessionStorage } from './session-storage';

const mockClient = createApiClient(authMockAdapter);

interface SignInEnvelope {
  success?: boolean;
  data?: {
    accessToken?: string;
    refreshToken?: string;
  };
  message?: string;
}

function postMock<T>(path: string, body?: object) {
  return mockClient.request<T>(`/auth/${path}`, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function signInWithBackend(email: string, password: string): Promise<Session> {
  const baseUrl = env.apiUrl.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/auth/sign-in`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  const body = (await response.json().catch(() => null)) as SignInEnvelope | null;
  if (!response.ok || !body?.data?.accessToken || !body?.data?.refreshToken) {
    throw new Error(body?.message || `Sign in failed (HTTP ${response.status}).`);
  }

  const { accessToken, refreshToken } = body.data;
  callTokenProvider.setTokens({ accessToken, refreshToken });

  const profile = await callsApi.getCurrentUser();
  const session: Session = {
    token: accessToken,
    accessToken,
    refreshToken,
    user: {
      id: profile.id,
      displayName: profile.displayName,
      username: profile.username,
      email: profile.email,
      phone: profile.phone ?? undefined,
      avatarColor: colors.lime,
      isOnline: true,
    },
    hasProfile: true,
    hasCompletedPermissions: true,
  };

  return saveSession(session);
}

export async function saveSession(session: Session): Promise<Session> {
  if (session.accessToken && session.refreshToken) {
    callTokenProvider.setTokens({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
  }
  await sessionStorage.write(JSON.stringify(session));
  return session;
}

export const authService = {
  async login(credentials: Credentials): Promise<LoginResult> {
    if (env.apiUrl && 'email' in credentials) {
      const session = await signInWithBackend(credentials.email, credentials.password);
      return { kind: 'session', session };
    }
    const challenge = await postMock<AuthChallenge>('login', credentials);
    return { kind: 'challenge', challenge };
  },
  register: (credentials: Credentials) => postMock<AuthChallenge>('register', credentials),
  loginWithGoogle: () => postMock<AuthChallenge>('google'),
  sendResetCode: (email: string) => postMock<AuthChallenge>('reset-code', { email }),
  async verifyOtp(challenge: AuthChallenge, code: string) {
    const result = await postMock<VerifyOtpResult>('verify-otp', { challenge, code });
    if (result.purpose === 'sign-in') await saveSession(result.session);
    return result;
  },
  resetPassword: (resetToken: string, password: string) =>
    postMock<void>('reset-password', { resetToken, password }),
  async logout() {
    const refreshToken = await callTokenProvider.getRefreshToken();
    const baseUrl = env.apiUrl.replace(/\/+$/, '');
    if (baseUrl && refreshToken) {
      await fetch(`${baseUrl}/api/auth/sign-out`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {});
    } else {
      await postMock<void>('logout').catch(() => {});
    }
    await callTokenProvider.clearTokens();
    await sessionStorage.clear();
  },
  async getSession(): Promise<Session | null> {
    const value = await sessionStorage.read();
    if (!value) return null;
    try {
      const session = JSON.parse(value) as Session | null;
      if (!session?.user?.id) return null;
      if (session.token === 'mock-session') {
        return session;
      }
      const accessToken = session.accessToken ?? session.token;
      const refreshToken = session.refreshToken ?? '';
      if (accessToken) {
        callTokenProvider.setTokens({ accessToken, refreshToken });
        return session;
      }
      return null;
    } catch {
      return null;
    }
  },
};
