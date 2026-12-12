import { Image } from 'expo-image';
import { Link, router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ScreenContainer, SegmentedControl, TextField } from '@/components/ui';
import { colors, fontFamily, spacing, touchTarget, typography } from '@/theme';

import { useAuth } from './auth-provider';
import { useAuthAction } from './use-auth-action';

const methods = [
  { label: 'Email', value: 'email' },
  { label: 'Số điện thoại', value: 'phone' },
] as const;

const waves = require('@/assets/login/waves.svg');
const innerRing = require('@/assets/login/inner-ring.svg');
const outerRing = require('@/assets/login/outer-ring.svg');

export function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { isApiMode, login, loginWithGoogle } = useAuth();
  const { busy, error, run } = useAuthAction();
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [contacts, setContacts] = useState({ email: '', phone: '' });
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submission, setSubmission] = useState<'credentials' | 'google'>('credentials');
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const contact = contacts[method].trim();
  const email = method === 'email';
  const passwordIssue = isApiMode
    ? password.length === 0 && 'Nhập mật khẩu của bạn.'
    : password.length < 8 && 'Mật khẩu cần ít nhất 8 ký tự.';

  function handleLogin() {
    setSubmission('credentials');
    setSubmitted(true);
    if (!contact || passwordIssue || (isApiMode && !email)) return;
    void run(async () => {
      if (
        (await login(email ? { email: contact, password } : { phone: contact, password })) === 'otp'
      ) {
        router.push('/otp');
      }
    });
  }

  return (
    <KeyboardAvoidingView
      style={styles.keyboard}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenContainer
        scroll
        edges={['left', 'right']}
        contentStyle={[
          styles.content,
          {
            paddingTop: Math.max(60, insets.top),
            paddingBottom: Math.max(spacing.lg, insets.bottom - spacing.md),
          },
        ]}
      >
        <View pointerEvents="none" aria-hidden style={styles.decoration}>
          <Image source={outerRing} style={styles.outerRing} />
          <Image source={innerRing} style={styles.innerRing} />
        </View>
        <View style={styles.brand}>
          <View style={styles.mark} aria-hidden>
            <Image source={waves} style={styles.logo} />
          </View>
          <Text style={styles.brandLabel}>WebRTC</Text>
        </View>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={styles.title}>
            Chào mừng{'\n'}
            <Text style={styles.accent}>trở lại.</Text>
          </Text>
          <Text style={styles.subtitle}>Đăng nhập để nhắn tin và gọi video với bạn bè.</Text>
        </View>
        <SegmentedControl
          label="Phương thức đăng nhập"
          options={methods}
          value={method}
          disabled={busy}
          onChange={(value) => {
            setMethod(value);
            setSubmitted(false);
          }}
        />
        <View style={styles.form}>
          <TextField
            key={method}
            label={email ? 'Email' : 'Số điện thoại'}
            placeholder={email ? 'ban@email.com' : '090 123 4567'}
            inputMode={email ? 'email' : 'tel'}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={email ? 'email' : 'tel'}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordInput.current?.focus()}
            editable={!busy}
            value={contacts[method]}
            onChangeText={(value) => setContacts((previous) => ({ ...previous, [method]: value }))}
            helperText={
              isApiMode && !email ? 'Máy chủ hiện hỗ trợ đăng nhập bằng email.' : undefined
            }
            error={
              submitted && !contact
                ? email
                  ? 'Nhập email của bạn.'
                  : 'Nhập số điện thoại của bạn.'
                : undefined
            }
          />
          <TextField
            ref={passwordInput}
            label="Mật khẩu"
            placeholder="Tối thiểu 8 ký tự"
            autoComplete="current-password"
            secureTextEntry
            returnKeyType="go"
            onSubmitEditing={handleLogin}
            editable={!busy}
            value={password}
            onChangeText={setPassword}
            error={submitted && passwordIssue ? passwordIssue : undefined}
          />
          <Link href="/forgot-password" asChild>
            <Pressable accessibilityRole="link" disabled={busy} style={styles.forgot}>
              <Text style={styles.linkText}>Quên mật khẩu?</Text>
            </Pressable>
          </Link>
          {error && (
            <Text accessibilityLiveRegion="polite" style={styles.error}>
              {error}
            </Text>
          )}
        </View>
        <View style={styles.actions}>
          <Button
            label="Đăng nhập"
            onPress={handleLogin}
            loading={busy && submission === 'credentials'}
            disabled={busy || (isApiMode && !email)}
          />
          <View style={styles.separator}>
            <View style={styles.line} />
            <Text style={styles.separatorLabel}>hoặc</Text>
            <View style={styles.line} />
          </View>
          <Button
            label="Tiếp tục với Google"
            variant="secondary"
            disabled={busy}
            loading={busy && submission === 'google'}
            onPress={() => {
              setSubmission('google');
              setSubmitted(false);
              void run(async () => {
                await loginWithGoogle();
                router.push('/otp');
              });
            }}
          />
        </View>
        <View style={styles.footer}>
          <Text style={styles.footerText}>Chưa có tài khoản?</Text>
          <Link href="/register" asChild>
            <Pressable accessibilityRole="link" disabled={busy} style={styles.link}>
              <Text style={[styles.linkText, styles.register]}>Đăng ký ngay</Text>
            </Pressable>
          </Link>
        </View>
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboard: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    gap: spacing.xxl,
  },
  decoration: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  outerRing: { position: 'absolute', top: -90, right: -90, width: 260, height: 260 },
  innerRing: { position: 'absolute', top: -40, right: -40, width: 160, height: 160 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brandLabel: { ...typography.brand, color: colors.text },
  mark: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 22, height: 22 },
  intro: { gap: spacing.sm },
  title: { ...typography.hero, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted },
  accent: { color: colors.lime },
  form: { gap: spacing.lg },
  actions: { gap: spacing.md },
  link: { minHeight: touchTarget, justifyContent: 'center' },
  linkText: { ...typography.link, color: colors.lime },
  forgot: {
    minHeight: touchTarget,
    justifyContent: 'center',
    alignSelf: 'flex-end',
    marginVertical: -spacing.md,
  },
  error: { ...typography.caption, color: colors.coralSoft },
  separator: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  separatorLabel: { ...typography.caption, color: colors.textMuted },
  footer: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    columnGap: spacing.xs,
  },
  footerText: { ...typography.bodySmall, color: colors.textMuted },
  register: { fontFamily: fontFamily.bold },
});
