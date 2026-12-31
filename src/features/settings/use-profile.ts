import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuth } from '@/features/auth/auth-provider';
import { avatarApi } from '@/services/avatar-api';
import { toUserFriendlyAvatarError } from '@/services/user-friendly-error';
import type { ProfileDraft } from '@/services/auth-contract';
import type { User } from '@/types';

export const maxBioLength = 120;

type LocalProfile = Pick<User, 'bio' | 'avatarUrl'>;

// UserProfileDto has no bio, so it stays on this device for each account. The demo build
// also keeps its avatar here, because it has no server to upload to.
const useLocalProfiles = create<{ profiles: Record<string, LocalProfile> }>()(
  persist(() => ({ profiles: {} }), {
    name: 'webrtc.profiles',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);

/** The signed-in user, including the profile fields kept on this device. */
export function useProfile() {
  const { user, isApiMode, completeProfile, setAvatar } = useAuth();
  const local = useLocalProfiles(({ profiles }) => (user ? profiles[user.id] : undefined));
  const avatarUrl = isApiMode ? user?.avatarUrl : local?.avatarUrl;

  return {
    profile: user && { ...user, bio: local?.bio ?? user.bio, avatarUrl },
    /** avatarUrl is a picked local image, the current URL, or undefined to remove it. */
    async saveProfile({ avatarUrl: nextAvatar, ...draft }: ProfileDraft & LocalProfile) {
      if (!user) return;
      // The avatar goes first: completing the setup profile leaves that screen.
      if (isApiMode && nextAvatar !== avatarUrl) await setAvatar(nextAvatar ?? null);
      await completeProfile(draft);
      useLocalProfiles.setState(({ profiles }) => ({
        profiles: {
          ...profiles,
          [user.id]: { bio: draft.bio, ...(!isApiMode && { avatarUrl: nextAvatar }) },
        },
      }));
    },
    /** PUT /api/users/me/avatar — uploads and returns the new server URL. */
    async uploadAvatar(picked: Parameters<typeof avatarApi.setMyAvatar>[0]) {
      let result;
      try {
        result = await avatarApi.setMyAvatar(picked);
      } catch (error) {
        throw new Error(toUserFriendlyAvatarError(error));
      }
      if (user) {
        useLocalProfiles.setState(({ profiles }) => ({
          profiles: {
            ...profiles,
            [user.id]: { ...profiles[user.id], avatarUrl: undefined },
          },
        }));
      }
      return result.avatarUrl;
    },
    /** DELETE /api/users/me/avatar */
    async removeAvatar() {
      try {
        await avatarApi.deleteMyAvatar();
      } catch (error) {
        throw new Error(
          toUserFriendlyAvatarError(error, 'Chưa xoá được ảnh đại diện. Vui lòng thử lại.'),
        );
      }
      if (user) {
        useLocalProfiles.setState(({ profiles }) => ({
          profiles: {
            ...profiles,
            [user.id]: { ...profiles[user.id], avatarUrl: undefined },
          },
        }));
      }
    },
  };
}
