import { useSyncExternalStore } from 'react';

import { webRtcEngine } from '@/services/webrtc-engine';

// Streams live outside React and change during a call. Calling the getters directly while
// rendering is unsafe: React Compiler caches the first result (usually null) for good.
const subscribe = (onChange: () => void) => webRtcEngine.onStreamChange(onChange);
const getLocalStream = () => webRtcEngine.getLocalStream();
const getRemoteStream = () => webRtcEngine.getRemoteStream();

export function useLocalStream(): unknown {
  return useSyncExternalStore(subscribe, getLocalStream, getLocalStream);
}

export function useRemoteStream(): unknown {
  return useSyncExternalStore(subscribe, getRemoteStream, getRemoteStream);
}
