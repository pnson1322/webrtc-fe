import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { DEMO_OTP } from '@/mocks/auth-adapter';
import { colors, fontFamily, spacing, typography } from '@/theme';

import { AuthError, AuthFooter, AuthHeading, AuthPage, AuthTextField } from './auth-form';
import { AuthBackButton } from './auth-navigation';
import { useAuth } from './auth-provider';
import { OtpInput } from './otp-input';
import { passwordChecks, PasswordStrength } from './password-strength';
import { useAuthAction } from './use-auth-action';

const check = require('@/assets/auth/reset-check.svg');

export function ResetPasswordScreen() {
  const { challenge, resetPassword } = useAuth();
  const action = useAuthAction();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  if (challenge?.purpose !== 'reset') return <Redirect href="/forgot-password" />;

  const rules = passwordChecks(password);
  const mismatch = confirmation.length > 0 && confirmation !== password;
  const canSubmit =
    !action.busy && code.length === 6 && rules.every(({ met }) => met) && confirmation === password;

  function submit() {
    if (!canSubmit) return;
    void action.run(async () => {
      await resetPassword(code, password);
      router.dismissTo('/login');
    });
  }

  return (
    <AuthPage bottom={34}>
      <AuthBackButton href="/forgot-password" disabled={action.busy} />
      <AuthHeading
        title="Đặt mật khẩu mới"
        description={
          <>
            Nhập mã 6 số đã gửi tới <Text style={styles.recipient}>{challenge.contact}</Text> và tạo
            mật khẩu mới.
          </>
        }
      />
      <View style={styles.fields}>
        <View style={styles.code}>
          <Text style={styles.label}>Mã xác nhận</Text>
          <OtpInput
            label="Mã xác nhận"
            value={code}
            onChange={(value) => {
              setCode(value);
              action.clearError();
            }}
            disabled={action.busy}
            compact
          />
        </View>
        <View style={styles.requirements}>
          <AuthTextField
            label="Mật khẩu mới"
            placeholder="Nhập mật khẩu mới"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              action.clearError();
            }}
            editable={!action.busy}
            secureTextEntry
            autoComplete="new-password"
            maxLength={128}
          />
          <PasswordStrength value={password} compact />
          <View style={styles.rules}>
            {rules.map(({ label, met }) => (
              <View key={label} style={styles.rule}>
                <Image source={check} style={[styles.check, !met && styles.unmet]} aria-hidden />
                <Text style={[styles.ruleText, !met && styles.pending]}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
        <AuthTextField
          label="Nhập lại mật khẩu"
          placeholder="Nhập lại mật khẩu"
          value={confirmation}
          onChangeText={setConfirmation}
          editable={!action.busy}
          secureTextEntry
          autoComplete="new-password"
          maxLength={128}
          error={mismatch ? 'Mật khẩu xác nhận chưa khớp.' : undefined}
          onSubmitEditing={submit}
        />
        <Text style={styles.note}>Mã demo {DEMO_OTP}. Dùng mật khẩu thử cho luồng mô phỏng.</Text>
        <AuthError message={action.error} />
      </View>
      <AuthFooter>
        <Button label="Đổi mật khẩu" onPress={submit} loading={action.busy} disabled={!canSubmit} />
      </AuthFooter>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  recipient: { color: colors.text, fontFamily: fontFamily.semibold },
  fields: { gap: spacing.lg },
  code: { gap: spacing.xs },
  label: { ...typography.label, color: colors.textSoft, marginBottom: spacing.xs },
  note: { ...typography.caption, color: colors.textMuted },
  requirements: { gap: spacing.sm },
  rules: { gap: spacing.xs },
  rule: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  check: { width: 14, height: 14 },
  unmet: { opacity: 0.3 },
  ruleText: { ...typography.label, color: colors.textSoft, fontFamily: fontFamily.regular },
  pending: { color: colors.textMuted },
});
