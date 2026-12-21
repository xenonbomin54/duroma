import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Field } from '@/components/Field';
import { Pill, ui } from '@/components/kit';
import { Text } from '@/components/Text';
import { useT } from '@/lib/i18n';
import { useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

// The Naver Mail form: an ID and a password (or app password), checked with Naver by the Worker.
// The password leaves the form only in that request and is cleared once it's done.
export function NaverConnect({ onDone, onCancel }: { onDone: (email: string) => void; onCancel: () => void }) {
  const { t } = useT();
  const c = t.connections.naver;
  const { connectNaver, naver, connectionLimit } = useWorkspace();
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  cancel: {
    ...font(13, 'regular', 16),
    color: colors.caption,
  },
  error: {
    ...font(12, 'regular', 16),
    color: colors.error,
  },
});
