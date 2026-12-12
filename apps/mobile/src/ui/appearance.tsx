import { ACCENT_IDS, ACCENTS, THEME_PREFERENCES } from '@todo/shared';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { font, radius, useAppearance } from './theme';

/** Theme (system, light, dark) and accent of this phone. */
export function AppearanceSettings() {
  const { t } = useTranslation();
  const { theme, preference, setPreference, accent, setAccent } = useAppearance();
  const mode = theme.dark ? 'dark' : 'light';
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
        {ACCENT_IDS.map((option) => {
          const selected = option === accent;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={t(`appearance.accents.${option}`)}
              accessibilityState={{ checked: selected }}
              hitSlop={4}
              onPress={() => setAccent(option)}
              style={[
                styles.swatch,
                { backgroundColor: ACCENTS[option][mode].accent },
                selected && { borderColor: theme.text, borderWidth: 3 },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  heading: { fontFamily: font.semibold, fontSize: 18 },
  label: { fontFamily: font.regular, fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chipText: { fontFamily: font.medium, fontSize: 14 },
  swatch: { width: 36, height: 36, borderRadius: radius.pill },
});
