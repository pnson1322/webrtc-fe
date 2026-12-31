import { apiClient } from './api-client';
import type { AuthTokens, EmailCredentials, Registration } from './auth-contract';

/** Mirrors UserProfileDto in the current OpenAPI contract. */
export interface ApiUserProfile {
  id: string;
  email: string;
  username: string;
  phone: string | null;
  displayName: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface UpdateApiUserProfile {
  displayName?: string;
  username?: string;
  phone?: string | null;
}

function post<T>(path: string, json: object) {
  return apiClient.requestData<T>(`/api/auth/${path}`, { method: 'POST', json });
}

export const authApi = {
  register: (input: Registration) => post<null>('register', input),
  signIn: (input: EmailCredentials) => post<AuthTokens>('sign-in', input),
  verifyEmail: (email: string, code: string) => post<AuthTokens>('verify-email', { email, code }),
  resendVerification: (email: string) => post<null>('resend-verification', { email }),
  refresh: (refreshToken: string) => post<AuthTokens>('refresh', { refreshToken }),
  signOut: (refreshToken: string) => post<null>('sign-out', { refreshToken }),
  getProfile: (token: string) => apiClient.requestData<ApiUserProfile>('/api/users/me', { token }),
  updateProfile: (token: string, json: UpdateApiUserProfile) =>
    apiClient.requestData<ApiUserProfile>('/api/users/me', { token, method: 'PATCH', json }),
  /** The body is multipart, so fetch sets Content-Type with its boundary. */
  setAvatar: (token: string, body: FormData) =>
    apiClient.requestData<{ avatarUrl: string }>('/api/users/me/avatar', {
      token,
      method: 'PUT',
      body,
    }),
  removeAvatar: (token: string) =>
    apiClient.request<void>('/api/users/me/avatar', { token, method: 'DELETE' }),
  /** Registers the device's Firebase Installation ID (FID) for incoming call pushes. */
  setPushDevice: (token: string, fid: string) =>
    apiClient.request<void>('/api/users/me/push-device', {
      token,
      method: 'PUT',
      json: { fid },
    }),
};
