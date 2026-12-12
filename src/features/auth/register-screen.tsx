import { router } from 'expo-router';
import Check from 'lucide-react-native/icons/check';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { colors, radius, spacing, touchTarget, typography } from '@/theme';

import {
  AuthError,
  AuthFooter,
  AuthFootnote,
  AuthHeading,
  AuthPage,
  AuthTextField,
  ContactField,
  ContactMethodControl,
  type ContactMethod,
} from './auth-form';
import { AuthBackButton, AuthProgress } from './auth-navigation';
import { useAuth } from './auth-provider';
import { PasswordStrength } from './password-strength';
import { useAuthAction } from './use-auth-action';

export function RegisterScreen() {
  const { isApiMode, register } = useAuth();
  const { busy, error, run } = useAuthAction();
  const [method, setMethod] = useState<ContactMethod>('email');
  const [contacts, setContacts] = useState({ email: '', phone: '' });
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const contact = contacts[method].trim();
  const email = method === 'email';
  const unavailable = isApiMode && !email;
  const missingProfile = isApiMode && (!displayName.trim() || !username.trim());
  const mismatch = confirmation.length > 0 && confirmation !== password;
  const canRegister = Boolean(
    contact &&
    password.length >= 8 &&
    confirmation === password &&
    accepted &&
    !missingProfile &&
    !unavailable,
  );

  function createAccount() {
    if (!canRegister) return;
    void run(async () => {
      await register(
        email
          ? {
              email: contact,
              password,
              displayName: displayName.trim(),
              username: username.trim().toLowerCase(),
              phone: profilePhone.trim() || undefined,
            }
          : { phone: contact, password },
      );
      router.push('/otp');
    });
  }

  return (
    <AuthPage bottom={12}>
      <View style={styles.navigation}>
        <AuthBackButton href="/login" disabled={busy} />
        <AuthProgress step={1} inline />
      </View>
      <AuthHeading
        title="Tạo tài khoản"
        description="Chỉ mất một phút. Chúng tôi sẽ gửi mã xác thực cho bạn."
      />
      <ContactMethodControl
        label="Phương thức đăng ký"
        value={method}
        onChange={setMethod}
        disabled={busy}
      />
      <View style={styles.fields}>
        <ContactField
          key={method}
          method={method}
          value={contacts[method]}
          onChangeText={(value) => setContacts((previous) => ({ ...previous, [method]: value }))}
          editable={!busy}
          helperText={unavailable ? 'Đăng ký số điện thoại có trong chế độ demo.' : undefined}
        />
        <View style={styles.password}>
          <AuthTextField
            label="Mật khẩu"
            placeholder="Nhập mật khẩu"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            maxLength={128}
            editable={!busy}
          />
          <PasswordStrength value={password} />
        </View>
        <AuthTextField
          label="Nhập lại mật khẩu"
          placeholder="Nhập lại mật khẩu"
          value={confirmation}
          onChangeText={setConfirmation}
          secureTextEntry
          autoComplete="new-password"
          maxLength={128}
          editable={!busy}
          error={mismatch ? 'Mật khẩu xác nhận chưa khớp.' : undefined}
          onSubmitEditing={createAccount}
        />
        {isApiMode && email && (
          <>
            <AuthTextField
              label="Tên hiển thị"
              value={displayName}
              onChangeText={setDisplayName}
              maxLength={50}
              autoComplete="name"
              editable={!busy}
            />
            <AuthTextField
              label="Tên người dùng"
              value={username}
              onChangeText={setUsername}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={30}
              editable={!busy}
            />
            <AuthTextField
              label="Số điện thoại (không bắt buộc)"
              value={profilePhone}
              onChangeText={setProfilePhone}
              autoComplete="tel"
              inputMode="tel"
              editable={!busy}
            />
          </>
        )}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel="Tôi đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư"
          aria-checked={accepted}
          aria-disabled={busy}
          disabled={busy}
          onPress={() => setAccepted((value) => !value)}
          style={styles.agreement}
        >
          <View style={[styles.check, accepted && styles.checked]}>
            {accepted && <Check color={colors.onLime} size={15} />}
          </View>
          <Text style={styles.agreementText}>
            Tôi đồng ý với <Text style={styles.accent}>Điều khoản sử dụng</Text> và{' '}
            <Text style={styles.accent}>Chính sách quyền riêng tư</Text>
          </Text>
        </Pressable>
        <AuthError message={error} />
      </View>
      <AuthFooter>
        <Button
          label="Tạo tài khoản"
          onPress={createAccount}
          loading={busy}
          disabled={!canRegister}
        />
        <AuthFootnote text="Đã có tài khoản?" action="Đăng nhập" href="/login" disabled={busy} />
      </AuthFooter>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  navigation: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fields: { gap: spacing.md },
  password: { gap: spacing.md },
  agreement: {
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: touchTarget,
    paddingTop: spacing.xs,
  },
  agreementText: { ...typography.bodySmall, flex: 1, color: colors.textSoft },
  accent: { color: colors.lime },
  check: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm - 4,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
  },
  checked: { backgroundColor: colors.lime, borderColor: colors.lime },
});
