import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { BackButton, Caption, Logo, NextButton, Progress, StepTitle } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { useProfile } from '@/lib/profile';
import { colors, font } from '@/theme/type';

export default function Nickname() {
  const { profile, update } = useProfile();
  const [name, setName] = useState(profile.nickname);

  const next = () => {
    update({ nickname: name.trim() || profile.nickname });
    router.push('/onboarding/photo');
  };

  return (
    <Stage>
      <BackButton />
      <Logo />
      <StepTitle>What should we call you?</StepTitle>
      <Caption top={323}>You can change this anytime in settings</Caption>
      <TextInput
        value={name}
        onChangeText={setName}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={24}
        returnKeyType="next"
        onSubmitEditing={next}
        style={styles.input}
      />
      <NextButton onPress={next} />
      <Progress step={2} />
    </Stage>
  );
}

const styles = StyleSheet.create({
  input: {
    ...font(14, 'regular', 17),
    position: 'absolute',
    left: 61,
    top: 474,
    width: 288,
    height: 40,
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 13,
    backgroundColor: colors.white,
    textAlign: 'center',
    color: colors.black,
  },
});
