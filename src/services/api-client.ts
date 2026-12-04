import { env } from '@/config/env';

/** Injects a transport without changing the request contract used by services. */
export type ApiAdapter = (path: string, init: RequestInit) => Promise<Response>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function createFetchAdapter(baseUrl: string): ApiAdapter {
  return async (path, init) => {
    if (!baseUrl) throw new Error('API_URL chưa được cấu hình.');
    return fetch(`${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`, init);
  };
}

export function createApiClient(adapter: ApiAdapter = createFetchAdapter(env.apiUrl)) {
  return {
    async request<T>(path: string, { token, ...init }: RequestInit & { token?: string } = {}) {
      const headers = new Headers(init.headers);
      if (!headers.has('Accept')) headers.set('Accept', 'application/json');
      if (token) headers.set('Authorization', `Bearer ${token}`);

      const response = await adapter(path, { ...init, headers });
      const body: unknown = await response.json().catch((error: unknown) => {
        if (!response.ok || response.status === 204) return undefined;
        throw error;
      });
      if (!response.ok) {
        const message = body && typeof body === 'object' && 'message' in body ? body.message : null;
        throw new ApiError(
          response.status,
          typeof message === 'string' ? message : `HTTP ${response.status}`,
        );
      }
      return body as T;
    },
  };
}

export const apiClient = createApiClient();
