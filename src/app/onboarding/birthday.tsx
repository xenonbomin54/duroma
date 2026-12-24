import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, TextInputInstance } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { BackButton, Logo, NextButton, Notice, Progress, StepTitle } from '@/components/parts';
import { Stage } from '@/components/Stage';
import { checkAge } from '@/lib/age';
import { AuthFailure, useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { DEFAULT_NICKNAME, useProfile } from '@/lib/profile';
import { finishSignUp, returnToForm, signUpDraft } from '@/lib/signup';
import { colors, font } from '@/theme/type';

const onlyDigits = (s: string) => s.replace(/\D/g, '');

// The account is made here, once the age is right. Also asks signed-in accounts that have no valid birthday yet.
export default function Birthday() {
  const { t } = useT();
  const { profile, update } = useProfile();
  const { session, signUp } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [month, setMonth] = useState(profile.birthday.month);
  const [day, setDay] = useState(profile.birthday.day);
  const [year, setYear] = useState(profile.birthday.year);
  const dayRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);

  const signedIn = !!session;
  // An older account that is only missing its birthday: one question, not the whole onboarding.
  const { nickname } = session?.user.user_metadata ?? {};
  const onlyThis = !!nickname && nickname !== DEFAULT_NICKNAME;

  // Opened without a filled-in sign-up form (a reload, an old link): start there.
  if (!signedIn && !signUpDraft()) return <Redirect href="/sign-up" />;

  const next = async () => {
    const birthday = { month, day, year };
    const age = checkAge(birthday);
    // Nothing is kept or sent unless the user is old enough.
    if (age !== 'ok') return setNotice({ text: age === 'invalid' ? t.onboarding.birthdayInvalid : t.onboarding.tooYoung, error: true });
    setNotice(null);
    const draft = signUpDraft();
    if (!signedIn && draft && !draft.created) {
      setBusy(true);
      try {
        await signUp(draft.email, draft.password, draft.marketing, birthday);
        finishSignUp();
      } catch (e) {
        const code = e instanceof AuthFailure ? e.code : 'failed';
        if (code !== 'user_exists' && code !== 'invalid_email' && code !== 'weak_password') return setNotice({ text: t.auth.errors[code], error: true });
        returnToForm(code);
        return router.dismissTo('/sign-up');
      } finally {
        setBusy(false);
      }
    }
    update({ birthday });
    if (onlyThis) router.replace('/home');
    else router.push('/onboarding/nickname');
  };

  return (
    <Stage>
      <BackButton />
      <Logo />
      <StepTitle>{t.onboarding.birthdayTitle}</StepTitle>
      <Text style={styles.why} accessibilityRole="button" onPress={() => setNotice({ text: t.onboarding.birthdayReason, error: false })}>
        {t.onboarding.birthdayWhy}
      </Text>

      <TextInput
        value={month}
        onChangeText={(v) => {
          const m = onlyDigits(v).slice(0, 2);
          setMonth(m);
          if (m.length === 2) dayRef.current?.focus();
        }}
        placeholder={t.onboarding.month}
        placeholderTextColor={colors.fieldHint}
        keyboardType="number-pad"
        maxLength={2}
        style={[styles.box, { left: 85, width: 60 }]}
      />
      <Text style={[styles.dot, { left: 152 }]}>.</Text>
      <TextInput
        ref={dayRef}
        value={day}
        onChangeText={(v) => {
          const d = onlyDigits(v).slice(0, 2);
          setDay(d);
          if (d.length === 2) yearRef.current?.focus();
        }}
        placeholder={t.onboarding.day}
        placeholderTextColor={colors.fieldHint}
        keyboardType="number-pad"
        maxLength={2}
        style={[styles.box, { left: 165, width: 60 }]}
      />
      <Text style={[styles.dot, { left: 234 }]}>.</Text>
      <TextInput
        ref={yearRef}
        value={year}
        onChangeText={(v) => setYear(onlyDigits(v).slice(0, 4))}
        placeholder={t.onboarding.year}
        placeholderTextColor={colors.fieldHint}
        keyboardType="number-pad"
        maxLength={4}
        style={[styles.box, { left: 247, width: 80 }]}
      />

      {notice && <Notice text={notice.text} error={notice.error} top={545} />}
      <NextButton onPress={next} disabled={busy} />
      {!onlyThis && <Progress step={1} />}
    </Stage>
  );
}

const styles = StyleSheet.create({
  why: {
    ...font(12, 'regular', 14),
    position: 'absolute',
    left: 0,
    right: 0,
    top: 322,
    textAlign: 'center',
    color: colors.black,
    textDecorationLine: 'underline',
  },
  box: {
    ...font(14, 'light', 17),
    position: 'absolute',
    top: 476,
    height: 40,
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 8,
    backgroundColor: colors.white,
    textAlign: 'center',
    color: colors.black,
  },
  dot: {
    ...font(20, 'bold', 24),
    position: 'absolute',
    top: 491,
    color: colors.black,
  },
});
