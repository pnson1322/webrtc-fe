/** All date strings in these contracts use ISO 8601 in UTC. */
export type IsoDateTime = string;

/** Public-facing user profile. Contact fields may be omitted by the service. */
export interface User {
  id: string;
  displayName: string;
  /** Username without the leading @. */
  username: string;
  email?: string;
  phone?: string;
  /** Background color for the fallback initials avatar. */
  avatarColor: string;
  avatarUrl?: string;
  bio?: string;
  isOnline: boolean;
  lastSeenAt?: IsoDateTime;
}

/** Someone the current user blocked. The date is missing when it is not known. */
export interface BlockedUser extends Pick<
  User,
  'id' | 'displayName' | 'username' | 'avatarColor' | 'avatarUrl'
> {
  blockedAt?: IsoDateTime;
}

/** An invitation from one user to add another user as a friend. */
export interface FriendRequest {
  id: string;
  from: User;
  to: User;
  mutualCount: number;
  createdAt: IsoDateTime;
  status: 'pending' | 'accepted' | 'declined';
}

export type CallKind = 'voice' | 'video';

/** Latest summary of a direct or group thread for inbox display. */
export interface Conversation {
  /**
   * Direct chats use the other member's user id and groups use the group id,
   * which is exactly what the backend needs to address the chat.
   */
  id: string;
  /** Set for group chats: the backend group id. */
  groupId?: string;
  /** Group avatar URL from the backend, when set. */
  avatarUrl?: string;
  type: 'direct' | 'group';
  title: string;
  members: User[];
  lastMessage?: Message;
  /** Unread count for the currently authenticated user. */
  unreadCount: number;
  updatedAt: IsoDateTime;
  activeCall?: {
    callId: string;
    kind: CallKind;
    participantCount: number;
    startedAt: IsoDateTime;
  };
  /** Local mute preference. The backend does not expose it yet. */
  muted?: boolean;
  /** Members allowed to manage the conversation. Pending backend support. */
  adminIds?: string[];
}

/** A single conversation event. Optional content fields depend on the message type. */
export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  type: 'text' | 'image' | 'voice' | 'call_log' | 'system';
  text?: string;
  mediaUrl?: string;
  /** Solid color shown while a media message has no downloaded preview. */
  mediaColor?: string;
  /** Length of voice media or a logged call, in seconds. */
  durationSec?: number;
  createdAt: IsoDateTime;
  status: 'sending' | 'sent' | 'delivered' | 'seen' | 'failed';
}

/** A historical call, with direction relative to the current user. */
export interface CallLog {
  id: string;
  peer: User | { groupId: string; title: string };
  kind: CallKind;
  isGroup: boolean;
  direction: 'incoming' | 'outgoing';
  status: 'completed' | 'missed' | 'declined' | 'no_answer';
  startedAt: IsoDateTime;
  durationSec: number;
  quality?: {
    resolution: string;
    transport: 'p2p' | 'sfu' | 'relay';
    avgLatencyMs: number;
  };
}

/** Local preferences for notifications, privacy and call media. */
export interface AppSettings {
  notifyMessages: boolean;
  notifyCalls: boolean;
  showPreview: boolean;
  allowDiscovery: boolean;
  showOnline: boolean;
  readReceipts: boolean;
  noiseSuppression: boolean;
  hdOnWifiOnly: boolean;
  videoQuality: 'saver' | 'auto' | 'hd';
}
