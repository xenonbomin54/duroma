import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, TextInputProps, View } from 'react-native';
import { Field } from '@/components/Field';
import { Pill, ui } from '@/components/kit';
import { Text } from '@/components/Text';
import { answerAsk, type AgentAsk, type SecretKind } from '@/lib/agent';
import { useT } from '@/lib/i18n';
import { colors, font } from '@/theme/type';

// Hints so password managers and the keyboard can help (and offer saved logins and cards).
const INPUT: Record<SecretKind, Partial<TextInputProps>> = {
  username: { autoComplete: 'username', textContentType: 'username', autoCapitalize: 'none' },
  password: { autoComplete: 'current-password', textContentType: 'password', autoCapitalize: 'none' },
  code: { autoComplete: 'one-time-code', textContentType: 'oneTimeCode', keyboardType: 'number-pad' },
  card_number: { autoComplete: 'cc-number', textContentType: 'creditCardNumber', keyboardType: 'number-pad' },
  card_expiry: { autoComplete: 'cc-exp', keyboardType: 'numbers-and-punctuation', placeholder: 'MM/YY' },
  card_cvc: { autoComplete: 'cc-csc', keyboardType: 'number-pad' },
  card_name: { autoComplete: 'cc-name', textContentType: 'name' },
};
const SECRET: SecretKind[] = ['password', 'card_cvc', 'card_number', 'code'];
// The order fields are shown in.
const ORDER: SecretKind[] = ['username', 'password', 'code', 'card_number', 'card_expiry', 'card_cvc', 'card_name'];

type State = 'open' | 'sending' | 'sent' | 'approved' | 'cancelled' | 'expired' | 'failed';

// A login, verification code or card details the agent's browser needs, or a purchase to
// approve. The values go straight to the Worker's browser (POST /ask) and are cleared here as
// soon as they are sent; they never enter the conversation.
export function SecureAsk({ ask }: { ask: AgentAsk }) {
  const { t } = useT();
  const s = t.chat.secure;
  const [values, setValues] = useState<Partial<Record<SecretKind, string>>>({});
  const [save, setSave] = useState(true);
  const [state, setState] = useState<State>('open');

  const fields = ask.kind === 'secret' ? ORDER.filter((k) => ask.fields.includes(k)) : [];
  const ready = fields.every((k) => (values[k] ?? '').length > 0);

  const send = async (answer: Parameters<typeof answerAsk>[1], done: State) => {
    if (state === 'sending') return;
    setState('sending');
    const res = await answerAsk(ask.id, answer);
    if (res === 'ok' || res === 'expired') setValues({});
    setState(res === 'ok' ? done : res);
  };

  const open = state === 'open' || state === 'sending' || state === 'failed';

  // The live view opens in a new tab on the web, in an in-app browser on phones.
  const openLive = (url: string) => {
    if (Platform.OS === 'web') Linking.openURL(url).catch(() => {});
    else WebBrowser.openBrowserAsync(url).catch(() => {});
  };

  if (ask.kind === 'handoff') {
    return (
      <View style={[ui.box, styles.card]}>
        <Text style={ui.strong}>{s.handoffTitle(ask.site)}</Text>
        <Text style={styles.body}>{ask.reason}</Text>
        <Text style={ui.small}>{s.handoffNote}</Text>
        <Text style={ui.small}>{s.handoffSaved}</Text>
        {state === 'failed' || state === 'expired' ? <Text style={styles.error}>{state === 'failed' ? s.failed : s.expired}</Text> : null}
        {open ? (
          <View style={styles.buttons}>
            <Pressable accessibilityRole="button" onPress={() => send({ cancelled: true }, 'cancelled')} hitSlop={8} disabled={state === 'sending'}>
              <Text style={styles.cancel}>{s.cancel}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => send({ approved: true }, 'approved')} hitSlop={8} disabled={state === 'sending'}>
              <Text style={styles.cancel}>{s.finished}</Text>
            </Pressable>
            <Pill on role="button" label={s.open} onPress={() => openLive(ask.url)} />
          </View>
        ) : (
          <Text style={styles.done}>{state === 'cancelled' ? s.cancelled : s.handedBack}</Text>
        )}
      </View>
    );
  }

  const title =
    ask.kind === 'confirm'
      ? s.approveTitle(ask.site)
      : fields.includes('password')
        ? s.loginTitle(ask.site)
        : fields.some((k) => k.startsWith('card_'))
          ? s.cardTitle(ask.site)
          : s.codeTitle(ask.site);

  return (
    <View style={[ui.box, styles.card]}>
      <Text style={ui.strong}>{title}</Text>
      {ask.kind === 'confirm' ? (
        <Text style={styles.body}>{ask.summary}</Text>
      ) : (
        <>
          <Text style={ui.small}>{s.note(ask.site)}</Text>
          {open &&
            fields.map((k) => (
              <Field
                key={k}
                label={s.fields[k]}
                secret={SECRET.includes(k)}
                value={values[k] ?? ''}
                onChangeText={(v) => setValues((old) => ({ ...old, [k]: v }))}
                autoCorrect={false}
                editable={state !== 'sending'}
                {...INPUT[k]}
              />
            ))}
          {open && ask.canSave ? (
            <View style={styles.saveRow}>
              <Pill on={save} label={s.save} onPress={() => setSave((x) => !x)} />
            </View>
          ) : null}
        </>
      )}

      {state === 'failed' || state === 'expired' ? <Text style={styles.error}>{state === 'failed' ? s.failed : s.expired}</Text> : null}
      {open ? (
        <View style={styles.buttons}>
          <Pressable accessibilityRole="button" onPress={() => send({ cancelled: true }, 'cancelled')} hitSlop={8} disabled={state === 'sending'}>
            <Text style={styles.cancel}>{s.cancel}</Text>
          </Pressable>
          <Pill
            on
            role="button"
            label={state === 'sending' ? s.sending : ask.kind === 'confirm' ? s.approve : s.fill}
            onPress={() => {
              if (ask.kind === 'confirm') return void send({ approved: true }, 'approved');
              if (!ready) return;
              void send({ values: values as Record<string, string>, save: ask.canSave && save }, 'sent');
            }}
          />
        </View>
      ) : (
        <Text style={styles.done}>{state === 'sent' ? s.sent : state === 'approved' ? s.approved : state === 'cancelled' ? s.cancelled : ''}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 10,
    alignSelf: 'stretch',
  },
  body: {
    ...font(13, 'light', 19),
    color: colors.black,
  },
  saveRow: {
    flexDirection: 'row',
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
  },
  cancel: {
    ...font(13, 'regular', 16),
    color: colors.caption,
  },
  done: {
    ...font(12, 'regular', 14),
    color: colors.caption,
  },
  error: {
    ...font(12, 'regular', 16),
    color: colors.black,
  },
});
