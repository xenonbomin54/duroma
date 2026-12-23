import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Group, Pill, Section, TabScreen, ui } from '@/components/kit';
import { BlackButton } from '@/components/parts';
import type { Quota } from '@/lib/agent';
import { useAuth } from '@/lib/auth';
import { pickProfilePhoto } from '@/lib/images';
import { languageNames, useT } from '@/lib/i18n';
import { Purpose, useProfile } from '@/lib/profile';
import { SITE_URL } from '@/lib/site';
import { useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

const purposes: Purpose[] = ['personal', 'education', 'work', 'creative'];

export function Profile() {
  const { t, lang } = useT();
  const { profile, update } = useProfile();
  const { signOut } = useAuth();
  const [notifications, setNotifications] = useState(true);
  const [memory, setMemory] = useState(true);
  const { usage, refreshUsage } = useWorkspace();
  const plan = usage?.plan ?? 'free';
  useEffect(() => {
    refreshUsage();
  }, [refreshUsage]);
  // Search allowances reset at midnight UTC; show when that is here.
  const reset = new Date();
  reset.setUTCHours(24, 0, 0, 0);
  const resetAt = reset.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', hour12: false });

  const { month, day, year } = profile.birthday;
  const birthday = month && day && year ? `${month.padStart(2, '0')}.${day.padStart(2, '0')}.${year}` : t.profile.notSet;
  const purposeIndex = Math.max(0, purposes.indexOf(profile.purpose));

  const pickPhoto = async () => {
    const photoUri = await pickProfilePhoto();
    if (photoUri) update({ photoUri });
  };

  return (
    <TabScreen title={t.profile.title}>
      <View style={styles.identity}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.profile.changePhoto} onPress={pickPhoto}>
          {profile.photoUri ? (
            <Image source={{ uri: profile.photoUri }} style={styles.photo} contentFit="cover" />
          ) : (
            <Image source={require('../../assets/images/avatar-placeholder.svg')} style={styles.photo} />
          )}
          <Image source={require('../../assets/icons/avatar-add.svg')} style={styles.add} pointerEvents="none" />
        </Pressable>
        <Text style={styles.name}>{profile.nickname || t.profile.defaultName}</Text>
        <Text style={ui.small}>{profile.email || t.profile.noEmail}</Text>
      </View>

      <Section>{t.profile.account}</Section>
      <Group>
        <View style={styles.row}>
          <Text style={ui.body}>{t.profile.nickname}</Text>
          <TextInput
            value={profile.nickname}
            onChangeText={(nickname) => update({ nickname })}
            accessibilityLabel={t.profile.nickname}
            style={styles.input}
            maxLength={24}
          />
        </View>
        <View style={styles.row}>
          <Text style={ui.body}>{t.profile.birthday}</Text>
          <Text style={styles.value}>{birthday}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={t.profile.nextOption}
          onPress={() => update({ purpose: purposes[(purposeIndex + 1) % purposes.length] })}
          style={({ pressed }) => [styles.row, pressed && ui.pressed]}
        >
          <Text style={ui.body}>{t.profile.useFor}</Text>
          <View style={styles.valueRow}>
            <Text style={styles.value}>{t.profile.purposes[purposes[purposeIndex]]}</Text>
            <Image source={require('../../assets/icons/chevron.svg')} style={styles.chevron} />
          </View>
        </Pressable>
      </Group>

      <Section>{t.plan.title}</Section>
      <View style={[ui.box, styles.plan]}>
        <View style={styles.planHead}>
          <Text style={ui.strong}>{t.plan.names[plan]}</Text>
          <Text style={ui.small}>{t.plan.resets(resetAt)}</Text>
        </View>
        <Meter label={t.plan.messages} quota={usage?.messages} fullNote={t.plan.messagesFull} />
        <Meter label={t.plan.searches} quota={usage?.searches} fullNote={t.plan.searchesFull} />
        <Meter label={t.plan.browser} quota={usage?.browser} fullNote={t.plan.browserFull} />
        <View style={styles.planRow}>
          <Text style={ui.body}>{t.plan.connections}</Text>
          <Text style={styles.value}>{usage?.connections === undefined ? '–' : t.plan.connectionsLimit(usage.connections)}</Text>
        </View>
      </View>

      {/* Free and Pro side by side; Pro can't be bought in the app yet. */}
      <View style={[ui.box, styles.compare]}>
        <View style={styles.compareRow}>
          <Text style={[ui.small, styles.compareName]}>{t.plan.perDay}</Text>
          <Text style={[ui.strong, styles.compareCell]}>{t.plan.freeShort}</Text>
          <Text style={[ui.strong, styles.compareCell]}>Plus</Text>
          <Text style={[ui.strong, styles.compareCell]}>Pro</Text>
        </View>
        {t.plan.rows.map((r) => (
          <View key={r.name} style={styles.compareRow}>
            <Text style={[ui.small, styles.compareName]}>{r.name}</Text>
            <Text style={[ui.small, styles.compareCell, plan === 'free' && styles.proCell]}>{r.free}</Text>
            <Text style={[ui.small, styles.compareCell, plan === 'plus' && styles.proCell]}>{r.plus}</Text>
            <Text style={[ui.small, styles.compareCell, plan === 'pro' && styles.proCell]}>{r.pro}</Text>
          </View>
        ))}
        <Text style={ui.small}>{plan === 'free' ? t.plan.paidSoon : t.plan.paidActive(t.plan.names[plan])}</Text>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`${SITE_URL}/pricing`)} hitSlop={8}>
          <Text style={styles.link}>{t.plan.more}</Text>
        </Pressable>
      </View>

      <Section>{t.profile.preferences}</Section>
      <Group>
        <View style={styles.row}>
          <Text style={ui.body}>{t.profile.notifications}</Text>
          <Pill
            on={notifications}
            label={notifications ? t.profile.on : t.profile.off}
            accessibilityLabel={t.profile.notifications}
            onPress={() => setNotifications((v) => !v)}
          />
        </View>
        <View style={styles.row}>
          <Text style={ui.body}>{t.profile.memory}</Text>
          <Pill
            on={memory}
            label={memory ? t.profile.on : t.profile.off}
            accessibilityLabel={t.profile.memory}
            onPress={() => setMemory((v) => !v)}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={t.profile.nextOption}
          onPress={() => router.push('/language')}
          style={({ pressed }) => [styles.row, pressed && ui.pressed]}
        >
          <Text style={ui.body}>{t.profile.language}</Text>
          <View style={styles.valueRow}>
            <Text style={styles.value}>{languageNames[lang]}</Text>
            <Image source={require('../../assets/icons/chevron.svg')} style={styles.chevron} />
          </View>
        </Pressable>
      </Group>

      <BlackButton
        label={t.profile.signOut}
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
        style={styles.signOut}
      />
      <Text style={[ui.small, styles.version]}>duroma 1.0.0</Text>
    </TabScreen>
  );
}

