import type { AssigneeDto, AssigneeFilter } from '@todo/shared';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { font, radius, useTheme } from './theme';

/** Row of choices over a shared list: everybody's tasks, mine, nobody's or one person's. */
export function AssigneeFilterBar({
  value,
  myId,
  others,
  onChange,
}: {
  value: AssigneeFilter;
  myId: string | undefined;
  others: AssigneeDto[];
  onChange: (filter: AssigneeFilter) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const options = [
    { key: 'all', label: t('assign.filterAll') },
    ...(myId ? [{ key: myId, label: t('assign.filterMine') }] : []),
    { key: 'none', label: t('assign.filterNone') },
    ...others.map((person) => ({ key: person.id, label: person.username })),
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole="radiogroup"
      accessibilityLabel={t('assign.filter')}
      style={styles.bar}
      contentContainerStyle={styles.content}
    >
      {options.map(({ key, label }) => {
        const selected = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(key)}
            style={[
              styles.chip,
              {
                backgroundColor: selected ? theme.accent : theme.surface,
                borderColor: selected ? theme.accent : theme.border,
              },
            ]}
          >
            <Text style={[styles.text, { color: selected ? theme.onAccent : theme.text }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Only as tall as its content: the list takes the rest.
  bar: { flexGrow: 0, flexShrink: 0 },
  content: { gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  chip: {
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
  },
  text: { fontFamily: font.semibold, fontSize: 14 },
});
