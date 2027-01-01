import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { ConfirmSheet } from '@/features/chat/components/confirm-sheet';
import { getAndroidCallAlertStatus } from '@/services/call-push-handler';

import { useCallStore } from '../store/call-store';

const PROMPTED_KEY = 'webrtc.call-alert-setup-prompted';

/**
 * Asks once to allow background ringing on phones that block it by default (Xiaomi, OPPO, vivo,
 * Huawei...). Apps cannot grant autostart themselves, so the user has to be sent to Settings.
 */
export function CallAlertSetupPrompt() {
  const [manufacturer, setManufacturer] = useState<string | null>(null);
  const isIdle = useCallStore((s) => s.phase === 'idle');

  useEffect(() => {
    let active = true;
    void (async () => {
      const status = await getAndroidCallAlertStatus();
      if (!status?.needsAutostartPermission) return;
      const prompted = await AsyncStorage.getItem(PROMPTED_KEY).catch(() => null);
      if (active && !prompted) setManufacturer(status.manufacturer);
    })();
    return () => {
      active = false;
    };
  }, []);

  function close() {
    setManufacturer(null);
    void AsyncStorage.setItem(PROMPTED_KEY, '1').catch(() => {});
  }

  return (
    <ConfirmSheet
      visible={manufacturer !== null && isIdle}
      title="Bật đổ chuông khi đóng ứng dụng"
      description={`Máy ${manufacturer ?? ''} mặc định chặn ứng dụng chạy nền nên có thể không đổ chuông khi có người gọi. Trong Cài đặt, mục Đổ chuông nền, hãy cho phép tự khởi chạy và tắt tối ưu pin.`}
      confirmLabel="Mở cài đặt"
      destructive={false}
      onCancel={close}
      onConfirm={() => {
        close();
        router.push('/settings');
      }}
    />
  );
}
