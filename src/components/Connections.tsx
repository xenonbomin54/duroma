import { StyleSheet, Text, View } from 'react-native';
import { Pill, Section, TabScreen, ui } from '@/components/kit';
import { useT } from '@/lib/i18n';
import { Service, useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

export function Connections() {
  const { t } = useT();
  const { services, toggleService } = useWorkspace();
  const connected = services.filter((s) => s.connected);
  const available = services.filter((s) => !s.connected);

  const row = (s: Service) => (
    <View key={s.id} style={[ui.box, styles.row]}>
      <View style={[styles.badge, s.connected && styles.badgeOn]}>
        <Text style={[styles.initial, s.connected && styles.initialOn]}>{s.name[0]}</Text>
      </View>
      <View style={styles.text}>
        <Text style={ui.strong}>{s.name}</Text>
        <Text style={ui.small} numberOfLines={1}>
          {t.connections.details[s.id]}
        </Text>
      </View>
      <Pill
        on={s.connected}
        label={s.connected ? t.connections.connected : t.connections.connect}
        accessibilityLabel={s.name}
        onPress={() => toggleService(s.id)}
      />
    </View>
  );

  return (
    <TabScreen
      title={t.connections.title}
      caption={t.connections.caption(connected.length, services.length)}
    >
      {connected.length > 0 && (
        <>
          <Section>{t.connections.connected}</Section>
          <View style={styles.list}>{connected.map(row)}</View>
        </>
      )}
      {available.length > 0 && (
        <>
          <Section>{t.connections.available}</Section>
          <View style={styles.list}>{available.map(row)}</View>
        </>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  row: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 12,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeOn: {
    backgroundColor: colors.black,
  },
  initial: {
    ...font(16, 'medium', 19),
    color: colors.black,
  },
  initialOn: {
    color: colors.white,
  },
  text: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
    gap: 3,
  },
});
