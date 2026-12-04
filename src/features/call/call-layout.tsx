import { Stack } from 'expo-router';

import { colors } from '@/theme';

export function CallLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="outgoing" options={{ title: 'Cuộc gọi đi' }} />
      <Stack.Screen name="incoming" options={{ title: 'Cuộc gọi đến' }} />
      <Stack.Screen name="voice" options={{ title: 'Cuộc gọi thoại' }} />
      <Stack.Screen name="video" options={{ title: 'Cuộc gọi video' }} />
      <Stack.Screen name="group" options={{ title: 'Cuộc gọi nhóm' }} />
      <Stack.Screen name="reconnecting" options={{ title: 'Đang kết nối lại' }} />
      <Stack.Screen name="screen-share" options={{ title: 'Chia sẻ màn hình' }} />
      <Stack.Screen name="ended" options={{ title: 'Kết thúc cuộc gọi' }} />
    </Stack>
  );
}
