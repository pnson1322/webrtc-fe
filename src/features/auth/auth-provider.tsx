import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { subscribeToApiSessionEnd } from '@/services/api-auth-service';
import { authService, isApiAuthEnabled } from '@/services/auth';
import {
  SessionExpiredError,
  type AuthChallenge,
  type Credentials,
  type ProfileDraft,
  type Registration,
  type Session,
} from '@/services/auth-contract';
import { mockAuthService } from '@/services/mock-auth-service';
import {
  stopPushDeviceListener,
  syncPushDeviceWithBackend,
} from '@/services/push-device-service';
import type { User } from '@/types';

type AuthStatus = 'loading' | 'signed-out' | 'profile-setup' | 'permissions' | 'ready';

interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  isApiMode: boolean;
  challenge: AuthChallenge | null;
  login(credentials: Credentials): Promise<'otp' | 'signed-in'>;
  register(input: Registration | Extract<Credentials, { phone: string }>): Promise<void>;
  loginWithGoogle(): Promise<void>;
  sendResetCode(contact: string): Promise<void>;
  verifyOtp(code: string): Promise<void>;
  resendVerification(): Promise<void>;
  resetPassword(code: string, password: string): Promise<void>;
  completeProfile(profile?: ProfileDraft): Promise<void>;
  setAvatar(imageUri: string | null): Promise<void>;
  completePermissions(): Promise<void>;
  logout(): Promise<void>;
  getSession: typeof authService.getSession;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [challenge, setChallenge] = useState<AuthChallenge | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = isApiAuthEnabled
      ? subscribeToApiSessionEnd(() => {
          setSession(null);
          setChallenge(null);
        })
      : undefined;
    async function restoreSession() {
      try {
        const restored = await authService.restoreSession();
        if (active) setSession(restored);
      } catch (error) {
        console.warn('Không thể khôi phục phiên đăng nhập.', error);
      } finally {
        if (active) setLoading(false);
      }
    }
    void restoreSession();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  function getStatus(): AuthStatus {
    if (loading) return 'loading';
    if (!session) return 'signed-out';
    if (!session.hasProfile) return 'profile-setup';
    return session.hasCompletedPermissions ? 'ready' : 'permissions';
  }

  async function beginChallenge(request: Promise<AuthChallenge>) {
    const nextChallenge = await request;
    setChallenge(nextChallenge);
  }

  const value: AuthContextValue = {
    user: session?.user ?? null,
    status: getStatus(),
    isApiMode: isApiAuthEnabled,
    challenge,
    async login(credentials) {
      const result = await authService.login(credentials);
      if ('purpose' in result) {
        setChallenge(result);
        return 'otp';
      }
      setChallenge(null);
      setSession(result);
      void syncPushDeviceWithBackend();
      return 'signed-in';
    },
    register: (input) => beginChallenge(authService.register(input)),
    loginWithGoogle: () => beginChallenge(authService.loginWithGoogle()),
    sendResetCode: (contact) => beginChallenge(mockAuthService.sendResetCode(contact)),
    async verifyOtp(code) {
      if (!challenge || challenge.purpose === 'reset') throw new Error('Hãy yêu cầu mã OTP trước.');
      const result = await authService.verifyOtp(challenge, code);
      if (result.purpose === 'sign-in') {
        setSession(result.session);
        setChallenge(null);
        void syncPushDeviceWithBackend();
      }
    },
    async resendVerification() {
      if (!challenge) throw new Error('Hãy nhập email cần xác minh.');
      await authService.resendVerification(challenge);
    },
    async resetPassword(code, password) {
      if (challenge?.purpose !== 'reset') throw new Error('Hãy yêu cầu mã khôi phục trước.');
      const result = await mockAuthService.verifyOtp(challenge, code);
      if (result.purpose !== 'reset') throw new Error('Mã khôi phục không hợp lệ.');
      await mockAuthService.resetPassword(result.resetToken, password);
      setChallenge(null);
    },
    async completeProfile(profile) {
      if (!session) throw new SessionExpiredError();
      setSession(await authService.completeProfile(session, profile));
    },
    async setAvatar(imageUri) {
      if (!session) throw new SessionExpiredError();
      setSession(await authService.setAvatar(session, imageUri));
    },
    async completePermissions() {
      if (!session?.hasProfile) throw new Error('Hãy thiết lập hồ sơ trước.');
      setSession(await authService.completePermissions(session));
    },
    async logout() {
      stopPushDeviceListener();
      await authService.logout();
      setSession(null);
      setChallenge(null);
    },
    getSession: authService.getSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth phải được gọi bên trong AuthProvider.');
  return auth;
}
