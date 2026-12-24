import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Field } from '@/components/Field';
import { BackButton, BlackButton, Logo, Notice, ScreenTitle, TextLink } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { AuthFailure, useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export default function SignIn() {
  const { t } = useT();
  const { signIn, resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  const fail = (e: unknown) =>
    setNotice({ text: t.auth.errors[e instanceof AuthFailure ? e.code : 'failed'], error: true });

  const submit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await signIn(email, password);
      // An account that never finished onboarding (e.g. confirmed its email first) goes there next.
      const { data } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
      // Home itself sends accounts without a birthday to that step.
      router.replace(data.user && !data.user.user_metadata?.nickname ? '/onboarding/birthday' : '/home');
    } catch (e) {
      if (e instanceof AuthFailure && e.code === 'email_not_confirmed') {
        router.push({ pathname: '/verify-email', params: { email: email.trim(), reason: 'sign-in' } });
      } else {
        fail(e);
      }
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (!email.trim()) {
      setNotice({ text: t.auth.enterEmailForReset, error: false });
      return;
    }
    setNotice(null);
    try {
      await resetPassword(email);
      setNotice({ text: t.auth.resetSent, error: false });
    } catch (e) {
      fail(e);
    }
  };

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
        <BlackButton label={busy ? t.auth.working : t.auth.signIn} onPress={submit} disabled={busy} />
      </View>
      <View style={styles.forgot}>
        <TextLink label={t.auth.forgot} onPress={forgot} />
      </View>
      {notice && <Notice text={notice.text} error={notice.error} top={748} />}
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
