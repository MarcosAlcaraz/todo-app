import { localIsoDate, type TaskScheduleInput } from '@todo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { parseQuickAdd } from '../lib/quick-add';
import { TextField } from './field';
import { Icon, type IconName } from './icon';
import { useFormatDue } from './schedule';
import { font, radius, useTheme } from './theme';

type Day = 'today' | 'tomorrow' | null;

function tomorrowOf(today: string) {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  return localIsoDate(new Date(y, m - 1, d + 1));
}

/**
 * «Agregar una tarea» with shortcuts: Hoy / Mañana / ★, and dates typed in the title («Pagar luz
 * mañana 9am»). Under the field it says what will be created, so nothing is a surprise.
 */
export function QuickAdd({
  onAdd,
}: {
  onAdd: (title: string, schedule: TaskScheduleInput, starred: boolean) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const formatDue = useFormatDue();
  const [text, setText] = useState('');
  const [day, setDay] = useState<Day>(null);
  const [starred, setStarred] = useState(false);
  const [busy, setBusy] = useState(false);

  const today = localIsoDate();
  const parsed = parseQuickAdd(text, today);
  const dueDate = day === 'today' ? today : day === 'tomorrow' ? tomorrowOf(today) : parsed.dueDate;
  const dueTime = dueDate ? parsed.dueTime : null;

  const preview = [
    dueDate ? `📅 ${formatDue(dueDate, dueTime, today)}` : null,
    starred ? `★ ${t('task.starred')}` : null,
  ].filter(Boolean);

  async function submit() {
    const title = parsed.title.trim();
    if (!title || busy) return;
    setBusy(true);
    const done = await onAdd(title, dueDate ? { dueDate, dueTime } : {}, starred);
    setBusy(false);
    if (done) {
      setText('');
      setDay(null);
      setStarred(false);
    }
  }

  const chip = (key: string, icon: IconName, label: string, on: boolean, press: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={press}
      style={[
        styles.chip,
        { borderColor: on ? theme.accent : theme.border },
        on && { backgroundColor: theme.accent },
      ]}
    >
      <Icon name={icon} size={15} color={on ? theme.onAccent : theme.text2} />
      <Text style={[styles.chipText, { color: on ? theme.onAccent : theme.text }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.chips}
      >
        {chip('today', 'sunny-outline', t('schedule.today'), day === 'today', () =>
          setDay((d) => (d === 'today' ? null : 'today')),
        )}
        {chip('tomorrow', 'partly-sunny-outline', t('schedule.tomorrow'), day === 'tomorrow', () =>
          setDay((d) => (d === 'tomorrow' ? null : 'tomorrow')),
        )}
        {chip('star', starred ? 'star' : 'star-outline', t('task.starred'), starred, () =>
          setStarred((s) => !s),
        )}
      </ScrollView>
      <TextField
        grow
        accessibleName={t('tasks.add')}
        icon="add-circle-outline"
        placeholder={t('tasks.add')}
        // Says how the task will be created only once a date or the star is set.
        hint={preview.length > 0 ? t('quickAdd.preview', { what: preview.join(' · ') }) : undefined}
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        submitBehavior="submit"
        returnKeyType="done"
        editable={!busy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: { fontFamily: font.medium, fontSize: 14 },
});
