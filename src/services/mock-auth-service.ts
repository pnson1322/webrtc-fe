import { authMockAdapter } from '@/mocks/auth-adapter';

import { createApiClient } from './api-client';
import {
  SessionExpiredError,
  type AuthService,
  type MockAuthChallenge,
  type MockSession,
  type VerifyOtpResult,
} from './auth-contract';
import { sessionStorage } from './session-storage';

const client = createApiClient(authMockAdapter);

function post<T>(path: string, json?: object) {
  return client.request<T>(`/auth/${path}`, { method: 'POST', json });
}

async function saveSession(session: MockSession): Promise<MockSession> {
  await sessionStorage.write(JSON.stringify(session));
  return session;
}

async function getSession(): Promise<MockSession | null> {
  const value = await sessionStorage.read();
  if (!value) return null;
  try {
    const session = JSON.parse(value) as MockSession | null;
    return session?.token === 'mock-session' && session.user?.id ? session : null;
  } catch {
    return null;
  }
}

export const mockAuthService: AuthService = {
  login: (credentials) => post<MockAuthChallenge>('login', credentials),
  register: (input) =>
    post<MockAuthChallenge>(
      'register',
      'email' in input ? { email: input.email, password: input.password } : input,
    ),
  loginWithGoogle: () => post<MockAuthChallenge>('google'),
  sendResetCode: (contact) => post<MockAuthChallenge>('reset-code', { contact }),
  async verifyOtp(challenge, code) {
    const result = await post<VerifyOtpResult>('verify-otp', { challenge, code });
    if (result.purpose === 'sign-in' && 'token' in result.session)
      await saveSession(result.session);
    return result;
  },
  async resendVerification() {
    // The demo always uses 123456.
  },
  resetPassword: (resetToken, password) => post<void>('reset-password', { resetToken, password }),
  async completeProfile(session, profile) {
    if (!('token' in session)) throw new SessionExpiredError();
    return saveSession({
      ...session,
      user: {
        ...session.user,
        ...profile,
        phone: profile?.phone === null ? undefined : (profile?.phone ?? session.user.phone),
      },
      hasProfile: true,
    });
  },
  async setAvatar(session) {
    // SecureStore is too small for an image, so useProfile keeps the demo avatar instead.
    if (!('token' in session)) throw new SessionExpiredError();
    return session;
  },
  async completePermissions(session) {
    if (!('token' in session)) throw new SessionExpiredError();
    return saveSession({ ...session, hasCompletedPermissions: true });
  },
  async logout() {
    await post<void>('logout');
    await sessionStorage.clear();
  },
  getSession,
  restoreSession: getSession,
};
