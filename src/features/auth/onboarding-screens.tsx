import { Redirect, router } from 'expo-router';
import { useState, type PropsWithChildren } from 'react';
import { StyleSheet, Text } from 'react-native';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Button, TextField } from '@/components/ui';
import { colors, typography } from '@/theme';

import { useAuth } from './auth-provider';
import { useAuthAction } from './use-auth-action';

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
  const { isApiMode, register } = useAuth();
  const { busy, error, run } = useAuthAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');

  return (
    <AuthScreen title="Đăng ký" backTo="/login">
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        maxLength={255}
        editable={!busy}
      />
      <TextField
        label="Mật khẩu"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        maxLength={128}
        helperText="Ít nhất 8 ký tự"
        editable={!busy}
      />
      {isApiMode && (
        <>
          <TextField
            label="Tên hiển thị"
            value={displayName}
            onChangeText={setDisplayName}
            autoComplete="name"
            maxLength={50}
            editable={!busy}
          />
          <TextField
            label="Tên người dùng"
            value={username}
            onChangeText={setUsername}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={30}
            helperText="3–30 ký tự, bắt đầu bằng chữ cái. Có thể dùng số, dấu gạch dưới và dấu chấm."
            editable={!busy}
          />
          <TextField
            label="Số điện thoại (không bắt buộc)"
            value={phone}
            onChangeText={setPhone}
            inputMode="tel"
            autoComplete="tel"
            editable={!busy}
          />
        </>
      )}
      {error && <Copy>{error}</Copy>}
      <Button
        label="Tạo tài khoản"
        loading={busy}
        disabled={
          isApiMode &&
          (!email.trim() || password.length < 8 || !displayName.trim() || !username.trim())
        }
        onPress={() =>
          void run(async () => {
            await register({
              email: email.trim(),
              password,
              displayName: displayName.trim(),
              username: username.trim().toLowerCase(),
              phone: phone.trim() || undefined,
            });
            router.push('/otp');
          })
        }
      />
    </AuthScreen>
  );
}

export function OtpScreen() {
  const { challenge, status, verifyOtp, resendVerification } = useAuth();
  const { busy, error, run } = useAuthAction();
  const resend = useAuthAction();
  const [code, setCode] = useState('');
  const [codeResent, setCodeResent] = useState(false);

  if (!challenge) {
    return status === 'signed-out' ? <Redirect href="/login" /> : null;
  }

  return (
    <AuthScreen
      title="Xác thực OTP"
      backTo={challenge.purpose === 'reset' ? '/forgot-password' : '/login'}
    >
      {challenge.purpose === 'verify-email' ? (
        <Copy>Nhập mã xác minh gồm 6 chữ số gửi đến {challenge.email}.</Copy>
      ) : (
        <Copy>Mã OTP dùng thử là 123456.</Copy>
      )}
      <TextField
        label="Mã OTP"
        value={code}
        onChangeText={(value) => setCode(value.replace(/\D/g, ''))}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        error={error}
        editable={!busy && !resend.busy}
      />
      <Button
        label="Xác thực"
        loading={busy}
        disabled={code.length !== 6 || resend.busy}
        onPress={() =>
          void run(async () => {
            if ((await verifyOtp(code)) === 'reset') router.replace('/reset-password');
          })
        }
      />
      {challenge.purpose === 'verify-email' && (
        <>
          <Button
            label="Gửi lại mã"
            variant="secondary"
            disabled={busy}
            loading={resend.busy}
            onPress={() =>
              void resend.run(async () => {
                setCodeResent(false);
                await resendVerification();
                setCodeResent(true);
              })
            }
          />
          {resend.error && <Copy>{resend.error}</Copy>}
          {codeResent && <Copy>Đã gửi lại mã xác minh.</Copy>}
        </>
      )}
    </AuthScreen>
  );
}

export function ForgotPasswordScreen() {
  const { isApiMode, sendResetCode } = useAuth();
  const { busy, error, run } = useAuthAction();
  const [email, setEmail] = useState('');

  if (isApiMode) {
    return (
      <AuthScreen title="Quên mật khẩu" backTo="/login">
        <Copy>Máy chủ chưa hỗ trợ gửi mã đặt lại mật khẩu.</Copy>
      </AuthScreen>
    );
  }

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
  const { canResetPassword, isApiMode, resetPassword } = useAuth();
  const { busy, error, run } = useAuthAction();
  const [password, setPassword] = useState('');

  if (isApiMode) {
    return (
      <AuthScreen title="Đặt lại mật khẩu" backTo="/forgot-password">
        <Copy>Máy chủ chưa hỗ trợ xác minh mã khôi phục và đặt mật khẩu mới.</Copy>
      </AuthScreen>
    );
  }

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
  const { busy, error, run } = useAuthAction();
  const [name, setName] = useState(user?.displayName ?? '');

  return (
    <AuthScreen title="Thiết lập hồ sơ">
      <TextField
        label="Tên hiển thị"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        maxLength={50}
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
  const { busy, error, run } = useAuthAction();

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
  const { busy, error, run } = useAuthAction();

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
