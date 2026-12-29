import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuth } from '@/features/auth/auth-provider';
import { avatarApi } from '@/services/avatar-api';
import type { ProfileDraft } from '@/services/auth-contract';
import type { User } from '@/types';

export const maxBioLength = 120;

type LocalProfile = Pick<User, 'bio' | 'avatarUrl'>;

// UserProfileDto has no bio or avatarUrl, so bio stays on this device and the
// avatar URL comes from /api/users/me/avatar when the backend is connected.
const useLocalProfiles = create<{ profiles: Record<string, LocalProfile> }>()(
  persist(() => ({ profiles: {} }), {
    name: 'webrtc.profiles',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);

/** The signed-in user, including the profile fields kept on this device. */
export function useProfile() {
  const { user, completeProfile } = useAuth();
  const local = useLocalProfiles(({ profiles }) => (user ? profiles[user.id] : undefined));

  return {
    profile: user && { ...user, ...local },
    async saveProfile({ avatarUrl, ...draft }: ProfileDraft & LocalProfile) {
      await completeProfile(draft);
      if (!user) return;
      useLocalProfiles.setState(({ profiles }) => ({
        profiles: { ...profiles, [user.id]: { bio: draft.bio, avatarUrl } },
      }));
    },
    /** PUT /api/users/me/avatar — uploads and returns the new server URL. */
    async uploadAvatar(picked: Parameters<typeof avatarApi.setMyAvatar>[0]) {
      const result = await avatarApi.setMyAvatar(picked);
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
      await avatarApi.deleteMyAvatar();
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
