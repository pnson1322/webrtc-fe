import { useEffect, useState } from 'react';

const autoDismissDelay = 5000;

export function useAuthMessage() {
  const [feedback, setFeedback] = useState<{ message: string; autoDismiss: boolean }>();

  useEffect(() => {
    if (!feedback?.autoDismiss) return;
    const timer = setTimeout(() => {
      setFeedback((current) => (current === feedback ? undefined : current));
    }, autoDismissDelay);
    return () => clearTimeout(timer);
  }, [feedback]);

  return {
    message: feedback?.message,
    show: (message: string, { autoDismiss = false } = {}) => setFeedback({ message, autoDismiss }),
    clear: () => setFeedback(undefined),
  };
}
