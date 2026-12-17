import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, IconButton, ScreenContainer } from '@/components/ui';
import { colors, fontFamily, spacing, typography } from '@/theme';

const chevron = require('@/assets/settings/chevron-right.svg');

export function goBackTo(href: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(href);
}

interface SettingsPageProps extends PropsWithChildren {
  title: string;
  backTo?: Href;
  right?: ReactNode;
  compactTitle?: boolean;
  /** Horizontal padding of the scrolling content. */
  inset?: number;
}

/** Fixed header with scrolling content, shared by the Module 5 screens. */
export function SettingsPage({
  title,
  backTo,
  right,
  compactTitle,
  inset = spacing.lg,
  children,
}: SettingsPageProps) {
  const insets = useSafeAreaInsets();
  const backTitle = compactTitle ? typography.heading : typography.title;
  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        style={[
          styles.header,
          !backTo && styles.tabHeader,
          { paddingTop: Math.max(insets.top, backTo ? 50 : 54) },
        ]}
      >
        {backTo && (
          <IconButton icon={ArrowLeft} label="Quay lại" onPress={() => goBackTo(backTo)} />
        )}
        <Text
          accessibilityRole="header"
          style={[styles.title, backTo ? backTitle : typography.display]}
        >
          {title}
        </Text>
        {right}
      </View>
      <ScreenContainer
        scroll
        edges={['left', 'right']}
        contentStyle={[
          styles.content,
          {
            paddingHorizontal: inset,
            paddingBottom: backTo ? Math.max(insets.bottom, spacing.xxxl) : spacing.xl,
          },
        ]}
      >
        {children}
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}

export function SectionLabel({ children }: PropsWithChildren) {
  return (
    <Text accessibilityRole="header" style={styles.sectionLabel}>
      {children}
    </Text>
  );
}

export function RowCard({ padded, children }: PropsWithChildren<{ padded?: boolean }>) {
  return <Card style={[styles.card, padded && styles.paddedCard]}>{children}</Card>;
}

interface LinkRowProps {
  label: string;
  value?: string;
  first?: boolean;
  strong?: boolean;
  onPress: () => void;
}

export function LinkRow({ label, value, first, strong, onPress }: LinkRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.linkRow, !first && styles.divider, pressed && styles.pressed]}
    >
      <Text style={[styles.linkLabel, strong && styles.linkLabelStrong]}>{label}</Text>
      {value && <Text style={styles.linkValue}>{value}</Text>}
      <Image source={chevron} style={styles.chevron} />
    </Pressable>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={styles.error}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  header: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  tabHeader: { paddingLeft: spacing.xl },
  title: { flex: 1, color: colors.text, letterSpacing: -0.24 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingTop: spacing.sm },
  sectionLabel: {
    ...typography.link,
    lineHeight: 17,
    fontFamily: fontFamily.bold,
    color: colors.textMuted,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    paddingHorizontal: 6,
  },
  card: { paddingVertical: 0 },
  paddedCard: { paddingVertical: spacing.xs },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  linkRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkLabel: { ...typography.body, flex: 1, color: colors.text },
  linkLabelStrong: { fontFamily: fontFamily.semibold },
  chevron: { width: 18, height: 18 },
  linkValue: { ...typography.bodySmall, color: colors.textMuted },
  pressed: { opacity: 0.65 },
  error: { ...typography.bodySmall, color: colors.coralSoft, paddingVertical: spacing.sm },
});
