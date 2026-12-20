import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '@/lib/i18n';

const providers = [
  { name: 'Google', icon: require('../../assets/icons/google.png') },
  { name: 'Apple', icon: require('../../assets/icons/apple.png'), cropped: true },
  { name: 'Microsoft', icon: require('../../assets/icons/microsoft.png') },
  { name: 'Facebook', icon: require('../../assets/icons/facebook.png') },
];

export function SocialRow({ onSelect }: { onSelect?: (provider: string) => void }) {
  const { t } = useT();
  return (
    <View style={styles.row}>
      {providers.map((p) => (
        <Pressable
          key={p.name}
          accessibilityRole="button"
          accessibilityLabel={t.welcome.continueWith(p.name)}
          onPress={() => onSelect?.(p.name)}
          style={styles.circle}
        >
          <Image source={require('../../assets/icons/social-ring.svg')} style={StyleSheet.absoluteFill} />
          {p.cropped ? (
            <View style={[styles.icon, styles.apple]}>
              <Image source={p.icon} style={styles.appleImage} contentFit="fill" />
            </View>
          ) : (
            <Image source={p.icon} style={styles.icon} contentFit="cover" />
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 32,
  },
  circle: {
    width: 40,
    height: 40,
  },
  icon: {
    position: 'absolute',
    left: 10,
    top: 10,
    width: 20,
    height: 20,
  },
  apple: {
    top: 9,
    overflow: 'hidden',
  },
  appleImage: {
    position: 'absolute',
    left: '-4.35%',
    top: '-5.34%',
    width: '108.7%',
    height: '110.69%',
  },
});
