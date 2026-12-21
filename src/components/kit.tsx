import { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { colors, font } from '@/theme/type';
import { useChromeInsets } from '@/components/Chrome';

// Shared pieces for the tab screens under /home, in the same style as the onboarding frames:
// 1.5px black outlines, 13px corners, monochrome.

export const divider = '#E3E3E3';

export function TabScreen({
  title,
  caption,
  action,
  children,
}: {
  title: string;
  caption?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const chrome = useChromeInsets();
  return (
    <ScrollView
      style={ui.scroll}
      contentContainerStyle={[ui.content, { paddingTop: chrome.top + 28, paddingBottom: chrome.bottom + 32 }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={!chrome.swiping}
    >
      <View style={ui.titleRow}>
        <Text style={ui.title}>{title}</Text>
        {action}
      </View>
      {caption ? <Text style={ui.caption}>{caption}</Text> : null}
      {children}
    </ScrollView>
  );
}

export function Section({ children }: { children: string }) {
  return <Text style={ui.section}>{children}</Text>;
}

export function Pill({
  on,
  label,
  onPress,
  accessibilityLabel,
  role = 'switch',
}: {
  on: boolean;
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  role?: 'switch' | 'button';
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={role === 'switch' ? { checked: on } : undefined}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [ui.pill, on ? ui.pillOn : ui.pillOff, pressed && ui.pressed]}
    >
      <Text style={[ui.pillText, on && ui.pillTextOn]}>{label}</Text>
    </Pressable>
  );
}

// A bordered box whose children are separated by hairlines.
export function Group({ children, style }: { children: ReactNode[]; style?: ViewStyle }) {
  return (
    <View style={[ui.box, ui.group, style]}>
      {children.map((child, i) => (
        <View key={i} style={i > 0 && ui.rule}>
          {child}
        </View>
      ))}
    </View>
  );
}

export const ui = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 29,
    paddingTop: 28,
    paddingBottom: 32,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...font(28, 'medium', 34),
    color: colors.black,
  },
  caption: {
    ...font(12, 'regular', 14),
    color: colors.caption,
    marginTop: 6,
  },
  section: {
    ...font(16, 'regular', 19),
    color: colors.black,
    marginTop: 28,
    marginBottom: 10,
  },
  box: {
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 13,
    backgroundColor: colors.white,
  },
  group: {
    paddingHorizontal: 16,
  },
  rule: {
    borderTopWidth: 1,
    borderTopColor: divider,
  },
  small: {
    ...font(12, 'regular', 14),
    color: colors.caption,
  },
  strong: {
    ...font(14, 'medium', 17),
    color: colors.black,
  },
  body: {
    ...font(14, 'light', 17),
    color: colors.black,
  },
  pill: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.black,
    justifyContent: 'center',
  },
  pillOn: {
    backgroundColor: colors.black,
  },
  pillOff: {
    backgroundColor: colors.white,
  },
  pillText: {
    ...font(12, 'regular', 14),
    color: colors.black,
  },
  pillTextOn: {
    color: colors.white,
  },
  pressed: {
    opacity: 0.85,
  },
});
