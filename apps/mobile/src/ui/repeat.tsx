import { MAX_RECURRENCE_INTERVAL, weekdayNames, type Recurrence, type TaskDto } from '@todo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFormatRecurrence } from './schedule';
import { font, radius, useTheme } from './theme';
import { ChoiceDialog } from './todo';

const PRESETS: { key: string; rule: Recurrence | null }[] = [
  { key: 'never', rule: null },
  { key: 'day', rule: { unit: 'day', interval: 1, weekdays: [] } },
  { key: 'weekdays', rule: { unit: 'week', interval: 1, weekdays: [1, 2, 3, 4, 5] } },
  { key: 'week', rule: { unit: 'week', interval: 1, weekdays: [] } },
  { key: 'month', rule: { unit: 'month', interval: 1, weekdays: [] } },
  { key: 'year', rule: { unit: 'year', interval: 1, weekdays: [] } },
];

/** Repeat rule: a preset, then «every N» and the weekdays of weekly rules. Needs a date. */
export function RepeatEditor({
  task,
  onSave,
}: {
  task: TaskDto;
  onSave: (rule: Recurrence | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const describe = useFormatRecurrence();
  const [picking, setPicking] = useState(false);
  const rule = task.recurrence;
  const names = weekdayNames(i18n.language, 'narrow');
  const label = t('repeat.label');
  const value = rule ? describe(rule) : t('repeat.never');

  return (
    <View style={styles.group}>
      <View style={styles.row}>
        <Text style={[styles.label, { color: theme.text2 }]}>{label}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${task.dueDate ? value : t('repeat.needsDate')}`}
          accessibilityState={{ disabled: !task.dueDate }}
          disabled={!task.dueDate}
          onPress={() => setPicking(true)}
          style={[
            styles.value,
            { borderColor: theme.border, backgroundColor: theme.surface },
            !task.dueDate && { opacity: 0.5 },
          ]}
        >
          <Text style={[styles.valueText, { color: rule ? theme.text : theme.text2 }]}>
            {task.dueDate ? value : t('repeat.needsDate')}
          </Text>
        </Pressable>
      </View>
      {rule && (
        <View style={styles.row}>
          <Text style={[styles.label, { color: theme.text2 }]}>{t('repeat.interval')}</Text>
          <Stepper
            value={rule.interval}
            label={t('repeat.interval')}
            onChange={(interval) => onSave({ ...rule, interval })}
          />
        </View>
      )}
      {rule?.unit === 'week' && (
        <View style={styles.chips}>
          {names.map((name, i) => {
            const day = i + 1;
            const on = rule.weekdays.includes(day);
            return (
              <Pressable
                key={day}
                accessibilityRole="checkbox"
                accessibilityLabel={weekdayNames(i18n.language, 'short')[i]}
                accessibilityState={{ checked: on }}
                onPress={() =>
                  onSave({
                    ...rule,
                    weekdays: on
                      ? rule.weekdays.filter((d) => d !== day)
                      : [...rule.weekdays, day].sort((a, b) => a - b),
                  })
                }
                style={[
                  styles.day,
                  { borderColor: on ? theme.accent : theme.border },
                  on && { backgroundColor: theme.accent },
                ]}
              >
                <Text style={[styles.chipText, { color: on ? theme.onAccent : theme.text }]}>
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <ChoiceDialog
        visible={picking}
        title={label}
        options={PRESETS.map((p) => ({
          key: p.key,
          label:
            p.key === 'weekdays'
              ? t('repeat.weekdaysPreset')
              : p.rule
                ? describe(p.rule)
                : t('repeat.never'),
        }))}
        onPick={(key) => onSave(PRESETS.find((p) => p.key === key)?.rule ?? null)}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

function Stepper({
  value,
  label,
  onChange,
}: {
  value: number;
  label: string;
  onChange: (value: number) => void;
}) {
  const theme = useTheme();
  const button = (delta: number, text: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${text}`}
      disabled={value + delta < 1 || value + delta > MAX_RECURRENCE_INTERVAL}
      hitSlop={8}
      onPress={() => onChange(value + delta)}
      style={[styles.stepButton, { borderColor: theme.border }]}
    >
      <Text style={[styles.valueText, { color: theme.accent }]}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={styles.row} accessibilityValue={{ now: value }}>
      {button(-1, '−')}
      <Text style={[styles.valueText, styles.stepValue, { color: theme.text }]}>{value}</Text>
      {button(1, '+')}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontFamily: font.regular, fontSize: 14, minWidth: 72 },
  value: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  valueText: { fontFamily: font.regular, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipText: { fontFamily: font.medium, fontSize: 14 },
  day: {
    width: 38,
    height: 38,
    borderWidth: 1,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepButton: {
    width: 40,
    height: 40,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { minWidth: 32, textAlign: 'center' },
});
