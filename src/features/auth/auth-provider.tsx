import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { authService, saveSession } from '@/services/auth';
import type { AuthChallenge, Credentials, Session } from '@/services/auth-contract';
import type { User } from '@/types';

type AuthStatus = 'loading' | 'signed-out' | 'profile-setup' | 'permissions' | 'ready';

interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  challenge: AuthChallenge | null;
  canResetPassword: boolean;
  login(credentials: Credentials): Promise<'ready' | 'otp'>;
  register(credentials: Credentials): Promise<void>;
  loginWithGoogle(): Promise<void>;
  sendResetCode(email: string): Promise<void>;
  verifyOtp(code: string): Promise<AuthChallenge['purpose']>;
  resetPassword(password: string): Promise<void>;
  completeProfile(displayName: string): Promise<void>;
  completePermissions(): Promise<void>;
  logout(): Promise<void>;
  getSession: typeof authService.getSession;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [challenge, setChallenge] = useState<AuthChallenge | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const restored = await authService.getSession();
        if (active) setSession(restored);
      } catch (error) {
        console.warn('Không thể khôi phục phiên đăng nhập mock.', error);
      } finally {
        if (active) setLoading(false);
      }
    }
    void restoreSession();
    return () => {
      active = false;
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
    setResetToken(null);
    setChallenge(nextChallenge);
  }

  const value: AuthContextValue = {
    user: session?.user ?? null,
    status: getStatus(),
    challenge,
    canResetPassword: resetToken !== null,
    async login(credentials) {
      const result = await authService.login(credentials);
      if (result.kind === 'session') {
        setSession(result.session);
        setChallenge(null);
        setResetToken(null);
        return 'ready';
      }
      setResetToken(null);
      setChallenge(result.challenge);
      return 'otp';
    },
    register: (credentials) => beginChallenge(authService.register(credentials)),
    loginWithGoogle: () => beginChallenge(authService.loginWithGoogle()),
    sendResetCode: (email) => beginChallenge(authService.sendResetCode(email)),
    async verifyOtp(code) {
      if (!challenge) throw new Error('Hãy yêu cầu mã OTP trước.');
      const result = await authService.verifyOtp(challenge, code);
      if (result.purpose === 'sign-in') {
        setSession(result.session);
        setChallenge(null);
      } else {
        setResetToken(result.resetToken);
      }
      return result.purpose;
    },
    async resetPassword(password) {
      if (!resetToken) throw new Error('Hãy xác thực mã OTP trước.');
      await authService.resetPassword(resetToken, password);
      setResetToken(null);
      setChallenge(null);
    },
    async completeProfile(displayName) {
      if (!session) throw new Error('Phiên đăng nhập đã hết.');
      setSession(
        await saveSession({ ...session, user: { ...session.user, displayName }, hasProfile: true }),
      );
    },
    async completePermissions() {
      if (!session?.hasProfile) throw new Error('Hãy thiết lập hồ sơ trước.');
      setSession(await saveSession({ ...session, hasCompletedPermissions: true }));
    },
    async logout() {
      await authService.logout();
      setSession(null);
      setChallenge(null);
      setResetToken(null);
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
