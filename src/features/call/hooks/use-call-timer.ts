import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/features/auth/auth-provider';
import { currentUser } from '@/mocks';
import { isApiCallEnabled } from '@/services/call';

import { isCallModalDismissing } from '../navigation';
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
  const phase = useCallStore((s) => s.phase);
  const ensureSessionForPhase = useCallStore((s) => s.ensureSessionForPhase);
  const hadActivePhaseRef = useRef(phase !== 'idle');

  useEffect(() => {
    if (phase !== 'idle') {
      hadActivePhaseRef.current = true;
    }
  }, [phase]);

  useEffect(() => {
    if (!isApiCallEnabled) {
      ensureSessionForPhase(expectedPhase, user ?? currentUser);
      return;
    }
    // Only auto-exit if a /call/* route was entered directly while idle.
    // Avoid racing a second POP/dismiss when a screen handler (Done/Decline/Cancel)
    // transitions phase -> 'idle' right as it closes the modal.
    if (phase === 'idle' && !hadActivePhaseRef.current && !isCallModalDismissing()) {
      if (router.canDismiss()) {
        router.dismiss();
      } else {
        router.replace('/chats');
      }
    }
  }, [ensureSessionForPhase, expectedPhase, phase, user]);
}
