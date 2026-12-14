import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme';

import {
  AuthError,
  AuthFooter,
  AuthFootnote,
  AuthHeading,
  AuthPage,
  ContactField,
  ContactMethodControl,
  type ContactMethod,
} from './auth-form';
import { AuthBackButton } from './auth-navigation';
import { useAuth } from './auth-provider';
import { useAuthAction } from './use-auth-action';

const key = require('@/assets/auth/forgot-key.svg');
const clock = require('@/assets/auth/forgot-clock.svg');

export function ForgotPasswordScreen() {
  const { isApiMode, sendResetCode } = useAuth();
  const action = useAuthAction();
  const [method, setMethod] = useState<ContactMethod>('email');
  const [contacts, setContacts] = useState({ email: '', phone: '' });
  const contact = contacts[method].trim();

  function sendCode() {
    if (!contact || action.busy) return;
    void action.run(async () => {
      await sendResetCode(contact);
      router.push('/reset-password');
    });
  }

  return (
    <AuthPage bottom={18}>
      <AuthBackButton href="/login" disabled={action.busy} />
      <View style={styles.emblem} aria-hidden>
        <Image source={key} style={styles.key} />
      </View>
      <AuthHeading
        title="Quên mật khẩu?"
        description="Nhập email hoặc số điện thoại đã đăng ký. Chúng tôi sẽ gửi mã 6 số để bạn đặt lại mật khẩu."
      />
      <View style={styles.fields}>
        <ContactMethodControl
          label="Nhận mã xác nhận qua"
          value={method}
          onChange={(value) => {
            setMethod(value);
            action.clearError();
          }}
          disabled={action.busy}
        />
        <ContactField
          key={method}
          method={method}
          value={contacts[method]}
          onChangeText={(value) => {
            setContacts((previous) => ({ ...previous, [method]: value }));
            action.clearError();
          }}
          editable={!action.busy}
          onSubmitEditing={sendCode}
          returnKeyType="send"
        />
        <View style={styles.hint}>
          <Image source={clock} style={styles.clock} aria-hidden />
          <Text style={styles.hintText}>Mã demo có hiệu lực trong 5 phút.</Text>
        </View>
        {isApiMode && (
          <Text style={styles.hintText}>
            Luồng thử. Hãy dùng dữ liệu mẫu để kiểm tra đặt lại mật khẩu.
          </Text>
        )}
        <AuthError message={action.error} />
      </View>
      <AuthFooter>
        <Button
          label="Gửi mã xác nhận"
          onPress={sendCode}
          loading={action.busy}
          disabled={!contact}
        />
        <AuthFootnote
          text="Nhớ ra mật khẩu rồi?"
          action="Đăng nhập"
          href="/login"
          disabled={action.busy}
        />
      </AuthFooter>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  emblem: {
    marginTop: 10,
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lime + '1F',
  },
  key: { width: 28, height: 28 },
  fields: { gap: spacing.md },
  hint: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  clock: { width: 14, height: 14 },
  hintText: { ...typography.caption, color: colors.textMuted },
});
