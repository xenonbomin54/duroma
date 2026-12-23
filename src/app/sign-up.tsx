import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Field } from '@/components/Field';
import { BackButton, BlackButton, Logo, Notice, ScreenTitle } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { useT } from '@/lib/i18n';
import { useProfile } from '@/lib/profile';
import { SITE_URL } from '@/lib/site';
import { AuthFailure, useAuth } from '@/lib/auth';
import { colors, font } from '@/theme/type';

function Checkbox({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={styles.checkRow}
    >
      <View style={styles.box}>
        {checked && <Image source={require('../../assets/icons/check.svg')} style={styles.check} />}
      </View>
      <Text style={styles.checkText}>{children}</Text>
    </Pressable>
  );
}

export default function SignUp() {
  const { t } = useT();
  const { update } = useProfile();
  const { signUp } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [terms, setTerms] = useState(true);
  const [marketing, setMarketing] = useState(false);

  const submit = async () => {
    setNotice(null);
    if (password !== confirm) return setNotice({ text: t.auth.errors.password_mismatch, error: true });
    if (!terms) return setNotice({ text: t.auth.errors.terms_required, error: true });
    setBusy(true);
    try {
      const { needsConfirmation } = await signUp(email, password, marketing);
      update({ email: email.trim() });
      if (needsConfirmation) {
        // "Confirm email" is on in Supabase: verify the address before onboarding.
        router.push({ pathname: '/verify-email', params: { email: email.trim() } });
        return;
      }
      router.push('/onboarding/birthday');
    } catch (e) {
      setNotice({ text: t.auth.errors[e instanceof AuthFailure ? e.code : 'failed'], error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stage>
      <BackButton left={22} />
      <Logo />
      <ScreenTitle top={254}>{t.auth.signUp}</ScreenTitle>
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
            autoComplete="new-password"
            secret
            inset={13}
            eyeRight={17}
          />
          <Field
            label={t.auth.confirm}
            value={confirm}
            onChangeText={setConfirm}
            placeholder="ExamplePassw0rd!!"
            autoComplete="new-password"
            secret
            inset={15}
          />
        </View>
        <View style={styles.agreements}>
          <Checkbox checked={terms} onToggle={() => setTerms((v) => !v)}>
            {t.auth.termsBefore}
            <Text style={styles.strong} accessibilityRole="link" onPress={() => Linking.openURL(`${SITE_URL}/terms`)}>
              {t.auth.terms}
            </Text>
            {t.auth.termsMiddle}
            <Text style={styles.strong} accessibilityRole="link" onPress={() => Linking.openURL(`${SITE_URL}/privacy`)}>
              {t.auth.privacy}
            </Text>
            {t.auth.termsAfter}
          </Checkbox>
          <Checkbox checked={marketing} onToggle={() => setMarketing((v) => !v)}>
            {t.auth.marketing}
          </Checkbox>
        </View>
        <BlackButton label={busy ? t.auth.working : t.auth.signUp} onPress={submit} disabled={busy} style={styles.submit} />
      </View>
      {notice && <Notice text={notice.text} error={notice.error} top={786} />}
    </Stage>
  );
}

const styles = StyleSheet.create({
  form: {
    position: 'absolute',
    left: 57,
    top: 368,
    width: 288,
    height: 404,
  },
  fields: {
    gap: 20,
  },
  agreements: {
    position: 'absolute',
    left: 4,
    top: 272,
    gap: 14,
  },
  checkRow: {
    flexDirection: 'row',
    gap: 5,
  },
  box: {
    width: 14,
    height: 14,
    borderWidth: 1,
    borderColor: colors.black,
    borderRadius: 4,
    backgroundColor: colors.white,
  },
  check: {
    position: 'absolute',
    left: 1,
    top: 1,
    width: 10,
    height: 10,
  },
  checkText: {
    ...font(10, 'regular', 12),
    color: colors.black,
  },
  strong: {
    ...font(10, 'medium', 12),
    textDecorationLine: 'underline',
  },
  submit: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 348,
  },
});
