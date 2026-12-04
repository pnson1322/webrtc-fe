export const colors = {
  bg: '#0B0C10',
  surface: '#1C1F28',
  surface2: '#262A35',
  border: '#343947',
  text: '#F3F4F6',
  textMuted: '#9AA0AE',
  textSoft: '#C9CDD6',
  lime: '#C8F542',
  onLime: '#12140A',
  coral: '#FF6A55',
  coralSoft: '#FF8A78',
  sky: '#7CC4FF',
  lilac: '#B8A6FF',
  peach: '#FFB86B',
  mint: '#7DE3C3',
} as const;

export const radius = { sm: 10, md: 14, lg: 22, xl: 26, pill: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const touchTarget = 44;

export const fontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extraBold: 'Inter_800ExtraBold',
} as const;

export const typography = {
  display: { fontSize: 30, lineHeight: 38, fontFamily: fontFamily.extraBold, letterSpacing: -0.6 },
  title: { fontSize: 24, lineHeight: 32, fontFamily: fontFamily.extraBold },
  heading: { fontSize: 20, lineHeight: 28, fontFamily: fontFamily.extraBold },
  body: { fontSize: 15, lineHeight: 22, fontFamily: fontFamily.regular },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontFamily: fontFamily.semibold },
  label: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.semibold },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: fontFamily.regular },
  tabLabel: { fontSize: 11, lineHeight: 15, fontFamily: fontFamily.semibold },
  hero: { fontSize: 38, lineHeight: 43, fontFamily: fontFamily.extraBold, letterSpacing: -0.76 },
  brand: { fontSize: 17, lineHeight: 23, fontFamily: fontFamily.extraBold },
  button: { fontSize: 16, lineHeight: 22, fontFamily: fontFamily.bold },
  link: { fontSize: 14, lineHeight: 19, fontFamily: fontFamily.semibold },
  bodySmall: { fontSize: 14, lineHeight: 19, fontFamily: fontFamily.regular },
} as const;