// "Web searches today 3 / 10" with a bar. Black fill on a light track, like the dashboard chart.
// `quota` undefined: not known yet. A null limit means no limit: the count shows, without a bar.
function Meter({ label, quota, fullNote }: { label: string; quota: Quota | undefined; fullNote: string }) {
  const { t } = useT();
  const unlimited = quota?.limit === null;
  const limit = quota?.limit ?? 0;
  const share = quota && limit ? Math.min(1, quota.used / limit) : 0;
  const full = !!quota && !unlimited && quota.used >= limit;
  const value = !quota ? '–' : unlimited ? t.plan.unlimited(quota.used) : `${quota.used} / ${limit}`;
  return (
    <View style={styles.meter}>
      <View style={styles.planRow}>
        <Text style={ui.body}>{label}</Text>
        <Text style={[styles.value, full && styles.full]}>{value}</Text>
      </View>
      {unlimited ? null : (
        <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: limit, now: quota?.used ?? 0 }}>
          <View style={[styles.fill, { width: `${share * 100}%` }, full && styles.fillFull]} />
        </View>
      )}
      {full ? <Text style={[ui.small, styles.full]}>{fullNote}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  plan: {
    padding: 16,
    gap: 14,
  },
  planHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  planRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  meter: {
    gap: 8,
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E3E3E3',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.black,
  },
  compare: {
    marginTop: 12,
    padding: 16,
    gap: 10,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compareName: {
    flex: 1.4,
  },
  compareCell: {
    flex: 1,
    textAlign: 'right',
  },
  proCell: {
    color: colors.black,
    fontWeight: '700',
  },
  link: {
    ...font(13, 'regular', 17),
    color: colors.black,
    textDecorationLine: 'underline',
  },
  fillFull: {
    backgroundColor: colors.error,
  },
  full: {
    color: colors.error,
  },
  identity: {
    alignItems: 'center',
    marginTop: 20,
    gap: 4,
  },
  photo: {
    width: 99,
    height: 99,
    borderRadius: 49.5,
  },
  add: {
    position: 'absolute',
    left: 75,
    top: 75,
    width: 20,
    height: 20,
  },
  name: {
    ...font(20, 'medium', 24),
    color: colors.black,
    marginTop: 12,
  },
  row: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    ...font(14, 'regular', 17),
    color: colors.black,
    textAlign: 'right',
    flex: 1,
    marginLeft: 16,
    height: '100%',
  },
  value: {
    ...font(14, 'regular', 17),
    color: colors.black,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chevron: {
    width: 36,
    height: 36,
    marginRight: -12,
    transform: [{ rotate: '180deg' }],
  },
  signOut: {
    marginTop: 32,
  },
  version: {
    textAlign: 'center',
    marginTop: 16,
  },
});
