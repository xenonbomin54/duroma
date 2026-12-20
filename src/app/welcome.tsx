import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BlackButton, Logo, ScreenTitle, TextLink } from '@/components/parts';
import { SocialRow } from '@/components/SocialRow';
import { Stage } from '@/components/Stage';

export default function Welcome() {
  return (
    <Stage>
      <Logo />
      <ScreenTitle top={266}>Welcome</ScreenTitle>
      <View style={styles.social}>
        <SocialRow />
      </View>
      <View style={styles.actions}>
        <BlackButton label="Continue with email" onPress={() => router.push('/sign-up')} />
        <TextLink label="I already have an account" onPress={() => router.push('/sign-in')} />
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
