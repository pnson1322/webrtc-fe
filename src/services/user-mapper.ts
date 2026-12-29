import { colors } from '@/theme';
import type { User } from '@/types';

/** Shape shared by UserSummaryDto, GroupMemberDto and the friend request DTOs. */
export interface ApiUserSummaryLike {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
}

const AVATAR_COLORS = [
  colors.lilac,
  colors.sky,
  colors.peach,
  colors.mint,
  colors.coralSoft,
] as const;

/** Deterministic color behind the initials, shown when a user has no avatar image. */
export function getAvatarColor(userId: string): string {
  let hash = 0;
  for (const character of userId) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

/** The backend has no presence API, so mapped users start offline. */
export function toUserSummary(summary: ApiUserSummaryLike): User {
  return {
    id: summary.id,
    username: summary.username,
    displayName: summary.displayName,
    avatarUrl: summary.avatarUrl ?? undefined,
    avatarColor: getAvatarColor(summary.id),
    isOnline: false,
  };
}
