import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button } from '@/components/ui';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';

import { AuthError, AuthFooter, AuthHeading, AuthPage, AuthTextField } from './auth-form';
import { AuthProgress } from './auth-navigation';
import { useAuth } from './auth-provider';
import { useAuthAction } from './use-auth-action';

const camera = require('@/assets/auth/profile-camera.svg');

export function ProfileSetupScreen() {
  const { user, isApiMode, completeProfile } = useAuth();
  const action = useAuthAction();
  const picture = useAuthAction();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [preview, setPreview] = useState<string>();
  const [showPicker, setShowPicker] = useState(false);
  const normalizedUsername = username.trim().replace(/^@/, '').toLowerCase();
  const validUsername = /^[a-z][a-z0-9_.]{2,29}$/.test(normalizedUsername);
  const busy = action.busy || picture.busy;

  function pickImage(source: 'camera' | 'library') {
    void picture.run(async () => {
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      };
      if (source === 'camera' && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('Hãy cho phép camera hoặc chọn ảnh từ thư viện.');
      }
      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled) {
        setPreview(result.assets[0].uri);
        setShowPicker(false);
      }
    });
  }

  function saveProfile() {
    if (busy || !validUsername || !displayName.trim()) return;
    void action.run(() =>
      completeProfile({
        displayName: displayName.trim(),
        username: normalizedUsername,
        bio: bio.trim(),
      }),
    );
  }

  return (
    <AuthPage bottom={30}>
      <AuthProgress step={2} />
      <AuthHeading
        title="Tạo hồ sơ của bạn"
        description="Bạn bè sẽ thấy tên và ảnh này khi bạn nhắn tin hoặc gọi."
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Thêm ảnh đại diện"
        aria-expanded={showPicker}
        disabled={busy}
        onPress={() => setShowPicker((open) => !open)}
        style={styles.photoCard}
      >
        <View style={styles.avatar}>
          {preview ? (
            <Image source={preview} style={styles.preview} />
          ) : (
            <Avatar
              name={displayName || user?.displayName || 'Nguyễn Văn A'}
              size="xl"
              color={colors.lilac}
            />
          )}
          <View style={styles.cameraBadge} aria-hidden>
            <Image source={camera} style={styles.camera} />
          </View>
        </View>
        <View style={styles.photoCopy}>
          <Text style={styles.photoTitle}>Thêm ảnh đại diện</Text>
          <Text style={styles.hint}>Chụp ảnh mới hoặc chọn từ thư viện. Có thể đổi sau.</Text>
        </View>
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
        </View>
      )}
      {preview && <Text style={styles.hint}>Ảnh xem trước trên thiết bị.</Text>}
      <AuthError message={picture.error} />
      <View style={styles.fields}>
        <AuthTextField
          label="Họ và tên"
          placeholder="Nguyễn Văn A"
          value={displayName}
          onChangeText={(value) => {
            setDisplayName(value);
            action.clearError();
          }}
          maxLength={50}
          autoComplete="name"
          editable={!busy}
        />
        <AuthTextField
          label="Tên người dùng"
          placeholder="@ten_cua_ban"
          value={username}
          onChangeText={(value) => {
            setUsername(value);
            action.clearError();
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          maxLength={31}
          editable={!busy}
          helperText="Dùng để bạn bè tìm thấy bạn"
          error={
            username && !validUsername ? 'Dùng 3–30 ký tự và bắt đầu bằng chữ cái.' : undefined
          }
        />
        <AuthTextField
          label="Giới thiệu ngắn (tùy chọn)"
          placeholder="Một dòng về bạn"
          value={bio}
          onChangeText={(value) => {
            setBio(value);
            action.clearError();
          }}
          maxLength={160}
          editable={!busy}
        />
        {isApiMode && bio.length > 0 && (
          <Text style={styles.hint}>Giới thiệu chỉ hiển thị trong bước dùng thử này.</Text>
        )}
        <AuthError message={action.error} />
      </View>
      <AuthFooter>
        <Button
          label="Tiếp tục"
          loading={action.busy}
          disabled={busy || !displayName.trim() || !validUsername}
          onPress={saveProfile}
        />
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void action.run(() => completeProfile())}
          style={styles.skip}
        >
          <Text style={styles.skipLabel}>Để sau</Text>
        </Pressable>
      </AuthFooter>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
  },
  avatar: { width: 100, height: 100 },
  preview: { width: 100, height: 100, borderRadius: radius.pill },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.lime,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: { width: 16, height: 16 },
  photoCopy: { flex: 1, gap: spacing.xs },
  photoTitle: { ...typography.bodyStrong, color: colors.text },
  hint: { ...typography.label, color: colors.textMuted, fontFamily: typography.body.fontFamily },
  picker: { gap: spacing.sm },
  fields: { gap: spacing.md },
  skip: { minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' },
  skipLabel: { ...typography.link, color: colors.textSoft },
});
