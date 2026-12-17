import { Image, type ImageProps } from 'expo-image';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar, Card } from '@/components/ui';
import { colors, fontFamily, radius, spacing, touchTarget, typography } from '@/theme';

import { LinkRow, RowCard, SettingsPage } from './settings-layout';
import { useSettingsStore } from './settings-store';
import { useProfile } from './use-profile';

const icons = {
  sliders: require('@/assets/settings/sliders.svg'),
  edit: require('@/assets/settings/edit.svg'),
  mail: require('@/assets/settings/mail.svg'),
  phone: require('@/assets/settings/phone.svg'),
  lock: require('@/assets/settings/lock.svg'),
};

/** 0901234568 becomes 090 123 4568, the format the registration form uses. */
function formatPhone(phone?: string) {
  if (!phone) return 'Chưa thêm';
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 ? digits.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3') : phone;
}

interface InfoRowProps extends PropsWithChildren {
  icon: ImageProps['source'];
  color: string;
  label: string;
  value: string;
  first?: boolean;
}

function InfoRow({ icon, color, label, value, first, children }: InfoRowProps) {
  return (
    <View style={[styles.infoRow, !first && styles.divider]}>
      <View style={[styles.infoIcon, { backgroundColor: color }]}>
        <Image source={icon} style={styles.smallIcon} />
      </View>
      <View style={styles.infoCopy}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text numberOfLines={1} style={styles.infoValue}>
          {value}
        </Text>
      </View>
      {children}
    </View>
  );
}

export function MeScreen() {
  const { profile } = useProfile();
  const showOnline = useSettingsStore((state) => state.settings.showOnline);
  if (!profile) return null;
  const online = profile.isOnline && showOnline;

  return (
    <SettingsPage
      title="Cá nhân"
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cài đặt ứng dụng"
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [styles.settings, pressed && styles.pressed]}
        >
          <Image source={icons.sliders} style={styles.settingsIcon} />
        </Pressable>
      }
    >
      <View style={styles.sections}>
        <Card style={styles.profile}>
          <Avatar
            name={profile.displayName}
            color={profile.avatarColor}
            imageUrl={profile.avatarUrl}
            size="xl"
            online={online}
            ringColor={colors.surface}
          />
          <Text style={styles.name}>{profile.displayName}</Text>
          <Text style={styles.handle}>
            @{profile.username}
            {online && (
              <>
                {' · '}
                <Text style={styles.online}>Đang hoạt động</Text>
              </>
            )}
          </Text>
          {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
          <Pressable
            accessibilityRole="button"
            hitSlop={2}
            onPress={() => router.push('/profile/edit')}
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
          >
            <Image source={icons.edit} style={styles.editIcon} />
            <Text style={styles.editLabel}>Chỉnh sửa hồ sơ</Text>
          </Pressable>
        </Card>

        <RowCard padded>
          <InfoRow
            first
            icon={icons.mail}
            color={colors.sky}
            label="Email"
            value={profile.email ?? 'Chưa thêm'}
          />
          <InfoRow
            icon={icons.phone}
            color={colors.peach}
            label="Số điện thoại"
            value={formatPhone(profile.phone)}
          />
          <InfoRow icon={icons.lock} color={colors.lime} label="Bảo mật" value="Xác thực 2 lớp">
            <View style={styles.status}>
              <Text style={styles.statusLabel}>Đang bật</Text>
            </View>
          </InfoRow>
        </RowCard>

        <RowCard padded>
          <LinkRow first label="Bạn bè của tôi" onPress={() => router.navigate('/contacts')} />
          <LinkRow label="Cài đặt ứng dụng" onPress={() => router.push('/settings')} />
        </RowCard>
      </View>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  settings: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  settingsIcon: { width: 20, height: 20 },
  sections: { gap: 10 },
  profile: {
    alignItems: 'center',
    paddingTop: 22,
    paddingBottom: 18,
    paddingHorizontal: 18,
    borderRadius: radius.xl,
  },
  name: {
    ...typography.title,
    letterSpacing: -0.24,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
  handle: { ...typography.bodySmall, color: colors.textMuted, textAlign: 'center' },
  online: { color: colors.lime },
  bio: { ...typography.body, color: colors.textSoft, textAlign: 'center', marginTop: spacing.sm },
  edit: {
    minHeight: 42,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  editIcon: { width: 15, height: 15 },
  editLabel: { ...typography.link, fontFamily: fontFamily.bold, color: colors.onLime },
  pressed: { opacity: 0.65 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  infoRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 14 },
  infoIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  smallIcon: { width: 16, height: 16 },
  infoCopy: { flex: 1, paddingVertical: spacing.sm },
  infoLabel: { ...typography.caption, color: colors.textMuted },
  infoValue: {
    ...typography.body,
    lineHeight: 20,
    color: colors.text,
  },
  status: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: `${colors.lime}29`,
  },
  statusLabel: { ...typography.caption, fontFamily: fontFamily.bold, color: colors.lime },
});
