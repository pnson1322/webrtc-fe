import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuth } from '@/features/auth/auth-provider';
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
  };
}
