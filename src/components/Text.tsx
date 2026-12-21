import { ComponentProps, ReactNode } from 'react';
import {
  Platform,
  Text as RNText,
  TextInput as RNTextInput,
  StyleSheet,
  TextProps,
  TextStyle,
} from 'react-native';
import { hangulFamily } from '@/theme/type';

// Text and TextInput that show Korean in Pretendard on iOS and Android (see theme/type.ts).
// A native text has one font, so a text with any Hangul in it is set in Pretendard as a whole.
// On the web the font stack already does this glyph by glyph, so these are the plain components.

const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uA960-\uA97F\uAC00-\uD7AF\uD7B0-\uD7FF]/;

// Only this text's own strings; nested texts decide for themselves.
function hasHangul(node: ReactNode): boolean {
  if (typeof node === 'string') return HANGUL.test(node);
  if (Array.isArray(node)) return node.some(hasHangul);
  return false;
}

// Pretendard in the weight the style asks for. A nested text that sets neither family nor weight
// keeps inheriting from its parent.
function korean(style: TextProps['style']): TextStyle | null {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily === undefined && flat.fontWeight === undefined && Platform.OS === 'ios') return null;
  // The weight is in the face; a fontWeight on top would make Android fake a bolder one.
  return { fontFamily: hangulFamily(flat.fontWeight), fontWeight: 'normal' };
}

const native = Platform.OS !== 'web';

// `ref` is an ordinary prop in React 19 and passes straight through.
export function Text(props: ComponentProps<typeof RNText>) {
  const swap = native && hasHangul(props.children) ? korean(props.style) : null;
  return <RNText {...props} style={swap ? [props.style, swap] : props.style} />;
}

export function TextInput(props: ComponentProps<typeof RNTextInput>) {
  const shown = props.value || props.defaultValue || props.placeholder || '';
  const swap = native && HANGUL.test(shown) ? korean(props.style as TextProps['style']) : null;
  return <RNTextInput {...props} style={swap ? [props.style, swap] : props.style} />;
}
