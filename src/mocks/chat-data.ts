import { colors } from '@/theme';
import type { Conversation, Message, User } from '@/types';

import { currentUser, hoangPhuc, lanAnh, minhKhoa, ngocVy, quocBao, thuHa } from './index';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Dates are generated once at import so the demo always looks recent. */
const seededAt = Date.now();
const ago = (milliseconds: number) => new Date(seededAt - milliseconds).toISOString();

const mom: User = {
  id: 'me-family',
  displayName: 'Mẹ',
  username: 'me',
  avatarColor: colors.coralSoft,
  isOnline: false,
  lastSeenAt: ago(2 * HOUR),
};

const brother: User = {
  id: 'anh-trai',
  displayName: 'Anh trai',
  username: 'anhtrai',
  avatarColor: colors.sky,
  isOnline: true,
};

export const mockChatFriends: User[] = [lanAnh, minhKhoa, thuHa, quocBao, ngocVy, hoangPhuc];

export const mockChatConversations: Conversation[] = [
  {
    id: 'lan-anh',
    type: 'direct',
    title: lanAnh.displayName,
    members: [currentUser, lanAnh],
    updatedAt: ago(4 * MINUTE),
    unreadCount: 2,
  },
  {
    id: 'du-an-q4',
    type: 'group',
    title: 'Nhóm Dự án Q4',
    members: [currentUser, minhKhoa, thuHa, hoangPhuc, lanAnh],
    updatedAt: ago(33 * MINUTE),
    unreadCount: 5,
    activeCall: {
      callId: 'call-q4',
      kind: 'video',
      participantCount: 3,
      startedAt: ago(14 * MINUTE + 5_000),
    },
    adminIds: [currentUser.id],
  },
  {
    id: 'minh-khoa',
    type: 'direct',
    title: minhKhoa.displayName,
    members: [currentUser, minhKhoa],
    updatedAt: ago(75 * MINUTE),
    unreadCount: 0,
  },
  {
    id: 'thu-ha',
    type: 'direct',
    title: thuHa.displayName,
    members: [currentUser, thuHa],
    updatedAt: ago(DAY + 3 * HOUR),
    unreadCount: 0,
  },
  {
    id: 'gia-dinh',
    type: 'group',
    title: 'Gia đình',
    members: [currentUser, mom, brother],
    updatedAt: ago(DAY + 6 * HOUR),
    unreadCount: 0,
    muted: true,
  },
  {
    id: 'hoang-phuc',
    type: 'direct',
    title: hoangPhuc.displayName,
    members: [currentUser, hoangPhuc],
    updatedAt: ago(3 * DAY),
    unreadCount: 0,
  },
];

export const mockChatMessages: Message[] = [
  // Lan Anh
  {
    id: 'lan-1',
    conversationId: 'lan-anh',
    senderId: lanAnh.id,
    type: 'call_log',
    text: 'Cuộc gọi video',
    durationSec: 12 * 60,
    createdAt: ago(5 * HOUR),
    status: 'seen',
  },
  {
    id: 'lan-2',
    conversationId: 'lan-anh',
    senderId: lanAnh.id,
    type: 'text',
    text: 'Ảnh hôm qua đẹp quá, gửi mình bản gốc nha',
    createdAt: ago(52 * MINUTE),
    status: 'seen',
  },
  {
    id: 'lan-3',
    conversationId: 'lan-anh',
    senderId: currentUser.id,
    type: 'image',
    mediaColor: colors.lilac,
    createdAt: ago(40 * MINUTE),
    status: 'seen',
  },
  {
    id: 'lan-4',
    conversationId: 'lan-anh',
    senderId: lanAnh.id,
    type: 'voice',
    durationSec: 18,
    createdAt: ago(20 * MINUTE),
    status: 'seen',
  },
  {
    id: 'lan-5',
    conversationId: 'lan-anh',
    senderId: currentUser.id,
    type: 'text',
    text: 'Gửi rồi đó, file nặng nên mình gửi qua email nữa',
    createdAt: ago(9 * MINUTE),
    status: 'seen',
  },
  {
    id: 'lan-6',
    conversationId: 'lan-anh',
    senderId: lanAnh.id,
    type: 'text',
    text: 'Tối nay gọi video nhé!',
    createdAt: ago(4 * MINUTE),
    status: 'delivered',
  },

  // Nhóm Dự án Q4
  {
    id: 'q4-1',
    conversationId: 'du-an-q4',
    senderId: minhKhoa.id,
    type: 'text',
    text: 'Đã gửi file thiết kế',
    createdAt: ago(33 * MINUTE),
    status: 'delivered',
  },
  {
    id: 'q4-2',
    conversationId: 'du-an-q4',
    senderId: thuHa.id,
    type: 'text',
    text: 'Mình review xong trước 5 giờ nhé',
    createdAt: ago(31 * MINUTE),
    status: 'delivered',
  },

  // Minh Khoa
  {
    id: 'mk-1',
    conversationId: 'minh-khoa',
    senderId: currentUser.id,
    type: 'text',
    text: 'Ok, mai mình chốt nhé',
    createdAt: ago(75 * MINUTE),
    status: 'seen',
  },

  // Thu Hà
  {
    id: 'th-1',
    conversationId: 'thu-ha',
    senderId: thuHa.id,
    type: 'call_log',
    text: 'Cuộc gọi nhỡ',
    durationSec: 0,
    createdAt: ago(DAY + 3 * HOUR),
    status: 'seen',
  },

  // Gia đình
  {
    id: 'gd-1',
    conversationId: 'gia-dinh',
    senderId: mom.id,
    type: 'image',
    mediaColor: colors.peach,
    createdAt: ago(DAY + 6 * HOUR),
    status: 'seen',
  },

  // Hoàng Phúc
  {
    id: 'hp-1',
    conversationId: 'hoang-phuc',
    senderId: hoangPhuc.id,
    type: 'voice',
    durationSec: 32,
    createdAt: ago(3 * DAY),
    status: 'seen',
  },
];
