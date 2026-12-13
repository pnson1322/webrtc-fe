import { env } from '@/config/env';

import { sessionStorage } from './session-storage';

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
}

interface StoredSessionShape {
  token?: unknown;
  accessToken?: unknown;
  refreshToken?: unknown;
  [key: string]: unknown;
}

interface RefreshEnvelope {
  success?: boolean;
  data?: {
    accessToken?: unknown;
    refreshToken?: unknown;
  };
  message?: unknown;
}

const MOCK_SESSION_TOKEN = 'mock-session';

type AuthExpiredListener = () => void;

class CallTokenProvider {
  private memoryTokens: AuthTokenPair | null = null;
  private inFlightRefresh: Promise<string | null> | null = null;
  private authExpiredListeners = new Set<AuthExpiredListener>();

  onAuthExpired(listener: AuthExpiredListener): () => void {
    this.authExpiredListeners.add(listener);
    return () => {
      this.authExpiredListeners.delete(listener);
    };
  }

  setTokens(tokens: AuthTokenPair | null): void {
    this.memoryTokens = tokens
      ? {
          accessToken: tokens.accessToken.trim(),
          refreshToken: tokens.refreshToken.trim(),
        }
      : null;
  }

  async persistTokens(tokens: AuthTokenPair): Promise<void> {
    this.setTokens(tokens);
    const existing = await this.readRawSession();
    const merged: StoredSessionShape = {
      ...(existing ?? {}),
      token: tokens.accessToken,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
    await sessionStorage.write(JSON.stringify(merged));
  }

  async clearTokens(): Promise<void> {
    this.memoryTokens = null;
    const existing = await this.readRawSession();
    if (!existing) return;
    if (existing.token === MOCK_SESSION_TOKEN) return;
    await sessionStorage.clear();
  }

  getCachedAccessToken(): string | null {
    return this.memoryTokens?.accessToken ?? null;
  }

  async getAccessToken(): Promise<string | null> {
    if (this.memoryTokens?.accessToken) {
      return this.memoryTokens.accessToken;
    }

    const stored = await this.loadTokensFromStorage();
    return stored?.accessToken ?? null;
  }

  async getRefreshToken(): Promise<string | null> {
    if (this.memoryTokens?.refreshToken) {
      return this.memoryTokens.refreshToken;
    }

    const stored = await this.loadTokensFromStorage();
    return stored?.refreshToken ?? null;
  }

  async hasRealAccessToken(): Promise<boolean> {
    const token = await this.getAccessToken();
    return Boolean(token && token !== MOCK_SESSION_TOKEN);
  }

  /**
   * Single-flight token refresh for POST /api/auth/refresh.
   * Refresh tokens are single-use on the backend, so concurrent callers
   * share the same in-flight promise.
   */
  async refreshAccessToken(): Promise<string | null> {
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }

    const task = this.executeRefresh().finally(() => {
      this.inFlightRefresh = null;
    });

    this.inFlightRefresh = task;
    return task;
  }

  private async executeRefresh(): Promise<string | null> {
    const baseUrl = env.apiUrl.replace(/\/+$/, '');
    if (!baseUrl) return null;

    const refreshToken = await this.getRefreshToken();
    if (!refreshToken) {
      this.notifyAuthExpired();
      return null;
    }

    try {
      const response = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      });

      const body = (await response.json().catch(() => null)) as RefreshEnvelope | null;
      const nextAccess = body?.data?.accessToken;
      const nextRefresh = body?.data?.refreshToken;

      if (!response.ok || typeof nextAccess !== 'string' || typeof nextRefresh !== 'string') {
        if (response.status === 401) {
          await this.clearTokens();
          this.notifyAuthExpired();
        }
        return null;
      }

      await this.persistTokens({
        accessToken: nextAccess,
        refreshToken: nextRefresh,
      });
      return nextAccess;
    } catch {
      return null;
    }
  }

  private async loadTokensFromStorage(): Promise<AuthTokenPair | null> {
    const raw = await this.readRawSession();
    if (!raw) return null;

    const access =
      typeof raw.accessToken === 'string'
        ? raw.accessToken
        : typeof raw.token === 'string'
          ? raw.token
          : '';

    if (!access || access === MOCK_SESSION_TOKEN) {
      return null;
    }

    const refresh = typeof raw.refreshToken === 'string' ? raw.refreshToken : '';
    const pair: AuthTokenPair = {
      accessToken: access,
      refreshToken: refresh,
    };
    this.memoryTokens = pair;
    return pair;
  }

  private async readRawSession(): Promise<StoredSessionShape | null> {
    try {
      const value = await sessionStorage.read();
      if (!value) return null;
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? (parsed as StoredSessionShape) : null;
    } catch {
      return null;
    }
  }

  private notifyAuthExpired(): void {
    for (const listener of this.authExpiredListeners) {
      listener();
    }
  }
}

export const callTokenProvider = new CallTokenProvider();
