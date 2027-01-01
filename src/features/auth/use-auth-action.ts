import { useRef, useState } from 'react';

import { toUserFriendlyError } from '@/services/user-friendly-error';

import { useAuthMessage } from './use-auth-message';

export function useAuthAction() {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const { message: error, show, clear: clearError } = useAuthMessage();

  async function run(action: () => Promise<void>, { autoDismissError = false } = {}) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    clearError();

    try {
      await action();
    } catch (failure) {
      if (__DEV__) console.warn('[action-error]', failure);
      show(toUserFriendlyError(failure), {
        autoDismiss: autoDismissError,
      });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { busy, error, clearError, run };
}
