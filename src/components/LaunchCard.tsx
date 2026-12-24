import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pill, ui } from '@/components/kit';
import { Text } from '@/components/Text';
import { useT } from '@/lib/i18n';
import { appName, launchDetail, openLaunch } from '@/lib/launch';
import { colors, font } from '@/theme/type';
import type { Launch } from '../../worker/src/launch';

// An app the agent opened on the phone, with a button to open it (again).
export function LaunchCard({ launch }: { launch: Launch }) {
  const { t, lang } = useT();
  const c = t.chat.launch;
  const [failed, setFailed] = useState(false);
  const detail = launchDetail(launch);
  const name = appName(launch, lang);
  return (
    <View style={[ui.box, styles.card]}>
      <View style={styles.text}>
        <Text style={ui.strong}>{launch.action === 'directions' ? c.directions(name) : name}</Text>
        {detail ? (
          <Text style={ui.small} numberOfLines={3}>
            {detail}
          </Text>
        ) : null}
        {failed ? <Text style={styles.error}>{c.failed}</Text> : null}
      </View>
      <Pill on role="button" label={c.open} accessibilityLabel={c.openLabel(name)} onPress={() => openLaunch(launch).then((ok) => setFailed(!ok))} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 14, paddingRight: 10 },
  text: { flex: 1, gap: 3 },
  error: { ...font(12, 'regular', 16), color: colors.error },
});
