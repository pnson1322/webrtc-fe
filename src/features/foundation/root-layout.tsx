import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { useFonts } from 'expo-font';
import { DarkTheme, Redirect, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { CallSessionBridge } from '@/features/call/call-session-bridge';
import { colors } from '@/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Fast Refresh or web can start after the native splash has disappeared.
});
void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {
  // The React root still paints the app background if the native window is unavailable.
});

const landingRoutes = {
  loading: undefined,
  'signed-out': '/login',
  'profile-setup': '/profile-setup',
  permissions: '/permissions',
  ready: '/chats',
} as const;

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: colors.bg },
});

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.lime,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.coral,
  },
};

function AppStack() {
  const { status } = useAuth();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  const ready = status !== 'loading' && (fontsLoaded || Boolean(fontError));

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Protected guard={status !== 'ready'} redirectTo="/chats">
          <Stack.Screen name="(auth)" options={{ animation: 'none' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready'} redirectTo={landingRoutes[status]}>
          <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
          <Stack.Screen name="chat/[id]/index" options={{ title: 'Khung chat' }} />
          <Stack.Screen name="chat/[id]/info" options={{ title: 'Thông tin hội thoại' }} />
          <Stack.Screen name="chat/[id]/search" options={{ title: 'Tìm tin nhắn' }} />
          <Stack.Screen name="chat/new" options={{ title: 'Trò chuyện mới' }} />
          <Stack.Screen name="user-search" options={{ title: 'Tìm kiếm người dùng' }} />
          <Stack.Screen name="profile/edit" options={{ title: 'Chỉnh sửa hồ sơ' }} />
          <Stack.Screen name="settings/index" options={{ title: 'Cài đặt' }} />
          <Stack.Screen name="settings/blocked" options={{ title: 'Người đã chặn' }} />
          <Stack.Screen name="call" options={{ presentation: 'fullScreenModal' }} />
        </Stack.Protected>
        {__DEV__ ? (
          <Stack.Screen name="dev/components" options={{ title: 'Component dùng chung' }} />
        ) : null}
      </Stack>
      <CallSessionBridge />
    </ThemeProvider>
  );
}

export function RootLayout() {
  return (
    <View style={styles.background}>
      <AuthProvider>
        <AppStack />
      </AuthProvider>
    </View>
  );
}

export function EntryScreen() {
  const { status } = useAuth();
  const destination = landingRoutes[status];
  return <View style={styles.background}>{destination && <Redirect href={destination} />}</View>;
}
