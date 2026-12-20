import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BackButton, Caption, Logo, NextButton, Progress, StepTitle } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { Purpose, useProfile } from '@/lib/profile';
import { colors, font } from '@/theme/type';

const options: { value: Purpose; label: string }[] = [
  { value: 'personal', label: 'for personal use' },
  { value: 'education', label: 'for education' },
  { value: 'work', label: 'for work' },
  { value: 'creative', label: 'for creative work' },
];

export default function PurposeStep() {
  const { profile, update } = useProfile();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === profile.purpose) ?? options[0];

  return (
    <Stage>
      <BackButton />
      <Logo />
      <StepTitle top={256}>What will you use for?</StepTitle>
      <Caption>We can customize your experience</Caption>

      <NextButton onPress={() => router.replace('/home')} />
      <Progress step={4} />

      <View style={styles.dropdown}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
          style={styles.select}
        >
          <Text style={styles.value}>{current.label}</Text>
          <Image
            source={require('../../../assets/icons/chevron.svg')}
            style={[styles.chevron, { transform: [{ rotate: open ? '90deg' : '-90deg' }] }]}
          />
        </Pressable>
        {open && (
          <View style={styles.menu}>
            {options.map((o) => (
              <Pressable
                key={o.value}
                onPress={() => {
                  update({ purpose: o.value });
                  setOpen(false);
                }}
                style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
              >
                <Text style={[styles.value, o.value === current.value && styles.selected]}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  dropdown: {
    position: 'absolute',
    left: 107,
    top: 482,
    width: 182,
  },
  select: {
    height: 40,
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 13,
    backgroundColor: colors.white,
    justifyContent: 'center',
    paddingLeft: 22,
  },
  value: {
    ...font(14, 'regular', 17),
    color: colors.black,
  },
  selected: {
    fontWeight: '500',
  },
  chevron: {
    position: 'absolute',
    left: 133.5,
    top: -1.5,
    width: 36,
    height: 36,
  },
  menu: {
    marginTop: 6,
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 13,
    backgroundColor: colors.white,
    paddingVertical: 4,
  },
  option: {
    height: 36,
    justifyContent: 'center',
    paddingLeft: 22,
  },
  optionPressed: {
    backgroundColor: '#F2F2F2',
  },
});
