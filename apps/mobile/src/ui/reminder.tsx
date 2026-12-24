import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { REMINDER_OFFSETS, type SetReminderRequest, type TaskDto } from '@todo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { dataErrorKey } from '../i18n/errors';
import {
  combineDayAndTime,
  deviceTimeZone,
  formatReminder,
  reminderRequest,
} from '../lib/reminders';
import { uses24h } from '../clock';
import { askNotificationPermission, requestSync } from '../notifications';
import { todo } from '../session-context';
import { ActionRow } from './action-row';
import { Body, Button, ErrorText } from './components';
import { font, radius, useTheme } from './theme';

/** Opens the system date picker, then the time picker; resolves null if either is dismissed. */
function pickDateTime(initial: Date): Promise<Date | null> {
  return new Promise((resolve) => {
    DateTimePickerAndroid.open({
      value: initial,
      mode: 'date',
      minimumDate: new Date(),
      onChange: (event, day) => {
        if (event.type !== 'set' || !day) return resolve(null);
        DateTimePickerAndroid.open({
          value: initial,
          mode: 'time',
          is24Hour: uses24h(),
          onChange: (timeEvent, time) =>
            resolve(timeEvent.type === 'set' && time ? combineDayAndTime(day, time) : null),
        });
      },
    });
  });
}

/** Default suggestion: the next full hour (at least 30 minutes away). */
function nextSlot() {
  const date = new Date(Date.now() + 30 * 60_000);
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return date;
}

/** Reminder of a task: shows it, and sets, changes or removes it on the server. */
export function ReminderSection({
  task,
  onChange,
}: {
  task: TaskDto;
  onChange: (task: TaskDto) => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const offset = useOffsetLabel();
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const reminder = task.reminder;
  const when = reminder ? formatReminder(reminder.remindAt, i18n.language, uses24h()) : '';
  const pending = reminder?.status === 'pending';

  async function pick() {
    const current = pending && reminder ? new Date(reminder.remindAt) : nextSlot();
    const at = await pickDateTime(current);
    if (!at) return;
    if (at.getTime() <= Date.now()) return setError('reminders.past');
    await store(reminderRequest(at, deviceTimeZone()));
  }

  async function store(request: SetReminderRequest) {
    setBusy(true);
    try {
      onChange(await todo.reminders.set(task.id, request));
      setError(null);
      setDenied(!(await askNotificationPermission()));
      requestSync(todo);
    } catch (e) {
      setError(dataErrorKey(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await todo.reminders.remove(task.id);
      onChange({ ...task, reminder: null });
      setError(null);
      requestSync(todo);
    } catch (e) {
      setError(dataErrorKey(e));
    } finally {
      setBusy(false);
    }
  }

  if (task.completed) return <Body muted>{t('reminders.completed')}</Body>;

  return (
    <View style={{ gap: 8 }}>
      <ActionRow
        icon={pending ? 'notifications' : 'notifications-outline'}
        label={t('reminders.title')}
        value={pending ? when : null}
        addLabel={t('reminders.add')}
        hint={t(task.dueDate ? 'reminders.hintWithDate' : 'reminders.hint')}
        disabled={busy}
        onPress={() => void pick()}
        onClear={() => void remove()}
        clearLabel={t('reminders.remove')}
      />
      {reminder?.status === 'sent' && <Body muted>{t('reminders.sent', { when })}</Body>}
      {reminder?.status === 'missed' && <Body muted>{t('reminders.missed', { when })}</Body>}
      {error && <ErrorText>{t(error)}</ErrorText>}
      {denied && (
        <>
          <ErrorText>{t('reminders.denied')}</ErrorText>
          <Button
            title={t('reminders.openSettings')}
            variant="plain"
            onPress={() => void Linking.openSettings()}
          />
        </>
      )}
      {task.dueDate && (
        <View style={styles.chips} accessibilityLabel={t('reminders.relative')}>
          {REMINDER_OFFSETS.map((minutes) => {
            const selected = reminder?.beforeDue === minutes && pending;
            return (
              <Pressable
                key={minutes}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: busy }}
                disabled={busy}
                onPress={() => void store({ beforeDue: minutes, timeZone: deviceTimeZone() })}
                style={[
                  styles.chip,
                  { borderColor: selected ? theme.accent : theme.border },
                  selected && { backgroundColor: theme.accent },
                ]}
              >
                <Text style={[styles.chipText, { color: selected ? theme.onAccent : theme.text }]}>
                  {offset(minutes)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {reminder?.beforeDue != null && (
        <Body muted>{t('reminders.followsDate', { offset: offset(reminder.beforeDue) })}</Body>
      )}
    </View>
  );
}

/** «When due», «15 min before», «1 h before», «1 day before»… */
export function useOffsetLabel() {
  const { t } = useTranslation();
  return (minutes: number) => {
    if (minutes === 0) return t('reminders.atDue');
    if (minutes % 1440 === 0) return t('reminders.daysBefore', { count: minutes / 1440 });
    if (minutes % 60 === 0) return t('reminders.hoursBefore', { count: minutes / 60 });
    return t('reminders.minutesBefore', { count: minutes });
  };
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6 },
  chipText: { fontFamily: font.medium, fontSize: 14 },
});
