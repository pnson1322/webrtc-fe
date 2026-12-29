import { router } from 'expo-router';

/**
 * Safely closes the /call fullScreenModal stack back to the previous screen.
 */
export function dismissCallModal(): void {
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
  if (router.canDismiss()) {
    router.dismiss();
  }
  if (conversationId) {
    router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
  } else if (!router.canGoBack()) {
    router.replace('/chats');
  }
}
