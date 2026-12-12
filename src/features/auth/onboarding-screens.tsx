import { router } from 'expo-router';
import { type PropsWithChildren } from 'react';
import { StyleSheet, Text } from 'react-native';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Button } from '@/components/ui';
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
