import { Platform } from 'react-native';

import { env } from '@/config/env';

/** Injects a transport without changing the request contract used by services. */
export type ApiAdapter = (path: string, init: RequestInit) => Promise<Response>;

export interface RequestOptions extends RequestInit {
  token?: string;
  json?: object;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details: string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function createFetchAdapter(baseUrl: string): ApiAdapter {
  return async (path, init) => {
    if (!baseUrl) throw new Error('API_URL chưa được cấu hình.');
    if (__DEV__ && Platform.OS === 'web' && env.webApiProxy && path.startsWith('/api/')) {
      return fetch(path, init);
    }
    const base = new URL(baseUrl);
    if (
      !['https:', 'http:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    ) {
      throw new Error('API_URL phải là địa chỉ HTTP(S) của backend.');
    }
    return fetch(`${base.href.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`, init);
  };
}

export function createApiClient(adapter: ApiAdapter = createFetchAdapter(env.apiUrl)) {
  async function request<T>(
    path: string,
    { token, json, ...init }: RequestOptions = {},
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (json !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await adapter(path, {
      ...init,
      headers,
      body: json === undefined ? init.body : JSON.stringify(json),
    });
    if (response.status === 204) return undefined as T;

    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const error = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
      const details = Array.isArray(error.details)
        ? error.details.filter((detail): detail is string => typeof detail === 'string')
        : [];
      throw new ApiError(
        response.status,
        typeof error.message === 'string' ? error.message : `HTTP ${response.status}`,
        details,
      );
    }
    if (body === undefined) throw new ApiError(response.status, 'Phản hồi API không phải JSON.');
    return body as T;
  }

  return {
    request,
    /** Reads data from the OpenAPI success envelope, including data: null. */
    async requestData<T>(path: string, options?: RequestOptions): Promise<T> {
      const response = await request<{ success: boolean; data: T }>(path, options);
      if (!response || response.success !== true || !Object.hasOwn(response, 'data')) {
        throw new Error('Phản hồi API không đúng định dạng dữ liệu.');
      }
      return response.data;
    },
  };
}

export const apiClient = createApiClient();
