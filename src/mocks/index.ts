import { colors } from '@/theme';
import type { BlockedUser, CallLog, Conversation, FriendRequest, Message, User } from '@/types';

export const currentUser: User = {
  id: 'current-user',
  displayName: 'Nguyễn Văn A',
  username: 'nguyenvana',
  email: 'ban@email.com',
  phone: '0901234568',
  bio: 'Thích gọi video hơn nhắn tin.',
  avatarColor: colors.lime,
  isOnline: true,
};

function person(id: string, displayName: string, avatarColor: string, isOnline: boolean): User {
  return { id, displayName, username: id, avatarColor, isOnline };
}

export const lanAnh = person('lananh', 'Lan Anh', colors.lilac, true);
export const minhKhoa = person('minhkhoa', 'Minh Khoa', colors.sky, true);
export const thuHa = person('thuha', 'Thu Hà', colors.peach, false);
export const hoangPhuc = person('hoangphuc', 'Hoàng Phúc', colors.mint, false);
export const ngocVy = person('ngocvy', 'Ngọc Vy', colors.coralSoft, true);
export const quocBao = person('quocbao', 'Quốc Bảo', colors.sky, false);

export const mockUsers = [lanAnh, minhKhoa, thuHa, hoangPhuc, ngocVy, quocBao];
export const mockFriends = [lanAnh, minhKhoa, thuHa, hoangPhuc];

export const mockBlockedUsers: BlockedUser[] = [
  {
    id: 'phamquan',
    displayName: 'Phạm Quân',
    username: 'phamquan',
    avatarColor: colors.peach,
    blockedAt: '2026-10-12T05:00:00Z',
  },
  {
    id: 'leduy',
    displayName: 'Lê Duy',
    username: 'leduy',
    avatarColor: colors.sky,
    blockedAt: '2026-09-03T05:00:00Z',
  },
];

const latest = '2026-12-04T09:30:00Z';
export const mockMessages: Message[] = [
  {
    id: 'message-1',
    conversationId: 'lan-anh',
    senderId: lanAnh.id,
    type: 'text',
    text: 'Chiều nay mình họp lúc 3 giờ nhé!',
    createdAt: latest,
    status: 'delivered',
  },
  {
    id: 'message-2',
    conversationId: 'du-an-q4',
    senderId: minhKhoa.id,
    type: 'text',
    text: 'Mình đã cập nhật bản thiết kế mới.',
    createdAt: latest,
    status: 'sent',
  },
];

export const mockConversations: Conversation[] = [
  {
    id: 'lan-anh',
    type: 'direct',
    title: lanAnh.displayName,
    members: [currentUser, lanAnh],
    lastMessage: mockMessages[0],
    updatedAt: latest,
    unreadCount: 1,
  },
  {
    id: 'du-an-q4',
    type: 'group',
    title: 'Nhóm Dự án Q4',
    members: [currentUser, minhKhoa, thuHa],
    lastMessage: mockMessages[1],
    updatedAt: latest,
    unreadCount: 2,
    activeCall: { callId: 'call-q4', kind: 'video', participantCount: 2, startedAt: latest },
  },
];

export const mockFriendRequests: FriendRequest[] = [
  {
    id: 'request-1',
    from: ngocVy,
    to: currentUser,
    mutualCount: 2,
    createdAt: latest,
    status: 'pending',
  },
  {
    id: 'request-2',
    from: quocBao,
    to: currentUser,
    mutualCount: 1,
    createdAt: latest,
    status: 'pending',
  },
];

export const mockCallLogs: CallLog[] = [
  {
    id: 'call-1',
    peer: lanAnh,
    kind: 'voice',
    isGroup: false,
    direction: 'incoming',
    status: 'completed',
    startedAt: latest,
    durationSec: 120,
  },
  {
    id: 'call-2',
    peer: { groupId: 'du-an-q4', title: 'Nhóm Dự án Q4' },
    kind: 'video',
    isGroup: true,
    direction: 'outgoing',
    status: 'completed',
    startedAt: latest,
    durationSec: 730,
    quality: { resolution: '720p', transport: 'sfu', avgLatencyMs: 46 },
  },
];
