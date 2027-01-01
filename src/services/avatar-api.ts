import type { PickedAvatar } from '@/features/settings/pick-avatar';

import { withApiAccess } from './api-auth-service';
import { apiClient } from './api-client';
import { authenticatedApiClient } from './authenticated-api-client';
import { buildAvatarFormData } from './avatar-form';

/** Mirrors AvatarDto in the OpenAPI contract. */
export interface ApiAvatar {
  avatarUrl: string;
}

function multipartBody(avatar: PickedAvatar): Promise<FormData> {
  return buildAvatarFormData(avatar);
}

/**
 * Shared avatar endpoints. Profile setup runs before the session's `hasProfile`
 * flag is set, so it passes the session explicitly; other callers use the shared
 * authenticated client.
 */
export const avatarApi = {
  /** PUT /api/users/me/avatar */
  async setMyAvatar(avatar: PickedAvatar, expectedUser?: Parameters<typeof withApiAccess>[1]) {
    const body = await multipartBody(avatar);
    if (expectedUser) {
      const { data } = await withApiAccess(
        (token) =>
          apiClient.requestData<ApiAvatar>('/api/users/me/avatar', {
            method: 'PUT',
            body,
            token,
          }),
        expectedUser,
      );
      return data;
    }
    return authenticatedApiClient.requestData<ApiAvatar>('/api/users/me/avatar', {
      method: 'PUT',
      body,
    });
  },

  /** DELETE /api/users/me/avatar */
  deleteMyAvatar(): Promise<void> {
    return authenticatedApiClient.request<void>('/api/users/me/avatar', { method: 'DELETE' });
  },

  /** PUT /api/groups/{groupId}/avatar */
  async setGroupAvatar(groupId: string, avatar: PickedAvatar): Promise<ApiAvatar> {
    return authenticatedApiClient.requestData<ApiAvatar>(
      `/api/groups/${encodeURIComponent(groupId)}/avatar`,
      { method: 'PUT', body: await multipartBody(avatar) },
    );
  },

  /** DELETE /api/groups/{groupId}/avatar */
  deleteGroupAvatar(groupId: string): Promise<void> {
    return authenticatedApiClient.request<void>(
      `/api/groups/${encodeURIComponent(groupId)}/avatar`,
      { method: 'DELETE' },
    );
  },
};
