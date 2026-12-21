import { Platform, TextStyle } from 'react-native';

// Latin text uses Helvetica Neue (the design's face); Korean uses Pretendard (SIL Open Font License,
// assets/fonts/Pretendard-LICENSE.txt).
// - Web: one font stack. Helvetica has no Hangul, so the browser takes Korean glyphs from Pretendard,
//   which the root layout registers with real weights and a Hangul-only unicode-range.
// - iOS / Android: a text gets one family, so components/Text switches a text that contains Hangul
//   to the Pretendard face of its weight (hangulFamily).
const latin = Platform.select({
  web: '"Helvetica Neue", Helvetica, Arial, Pretendard, sans-serif',
  ios: 'Helvetica Neue',
  default: undefined,
});

const weights = {
  light: '300',
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export type Weight = keyof typeof weights;

export const fontFiles = {
  'Pretendard-Light': require('../../assets/fonts/Pretendard-Light.otf'),
  'Pretendard-Regular': require('../../assets/fonts/Pretendard-Regular.otf'),
  'Pretendard-Medium': require('../../assets/fonts/Pretendard-Medium.otf'),
  'Pretendard-SemiBold': require('../../assets/fonts/Pretendard-SemiBold.otf'),
  'Pretendard-Bold': require('../../assets/fonts/Pretendard-Bold.otf'),
};

// The Pretendard face for a CSS-style weight ('300', 'bold', …).
export function hangulFamily(fontWeight: TextStyle['fontWeight']): keyof typeof fontFiles {
  const n = fontWeight === 'bold' ? 700 : Number(fontWeight) || 400;
  if (n <= 300) return 'Pretendard-Light';
  if (n < 500) return 'Pretendard-Regular';
  if (n < 600) return 'Pretendard-Medium';
  if (n < 700) return 'Pretendard-SemiBold';
  return 'Pretendard-Bold';
}

// For styles that only change the weight (e.g. bold inside a sentence).
export const weight = (w: Weight): TextStyle => ({ fontFamily: latin, fontWeight: weights[w] });

export function font(size: number, w: Weight, lineHeight: number): TextStyle {
  return {
    ...weight(w),
    fontSize: size,
    lineHeight,
  };
}

export const colors = {
  black: '#000000',
  white: '#FFFFFF',
  placeholder: '#A7A7A7',
  fieldHint: '#7D7D7D',
  caption: '#6F6F6F',
  // Form errors. Red on white, 4.9:1 contrast.
  error: '#D92D20',
};
