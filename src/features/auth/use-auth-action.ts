import { useRef, useState } from 'react';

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
      show(failure instanceof Error ? failure.message : 'Đã xảy ra lỗi. Vui lòng thử lại.', {
        autoDismiss: autoDismissError,
      });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { busy, error, clearError, run };
}
