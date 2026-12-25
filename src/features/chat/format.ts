import type { IsoDateTime } from '@/types';

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function daysBetween(date: Date, now: Date) {
  return Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
}

function clock(date: Date) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** Short stamp for the inbox: time today, "Hôm qua", a weekday, or a date. */
export function formatConversationTime(value: IsoDateTime, now = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const days = daysBetween(date, now);
  if (days <= 0) return clock(date);
  if (days === 1) return 'Hôm qua';
  if (days < 7) return WEEKDAYS[date.getDay()];
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

/** Separator between message groups: "Hôm nay", "Hôm qua" or a full date. */
export function formatMessageDay(value: IsoDateTime, now = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const days = daysBetween(date, now);
  if (days <= 0) return 'Hôm nay';
  if (days === 1) return 'Hôm qua';
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

export function formatClockTime(value: IsoDateTime): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : clock(date);
}

/** Elapsed time as mm:ss, for recorded clips and call logs. */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/** Long-form duration used by the active call banner, e.g. "14:05". */
export function formatCallDuration(totalSeconds: number): string {
  return formatDuration(totalSeconds);
}

export function formatLastSeen(value?: IsoDateTime, now = new Date()): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.max(1, Math.round((now.getTime() - date.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'Hôm qua' : `${days} ngày trước`;
}

/** Inbox preview text for each message type. */
export function formatMessagePreview(message?: {
  type?: string;
  text?: string;
  durationSec?: number;
  isMine?: boolean;
}): string {
  if (!message) return 'Chưa có tin nhắn';
  const prefix = message.isMine ? 'Bạn: ' : '';
  switch (message.type) {
    case 'image':
      return `${prefix}Đã gửi ảnh`;
    case 'voice':
      return `${prefix}Tin nhắn thoại ${formatDuration(message.durationSec ?? 0)}`;
    case 'call_log':
      return message.text ?? 'Cuộc gọi';
    case 'system':
      return message.text ?? '';
    default:
      return `${prefix}${message.text ?? ''}`;
  }
}
