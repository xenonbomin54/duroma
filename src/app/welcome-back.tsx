import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BlackButton, Logo, ScreenTitle, TextLink } from '@/components/parts';
import { SocialRow } from '@/components/SocialRow';
import { Stage } from '@/components/Stage';
import { useT } from '@/lib/i18n';

export default function WelcomeBack() {
  const { t } = useT();
  return (
    <Stage>
      <Logo />
      <ScreenTitle top={270}>{t.welcome.titleBack}</ScreenTitle>
      <View style={styles.body}>
        <SocialRow />
        <View style={styles.actions}>
          <BlackButton label={t.welcome.continueEmail} onPress={() => router.push('/sign-in')} />
          <TextLink label={t.welcome.noAccount} onPress={() => router.push('/sign-up')} />
        </View>
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  body: {
    position: 'absolute',
    left: 57,
    top: 485,
    width: 288,
    alignItems: 'center',
    gap: 22,
  },
  actions: {
    width: '100%',
    gap: 11,
  },
});
