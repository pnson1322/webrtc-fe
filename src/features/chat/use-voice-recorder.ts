import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useCallback, useEffect, useRef } from 'react';

export type RecordingPhase = 'idle' | 'recording' | 'denied';

/**
 * Records voice messages with expo-audio. The recorder releases itself when the
 * screen unmounts, so the conversation screen owns the whole lifecycle.
 */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 200);
  const deniedRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (recorder.isRecording) void recorder.stop();
    };
  }, [recorder]);

  const start = useCallback(async () => {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      deniedRef.current = true;
      return false;
    }
    deniedRef.current = false;
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    startedAtRef.current = Date.now();
    return true;
  }, [recorder]);

  const stop = useCallback(async () => {
    const startedAt = startedAtRef.current ?? Date.now();
    startedAtRef.current = null;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    const uri = recorder.uri ?? undefined;
    const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    return { uri, durationSec };
  }, [recorder]);

  const cancel = useCallback(async () => {
    startedAtRef.current = null;
    if (recorder.isRecording) await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  }, [recorder]);

  return {
    isRecording: state.isRecording,
    durationMillis: state.durationMillis,
    start,
    stop,
    cancel,
  };
}
