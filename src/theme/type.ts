import { Platform, TextStyle } from 'react-native';

const family = Platform.select({
  web: '"Helvetica Neue", Helvetica, Arial, sans-serif',
  ios: 'Helvetica Neue',
  default: undefined,
});

const weights = {
  light: '300',
  regular: '400',
  medium: '500',
  bold: '700',
} as const;

export function font(size: number, weight: keyof typeof weights, lineHeight: number): TextStyle {
  return {
    fontFamily: family,
    fontSize: size,
    fontWeight: weights[weight],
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
