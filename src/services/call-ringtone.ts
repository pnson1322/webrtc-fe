import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioSource,
} from 'expo-audio';
import { Platform, Vibration } from 'react-native';

const INCOMING_RINGTONE = require('../../assets/sounds/ringtone.wav') as AudioSource;
const OUTGOING_RINGBACK = require('../../assets/sounds/ringback.wav') as AudioSource;

type RingtoneMode = 'none' | 'incoming' | 'outgoing';

class CallRingtoneService {
  private mode: RingtoneMode = 'none';
  private player: AudioPlayer | null = null;
  private iosVibrationTimer: ReturnType<typeof setInterval> | null = null;
  private seq = 0;

  async startIncomingRingtone(): Promise<void> {
    if (this.mode === 'incoming') return;
    this.stop();
    this.mode = 'incoming';
    const token = ++this.seq;

    if (Platform.OS === 'android') {
      try {
        Vibration.vibrate([0, 900, 700], true);
      } catch {
        // Ignore vibration failures on devices without a vibrator.
      }
    } else if (Platform.OS === 'ios') {
      try {
        Vibration.vibrate();
      } catch {
        // Ignore vibration failures.
      }
      this.iosVibrationTimer = setInterval(() => {
        try {
          Vibration.vibrate();
        } catch {
          // Ignore vibration failures.
        }
      }, 1600);
    }

    await setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
      allowsRecording: false,
      shouldPlayInBackground: false,
      shouldRouteThroughEarpiece: false,
    }).catch(() => {});

    if (token !== this.seq || this.mode !== 'incoming') return;

    try {
      const player = createAudioPlayer(INCOMING_RINGTONE);
      player.loop = true;
      player.volume = 1.0;
      this.player = player;
      player.play();
    } catch {
      // Ignore audio playback errors (e.g. autoplay restrictions on web).
    }
  }

  async startOutgoingRingback(): Promise<void> {
    if (this.mode === 'outgoing') return;
    this.stop();
    this.mode = 'outgoing';
    const token = ++this.seq;

    // Do NOT override iOS AVAudioSession with allowsRecording: false or doNotMix
    // because WebRTC microphone and callAudioSession are already active.
    if (Platform.OS === 'android') {
      await setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'mixWithOthers',
        allowsRecording: true,
        shouldPlayInBackground: false,
        shouldRouteThroughEarpiece: false,
      }).catch(() => {});
    }

    if (token !== this.seq || this.mode !== 'outgoing') return;

    try {
      const player = createAudioPlayer(OUTGOING_RINGBACK);
      player.loop = true;
      player.volume = 0.55;
      this.player = player;
      player.play();
    } catch {
      // Ignore audio playback errors.
    }
  }

  stop(): void {
    this.seq += 1;
    this.mode = 'none';

    if (this.iosVibrationTimer) {
      clearInterval(this.iosVibrationTimer);
      this.iosVibrationTimer = null;
    }

    if (Platform.OS !== 'web') {
      try {
        Vibration.cancel();
      } catch {
        // Ignore vibration cancel failures.
      }
    }

    if (this.player) {
      const activePlayer = this.player;
      this.player = null;
      try {
        activePlayer.pause();
      } catch {
        // Ignore pause errors during teardown.
      }
      try {
        activePlayer.remove();
      } catch {
        // Ignore release errors during teardown.
      }
    }
  }
}

export const callRingtoneService = new CallRingtoneService();
