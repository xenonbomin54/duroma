import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { BackButton, Caption, Logo, NextButton, Progress, StepTitle } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { Purpose, useProfile } from '@/lib/profile';
import { signUpDraft } from '@/lib/signup';
import { colors, font, weight } from '@/theme/type';

const values: Purpose[] = ['personal', 'education', 'work', 'creative'];

export default function PurposeStep() {
  const { t } = useT();
  const options = values.map((value) => ({ value, label: t.onboarding.purposes[value] }));
  const { profile, update } = useProfile();
  const { session, demo } = useAuth();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === profile.purpose) ?? options[0];

  // The email is confirmed last, so the four steps aren't interrupted; the code was sent after the first.
  const next = () => {
    const email = signUpDraft()?.email;
    if (session || demo || !email) router.replace('/home');
    else router.push({ pathname: '/verify-email', params: { email } });
  };

  return (
    <Stage>
      <BackButton />
      <Logo />
      <StepTitle top={256}>{t.onboarding.purposeTitle}</StepTitle>
      <Caption>{t.onboarding.purposeCaption}</Caption>

      <NextButton onPress={next} />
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
    ...weight('medium'),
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
