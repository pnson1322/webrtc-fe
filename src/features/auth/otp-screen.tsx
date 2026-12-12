import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { DEMO_OTP } from '@/mocks/auth-adapter';
import { colors, fontFamily, radius, spacing, touchTarget, typography } from '@/theme';

import { AuthError, AuthFooter, AuthHeading, AuthPage } from './auth-form';
import { AuthBackButton } from './auth-navigation';
import { useAuth } from './auth-provider';
import { OtpInput } from './otp-input';
import { useAuthAction } from './use-auth-action';

const shield = require('@/assets/auth/otp-shield.svg');
const resendDelay = 45;

function maskContact(contact: string) {
  const separator = contact.indexOf('@');
  return separator > 0
    ? `${contact.slice(0, Math.min(2, separator))}•••${contact.slice(separator)}`
    : `${contact.slice(0, 3)} ••• ••${contact.slice(-2)}`;
}

export function OtpScreen() {
  const { challenge, status, isApiMode, verifyOtp, resendVerification } = useAuth();
  const verify = useAuthAction();
  const resend = useAuthAction();
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');
  const [deadline, setDeadline] = useState(() => {
    const sentAt = challenge?.purpose === 'verify-email' ? challenge.sentAt : Date.now();
    return sentAt ? sentAt + resendDelay * 1000 : 0;
  });
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));

  useEffect(() => {
    if (deadline <= Date.now()) return;
    const timer = setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      if (timestamp >= deadline) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  if (!challenge) return status === 'signed-out' ? <Redirect href="/login" /> : null;

  const contact =
    challenge.purpose === 'sign-in'
      ? (challenge.user.phone ?? challenge.user.email)
      : challenge.email;
  const back = challenge.purpose === 'reset' ? '/forgot-password' : '/login';
  const working = verify.busy || resend.busy;

  function verifyCode() {
    if (code.length !== 6 || working) return;
    void verify.run(async () => {
      if ((await verifyOtp(code)) === 'reset') router.replace('/reset-password');
    });
  }

  function resendCode() {
    if (remaining > 0 || working) return;
    void resend.run(async () => {
      setNotice('');
      await resendVerification();
      const timestamp = Date.now();
      setNow(timestamp);
      setDeadline(timestamp + resendDelay * 1000);
      setNotice(isApiMode ? 'Đã gửi lại mã xác minh.' : `Đã gửi lại mã demo ${DEMO_OTP}.`);
    });
  }

  return (
    <AuthPage bottom={30}>
      <AuthBackButton href={back} disabled={working} />
      <View style={styles.halo} aria-hidden>
        <View style={styles.iconCircle}>
          <Image source={shield} style={styles.shield} />
        </View>
      </View>
      <AuthHeading
        title="Nhập mã xác thực"
        description={
          contact ? (
            <>
              Mã 6 số đã gửi tới <Text style={styles.recipient}>{maskContact(contact)}</Text>.
              {!isApiMode && ` Mã demo là ${DEMO_OTP}.`}
            </>
          ) : isApiMode ? (
            'Nhập mã xác thực gồm 6 chữ số.'
          ) : (
            `Nhập mã xác thực demo ${DEMO_OTP} để tiếp tục.`
          )
        }
      />
      <OtpInput
        label="Mã OTP"
        value={code}
        onChange={setCode}
        disabled={working}
        onSubmit={verifyCode}
      />
      <View style={styles.resend}>
        <Text style={styles.resendCopy}>
          {remaining > 0 ? (
            <>
              Gửi lại mã sau{' '}
              <Text style={styles.countdown}>00:{String(remaining).padStart(2, '0')}</Text>
            </>
          ) : (
            'Bạn chưa nhận được mã?'
          )}
        </Text>
        <Pressable
          accessibilityRole="button"
          aria-disabled={remaining > 0 || working}
          disabled={remaining > 0 || working}
          onPress={resendCode}
          style={styles.resendTarget}
        >
          <Text style={[styles.resendAction, remaining === 0 && styles.available]}>
            {resend.busy ? 'Đang gửi…' : 'Gửi lại'}
          </Text>
        </Pressable>
      </View>
      {notice ? (
        <Text style={styles.notice} aria-live="polite">
          {notice}
        </Text>
      ) : null}
      <AuthError message={verify.error || resend.error} />
      <AuthFooter>
        <Button
          label="Xác nhận"
          onPress={verifyCode}
          loading={verify.busy}
          disabled={code.length !== 6 || resend.busy}
        />
        <Pressable
          accessibilityRole="button"
          disabled={working}
          onPress={() =>
            setNotice(
              isApiMode
                ? 'Máy chủ hiện gửi mã xác minh qua email.'
                : 'Đây là tùy chọn mô phỏng. Dùng mã demo để tiếp tục.',
            )
          }
          style={styles.alternative}
        >
          <Text style={styles.alternativeText}>Nhận link xác thực qua email</Text>
        </Pressable>
      </AuthFooter>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  halo: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    backgroundColor: colors.lime + '1F',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.xs,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shield: { width: 26, height: 26 },
  recipient: { color: colors.text, fontFamily: fontFamily.bold },
  resend: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  resendCopy: { ...typography.bodySmall, color: colors.textMuted, flex: 1 },
  resendTarget: {
    minHeight: touchTarget,
    minWidth: touchTarget,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  resendAction: { ...typography.link, color: colors.textMuted, fontFamily: fontFamily.bold },
  available: { color: colors.lime },
  countdown: { color: colors.peach, fontFamily: fontFamily.bold },
  notice: { ...typography.caption, color: colors.textMuted },
  alternative: { minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' },
  alternativeText: { ...typography.link, color: colors.textSoft },
});
