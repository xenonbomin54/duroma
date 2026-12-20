import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BlackButton, Logo, ScreenTitle, TextLink } from '@/components/parts';
import { SocialRow } from '@/components/SocialRow';
import { Stage } from '@/components/Stage';
import { useT } from '@/lib/i18n';

export default function Welcome() {
  const { t } = useT();
  return (
    <Stage>
      <Logo />
      <ScreenTitle top={266}>{t.welcome.title}</ScreenTitle>
      <View style={styles.social}>
        <SocialRow />
      </View>
      <View style={styles.actions}>
        <BlackButton label={t.welcome.continueEmail} onPress={() => router.push('/sign-up')} />
        <TextLink label={t.welcome.haveAccount} onPress={() => router.push('/sign-in')} />
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  social: {
    position: 'absolute',
    left: 73,
    top: 487,
  },
  actions: {
    position: 'absolute',
    left: 57,
    top: 544,
    width: 288,
    gap: 11,
  },
});
