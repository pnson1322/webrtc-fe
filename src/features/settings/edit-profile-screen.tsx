import { Image } from 'expo-image';
import { useId, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar, Button, TextField } from '@/components/ui';
import {
  getRegistrationApiErrors,
  type RegistrationErrors,
} from '@/features/auth/registration-validation';
import { useAuthAction } from '@/features/auth/use-auth-action';
import { ApiError } from '@/services/api-client';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';

import { pickAvatar } from './pick-avatar';
import { FormError, SettingsPage, goBackTo } from './settings-layout';
import { maxBioLength, useProfile } from './use-profile';

const camera = require('@/assets/settings/camera.svg');
const lock = require('@/assets/settings/lock-muted.svg');

interface Draft {
  displayName: string;
  username: string;
  phone: string;
  bio: string;
  avatarUrl: string | undefined;
}

export function normalizePhoneInput(value: string) {
  return value.replace(/[\s-]/g, '');
}

export function isValidPhone(value: string) {
  return /^0\d{9,11}$/.test(normalizePhoneInput(value));
}

export function formatPhoneInput(value: string) {
  return value.replace(/[^\d\s-]/g, '');
}

export function normalizeServerPhone(value: string | null | undefined) {
  if (!value) return '';
  return value.replace(/^(\d{4})(\d{3})(\d{4})$/, '$1 $2 $3');
}

export function serializePhone(value: string): string | null {
  return normalizePhoneInput(value) || null;
}

