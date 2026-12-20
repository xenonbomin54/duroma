import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Field } from '@/components/Field';
import { BackButton, BlackButton, Logo, ScreenTitle, TextLink } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { useT } from '@/lib/i18n';

export default function SignIn() {
  const { t } = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <Stage>
      <BackButton />
      <Logo />
      <ScreenTitle top={263}>{t.auth.signIn}</ScreenTitle>
      <View style={styles.form}>
        <View style={styles.fields}>
          <Field
            label={t.auth.email}
            value={email}
            onChangeText={setEmail}
            placeholder="example@duroma.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            inset={15.5}
          />
          <Field
            label={t.auth.password}
            value={password}
            onChangeText={setPassword}
            placeholder="ExamplePassw0rd!!"
            autoComplete="password"
            secureTextEntry
            inset={14.5}
          />
        </View>
        <BlackButton label={t.auth.signIn} onPress={() => router.replace('/home')} />
      </View>
      <View style={styles.forgot}>
        <TextLink label={t.auth.forgot} />
      </View>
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
    left: 0,
    right: 0,
    top: 704,
    alignItems: 'center',
  },
});
