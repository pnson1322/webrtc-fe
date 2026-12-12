import { Link, type Href } from 'expo-router';
import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenContainer, SegmentedControl, TextField } from '@/components/ui';
import { colors, fontFamily, spacing, touchTarget, typography } from '@/theme';

export type ContactMethod = 'email' | 'phone';
const methods = [
  { label: 'Email', value: 'email' },
  { label: 'Số điện thoại', value: 'phone' },
] as const;

export function AuthTextField({ style, ...props }: ComponentProps<typeof TextField>) {
  return <TextField {...props} style={[styles.input, style]} />;
}

export function ContactMethodControl({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: ContactMethod;
  onChange: (value: ContactMethod) => void;
  disabled?: boolean;
}) {
  return (
    <SegmentedControl
      label={label}
      value={value}
      options={methods}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

export function ContactField({
  method,
  ...props
}: Omit<ComponentProps<typeof TextField>, 'label'> & { method: ContactMethod }) {
  const email = method === 'email';
  return (
    <AuthTextField
      label={email ? 'Email' : 'Số điện thoại'}
      placeholder={email ? 'ban@email.com' : '090 123 4567'}
      inputMode={email ? 'email' : 'tel'}
      autoComplete={email ? 'email' : 'tel'}
      autoCapitalize="none"
      autoCorrect={false}
      maxLength={email ? 255 : 24}
      {...props}
    />
  );
}

export function AuthPage({
  children,
  top = 50,
  bottom = 24,
}: PropsWithChildren<{ top?: number; bottom?: number }>) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={styles.keyboard}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenContainer
        scroll
        edges={['left', 'right']}
        contentStyle={[
          styles.page,
          { paddingTop: Math.max(top, insets.top), paddingBottom: Math.max(bottom, insets.bottom) },
        ]}
      >
        {children}
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}

export function AuthHeading({
  title,
  description,
  centered = false,
  titleStyle,
}: {
  title: ReactNode;
  description?: ReactNode;
  centered?: boolean;
  titleStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={styles.heading}>
      <Text
        accessibilityRole="header"
        style={[styles.title, centered && styles.centered, titleStyle]}
      >
        {title}
      </Text>
      {description && <Text style={[styles.copy, centered && styles.centered]}>{description}</Text>}
    </View>
  );
}

export function AuthFootnote({
  text,
  action,
  href,
  disabled,
}: {
  text: string;
  action: string;
  href: Href;
  disabled?: boolean;
}) {
  return (
    <View style={styles.footnote}>
      <Text style={styles.footnoteText}>{text}</Text>
      <Link href={href} asChild>
        <Pressable accessibilityRole="link" disabled={disabled} style={styles.textAction}>
          <Text style={styles.link}>{action}</Text>
        </Pressable>
      </Link>
    </View>
  );
}

export function AuthError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text aria-live="polite" style={styles.error}>
      {message}
    </Text>
  );
}

export function AuthFooter({ children }: PropsWithChildren) {
  return <View style={styles.footer}>{children}</View>;
}

const styles = StyleSheet.create({
  input: {
    ...Platform.select({
      web: { outlineStyle: 'solid', outlineWidth: 0, outlineColor: 'transparent' },
    }),
  },
  keyboard: { flex: 1 },
  page: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.xl },
  heading: { gap: spacing.sm },
  title: { ...typography.display, color: colors.text },
  copy: { ...typography.body, color: colors.textMuted, lineHeight: 23 },
  centered: { textAlign: 'center' },
  footnote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  footnoteText: { ...typography.bodySmall, color: colors.textMuted },
  textAction: { minHeight: touchTarget, justifyContent: 'center' },
  link: { ...typography.link, color: colors.lime, fontFamily: fontFamily.bold },
  error: { ...typography.caption, color: colors.coralSoft },
  footer: { marginTop: 'auto', gap: spacing.md },
});
