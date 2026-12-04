import { authMockAdapter } from '@/mocks/auth-adapter';

import { createApiClient } from './api-client';
import type { AuthChallenge, Credentials, Session, VerifyOtpResult } from './auth-contract';
import { sessionStorage } from './session-storage';

const client = createApiClient(authMockAdapter);

function post<T>(path: string, body?: object) {
  return client.request<T>(`/auth/${path}`, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function saveSession(session: Session): Promise<Session> {
  await sessionStorage.write(JSON.stringify(session));
  return session;
}

export const authService = {
  login: (credentials: Credentials) => post<AuthChallenge>('login', credentials),
  register: (credentials: Credentials) => post<AuthChallenge>('register', credentials),
  loginWithGoogle: () => post<AuthChallenge>('google'),
  sendResetCode: (email: string) => post<AuthChallenge>('reset-code', { email }),
  async verifyOtp(challenge: AuthChallenge, code: string) {
    const result = await post<VerifyOtpResult>('verify-otp', { challenge, code });
    if (result.purpose === 'sign-in') await saveSession(result.session);
    return result;
  },
  resetPassword: (resetToken: string, password: string) =>
    post<void>('reset-password', { resetToken, password }),
  async logout() {
    await post<void>('logout');
    await sessionStorage.clear();
  },
  async getSession(): Promise<Session | null> {
    const value = await sessionStorage.read();
    if (!value) return null;
    try {
      const session = JSON.parse(value) as Session | null;
      return session?.token === 'mock-session' && session.user?.id ? session : null;
    } catch {
      return null;
    }
  },
};
