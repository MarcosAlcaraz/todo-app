import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { undoQueue, type UndoOffer } from '../lib/undo';
import { font, radius, useTheme } from './theme';

/** The pending undo offer (or null), kept in step with the shared queue. */
export function useUndoOffer(): UndoOffer | null {
  const [offer, setOffer] = useState<UndoOffer | null>(undoQueue.current());
  useEffect(() => undoQueue.subscribe(setOffer), []);
  return offer;
}

/** Floating bar with the message and «Deshacer». */
export function UndoBar() {
  const { t } = useTranslation();
  const theme = useTheme();
  const offer = useUndoOffer();
  if (!offer) return null;
  return (
    <View accessibilityLiveRegion="polite" style={[styles.bar, { backgroundColor: theme.text }]}>
      <Text style={[styles.message, { color: theme.bg }]} numberOfLines={2}>
        {offer.message}
      </Text>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={() => undoQueue.undo()}>
        <Text style={[styles.action, { color: theme.bg }]}>{t('undo.action')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radius.pill,
    elevation: 6,
  },
  message: { flex: 1, fontFamily: font.regular, fontSize: 15 },
  action: { fontFamily: font.semibold, fontSize: 15 },
});
