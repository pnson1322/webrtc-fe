import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuth } from '@/features/auth/auth-provider';
import type { ProfileDraft } from '@/services/auth-contract';
import type { User } from '@/types';

export const maxBioLength = 120;

type LocalProfile = Pick<User, 'bio' | 'avatarUrl'>;

// UserProfileDto has no avatar or bio, so they stay on this device for each account.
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
  };
}
