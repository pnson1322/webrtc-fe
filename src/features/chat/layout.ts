import { useWindowDimensions } from 'react-native';

/**
 * The project has no breakpoint utility yet, so Module 2 keeps the thresholds in
 * one place. Widths follow the design review sizes: 320–430 phones, 768–1024
 * tablets and 1280+ desktops.
 */
export const breakpoints = { tablet: 768, desktop: 1280 } as const;

export type LayoutSize = 'mobile' | 'tablet' | 'desktop';

export function getLayoutSize(width: number): LayoutSize {
  if (width >= breakpoints.desktop) return 'desktop';
  if (width >= breakpoints.tablet) return 'tablet';
  return 'mobile';
}

/** Content wider than this stops growing so text lines stay readable. */
export const contentMaxWidth = 720;

/** The chat thread and info screens use two columns from this width. */
export const splitPaneMinWidth = 960;

export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();
  const size = getLayoutSize(width);
  return {
    width,
    height,
    size,
    isMobile: size === 'mobile',
    isTablet: size === 'tablet',
    isDesktop: size === 'desktop',
    isWide: width >= splitPaneMinWidth,
  };
}
