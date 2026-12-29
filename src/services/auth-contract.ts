import type { User } from '@/types';

export type EmailCredentials = { email: string; password: string };
export type Credentials = EmailCredentials | { phone: string; password: string };
export type Registration = EmailCredentials & {
  displayName: string;
  username: string;
  phone?: string;
};

export type MockAuthChallenge =
  { purpose: 'sign-in'; user: User } | { purpose: 'reset'; contact: string; expiresAt: number };

export type AuthChallenge =
  MockAuthChallenge | { purpose: 'verify-email'; email: string; sentAt?: number };

interface SessionState {
  user: User;
  hasProfile: boolean;
  hasCompletedPermissions: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export type MockSession = SessionState & { token: string };
export type ApiSession = SessionState & AuthTokens;
export type Session = MockSession | ApiSession;

export type ProfileDraft = Pick<User, 'displayName' | 'username' | 'bio'> & {
  /** A phone string updates it; null clears it; undefined leaves it unchanged. */
  phone?: string | null;
};

export type VerifyOtpResult =
  { purpose: 'sign-in'; session: Session } | { purpose: 'reset'; resetToken: string };

export class SessionExpiredError extends Error {
  constructor() {
    super('Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');
    this.name = 'SessionExpiredError';
  }
}

export interface AuthService {
  login(credentials: Credentials): Promise<AuthChallenge | Session>;
  register(input: Registration | Extract<Credentials, { phone: string }>): Promise<AuthChallenge>;
  loginWithGoogle(): Promise<AuthChallenge>;
  sendResetCode(contact: string): Promise<AuthChallenge>;
  verifyOtp(challenge: AuthChallenge, code: string): Promise<VerifyOtpResult>;
  resendVerification(challenge: AuthChallenge): Promise<void>;
  resetPassword(resetToken: string, password: string): Promise<void>;
  completeProfile(session: Session, profile?: ProfileDraft): Promise<Session>;
  /** Uploads a local image as the avatar, or removes it when imageUri is null. */
  setAvatar(session: Session, imageUri: string | null): Promise<Session>;
  completePermissions(session: Session): Promise<Session>;
  logout(): Promise<void>;
  getSession(): Promise<Session | null>;
  restoreSession(): Promise<Session | null>;
}
