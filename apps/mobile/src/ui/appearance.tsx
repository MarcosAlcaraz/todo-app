import {
  ACCENT_IDS,
  ACCENT_PALETTE,
  accentShades,
  normalizeHex,
  THEME_PREFERENCES,
  type AccentChoice,
} from '@todo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { saveAccent } from '../accent-sync';
import { Button } from './components';
import { TextField } from './field';
import { font, radius, useAppearance } from './theme';

/**
 * Theme (system, light, dark) of this phone and the app colour: a preset, one of the palette or any
 * `#rrggbb`. The colour is saved in the account too, so the web uses the same one (custom-accent).
 */
export function AppearanceSettings() {
  const { t } = useTranslation();
  const { theme, preference, setPreference, accent, setAccent } = useAppearance();
  const [more, setMore] = useState(false);
  const [hex, setHex] = useState('');
  const mode = theme.dark ? 'dark' : 'light';
  const typed = normalizeHex(hex);

  function pick(next: AccentChoice) {
    setAccent(next);
    saveAccent(next);
  }

  const swatch = (option: AccentChoice, label: string, small = false) => {
    const selected = option === accent;
    return (
      <Pressable
        key={option}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked: selected }}
        hitSlop={small ? 2 : 4}
        onPress={() => pick(option)}
        style={[
          small ? styles.small : styles.swatch,
          { backgroundColor: accentShades(option)[mode].accent },
          selected && { borderColor: theme.text, borderWidth: 3 },
        ]}
      />
    );
  };

  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
        {t('appearance.title')}
      </Text>
      <Text style={[styles.label, { color: theme.text2 }]}>{t('appearance.theme')}</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {THEME_PREFERENCES.map((option) => {
          const selected = option === preference;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setPreference(option)}
              style={[
                styles.chip,
                { borderColor: selected ? theme.accent : theme.border },
                selected && { backgroundColor: theme.accent },
              ]}
            >
              <Text style={[styles.chipText, { color: selected ? theme.onAccent : theme.text }]}>
                {t(`appearance.themes.${option}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.label, { color: theme.text2 }]}>{t('appearance.accent')}</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {ACCENT_IDS.map((option) => swatch(option, t(`appearance.accents.${option}`)))}
      </View>
      {more ? (
        <>
          <Text style={[styles.label, { color: theme.text2 }]}>{t('appearance.palette')}</Text>
          <View style={styles.palette} accessibilityRole="radiogroup">
            {ACCENT_PALETTE.map((color) => swatch(color, color, true))}
          </View>
          <View style={styles.hexRow}>
            <View style={styles.grow}>
              <TextField
                label={t('appearance.hex')}
                icon="color-palette-outline"
                placeholder="#e91e63"
                hint={t('appearance.hexHint')}
                error={hex !== '' && !typed ? t('appearance.hexInvalid') : undefined}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={7}
                value={hex}
                onChangeText={setHex}
                onSubmitEditing={() => typed && pick(typed)}
                trailing={
                  typed ? <View style={[styles.preview, { backgroundColor: typed }]} /> : undefined
                }
              />
            </View>
          </View>
          <Button
            title={t('appearance.apply')}
            variant="plain"
            onPress={() => {
              if (typed) {
                pick(typed);
                setHex('');
              }
            }}
          />
        </>
      ) : (
        <Button title={t('appearance.moreColors')} variant="plain" onPress={() => setMore(true)} />
      )}
      <Text style={[styles.hint, { color: theme.text2 }]}>{t('appearance.syncHint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  heading: { fontFamily: font.semibold, fontSize: 18 },
  label: { fontFamily: font.regular, fontSize: 14 },
  hint: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chipText: { fontFamily: font.medium, fontSize: 14 },
  swatch: { width: 36, height: 36, borderRadius: radius.pill },
  small: { width: 28, height: 28, borderRadius: radius.pill },
  hexRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  grow: { flex: 1 },
  preview: { width: 22, height: 22, borderRadius: 11 },
});
