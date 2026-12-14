import { withApiAccess } from './api-auth-service';
import { apiClient, type RequestOptions } from './api-client';

type AuthenticatedRequestOptions = Omit<RequestOptions, 'token'>;

/** Protected REST requests share the same session and token rotation as Socket.IO. */
export const authenticatedApiClient = {
  async request<T>(path: string, options?: AuthenticatedRequestOptions): Promise<T> {
    const { data } = await withApiAccess((token) =>
      apiClient.request<T>(path, { ...options, token }),
    );
    return data;
  },
  async requestData<T>(path: string, options?: AuthenticatedRequestOptions): Promise<T> {
    const { data } = await withApiAccess((token) =>
      apiClient.requestData<T>(path, { ...options, token }),
    );
    return data;
  },
};
