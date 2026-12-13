import type { User } from '@/types';

export type Credentials = { email: string; password: string } | { phone: string; password: string };

export type AuthChallenge =
  { purpose: 'sign-in'; user: User } | { purpose: 'reset'; email: string };

export interface Session {
  token: string;
  accessToken?: string;
  refreshToken?: string;
  user: User;
  hasProfile: boolean;
  hasCompletedPermissions: boolean;
}

export type LoginResult =
  | { kind: 'session'; session: Session }
  | { kind: 'challenge'; challenge: AuthChallenge };

export type VerifyOtpResult =
  { purpose: 'sign-in'; session: Session } | { purpose: 'reset'; resetToken: string };
