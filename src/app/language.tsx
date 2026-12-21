import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Group, TabScreen, ui } from '@/components/kit';
import { BackButton } from '@/components/parts';
import { Lang, languageNames, useT } from '@/lib/i18n';
import { colors } from '@/theme/type';

const langs: Lang[] = ['ko', 'en'];

// Picking the app language. Opened from the menu and from Profile.
export default function Language() {
  const { t, lang, setLang } = useT();
  const insets = useSafeAreaInsets();

  const choose = (next: Lang) => {
    setLang(next);
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };

  return (
    <View style={[styles.screen, { paddingTop: Math.max(39, insets.top) + 40 }]}>
      <BackButton />
      <View style={styles.column}>
        <TabScreen title={t.language.title} caption={t.language.caption}>
          <Group style={styles.list}>
            {langs.map((l) => (
              <Pressable
                key={l}
                accessibilityRole="radio"
                accessibilityState={{ checked: l === lang }}
                onPress={() => choose(l)}
                style={({ pressed }) => [styles.row, pressed && ui.pressed]}
              >
                <View>
                  <Text style={ui.body}>{languageNames[l]}</Text>
                  {t.language.names[l] !== languageNames[l] ? <Text style={ui.small}>{t.language.names[l]}</Text> : null}
                </View>
                <View style={[styles.radio, l === lang && styles.radioOn]}>
                  {l === lang ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            ))}
          </Group>
        </TabScreen>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 402,
    alignSelf: 'center',
  },
  list: {
    marginTop: 20,
  },
  row: {
    height: 64,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: {
    borderWidth: 2,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.black,
  },
});
