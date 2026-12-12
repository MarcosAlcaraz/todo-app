import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import {
  dueBucket,
  formatDue,
  localIsoDate,
  PRIORITIES,
  weekdayNames,
  type GroupLabels,
  type Recurrence,
  type Priority,
  type TaskDto,
  type UpdateTaskRequest,
} from '@todo/shared';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { font, radius, useTheme } from './theme';

/** Labels for the shared grouping (tag, star, priority, due). */
export function useGroupLabels(): GroupLabels {
  const { t } = useTranslation();
  return {
    noTag: t('tasks.groupNoTag'),
    important: t('tasks.groupImportant'),
    others: t('tasks.groupOthers'),
    priority: {
      0: t('schedule.priorities.0'),
      1: t('schedule.priorities.1'),
      2: t('schedule.priorities.2'),
      3: t('schedule.priorities.3'),
      4: t('schedule.priorities.4'),
    },
    due: {
      overdue: t('schedule.groups.overdue'),
      today: t('schedule.groups.today'),
      tomorrow: t('schedule.groups.tomorrow'),
      week: t('schedule.groups.week'),
      later: t('schedule.groups.later'),
      none: t('schedule.groups.none'),
    },
  };
}

/** «Every 2 weeks (Mon, Thu)», «Every month»… */
export function useFormatRecurrence() {
  const { t, i18n } = useTranslation();
  return (rule: Recurrence) => {
    const base = t(`repeat.every.${rule.unit}`, { count: rule.interval });
    if (rule.unit !== 'week' || rule.weekdays.length === 0) return base;
    const names = weekdayNames(i18n.language);
    return `${base} (${rule.weekdays.map((d) => names[d - 1]).join(', ')})`;
  };
}

export function useFormatDue() {
  const { t, i18n } = useTranslation();
  return (date: string, time: string | null, today = localIsoDate()) =>
    formatDue(date, time, today, i18n.language, {
      today: t('schedule.today'),
      tomorrow: t('schedule.tomorrow'),
    });
}

/** Short texts of a row: priority, date (red when overdue), start and someday. */
export function ScheduleMeta({ task }: { task: TaskDto }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const format = useFormatDue();
  const repeatText = useFormatRecurrence();
  const today = localIsoDate();
  const overdue = !task.completed && dueBucket(task.dueDate, today) === 'overdue';
  const muted = [styles.meta, { color: theme.text2 }];
  return (
    <>
      {task.priority > 0 && (
        <Text
          style={[
            styles.meta,
            styles.strong,
            {
              color:
                task.priority === 1 ? theme.danger : task.priority === 2 ? theme.star : theme.text2,
            },
          ]}
        >
          {t(`schedule.priorityShort.${task.priority}`)}
        </Text>
      )}
      {task.dueDate && (
        <Text
          style={[
            styles.meta,
            overdue ? [styles.strong, { color: theme.danger }] : { color: theme.text2 },
          ]}
          accessibilityLabel={t(overdue ? 'schedule.overdueLabel' : 'schedule.dueLabel', {
            when: format(task.dueDate, task.dueTime, today),
          })}
        >
          📅 {format(task.dueDate, task.dueTime, today)}
        </Text>
      )}
      {task.startDate && task.startDate > today && (
        <Text style={muted}>
          {t('schedule.startsOn', { when: format(task.startDate, null, today) })}
        </Text>
      )}
      {task.someday && <Text style={muted}>{t('schedule.someday')}</Text>}
      {task.recurrence && <Text style={muted}>🔁 {repeatText(task.recurrence)}</Text>}
    </>
  );
}

function pickDate(initial: string | null): Promise<string | null> {
  const [y, m, d] = (initial ?? localIsoDate()).split('-').map(Number) as [number, number, number];
  return new Promise((resolve) =>
    DateTimePickerAndroid.open({
      value: new Date(y, m - 1, d),
      mode: 'date',
      onChange: (event, date) => resolve(event.type === 'set' && date ? localIsoDate(date) : null),
    }),
  );
}

function pickTime(initial: string | null): Promise<string | null> {
  const [h, min] = (initial ?? '09:00').split(':').map(Number) as [number, number];
  const value = new Date();
  value.setHours(h, min, 0, 0);
  return new Promise((resolve) =>
    DateTimePickerAndroid.open({
      value,
      mode: 'time',
      is24Hour: true,
      onChange: (event, date) =>
        resolve(
          event.type === 'set' && date
            ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
            : null,
        ),
    }),
  );
}

/** Date, time, start, priority and someday of a task in its detail screen. */
export function ScheduleEditor({
  task,
  onSave,
}: {
  task: TaskDto;
  onSave: (changes: UpdateTaskRequest) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const format = useFormatDue();

  const row = (label: string, value: string | null, onPick: () => void, onClear: () => void) => (
    <View style={styles.row}>
      <Text style={[styles.label, { color: theme.text2 }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? t('schedule.none')}`}
        onPress={onPick}
        style={[styles.value, { borderColor: theme.border, backgroundColor: theme.surface }]}
      >
        <Text style={[styles.valueText, { color: value ? theme.text : theme.text2 }]}>
          {value ?? t('schedule.none')}
        </Text>
      </Pressable>
      {value !== null && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('schedule.clear', { what: label })}
          hitSlop={10}
          onPress={onClear}
        >
          <Text style={[styles.clear, { color: theme.text2 }]}>×</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={styles.group}>
      {row(
        t('schedule.date'),
        task.dueDate ? format(task.dueDate, null) : null,
        () => void pickDate(task.dueDate).then((d) => d && onSave({ dueDate: d })),
        () => onSave({ dueDate: null }),
      )}
      {task.dueDate &&
        row(
          t('schedule.time'),
          task.dueTime,
          () => void pickTime(task.dueTime).then((v) => v && onSave({ dueTime: v })),
          () => onSave({ dueTime: null }),
        )}
      {row(
        t('schedule.start'),
        task.startDate ? format(task.startDate, null) : null,
        () => void pickDate(task.startDate).then((d) => d && onSave({ startDate: d })),
        () => onSave({ startDate: null }),
      )}
      <Text style={[styles.label, { color: theme.text2 }]}>{t('schedule.priority')}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {PRIORITIES.map((p: Priority) => {
          const selected = task.priority === p;
          return (
            <Pressable
              key={p}
              accessibilityRole="radio"
              accessibilityLabel={t(`schedule.priorities.${p}`)}
              accessibilityState={{ checked: selected }}
              onPress={() => onSave({ priority: p })}
              style={[
                styles.chip,
                { borderColor: selected ? theme.accent : theme.border },
                selected && { backgroundColor: theme.accent },
              ]}
            >
              <Text style={[styles.chipText, { color: selected ? theme.onAccent : theme.text }]}>
                {p === 0 ? t('schedule.noPriority') : t(`schedule.priorityShort.${p}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.row}>
        <Text style={[styles.label, styles.grow, { color: theme.text }]}>
          {t('schedule.someday')}
        </Text>
        <Switch
          accessibilityLabel={t('schedule.someday')}
          value={task.someday}
          onValueChange={(someday) => onSave({ someday })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { fontFamily: font.regular, fontSize: 12 },
  strong: { fontFamily: font.semibold },
  group: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  label: { fontFamily: font.regular, fontSize: 14, minWidth: 72 },
  value: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  valueText: { fontFamily: font.regular, fontSize: 16 },
  clear: { fontSize: 22, paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6 },
  chipText: { fontFamily: font.medium, fontSize: 14 },
});
