import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Field } from '@/components/Field';
import { BackButton, BlackButton, Logo, Notice, ScreenTitle } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { useT } from '@/lib/i18n';
import { useProfile } from '@/lib/profile';
import { SITE_URL } from '@/lib/site';
import { AuthFailure, checkEmail, checkPassword } from '@/lib/auth';
import { startSignUp, takeFormError } from '@/lib/signup';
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
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);

  // Back from the birthday step because the account couldn't be made with these details.
  useFocusEffect(
    useCallback(() => {
      const error = takeFormError();
      if (error) setNotice({ text: t.auth.errors[error], error: true });
    }, [t]),
  );

  // Only checks the form. The account is made after the birthday step, so nothing about a child
  // under 14 is ever sent.
  const submit = () => {
    setNotice(null);
    try {
      checkEmail(email);
      checkPassword(password);
    } catch (e) {
      return setNotice({ text: t.auth.errors[e instanceof AuthFailure ? e.code : 'failed'], error: true });
    }
    if (password !== confirm) return setNotice({ text: t.auth.errors.password_mismatch, error: true });
    if (!terms) return setNotice({ text: t.auth.errors.terms_required, error: true });
    startSignUp(email, password, marketing);
    update({ email: email.trim() });
    router.push('/onboarding/birthday');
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
        <BlackButton label={t.auth.signUp} onPress={submit} style={styles.submit} />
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
