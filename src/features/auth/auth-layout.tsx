import { Stack } from 'expo-router';

import { colors } from '@/theme';

import { useAuth } from './auth-provider';

export function AuthLayout() {
  const { status } = useAuth();

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={status === 'signed-out'}>
        <Stack.Screen name="login" options={{ title: 'Đăng nhập' }} />
        <Stack.Screen name="register" options={{ title: 'Đăng ký' }} />
        <Stack.Screen name="otp" options={{ title: 'Xác thực OTP' }} />
        <Stack.Screen name="forgot-password" options={{ title: 'Quên mật khẩu' }} />
        <Stack.Screen name="reset-password" options={{ title: 'Đặt lại mật khẩu' }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'profile-setup'}>
        <Stack.Screen name="profile-setup" options={{ title: 'Thiết lập hồ sơ' }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'permissions'}>
        <Stack.Screen name="permissions" options={{ title: 'Yêu cầu cấp quyền' }} />
        <Stack.Screen name="permission-denied" options={{ title: 'Quyền bị từ chối' }} />
      </Stack.Protected>
    </Stack>
  );
}
