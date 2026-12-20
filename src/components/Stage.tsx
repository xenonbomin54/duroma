import { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

export const STAGE_WIDTH = 402;
export const STAGE_HEIGHT = 874;

// Screens are laid out on the same 402 x 874 frame used in Figma.
// Narrower phones get the whole frame scaled down so nothing shifts.
export function Stage({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const scale = Math.min(1, width / STAGE_WIDTH);

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bounces={false}
    >
      <View style={{ width: STAGE_WIDTH * scale, height: STAGE_HEIGHT * scale }}>
        <View
          style={[
            styles.frame,
            scale < 1 && {
              transform: [
                { translateX: (STAGE_WIDTH * (scale - 1)) / 2 },
                { translateY: (STAGE_HEIGHT * (scale - 1)) / 2 },
                { scale },
              ],
            },
          ]}
        >
          {children}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
  },
  frame: {
    width: STAGE_WIDTH,
    height: STAGE_HEIGHT,
    backgroundColor: '#FFFFFF',
  },
});
