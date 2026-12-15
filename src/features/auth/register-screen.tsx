import { router } from 'expo-router';
import Check from 'lucide-react-native/icons/check';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { ApiError } from '@/services/api-client';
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
import {
  getRegistrationApiErrors,
  type RegistrationErrors,
  type RegistrationValues,
  validateRegistration,
} from './registration-validation';
import { useAuthAction } from './use-auth-action';

const fieldLabels = {
  email: 'email',
  phone: 'số điện thoại',
  password: 'mật khẩu',
  confirmation: 'mật khẩu xác nhận',
  displayName: 'tên hiển thị',
  username: 'tên người dùng',
} satisfies Record<keyof RegistrationValues, string>;

export function RegisterScreen() {
  const { isApiMode, register } = useAuth();
  const { busy, error, clearError, run } = useAuthAction();
  const [method, setMethod] = useState<ContactMethod>('email');
  const [values, setValues] = useState<RegistrationValues>({
    email: '',
    phone: '',
    password: '',
    confirmation: '',
    displayName: '',
    username: '',
  });
  const [accepted, setAccepted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<RegistrationErrors>({});
  const email = method === 'email';
  const unavailable = isApiMode && !email;
  const normalized = {
    ...values,
    email: values.email.trim(),
    displayName: values.displayName.trim(),
    username: values.username.trim().replace(/^@/, '').toLowerCase(),
    phone: values.phone.trim(),
  };
  const validation = validateRegistration(normalized, method, isApiMode, accepted);
  const fieldErrors = submitted ? { ...serverErrors, ...validation } : serverErrors;
  const fieldsToReview = (Object.keys(fieldLabels) as (keyof RegistrationValues)[])
    .filter((field) => fieldErrors[field])
    .map((field) => fieldLabels[field]);
  const fieldSummary = fieldsToReview.length
    ? `Kiểm tra lại ${fieldsToReview.join(', ')}.`
    : undefined;

  function change(field: keyof RegistrationValues, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setServerErrors((previous) => ({ ...previous, [field]: undefined, form: undefined }));
    clearError();
  }

  function changeMethod(next: ContactMethod) {
    setMethod(next);
    setSubmitted(false);
    setServerErrors({});
    clearError();
  }

  function createAccount() {
    if (busy || unavailable) return;
    setSubmitted(true);
    setServerErrors({});
    clearError();
    if (Object.keys(validation).length) return;

    void run(async () => {
      const { email: address, password, displayName, username, phone } = normalized;
      try {
        await register(
          email
            ? { email: address, password, displayName, username, phone: phone || undefined }
            : { phone, password },
        );
      } catch (failure) {
        if (!(failure instanceof ApiError)) throw failure;
        setServerErrors(getRegistrationApiErrors(failure));
        return;
      }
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
        description={
          isApiMode && email
            ? 'Mã xác thực sẽ được gửi đến email bạn đăng ký.'
            : 'Tạo tài khoản để nhắn tin và gọi video với bạn bè.'
        }
      />
      <ContactMethodControl
        label="Phương thức đăng ký"
        value={method}
        onChange={changeMethod}
        disabled={busy}
      />
      <View style={styles.fields}>
        <ContactField
          key={method}
          method={method}
          value={values[method]}
          onChangeText={(value) => change(method, value)}
          editable={!busy}
          error={unavailable ? undefined : fieldErrors[method]}
        />
        <View style={styles.password}>
          <AuthTextField
            label="Mật khẩu"
            placeholder="Nhập mật khẩu"
            value={values.password}
            onChangeText={(value) => change('password', value)}
            secureTextEntry
            autoComplete="new-password"
            maxLength={128}
            editable={!busy}
            error={fieldErrors.password}
          />
          <PasswordStrength value={values.password} />
        </View>
        <AuthTextField
          label="Nhập lại mật khẩu"
          placeholder="Nhập lại mật khẩu"
          value={values.confirmation}
          onChangeText={(value) => change('confirmation', value)}
          secureTextEntry
          autoComplete="new-password"
          maxLength={128}
          editable={!busy}
          error={values.confirmation ? validation.confirmation : fieldErrors.confirmation}
          onSubmitEditing={createAccount}
        />
        {isApiMode && email && (
          <>
            <AuthTextField
              label="Tên hiển thị"
              placeholder="Nguyễn Văn A"
              value={values.displayName}
              onChangeText={(value) => change('displayName', value)}
              maxLength={50}
              autoComplete="name"
              editable={!busy}
              error={fieldErrors.displayName}
            />
            <AuthTextField
              label="Tên người dùng"
              placeholder="minh_01"
              value={values.username}
              onChangeText={(value) => change('username', value)}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={31}
              editable={!busy}
              error={fieldErrors.username}
            />
            <AuthTextField
              label="Số điện thoại (không bắt buộc)"
              placeholder="090 123 4567"
              value={values.phone}
              onChangeText={(value) => change('phone', value)}
              autoComplete="tel"
              inputMode="tel"
              editable={!busy}
              error={fieldErrors.phone}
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
        <AuthError message={fieldErrors.terms} />
      </View>
      <AuthFooter>
        <AuthError message={fieldErrors.form ?? error ?? fieldSummary} />
        <Button
          label="Tạo tài khoản"
          onPress={createAccount}
          loading={busy}
          disabled={unavailable}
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
