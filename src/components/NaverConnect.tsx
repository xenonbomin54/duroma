import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Field } from '@/components/Field';
import { Pill, ui } from '@/components/kit';
import { Text } from '@/components/Text';
import { useT } from '@/lib/i18n';
import { useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

// Connecting Naver Mail: first the way in, then for IMAP the form. Signing in to Naver happens in
// the agent's browser (onLogin starts that chat); the IMAP form sends an ID and a password (or app
// password), checked with Naver by the Worker, and clears the password once it's done.
export function NaverConnect({ onDone, onCancel, onLogin }: { onDone: (email: string) => void; onCancel: () => void; onLogin: () => void }) {
  const { t } = useT();
  const c = t.connections.naver;
  const { connectNaver, naver, connectionLimit } = useWorkspace();
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const both = naver?.imap !== false && !!naver?.login;
  const [way, setWay] = useState<'choose' | 'imap'>(both ? 'choose' : 'imap');

  const submit = async () => {
    if (busy || !user.trim() || !password) return;
    setBusy(true);
    setError(null);
    const result = await connectNaver(user, password);
    setBusy(false);
    if (result === 'connected') {
      setPassword('');
      onDone(`${user.trim().replace(/@naver\.com$/i, '')}@naver.com`);
      return;
    }
    setError(result === 'login' ? c.login : result === 'limit' ? t.connections.limitReached(connectionLimit) : c.failed);
  };

  if (!naver?.available) return null;
  if (way === 'choose' || (!naver.imap && naver.login)) {
    const options = [
      { key: 'login', name: c.byLogin, note: c.byLoginNote, badge: c.recommended, go: onLogin, show: !!naver.login },
      { key: 'imap', name: c.byImap, note: c.byImapNote, badge: null, go: () => setWay('imap'), show: naver.imap !== false },
    ].filter((o) => o.show);
    return (
      <View style={[ui.box, styles.card]}>
        <Text style={ui.strong}>{c.title}</Text>
        <Text style={ui.small}>{c.choose}</Text>
        {options.map((o) => (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            onPress={o.go}
            style={({ pressed }) => [styles.option, pressed && ui.pressed]}
          >
            <View style={styles.optionText}>
              <View style={styles.optionHead}>
                <Text style={ui.strong}>{o.name}</Text>
                {o.badge ? <Text style={styles.badge}>{o.badge}</Text> : null}
              </View>
              <Text style={ui.small}>{o.note}</Text>
            </View>
            <Text style={ui.small}>›</Text>
          </Pressable>
        ))}
        <View style={styles.buttons}>
          <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8}>
            <Text style={styles.cancel}>{c.cancel}</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  return (
    <View style={[ui.box, styles.card]}>
      <Text style={ui.strong}>{c.title}</Text>
      {c.steps.map((step, i) => (
        <Text key={i} style={styles.step}>
          {i + 1}. {step}
        </Text>
      ))}
      <Field
        label={c.user}
        value={user}
        onChangeText={setUser}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        editable={!busy}
      />
      <Field
        label={c.password}
        secret
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        editable={!busy}
        onSubmitEditing={submit}
      />
      <Text style={ui.small}>{c.note}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.buttons}>
        {both ? (
          <Pressable accessibilityRole="button" onPress={() => setWay('choose')} hitSlop={8} disabled={busy}>
            <Text style={styles.cancel}>{c.other}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8} disabled={busy}>
          <Text style={styles.cancel}>{c.cancel}</Text>
        </Pressable>
        <Pill on role="button" label={busy ? c.working : c.connect} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 10,
  },
  step: {
    ...font(12, 'regular', 17),
    color: colors.caption,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.black,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  optionText: {
    flex: 1,
    gap: 3,
  },
  optionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badge: {
    ...font(11, 'medium', 14),
    color: colors.white,
    backgroundColor: colors.black,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  cancel: {
    ...font(13, 'regular', 16),
    color: colors.caption,
  },
  error: {
    ...font(12, 'regular', 16),
    color: colors.error,
  },
});
