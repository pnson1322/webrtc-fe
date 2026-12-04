import { Link, router, type Href } from 'expo-router';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import Layers3 from 'lucide-react-native/icons/layers-3';
import type { LucideIcon } from 'lucide-react-native';
import type { PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, EmptyState, Header, ScreenContainer } from '@/components/ui';
import { colors, spacing, typography } from '@/theme';

interface PlaceholderScreenProps extends PropsWithChildren {
  title: string;
  module: string;
  owner: 'Người A' | 'Người B' | 'Người C';
  description?: string;
  icon?: LucideIcon;
  actions?: readonly { label: string; href: Href }[];
  backTo?: Href;
  tab?: boolean;
}

export function PlaceholderScreen({
  title,
  module,
  owner,
  description,
  icon = Layers3,
  actions,
  backTo,
  tab,
  children,
}: PlaceholderScreenProps) {
  const onBack = backTo
    ? () => (router.canGoBack() ? router.back() : router.replace(backTo))
    : undefined;

  return (
    <ScreenContainer
      scroll
      edges={tab ? ['top', 'left', 'right'] : undefined}
      contentStyle={styles.content}
    >
      <Header title={title} onBack={onBack} />
      <Text style={styles.module}>
        Module {module} · {owner}
      </Text>
      {description && <EmptyState icon={icon} title="Màn hình mẫu" description={description} />}
      {children}
      {actions && (
        <View style={styles.actions}>
          {actions.map((action) => (
            <Link key={action.label} href={action.href} asChild>
              <Button
                variant="secondary"
                label={action.label}
                icon={<ArrowRight color={colors.lime} size={16} />}
              />
            </Link>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  module: { ...typography.label, color: colors.textMuted },
  actions: { gap: spacing.sm },
});
