import { Stack } from 'expo-router';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { colors } from '@/theme';

export function CallLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          animationDuration: 180,
          gestureEnabled: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="outgoing" options={{ title: 'Cuộc gọi đi' }} />
        <Stack.Screen name="incoming" options={{ title: 'Cuộc gọi đến' }} />
        <Stack.Screen name="voice" options={{ title: 'Cuộc gọi thoại' }} />
        <Stack.Screen name="video" options={{ title: 'Cuộc gọi video' }} />
        <Stack.Screen name="group" options={{ title: 'Cuộc gọi nhóm' }} />
        <Stack.Screen name="reconnecting" options={{ title: 'Đang kết nối lại' }} />
        <Stack.Screen name="ended" options={{ title: 'Kết thúc cuộc gọi' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
});
