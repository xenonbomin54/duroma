import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Group, Pill, Section, TabScreen, ui } from '@/components/kit';
import { BlackButton } from '@/components/parts';
import { useAuth } from '@/lib/auth';
import { languageNames, useT } from '@/lib/i18n';
import { Purpose, useProfile } from '@/lib/profile';
import { colors, font } from '@/theme/type';

const purposes: Purpose[] = ['personal', 'education', 'work', 'creative'];

export function Profile() {
  const { t, lang, setLang } = useT();
  const { profile, update } = useProfile();
  const { signOut } = useAuth();
  const [notifications, setNotifications] = useState(true);
  const [memory, setMemory] = useState(true);

  const { month, day, year } = profile.birthday;
  const birthday = month && day && year ? `${month.padStart(2, '0')}.${day.padStart(2, '0')}.${year}` : t.profile.notSet;
  const purposeIndex = Math.max(0, purposes.indexOf(profile.purpose));

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled) update({ photoUri: result.assets[0].uri });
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
          onPress={() => setLang(lang === 'en' ? 'ko' : 'en')}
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

const styles = StyleSheet.create({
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
