import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AppSettings } from '@/types';

export const defaultSettings: AppSettings = {
  notifyMessages: true,
  notifyCalls: true,
  showPreview: false,
  allowDiscovery: true,
  showOnline: true,
  readReceipts: true,
  noiseSuppression: true,
  hdOnWifiOnly: false,
  videoQuality: 'auto',
};

interface SettingsState {
  settings: AppSettings;
  setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void;
  resetSettings(): void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      settings: defaultSettings,
      setSetting: (key, value) =>
        set(({ settings }) => ({ settings: { ...settings, [key]: value } })),
      resetSettings: () => set({ settings: defaultSettings }),
    }),
    {
      name: 'webrtc.settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ settings }) => ({ settings }),
      merge: (saved, current) => ({
        ...current,
        settings: {
          ...current.settings,
          ...(saved as Partial<SettingsState> | undefined)?.settings,
        },
      }),
    },
  ),
);
