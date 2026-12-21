import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { BackButton, Caption, Logo, NextButton, Progress, StepTitle } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { useT } from '@/lib/i18n';
import { useProfile } from '@/lib/profile';
import { colors, font } from '@/theme/type';

export default function Photo() {
  const { t } = useT();
  const { profile, update } = useProfile();

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled) update({ photoUri: result.assets[0].uri });
  };

  return (
    <Stage>
      <BackButton />
      <Logo />
      <StepTitle>{t.onboarding.photoTitle}</StepTitle>
      <Caption>{t.onboarding.changeLater}</Caption>

      <Pressable accessibilityRole="button" accessibilityLabel={t.onboarding.choosePhoto} onPress={pick} style={styles.avatar}>
        {profile.photoUri ? (
          <Image source={{ uri: profile.photoUri }} style={styles.photo} contentFit="cover" />
        ) : (
          <Image source={require('../../../assets/images/avatar-placeholder.svg')} style={styles.photo} />
        )}
      </Pressable>
      <Image source={require('../../../assets/icons/avatar-add.svg')} style={styles.add} pointerEvents="none" />

      <Pressable accessibilityRole="button" onPress={pick} style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.85 }]}>
        <Text style={styles.addLabel}>{t.onboarding.addPhoto}</Text>
      </Pressable>

      <NextButton onPress={() => router.push('/onboarding/purpose')} />
      <Progress step={3} />
    </Stage>
  );
}

const styles = StyleSheet.create({
  avatar: {
    position: 'absolute',
    left: 151,
    top: 381,
    width: 99,
    height: 99,
  },
  photo: {
    width: 99,
    height: 99,
    borderRadius: 49.5,
  },
  add: {
    position: 'absolute',
    left: 226,
    top: 456,
    width: 20,
    height: 20,
  },
  addButton: {
    position: 'absolute',
    left: 141,
    top: 519,
    width: 120,
    height: 34,
    borderRadius: 13,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: {
    ...font(14, 'regular', 17),
    color: colors.white,
  },
});
