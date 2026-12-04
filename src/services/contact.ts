import type { FriendRequest, User } from '@/types';

import { notImplemented } from './not-implemented';

export interface ContactService {
  listFriends(): Promise<User[]>;
  listRequests(): Promise<FriendRequest[]>;
  searchUsers(query: string): Promise<User[]>;
  sendRequest(userId: string): Promise<FriendRequest>;
  respondRequest(requestId: string, status: 'accepted' | 'declined'): Promise<FriendRequest>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
}

export const contactService: ContactService = {
  async listFriends() {
    return notImplemented('contactService.listFriends');
  },
  async listRequests() {
    return notImplemented('contactService.listRequests');
  },
  async searchUsers() {
    return notImplemented('contactService.searchUsers');
  },
  async sendRequest() {
    return notImplemented('contactService.sendRequest');
  },
  async respondRequest() {
    return notImplemented('contactService.respondRequest');
  },
  async block() {
    return notImplemented('contactService.block');
  },
  async unblock() {
    return notImplemented('contactService.unblock');
  },
};
