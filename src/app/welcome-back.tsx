import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BlackButton, Logo, ScreenTitle, TextLink } from '@/components/parts';
import { SocialRow } from '@/components/SocialRow';
import { Stage } from '@/components/Stage';

export default function WelcomeBack() {
  return (
    <Stage>
      <Logo />
      <ScreenTitle top={270}>Welcome back</ScreenTitle>
      <View style={styles.body}>
        <SocialRow />
        <View style={styles.actions}>
          <BlackButton label="Continue with email" onPress={() => router.push('/sign-in')} />
          <TextLink label="I don’t have an account" onPress={() => router.push('/sign-up')} />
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
