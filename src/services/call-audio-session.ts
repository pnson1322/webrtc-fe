import { Platform } from 'react-native';

interface LiveKitAudioSessionLike {
  configureAudio: (config: unknown) => Promise<void>;
  startAudioSession: () => Promise<void>;
  stopAudioSession: () => Promise<void>;
  setDefaultRemoteAudioTrackVolume?: (volume: number) => Promise<void>;
  getAudioOutputs: () => Promise<string[]>;
  selectAudioOutput: (deviceId: string) => Promise<void>;
  setAppleAudioConfiguration?: (config: unknown) => Promise<void>;
}

interface LiveKitReactNativeModuleLike {
  registerGlobals?: (options?: { autoConfigureAudioSession?: boolean }) => void;
  setupIOSAudioManagement?: (preferSpeakerOutput?: boolean) => () => void;
  AndroidAudioTypePresets?: {
    communication: Record<string, unknown>;
  };
  AudioSession?: LiveKitAudioSessionLike;
}

let cachedLiveKitModule: LiveKitReactNativeModuleLike | null | undefined;
let globalsRegistered = false;

/**
 * Lazy-loads @livekit/react-native on native platforms so Web and Expo Go
 * (where the native module is absent) continue to work cleanly.
 */
function getNativeLiveKitModule(): LiveKitReactNativeModuleLike | null {
  if (Platform.OS === 'web') return null;
  if (cachedLiveKitModule !== undefined) return cachedLiveKitModule;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@livekit/react-native') as LiveKitReactNativeModuleLike;
    cachedLiveKitModule = mod ?? null;
    return cachedLiveKitModule;
  } catch {
    cachedLiveKitModule = null;
    return null;
  }
}

class CallAudioSessionManager {
  private isActive = false;
  private speakerOn = true;
  private routeTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Idempotently registers LiveKit/WebRTC globals on native platforms so both
   * 1:1 P2P calls and LiveKit group calls initialize iOS AVAudioSession
   * Voice Processing I/O and speaker gain management properly.
   */
  ensureNativeWebRtcGlobals(): void {
    if (Platform.OS === 'web' || globalsRegistered) return;
    const mod = getNativeLiveKitModule();
    if (typeof mod?.registerGlobals === 'function') {
      mod.registerGlobals({ autoConfigureAudioSession: true });
      globalsRegistered = true;
    }
  }

  async startCallAudioSession(speakerOn = true): Promise<void> {
    if (Platform.OS === 'web') return;
    this.ensureNativeWebRtcGlobals();

    const mod = getNativeLiveKitModule();
    const audioSession = mod?.AudioSession;
    if (!audioSession) return;

    this.isActive = true;
    this.speakerOn = speakerOn;
    if (this.routeTimer) {
      clearTimeout(this.routeTimer);
      this.routeTimer = null;
    }

    if (Platform.OS === 'ios') {
      mod?.setupIOSAudioManagement?.(speakerOn);
    }

    await audioSession
      .configureAudio({
        android: mod?.AndroidAudioTypePresets
          ? {
              preferredOutputList: speakerOn
                ? ['bluetooth', 'headset', 'speaker', 'earpiece']
                : ['bluetooth', 'headset', 'earpiece', 'speaker'],
              audioTypeOptions: mod.AndroidAudioTypePresets.communication,
            }
          : undefined,
        ios: {
          defaultOutput: speakerOn ? 'speaker' : 'earpiece',
        },
      })
      .catch(() => {});

    await audioSession.setDefaultRemoteAudioTrackVolume?.(1.0).catch(() => {});
    await audioSession.startAudioSession().catch(() => {});
    await this.applyRoute(speakerOn, false);

    // Re-apply after Android's async main-looper AudioSwitch.start() finishes.
    this.routeTimer = setTimeout(() => {
      if (this.isActive) {
        void this.applyRoute(this.speakerOn, false);
      }
    }, 220);
  }

  async setSpeakerOn(speakerOn: boolean): Promise<void> {
    this.speakerOn = speakerOn;
    if (Platform.OS === 'web' || !this.isActive) return;
    await this.applyRoute(speakerOn, true);
  }

  async reassertCurrentRoute(): Promise<void> {
    if (Platform.OS === 'web' || !this.isActive) return;
    await this.applyRoute(this.speakerOn, false);
  }

  async stopCallAudioSession(): Promise<void> {
    this.isActive = false;
    if (this.routeTimer) {
      clearTimeout(this.routeTimer);
      this.routeTimer = null;
    }
    if (Platform.OS === 'web') return;

    const audioSession = getNativeLiveKitModule()?.AudioSession;
    if (!audioSession) return;
    await audioSession.stopAudioSession().catch(() => {});
  }

  private async applyRoute(speakerOn: boolean, explicitUserToggle: boolean): Promise<void> {
    const audioSession = getNativeLiveKitModule()?.AudioSession;
    if (!audioSession) return;

    if (Platform.OS === 'android') {
      const outputs = await audioSession.getAudioOutputs().catch(() => [] as string[]);
      let target: string;
      if (speakerOn) {
        if (!explicitUserToggle && outputs.includes('bluetooth')) {
          target = 'bluetooth';
        } else if (!explicitUserToggle && outputs.includes('headset')) {
          target = 'headset';
        } else {
          target = 'speaker';
        }
      } else if (outputs.includes('bluetooth')) {
        target = 'bluetooth';
      } else if (outputs.includes('headset')) {
        target = 'headset';
      } else {
        target = 'earpiece';
      }
      await audioSession.selectAudioOutput(target).catch(() => {});
      return;
    }

    if (Platform.OS === 'ios') {
      await audioSession
        .setAppleAudioConfiguration?.({
          audioCategory: 'playAndRecord',
          audioCategoryOptions: speakerOn
            ? ['mixWithOthers', 'allowBluetooth', 'allowBluetoothA2DP', 'allowAirPlay', 'defaultToSpeaker']
            : ['mixWithOthers', 'allowBluetooth', 'allowBluetoothA2DP', 'allowAirPlay'],
          audioMode: speakerOn ? 'videoChat' : 'voiceChat',
        })
        .catch(() => {});
      await audioSession.selectAudioOutput(speakerOn ? 'force_speaker' : 'default').catch(() => {});
    }
  }
}

export const callAudioSession = new CallAudioSessionManager();
