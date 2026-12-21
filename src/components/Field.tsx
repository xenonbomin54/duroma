import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInputProps, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { useT } from '@/lib/i18n';
import { colors, font } from '@/theme/type';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  secret?: boolean;
  inset?: number;
  eyeRight?: number;
};

export function Field({ label, secret, inset = 15, eyeRight = 15, ...input }: Props) {
  const { t } = useT();
  const [hidden, setHidden] = useState(true);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.box}>
        <TextInput
          {...input}
          secureTextEntry={secret ? hidden : input.secureTextEntry}
          placeholderTextColor={colors.placeholder}
          style={[styles.input, { paddingLeft: inset, paddingRight: secret ? 44 : inset }]}
        />
        {secret && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? t.auth.showPassword : t.auth.hidePassword}
            onPress={() => setHidden((h) => !h)}
            hitSlop={8}
            style={[styles.eye, { right: eyeRight }]}
          >
            <Image source={require('../../assets/icons/eye.svg')} style={styles.eyeIcon} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: 7,
  },
  label: {
    ...font(16, 'regular', 19),
    color: colors.black,
  },
  box: {
    height: 40,
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 13,
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  input: {
    ...font(14, 'light', 17),
    height: '100%',
    color: colors.black,
  },
  eye: {
    position: 'absolute',
    top: 9,
  },
  eyeIcon: {
    width: 19,
    height: 19,
  },
});
