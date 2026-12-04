import { Redirect, router } from 'expo-router';
import { useState, type PropsWithChildren } from 'react';
import { StyleSheet, Text } from 'react-native';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Button, TextField } from '@/components/ui';
import { colors, typography } from '@/theme';

import { useAuth } from './auth-provider';
import { useMockAction } from './use-mock-action';

type AuthScreenProps = Pick<
  Parameters<typeof PlaceholderScreen>[0],
  'title' | 'backTo' | 'actions'
>;

function AuthScreen({ children, ...props }: PropsWithChildren<AuthScreenProps>) {
  return (
    <PlaceholderScreen module="1 · Xác thực" owner="Người C" {...props}>
      {children}
    </PlaceholderScreen>
  );
}

function Copy({ children }: PropsWithChildren) {
  return <Text style={styles.copy}>{children}</Text>;
}

export function RegisterScreen() {
  const { register } = useAuth();
  const { busy, error, run } = useMockAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <AuthScreen title="Đăng ký" backTo="/login">
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        editable={!busy}
      />
      <TextField
        label="Mật khẩu"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        helperText="Ít nhất 8 ký tự"
        error={error}
        editable={!busy}
      />
      <Button
        label="Tạo tài khoản"
        loading={busy}
        onPress={() =>
          void run(async () => {
            await register({ email: email.trim(), password });
            router.push('/otp');
          })
        }
      />
    </AuthScreen>
  );
}

export function OtpScreen() {
  const { challenge, status, verifyOtp } = useAuth();
  const { busy, error, run } = useMockAction();
  const [code, setCode] = useState('');

  if (!challenge) {
    return status === 'signed-out' ? <Redirect href="/login" /> : null;
  }

  return (
    <AuthScreen
      title="Xác thực OTP"
      backTo={challenge.purpose === 'reset' ? '/forgot-password' : '/login'}
    >
      <Copy>Mã OTP dùng thử là 123456.</Copy>
      <TextField
        label="Mã OTP"
        value={code}
        onChangeText={setCode}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        error={error}
        editable={!busy}
      />
      <Button
        label="Xác thực"
        loading={busy}
        disabled={code.length !== 6}
        onPress={() =>
          void run(async () => {
            if ((await verifyOtp(code)) === 'reset') router.replace('/reset-password');
          })
        }
      />
    </AuthScreen>
  );
}

export function ForgotPasswordScreen() {
  const { sendResetCode } = useAuth();
  const { busy, error, run } = useMockAction();
  const [email, setEmail] = useState('');

  return (
    <AuthScreen title="Quên mật khẩu" backTo="/login">
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        error={error}
        editable={!busy}
      />
      <Button
        label="Gửi mã OTP"
        loading={busy}
        onPress={() =>
          void run(async () => {
            await sendResetCode(email.trim());
            router.push('/otp');
          })
        }
      />
    </AuthScreen>
  );
}

export function ResetPasswordScreen() {
  const { canResetPassword, resetPassword } = useAuth();
  const { busy, error, run } = useMockAction();
  const [password, setPassword] = useState('');

  if (!canResetPassword) return <Redirect href="/forgot-password" />;

  return (
    <AuthScreen title="Đặt lại mật khẩu" backTo="/forgot-password">
      <TextField
        label="Mật khẩu mới"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        helperText="Ít nhất 8 ký tự"
        error={error}
        editable={!busy}
      />
      <Button
        label="Đặt lại mật khẩu"
        loading={busy}
        onPress={() =>
          void run(async () => {
            await resetPassword(password);
            router.dismissTo('/login');
          })
        }
      />
    </AuthScreen>
  );
}

export function ProfileSetupScreen() {
  const { user, completeProfile } = useAuth();
  const { busy, error, run } = useMockAction();
  const [name, setName] = useState(user?.displayName ?? '');

  return (
    <AuthScreen title="Thiết lập hồ sơ">
      <TextField
        label="Tên hiển thị"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        error={error}
        editable={!busy}
      />
      <Button
        label="Tiếp tục"
        disabled={!name.trim()}
        loading={busy}
        onPress={() => void run(() => completeProfile(name.trim()))}
      />
    </AuthScreen>
  );
}

export function PermissionsScreen() {
  const { completePermissions } = useAuth();
  const { busy, error, run } = useMockAction();

  return (
    <AuthScreen title="Yêu cầu cấp quyền">
      <Copy>Mô phỏng quyền camera và micrô cho cuộc gọi.</Copy>
      {error && <Copy>{error}</Copy>}
      <Button label="Cấp quyền" loading={busy} onPress={() => void run(completePermissions)} />
      <Button
        label="Từ chối"
        variant="ghost"
        disabled={busy}
        onPress={() => router.push('/permission-denied')}
      />
    </AuthScreen>
  );
}

export function PermissionDeniedScreen() {
  const { completePermissions } = useAuth();
  const { busy, error, run } = useMockAction();

  return (
    <AuthScreen title="Quyền bị từ chối">
      <Copy>Bạn vẫn có thể tiếp tục vào Trò chuyện.</Copy>
      {error && <Copy>{error}</Copy>}
      <Button
        label="Thử lại"
        variant="secondary"
        disabled={busy}
        onPress={() => router.dismissTo('/permissions')}
      />
      <Button
        label="Tiếp tục vào Trò chuyện"
        loading={busy}
        onPress={() => void run(completePermissions)}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({ copy: { ...typography.body, color: colors.textSoft } });
