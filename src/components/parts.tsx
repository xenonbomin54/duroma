import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { useT } from '@/lib/i18n';
import { colors, font } from '@/theme/type';

const progressImages = [
  require('../../assets/icons/progress-1.svg'),
  require('../../assets/icons/progress-2.svg'),
  require('../../assets/icons/progress-3.svg'),
  require('../../assets/icons/progress-4.svg'),
];

export function Logo({ top = 89 }: { top?: number }) {
  return (
    <Image
      source={require('../../assets/images/logo.svg')}
      style={[styles.logo, { top }]}
      contentFit="contain"
    />
  );
}

export function BackButton({ left = 21 }: { left?: number }) {
  const { t } = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.common.back}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
      style={[styles.back, { left }]}
    >
      <Image source={require('../../assets/icons/back.svg')} style={styles.backIcon} />
    </Pressable>
  );
}

export function NextButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  const { t } = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.common.next}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.next, pressed && styles.pressed]}
    >
      <Image source={require('../../assets/icons/arrow-right.svg')} style={styles.nextIcon} />
    </Pressable>
  );
}

// step is 1-based, matching the dots in the onboarding frames
export function Progress({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <Image
      source={progressImages[step - 1]}
      style={[styles.progress, step === 4 && styles.mirrored]}
    />
  );
}

export function BlackButton({
  label,
  onPress,
  style,
  disabled,
}: {
  label: string;
  onPress: () => void;
  style?: ViewStyle;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.blackButton, style, (pressed || disabled) && styles.pressed]}
    >
      <Text style={styles.blackButtonText}>{label}</Text>
    </Pressable>
  );
}

export function TextLink({
  label,
  onPress,
  style,
}: {
  label: string;
  onPress?: () => void;
  style?: ViewStyle;
}) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={[styles.link, style]}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

// A one-line message under a form: gray for information, red for errors.
export function Notice({ text, error, top }: { text: string; error?: boolean; top: number }) {
  return (
    <Text
      accessibilityLiveRegion="polite"
      accessibilityRole={error ? 'alert' : 'text'}
      style={[styles.notice, { top }, error && styles.noticeError]}
    >
      {text}
    </Text>
  );
}

export function StepTitle({ children, top = 260 }: { children: string; top?: number }) {
  return <Text style={[styles.stepTitle, { top }]}>{children}</Text>;
}

export function ScreenTitle({ children, top }: { children: string; top: number }) {
  return <Text style={[styles.screenTitle, { top }]}>{children}</Text>;
}

export function Caption({ children, top = 322 }: { children: string; top?: number }) {
  return <Text style={[styles.caption, { top }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  notice: {
    position: 'absolute',
    left: 57,
    width: 288,
    textAlign: 'center',
    ...font(12, 'regular', 17),
    color: colors.caption,
  },
  noticeError: {
    ...font(12, 'medium', 17),
    color: colors.error,
  },
  logo: {
    position: 'absolute',
    left: 176,
    width: 50,
    height: 50,
  },
  back: {
    position: 'absolute',
    top: 27,
    width: 44,
    height: 44,
  },
  backIcon: {
    width: 44,
    height: 44,
  },
  next: {
    position: 'absolute',
    left: 176,
    top: 640,
    width: 50,
    height: 50,
    borderRadius: 13,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextIcon: {
    width: 28,
    height: 28,
  },
  pressed: {
    opacity: 0.85,
  },
  progress: {
    position: 'absolute',
    left: 165,
    top: 786,
    width: 72,
    height: 8,
  },
  mirrored: {
    transform: [{ scaleX: -1 }],
  },
  blackButton: {
    height: 56,
    borderRadius: 13,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blackButtonText: {
    ...font(20, 'regular', 24),
    color: colors.white,
  },
  link: {
    padding: 10,
    alignSelf: 'center',
  },
  linkText: {
    ...font(14, 'regular', 17),
    color: colors.black,
    textDecorationLine: 'underline',
  },
  stepTitle: {
    ...font(28, 'medium', 34),
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: colors.black,
  },
  screenTitle: {
    ...font(40, 'medium', 49),
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: colors.black,
  },
  caption: {
    ...font(12, 'regular', 14),
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: colors.caption,
  },
});
