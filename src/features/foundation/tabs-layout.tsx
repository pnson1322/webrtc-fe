import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import UserRound from 'lucide-react-native/icons/user-round';
import Users from 'lucide-react-native/icons/users';
import type { LucideIcon } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, touchTarget, typography } from '@/theme';

const tabs = [
  { name: 'chats', href: '/chats', label: 'Trò chuyện', icon: MessageCircle },
  { name: 'calls', href: '/calls', label: 'Cuộc gọi', icon: Phone },
  { name: 'contacts', href: '/contacts', label: 'Danh bạ', icon: Users },
  { name: 'me', href: '/me', label: 'Cá nhân', icon: UserRound },
] as const;

interface TabButtonProps extends ComponentProps<typeof Pressable> {
  icon: LucideIcon;
  label: string;
  isFocused?: boolean;
  href?: string;
}

function TabButton({ icon: Icon, label, isFocused = false, ...props }: TabButtonProps) {
  const color = isFocused ? colors.onLime : colors.textMuted;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      aria-selected={isFocused}
      style={[styles.tab, isFocused && styles.tabSelected]}
    >
      <Icon size={19} color={color} />
      <Text style={[typography.tabLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs style={styles.layout}>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <View
          accessibilityRole="tablist"
          style={{ ...styles.bar, marginBottom: Math.max(insets.bottom, spacing.md) }}
        >
          {tabs.map(({ name, href, label, icon }) => (
            <TabTrigger key={name} name={name} href={href} asChild>
              <TabButton label={label} icon={icon} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  layout: { flex: 1, backgroundColor: colors.bg },
  slot: { flex: 1 },
  bar: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginHorizontal: spacing.lg,
    alignSelf: 'center',
    width: '92%',
    maxWidth: 540,
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  tab: {
    flex: 1,
    minHeight: touchTarget,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.pill,
  },
  tabSelected: { backgroundColor: colors.lime },
});
