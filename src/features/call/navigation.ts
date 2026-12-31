import { router } from 'expo-router';

let lastDismissAtMs = 0;
const DISMISS_COOLDOWN_MS = 600;

export function isCallModalDismissing(): boolean {
  return Date.now() - lastDismissAtMs < DISMISS_COOLDOWN_MS;
}

/**
 * Safely closes the /call fullScreenModal stack back to the previous screen.
 * Guards against duplicate POP dispatches when both a button handler and a lifecycle
 * effect trigger during the same teardown commit.
 */
export function dismissCallModal(): void {
  if (isCallModalDismissing()) {
    return;
  }
  lastDismissAtMs = Date.now();

  if (router.canDismiss()) {
    router.dismiss();
    return;
  }
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace('/chats');
}

/**
 * Minimizes the active call modal and navigates to the related chat thread
 * when a real conversationId exists.
 */
export function minimizeToChat(conversationId: string): void {
  if (!isCallModalDismissing() && router.canDismiss()) {
    lastDismissAtMs = Date.now();
    router.dismiss();
  }
  if (conversationId) {
    router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
  } else if (!router.canGoBack()) {
    router.replace('/chats');
  }
}
