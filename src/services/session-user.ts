import { currentUser } from '@/mocks';
import type { User } from '@/types';

import { authService } from './auth';

/**
 * The signed-in user for the current session. The demo build keeps the mock
 * roster when no session exists, which is the same fallback the screens use.
 */
export async function getSessionUser(): Promise<User> {
  try {
    const session = await authService.getSession();
    if (session?.user) return session.user;
  } catch {
    // A broken stored session is handled by the auth provider; chat just needs an id.
  }
  return currentUser;
}
