import LogOut from 'lucide-react-native/icons/log-out';
import Settings from 'lucide-react-native/icons/settings';
import ShieldOff from 'lucide-react-native/icons/shield-off';
import UserRound from 'lucide-react-native/icons/user-round';
import { Text } from 'react-native';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Avatar, Button, Card, ListRow, Toggle } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { useMockAction } from '@/features/auth/use-mock-action';
import { colors, typography } from '@/theme';

import { useSettingsStore } from './settings-store';

export function MeScreen() {
  const { user } = useAuth();

  return (
    <PlaceholderScreen
      title="Cá nhân"
      module="5 · Hồ sơ"
      owner="Người C"
      tab
      actions={[
        { label: 'Chỉnh sửa hồ sơ', href: '/profile/edit' },
        { label: 'Cài đặt', href: '/settings' },
      ]}
    >
      {user && (
        <Card>
          <ListRow
            title={user.displayName}
            subtitle={`@${user.username}`}
            leading={
              <Avatar
                name={user.displayName}
                color={user.avatarColor}
                size="lg"
                online={user.isOnline}
              />
            }
          />
        </Card>
      )}
    </PlaceholderScreen>
  );
}

export function EditProfileScreen() {
  return (
    <PlaceholderScreen
      title="Chỉnh sửa hồ sơ"
      module="5 · Hồ sơ"
      owner="Người C"
      backTo="/me"
      icon={UserRound}
      description="Thông tin cá nhân và ảnh đại diện sẽ được chỉnh sửa tại đây."
    />
  );
}

export function SettingsScreen() {
  const { logout } = useAuth();
  const { busy, error, run } = useMockAction();
  const notifyMessages = useSettingsStore((state) => state.settings.notifyMessages);
  const setSetting = useSettingsStore((state) => state.setSetting);

  return (
    <PlaceholderScreen
      title="Cài đặt"
      module="5 · Cài đặt"
      owner="Người C"
      backTo="/me"
      icon={Settings}
      actions={[
        { label: 'Người đã chặn', href: '/settings/blocked' },
        { label: 'Xem component dùng chung', href: '/dev/components' },
      ]}
    >
      <Card>
        <ListRow title="Thông báo tin nhắn">
          <Toggle
            label="Thông báo tin nhắn"
            value={notifyMessages}
            onValueChange={(value) => setSetting('notifyMessages', value)}
          />
        </ListRow>
      </Card>
      {error && (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.body, { color: colors.coralSoft }]}
        >
          {error}
        </Text>
      )}
      <Button
        label="Đăng xuất"
        variant="danger"
        icon={<LogOut size={18} color={colors.onLime} />}
        loading={busy}
        onPress={() => void run(logout)}
      />
    </PlaceholderScreen>
  );
}

export function BlockedUsersScreen() {
  return (
    <PlaceholderScreen
      title="Người đã chặn"
      module="5 · Cài đặt"
      owner="Người C"
      backTo="/settings"
      icon={ShieldOff}
      description="Danh sách tài khoản bị chặn sẽ hiển thị tại đây."
    />
  );
}
