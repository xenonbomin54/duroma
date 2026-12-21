import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, TextInputInstance } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { BackButton, Logo, NextButton, Progress, StepTitle } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { useT } from '@/lib/i18n';
import { useProfile } from '@/lib/profile';
import { colors, font } from '@/theme/type';

const onlyDigits = (s: string) => s.replace(/\D/g, '');

export default function Birthday() {
  const { t } = useT();
  const { profile, update } = useProfile();
  const [month, setMonth] = useState(profile.birthday.month);
  const [day, setDay] = useState(profile.birthday.day);
  const [year, setYear] = useState(profile.birthday.year);
  const dayRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);

  const next = () => {
    update({ birthday: { month, day, year } });
    router.push('/onboarding/nickname');
  };

  return (
    <Stage>
      <BackButton />
      <Logo />
      <StepTitle>{t.onboarding.birthdayTitle}</StepTitle>
      <Text style={styles.why} accessibilityRole="link">
        {t.onboarding.birthdayWhy}
      </Text>

      <TextInput
        value={month}
        onChangeText={(v) => {
          const m = onlyDigits(v).slice(0, 2);
          setMonth(m);
          if (m.length === 2) dayRef.current?.focus();
        }}
        placeholder={t.onboarding.month}
        placeholderTextColor={colors.fieldHint}
        keyboardType="number-pad"
        maxLength={2}
        style={[styles.box, { left: 85, width: 60 }]}
      />
      <Text style={[styles.dot, { left: 152 }]}>.</Text>
      <TextInput
        ref={dayRef}
        value={day}
        onChangeText={(v) => {
          const d = onlyDigits(v).slice(0, 2);
          setDay(d);
          if (d.length === 2) yearRef.current?.focus();
        }}
        placeholder={t.onboarding.day}
        placeholderTextColor={colors.fieldHint}
        keyboardType="number-pad"
        maxLength={2}
        style={[styles.box, { left: 165, width: 60 }]}
      />
      <Text style={[styles.dot, { left: 234 }]}>.</Text>
      <TextInput
        ref={yearRef}
        value={year}
        onChangeText={(v) => setYear(onlyDigits(v).slice(0, 4))}
        placeholder={t.onboarding.year}
        placeholderTextColor={colors.fieldHint}
        keyboardType="number-pad"
        maxLength={4}
        style={[styles.box, { left: 247, width: 80 }]}
      />

      <NextButton onPress={next} />
      <Progress step={1} />
    </Stage>
  );
}

const styles = StyleSheet.create({
  why: {
    ...font(12, 'regular', 14),
    position: 'absolute',
    left: 0,
    right: 0,
    top: 322,
    textAlign: 'center',
    color: colors.black,
    textDecorationLine: 'underline',
  },
  box: {
    ...font(14, 'light', 17),
    position: 'absolute',
    top: 476,
    height: 40,
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 8,
    backgroundColor: colors.white,
    textAlign: 'center',
    color: colors.black,
  },
  dot: {
    ...font(20, 'bold', 24),
    position: 'absolute',
    top: 491,
    color: colors.black,
  },
});
