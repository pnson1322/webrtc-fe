import { env } from '@/config/env';

import {
  getApiAccess,
  refreshApiAccess,
  subscribeToApiSessionEnd,
  type ApiAccess,
} from './api-auth-service';
import { isApiAuthEnabled } from './auth';
import { SessionExpiredError } from './auth-contract';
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
const TOKEN_REFRESH_LEEWAY_MS = 30_000;

function decodeBase64Url(input: string): string | null {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const base64 = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  let buffer = 0;
  let bits = 0;

  for (let i = 0; i < base64.length; i += 1) {
    const ch = base64[i];
    if (ch === '=') break;
    const idx = chars.indexOf(ch);
    if (idx === -1) return null;
    buffer = (buffer << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  return output;
}

function isJwtExpiringSoon(token: string, leewayMs = TOKEN_REFRESH_LEEWAY_MS): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const json = decodeBase64Url(parts[1]);
    if (!json) return false;
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + leewayMs;
  } catch {
    return false;
  }
}

type AuthExpiredListener = () => void;

class CallTokenProvider {
  private memoryTokens: AuthTokenPair | null = null;
  private lastApiAccess: ApiAccess | null = null;
  private inFlightRefresh: Promise<string | null> | null = null;
  private authExpiredListeners = new Set<AuthExpiredListener>();

  constructor() {
    subscribeToApiSessionEnd(() => {
      this.memoryTokens = null;
      this.lastApiAccess = null;
      this.notifyAuthExpired();
    });
  }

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
    this.lastApiAccess = null;
    const existing = await this.readRawSession();
    if (!existing) return;
    if (existing.token === MOCK_SESSION_TOKEN) return;
    await sessionStorage.clear();
  }

  getCachedAccessToken(): string | null {
    return this.memoryTokens?.accessToken ?? this.lastApiAccess?.accessToken ?? null;
  }

  async getAccessToken(): Promise<string | null> {
    if (isApiAuthEnabled) {
      try {
        const access = await getApiAccess();
        this.lastApiAccess = access;
        this.memoryTokens = { accessToken: access.accessToken, refreshToken: '' };
        return access.accessToken;
      } catch {
        this.lastApiAccess = null;
        this.memoryTokens = null;
        return null;
      }
    }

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
   * Returns a valid access token, proactively refreshing if the JWT is expired
   * or close to expiring (useful when answering a call after the device slept >15 min).
   */
  async ensureFreshAccessToken(options?: {
    preserveSessionOnUnauthorized?: boolean;
  }): Promise<string | null> {
    const current = await this.getAccessToken();
    if (!current || current === MOCK_SESSION_TOKEN) {
      return null;
    }
    if (!isJwtExpiringSoon(current)) {
      return current;
    }
    return this.refreshAccessToken(options);
  }

  /**
   * Single-flight token refresh for POST /api/auth/refresh.
   * When live API auth is enabled, delegates to api-auth-service so REST and
   * Socket.IO share a single single-use refresh token rotation.
   */
  async refreshAccessToken(options?: {
    preserveSessionOnUnauthorized?: boolean;
  }): Promise<string | null> {
    if (isApiAuthEnabled) {
      if (this.inFlightRefresh) {
        return this.inFlightRefresh;
      }
      const task = this.executeSharedRefresh(options).finally(() => {
        this.inFlightRefresh = null;
      });
      this.inFlightRefresh = task;
      return task;
    }

    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }

    const task = this.executeRefresh(options).finally(() => {
      this.inFlightRefresh = null;
    });

    this.inFlightRefresh = task;
    return task;
  }

  private async executeSharedRefresh(options?: {
    preserveSessionOnUnauthorized?: boolean;
  }): Promise<string | null> {
    try {
      const rejected = this.lastApiAccess ?? (await getApiAccess());
      const renewed = await refreshApiAccess(rejected, options);
      this.lastApiAccess = renewed;
      this.memoryTokens = { accessToken: renewed.accessToken, refreshToken: '' };
      return renewed.accessToken;
    } catch (error) {
      if (!options?.preserveSessionOnUnauthorized) {
        this.lastApiAccess = null;
        this.memoryTokens = null;
      }
      if (error instanceof SessionExpiredError) {
        this.notifyAuthExpired();
      }
      return null;
    }
  }

  private async executeRefresh(options?: {
    preserveSessionOnUnauthorized?: boolean;
  }): Promise<string | null> {
    const baseUrl = env.apiUrl.replace(/\/+$/, '');
    if (!baseUrl) return null;

    const refreshToken = await this.getRefreshToken();
    if (!refreshToken) {
      if (!options?.preserveSessionOnUnauthorized) {
        this.notifyAuthExpired();
      }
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
        if (response.status === 401 && !options?.preserveSessionOnUnauthorized) {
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
