import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import UserRound from 'lucide-react-native/icons/user-round';
import Users from 'lucide-react-native/icons/users';
import type { LucideIcon } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing, touchTarget, typography } from '@/theme';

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
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      aria-selected={isFocused}
      style={styles.tab}
    >
      <View style={[styles.pill, isFocused && styles.pillSelected]}>
        <Icon size={20} color={isFocused ? colors.onLime : colors.textMuted} />
      </View>
      <Text style={[typography.tabLabel, { color: isFocused ? colors.text : colors.textMuted }]}>
        {label}
      </Text>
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
          style={{ ...styles.bar, marginBottom: Math.max(insets.bottom, spacing.lg) }}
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
    marginTop: spacing.xs,
    marginHorizontal: 14,
    minHeight: 64,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    backgroundColor: colors.surface,
  },
  tab: {
    flex: 1,
    minHeight: touchTarget,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  pill: {
    width: 52,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    // Android ignores a 999 radius on this view once it gets a background.
    borderRadius: 15,
    overflow: 'hidden',
  },
  pillSelected: { backgroundColor: colors.lime },
});
