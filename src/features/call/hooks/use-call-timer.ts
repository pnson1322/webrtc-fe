import { useEffect } from 'react';

import { useAuth } from '@/features/auth/auth-provider';
import { currentUser } from '@/mocks';
import { webRtcEngine } from '@/services/webrtc-engine';

import { useCallStore } from '../store/call-store';
import type { CallPhase } from '../types';

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useCallSessionLifecycle(expectedPhase: Exclude<CallPhase, 'idle'>) {
  const { user } = useAuth();
  const ensureSessionForPhase = useCallStore((s) => s.ensureSessionForPhase);
  const tickTimer = useCallStore((s) => s.tickTimer);
  const applyEngineStats = useCallStore((s) => s.applyEngineStats);
  const bumpStreamVersion = useCallStore((s) => s.bumpStreamVersion);

  useEffect(() => {
    ensureSessionForPhase(expectedPhase, user ?? currentUser);
  }, [ensureSessionForPhase, expectedPhase, user]);

  useEffect(() => {
    const timer = setInterval(() => {
      tickTimer();
    }, 1000);
    const unsubStats = webRtcEngine.onStats((snapshot) => {
      applyEngineStats(snapshot);
    });
    const unsubStream = webRtcEngine.onStreamChange(() => {
      bumpStreamVersion();
    });

    return () => {
      clearInterval(timer);
      unsubStats();
      unsubStream();
    };
  }, [tickTimer, applyEngineStats, bumpStreamVersion]);
}
