import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Field } from '@/components/Field';
import { BackButton, BlackButton, Logo, ScreenTitle, TextLink } from '@/components/parts';
import { Stage } from '@/components/Stage';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <Stage>
      <BackButton />
      <Logo />
      <ScreenTitle top={263}>Sign in</ScreenTitle>
      <View style={styles.form}>
        <View style={styles.fields}>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="example@duroma.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            inset={15.5}
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="ExamplePassw0rd!!"
            autoComplete="password"
            secureTextEntry
            inset={14.5}
          />
        </View>
        <BlackButton label="Sign in" onPress={() => router.replace('/home')} />
      </View>
      <TextLink label="Forgot Password?" style={styles.forgot} />
    </Stage>
  );
}

const styles = StyleSheet.create({
  form: {
    position: 'absolute',
    left: 57,
    top: 437,
    width: 288,
    gap: 48,
  },
  fields: {
    gap: 20,
  },
  forgot: {
    position: 'absolute',
    left: 133,
    top: 704,
  },
});
