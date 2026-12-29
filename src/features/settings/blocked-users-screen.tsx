import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button } from '@/components/ui';
import { useAuthAction } from '@/features/auth/use-auth-action';
import { contactService } from '@/services/contact';
import { colors, fontFamily, radius, spacing, typography } from '@/theme';
import type { BlockedUser } from '@/types';

import { FormError, RowCard, SettingsPage } from './settings-layout';

const banIcon = require('@/assets/settings/ban.svg');

function formatDate(value: string) {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function BlockedUsersScreen() {
  const [users, setUsers] = useState<BlockedUser[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [pendingId, setPendingId] = useState<string>();
  const { busy, error, run } = useAuthAction();

  const load = useCallback(() => {
    let active = true;
    contactService.listBlocked().then(
      (result) => {
        if (!active) return;
        setUsers(result);
        setLoadFailed(false);
      },
      () => {
        if (active) setLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  // Runs again on return, so someone blocked from Contacts shows up here.
  useFocusEffect(load);

  function unblock(user: BlockedUser) {
    void run(async () => {
      setPendingId(user.id);
      try {
        await contactService.unblock(user.id);
        setUsers((current) => current?.filter(({ id }) => id !== user.id));
      } finally {
        setPendingId(undefined);
      }
    });
  }

  return (
    <SettingsPage title="Người đã chặn" backTo="/settings">
      <View style={styles.sections}>
        <Text style={styles.info}>
          Người bị chặn không thể nhắn tin, gọi cho bạn hay tìm thấy hồ sơ của bạn. Họ sẽ không nhận
          được thông báo nào.
        </Text>

        {loadFailed && (
          <View>
            <FormError message="Không tải được danh sách chặn. Kiểm tra kết nối rồi thử lại." />
            <Button
              label="Thử lại"
              variant="secondary"
              onPress={() => {
                setLoadFailed(false);
                load();
              }}
            />
          </View>
        )}
        {!users && !loadFailed && (
          <ActivityIndicator
            accessibilityLabel="Đang tải danh sách chặn"
            color={colors.lime}
            style={styles.loading}
          />
        )}
        {users?.length === 0 && <Text style={styles.empty}>Bạn chưa chặn ai.</Text>}
        {users && users.length > 0 && (
          <RowCard padded>
            {users.map((user, index) => (
              <View key={user.id} style={[styles.row, index > 0 && styles.divider]}>
                <View style={styles.avatar}>
                  <Avatar
                    name={user.displayName}
                    color={user.avatarColor}
                    imageUrl={user.avatarUrl}
                  />
                </View>
                <View style={styles.copy}>
                  <Text numberOfLines={1} style={styles.name}>
                    {user.displayName}
                  </Text>
                  <Text numberOfLines={1} style={styles.date}>
                    {user.blockedAt ? `Đã chặn ${formatDate(user.blockedAt)}` : `@${user.username}`}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Bỏ chặn ${user.displayName}`}
                  aria-busy={pendingId === user.id}
                  disabled={busy}
                  hitSlop={5}
                  onPress={() => unblock(user)}
                  style={({ pressed }) => [styles.unblock, (pressed || busy) && styles.pressed]}
                >
                  {pendingId === user.id ? (
                    <ActivityIndicator size="small" color={colors.text} />
                  ) : (
                    <Text style={styles.unblockLabel}>Bỏ chặn</Text>
                  )}
                </Pressable>
              </View>
            ))}
          </RowCard>
        )}
        <FormError message={error} />

        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate('/contacts')}
          style={({ pressed }) => [styles.blockSomeone, pressed && styles.pressed]}
        >
          <Image source={banIcon} style={styles.banIcon} />
          <Text style={styles.blockLabel}>Chặn người dùng khác</Text>
        </Pressable>
      </View>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing.md },
  info: {
    ...typography.bodySmall,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textMuted,
    paddingHorizontal: 6,
  },
  loading: { paddingVertical: spacing.xxl },
  empty: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.xxl,
  },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  avatar: { opacity: 0.55 },
  copy: { flex: 1, gap: 2 },
  name: { ...typography.bodyStrong, lineHeight: 20, color: colors.text },
  date: { ...typography.caption, color: colors.textMuted },
  unblock: {
    minWidth: 82,
    height: 34,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  unblockLabel: { ...typography.label, fontFamily: fontFamily.bold, color: colors.textSoft },
  blockSomeone: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  banIcon: { width: 18, height: 18 },
  blockLabel: { ...typography.bodyStrong, color: colors.coralSoft },
  pressed: { opacity: 0.65 },
});
