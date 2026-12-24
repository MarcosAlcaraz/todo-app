import { BRAND_SHORT_NAME } from '@todo/shared';
import { StyleSheet, Text, View } from 'react-native';
import { markBoxes } from '../lib/brand-mark';
import { font, useTheme } from './theme';

/** The It's Done mark (same drawing as the app icon and the web), in `color`. */
export function BrandMark({ size, color }: { size: number; color: string }) {
  return (
    <View style={{ width: size, height: size }}>
      {markBoxes(size).map((box, index) => (
        <View
          key={index}
          style={{
            position: 'absolute',
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
            borderRadius: box.borderRadius,
            backgroundColor: color,
            transform: [{ rotate: `${box.rotate}deg` }],
          }}
        />
      ))}
    </View>
  );
}

/** Header of the lists screen: the app icon (accent tile) and «It's Done» on the left. */
export function BrandTitle() {
  const theme = useTheme();
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="header"
      accessibilityLabel={BRAND_SHORT_NAME}
    >
      <View style={[styles.tile, { backgroundColor: theme.accent }]}>
        <BrandMark size={20} color={theme.onAccent} />
      </View>
      <Text style={[styles.name, { color: theme.text }]}>{BRAND_SHORT_NAME}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.3 },
});