export function EditProfileScreen() {
  const { profile, saveProfile } = useProfile();
  const action = useAuthAction();
  const picture = useAuthAction();
  const bioLabelId = useId();
  const [changes, setChanges] = useState<Partial<Draft>>({});
  const [fieldErrors, setFieldErrors] = useState<RegistrationErrors>({});
  const [showPicker, setShowPicker] = useState(false);
  const [bioFocused, setBioFocused] = useState(false);
  if (!profile) return null;

  const saved: Draft = {
    displayName: profile.displayName,
    username: profile.username,
    phone: normalizeServerPhone(profile.phone),
    bio: profile.bio ?? '',
    avatarUrl: profile.avatarUrl,
  };
  const draft: Draft = { ...saved, ...changes };
  const next: Draft = {
    displayName: draft.displayName.trim(),
    username: draft.username.trim().replace(/^@/, '').toLowerCase(),
    phone: draft.phone.trim(),
    bio: draft.bio.trim(),
    avatarUrl: draft.avatarUrl,
  };
  const validUsername = /^[a-z][a-z0-9_.]{2,29}$/.test(next.username);
  const phoneChanged = serializePhone(next.phone) !== serializePhone(saved.phone);
  const validPhone = !phoneChanged || next.phone === '' || isValidPhone(next.phone);
  const changed =
    (Object.keys(saved) as (keyof Draft)[]).some((key) => next[key] !== saved[key]) ||
    serializePhone(next.phone) !== serializePhone(saved.phone);
  const busy = action.busy || picture.busy;
  const canSave = changed && validUsername && validPhone && next.displayName !== '' && !busy;

  function change(values: Partial<Draft>) {
    setChanges((current) => ({ ...current, ...values }));
    setFieldErrors({});
    action.clearError();
  }

  function pickImage(source: 'camera' | 'library') {
    void picture.run(async () => {
      const picked = await pickAvatar(source);
      if (!picked) return;
      change({ avatarUrl: picked.uri });
      setShowPicker(false);
    });
  }

  function save() {
    if (!canSave) return;
    void action.run(async () => {
      try {
        await saveProfile({
          ...next,
          // `next.phone` is a normalized string here; null clears the phone on the backend.
          phone: phoneChanged ? serializePhone(next.phone) : undefined,
        });
      } catch (failure) {
        if (!(failure instanceof ApiError)) throw failure;
        // Username and phone are the unique fields this form sends.
        const errors: RegistrationErrors = getRegistrationApiErrors(failure);
        setFieldErrors(errors);
        if (errors.form) throw new Error(errors.form);
        return;
      }
      goBackTo('/me');
    });
  }

  return (
    <SettingsPage
      title="Chỉnh sửa hồ sơ"
      backTo="/me"
      compactTitle
      inset={spacing.xxl}
      right={
        <Pressable
          accessibilityRole="button"
          aria-disabled={!canSave}
          disabled={!canSave}
          onPress={save}
          style={styles.headerSave}
        >
          <Text style={[styles.headerSaveLabel, !canSave && styles.dimmed]}>Lưu</Text>
        </Pressable>
      }
    >
      <View style={styles.form}>
        <View style={styles.avatarBlock}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đổi ảnh đại diện"
            aria-expanded={showPicker}
            disabled={busy}
            onPress={() => setShowPicker((open) => !open)}
            style={styles.avatarButton}
          >
            <View>
              <Avatar
                name={draft.displayName || profile.displayName}
                color={profile.avatarColor}
                imageUrl={draft.avatarUrl}
                size="xl"
              />
              <View style={styles.cameraBadge}>
                <Image source={camera} style={styles.camera} />
              </View>
            </View>
            <Text style={styles.avatarLabel}>Đổi ảnh đại diện</Text>
          </Pressable>
          {showPicker && (
            <View style={styles.picker}>
              <Button
                label="Chụp ảnh"
                variant="secondary"
                disabled={busy}
                onPress={() => pickImage('camera')}
              />
              <Button
                label="Chọn từ thư viện"
                variant="secondary"
                disabled={busy}
                onPress={() => pickImage('library')}
              />
              {draft.avatarUrl && (
                <Button
                  label="Xóa ảnh"
                  variant="ghost"
                  disabled={busy}
                  onPress={() => {
                    change({ avatarUrl: undefined });
                    setShowPicker(false);
                  }}
                />
              )}
            </View>
          )}
          <FormError message={picture.error} />
        </View>

        <TextField
          label="Họ và tên"
          placeholder="Nguyễn Văn A"
          value={draft.displayName}
          onChangeText={(displayName) => change({ displayName })}
          maxLength={50}
          autoComplete="name"
          editable={!action.busy}
          error={
            fieldErrors.displayName ?? (next.displayName ? undefined : 'Nhập họ và tên của bạn.')
          }
        />
        <TextField
          label="Tên người dùng"
          placeholder="@ten_cua_ban"
          value={changes.username ?? `@${profile.username}`}
          onChangeText={(username) => change({ username })}
          maxLength={31}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          editable={!action.busy}
          helperText="Chỉ đổi được 1 lần mỗi 30 ngày."
          error={
            fieldErrors.username ??
            (validUsername
              ? undefined
              : 'Dùng 3–30 ký tự: chữ không dấu, số, dấu _ hoặc dấu chấm, bắt đầu bằng chữ cái.')
          }
        />

        <TextField
          label="Số điện thoại"
          placeholder="090 123 4567"
          value={draft.phone}
          onChangeText={(phone) => change({ phone: formatPhoneInput(phone) })}
          maxLength={14}
          keyboardType="phone-pad"
          autoComplete="tel"
          editable={!action.busy}
          helperText="Để trống và lưu để xoá số điện thoại."
          error={
            fieldErrors.phone ??
            (validPhone ? undefined : 'Dùng số điện thoại từ 10 đến 12 chữ số, bắt đầu bằng 0.')
          }
        />

        <View style={styles.field}>
          <Text nativeID={bioLabelId} style={styles.label}>
            Giới thiệu
          </Text>
          <View style={[styles.bioFrame, bioFocused && styles.focused]}>
            <TextInput
              accessibilityLabel="Giới thiệu"
              accessibilityLabelledBy={bioLabelId}
              multiline
              value={draft.bio}
              onChangeText={(bio) => change({ bio })}
              onFocus={() => setBioFocused(true)}
              onBlur={() => setBioFocused(false)}
              maxLength={maxBioLength}
              editable={!action.busy}
              placeholder="Một dòng về bạn"
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.lime}
              style={styles.bioInput}
            />
            <Text style={styles.counter}>
              {draft.bio.length}/{maxBioLength}
            </Text>
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <View
            accessible
            accessibilityLabel={`Email ${profile.email ?? 'chưa thêm'}, không thể sửa tại đây`}
            style={styles.locked}
          >
            <Text numberOfLines={1} style={styles.lockedText}>
              {profile.email ?? 'Chưa thêm'}
            </Text>
            <Image source={lock} style={styles.camera} />
          </View>
          <Text style={styles.helper}>Đổi email trong Cài đặt › Tài khoản.</Text>
        </View>

        <View style={styles.footer}>
          <FormError message={action.error} />
          <Button label="Lưu thay đổi" loading={action.busy} disabled={!canSave} onPress={save} />
        </View>
      </View>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  form: { flexGrow: 1, gap: 14, paddingTop: spacing.xs },
  headerSave: {
    minWidth: touchTarget,
    minHeight: touchTarget,
    paddingRight: spacing.xs,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  headerSaveLabel: { ...typography.button, color: colors.lime },
  dimmed: { opacity: 0.5 },
  avatarBlock: { alignItems: 'center', gap: spacing.md },
  avatarButton: { alignItems: 'center', gap: 10 },
  cameraBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 4,
    borderColor: colors.bg,
    backgroundColor: colors.lime,
  },
  camera: { width: 16, height: 16 },
  avatarLabel: { ...typography.link, color: colors.lime },
  picker: { alignSelf: 'stretch', gap: spacing.sm },
  field: { gap: spacing.sm },
  label: { ...typography.label, color: colors.textSoft },
  helper: { ...typography.caption, color: colors.textMuted },
  bioFrame: {
    minHeight: 92,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  focused: { borderColor: colors.lime },
  bioInput: {
    ...typography.body,
    minHeight: 46,
    padding: 0,
    color: colors.text,
    textAlignVertical: 'top',
    ...Platform.select({
      web: { outlineStyle: 'solid', outlineWidth: 0, outlineColor: 'transparent' },
    }),
  },
  counter: { ...typography.caption, color: colors.textMuted, textAlign: 'right' },
  locked: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.lg,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  lockedText: { ...typography.body, flex: 1, color: colors.textMuted },
  footer: { marginTop: 'auto', paddingTop: spacing.lg },
});
