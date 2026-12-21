import { BlurView } from 'expo-blur';
import { createContext, useContext } from 'react';
import { StyleSheet, View } from 'react-native';

// How much of the screen the floating header (top) and composer (bottom) cover, so scrolling
// content can start below the header and end above the composer while still passing under both.
// `swiping`: a sideways swipe between tabs is under way; lists hold still until it ends.
export const ChromeInsets = createContext<{ top: number; bottom: number; swiping?: boolean }>({ top: 0, bottom: 0 });
export const useChromeInsets = () => useContext(ChromeInsets);

const STEPS = 8;

// Blur that grows toward one edge: thin blur layers stacked so the edge gets the most of them.
// (backdrop blurs compound, which approximates a smooth progressive blur on every platform.)
// `offset`: distance from that edge where the blur starts (e.g. below a solid header).
export function EdgeBlur({ edge, height, offset = 0 }: { edge: 'top' | 'bottom'; height: number; offset?: number }) {
  return (
    <View pointerEvents="none" style={[styles.zone, { height }, edge === 'top' ? { top: offset } : { bottom: offset }]}>
      {Array.from({ length: STEPS }, (_, i) => (
        <BlurView
          key={i}
          tint="light"
          // Outer layers are faint, so the blur fades in instead of starting at a hard line.
          intensity={1 + i * 1.5}
          style={[styles.layer, { height: (height * (STEPS - i)) / STEPS }, edge === 'top' ? { top: 0 } : { bottom: 0 }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
