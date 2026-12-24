import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { BackButton, BlackButton, Logo, Notice, ScreenTitle, TextLink } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { checkAge } from '@/lib/age';
import { AuthFailure, useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { isNewAccount } from '@/lib/signup';
import { colors, font } from '@/theme/type';

// Supabase's built-in mailer allows only a few emails an hour, so don't let people hammer "resend".
const RESEND_SECONDS = 60;

export default function VerifyEmail() {
  const { t } = useT();
  const params = useLocalSearchParams<{ email?: string; reason?: string }>();
  const email = params.email ?? '';
  const { session, verifyEmail, resendConfirmation } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(params.reason === 'sign-in' ? 0 : RESEND_SECONDS);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(
    params.reason === 'sign-in' ? { text: t.auth.notConfirmed, error: false } : null,
  );

  // Once there is a session (the code worked, or the link in the email was opened in this browser), move on.
  useEffect(() => {
    if (!session) return;
    // A new account did the other steps before this one; one that left halfway does them now.
    if (checkAge(session.user.user_metadata?.birthday) !== 'ok') router.replace('/onboarding/birthday');
    else router.replace(isNewAccount(session.user.email) ? '/home' : '/onboarding/nickname');
  }, [session]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const fail = (e: unknown) =>
    setNotice({ text: t.auth.errors[e instanceof AuthFailure ? e.code : 'failed'], error: true });

  const submit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await verifyEmail(email, code);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setNotice(null);
    try {
      await resendConfirmation(email);
      setCode('');
      setWait(RESEND_SECONDS);
      setNotice({ text: t.auth.resent, error: false });
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Stage>
      <BackButton />
      <Logo />
      <ScreenTitle top={263}>{t.auth.verifyTitle}</ScreenTitle>
      <Text style={styles.sent}>{t.auth.verifySent(email)}</Text>

      <View style={styles.form}>
        <View style={styles.field}>
          <Text style={styles.label}>{t.auth.verifyCode}</Text>
          <TextInput
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 10))}
            placeholder="000000"
            placeholderTextColor={colors.placeholder}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            returnKeyType="done"
            onSubmitEditing={submit}
            accessibilityLabel={t.auth.verifyCode}
            style={styles.code}
          />
        </View>
        <BlackButton label={busy ? t.auth.working : t.auth.verify} onPress={submit} disabled={busy || code.length < 6} />
      </View>

      <View style={styles.resend}>
        {wait > 0 ? (
          <Text style={styles.waiting}>{t.auth.resendIn(wait)}</Text>
        ) : (
          <TextLink label={t.auth.resend} onPress={resend} />
        )}
      </View>
      {notice ? (
        <Notice text={notice.text} error={notice.error} top={748} />
      ) : (
        <Notice text={t.auth.verifyLinkHint} top={748} />
      )}
    </Stage>
  );
}

const styles = StyleSheet.create({
  sent: {
    position: 'absolute',
    left: 41,
    width: 320,
    top: 330,
    textAlign: 'center',
    ...font(14, 'regular', 20),
    color: colors.caption,
  },
  form: {
    position: 'absolute',
    left: 57,
    top: 437,
    width: 288,
    gap: 48,
  },
  field: {
    gap: 7,
  },
  label: {
    ...font(16, 'regular', 19),
    color: colors.black,
  },
  code: {
    height: 48,
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 13,
    backgroundColor: colors.white,
    textAlign: 'center',
    letterSpacing: 8,
    ...font(22, 'medium', 26),
    color: colors.black,
  },
  resend: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 704,
    alignItems: 'center',
  },
  waiting: {
    ...font(14, 'regular', 17),
    color: colors.caption,
  },
});
