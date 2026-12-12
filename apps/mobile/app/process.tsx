import { addDays, localIsoDate, PRIORITIES, type ListDto, type TaskDto } from '@todo/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dataErrorKey } from '../src/i18n/errors';
import { requestSync } from '../src/notifications';
import { todo } from '../src/session-context';
import { Body, Button, ErrorText } from '../src/ui/components';
import { ScheduleMeta } from '../src/ui/schedule';
import { font, radius, useTheme } from '../src/ui/theme';
import { ChoiceDialog } from '../src/ui/todo';

/** One inbox task at a time: date, someday, priority, move, complete, delete or skip. */
export default function ProcessInboxScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [queue, setQueue] = useState<TaskDto[] | null>(null);
  const [lists, setLists] = useState<ListDto[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<'move' | 'priority' | null>(null);

  useEffect(() => {
    let alive = true;
    todo.lists
      .all()
      .then(async (all) => {
        const inbox = all.find((l) => l.inbox);
        const tasks = inbox ? await todo.tasks.of(inbox.id) : [];
        if (!alive) return;
        setLists(all.filter((l) => !l.inbox && !l.archived));
        setQueue(tasks.filter((x) => !x.completed));
      })
      .catch((e: unknown) => alive && setError(dataErrorKey(e)));
    return () => {
      alive = false;
    };
  }, []);

  const task = queue?.[index];
  const today = localIsoDate();

  async function act(action: () => Promise<TaskDto | void>, advance = true) {
    try {
      const saved = await action();
      if (saved) setQueue((prev) => (prev ?? []).map((x) => (x.id === saved.id ? saved : x)));
      requestSync(todo);
      setError(null);
      if (advance) setIndex((i) => i + 1);
    } catch (e) {
      setError(dataErrorKey(e));
    }
  }
  const update = (changes: Parameters<typeof todo.tasks.update>[1], advance = true) =>
    task && act(() => todo.tasks.update(task.id, changes), advance);

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={styles.content}>
        {error && <ErrorText>{t(error)}</ErrorText>}
        {queue && !task && (
          <>
            <Body>{t('process.done')}</Body>
            <Button title={t('process.back')} onPress={() => router.back()} />
          </>
        )}
        {task && (
          <>
            <Body muted>{t('process.progress', { n: index + 1, total: queue!.length })}</Body>
            <View
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Text style={[styles.title, { color: theme.text }]}>{task.title}</Text>
              {task.notes ? <Body muted>{task.notes}</Body> : null}
              <View style={styles.meta}>
                <ScheduleMeta task={task} />
              </View>
            </View>
            <Text style={[styles.label, { color: theme.text2 }]}>{t('process.when')}</Text>
            <View style={styles.row}>
              <Button title={t('schedule.today')} onPress={() => void update({ dueDate: today })} />
              <Button
                title={t('schedule.tomorrow')}
                onPress={() => void update({ dueDate: addDays(today, 1) })}
              />
              <Button
                title={t('process.nextWeek')}
                onPress={() => void update({ dueDate: addDays(today, 7) })}
              />
              <Button
                title={t('schedule.someday')}
                onPress={() => void update({ someday: true })}
              />
            </View>
            <View style={styles.row}>
              <Button
                title={t('schedule.priority')}
                variant="plain"
                onPress={() => setPicking('priority')}
              />
              {lists.length > 0 && (
                <Button
                  title={t('process.move')}
                  variant="plain"
                  onPress={() => setPicking('move')}
                />
              )}
            </View>
            <View style={styles.row}>
              <Button
                title={t('process.complete')}
                variant="plain"
                onPress={() => void update({ completed: true })}
              />
              <Button
                title={t('process.delete')}
                variant="plain"
                onPress={() => void act(() => todo.tasks.remove(task.id))}
              />
              <Button
                title={t('process.skip')}
                variant="plain"
                onPress={() => setIndex((i) => i + 1)}
              />
            </View>
          </>
        )}
      </ScrollView>
      <ChoiceDialog
        visible={picking === 'priority'}
        title={t('schedule.priority')}
        options={PRIORITIES.map((p) => ({ key: String(p), label: t(`schedule.priorities.${p}`) }))}
        onPick={(key) => void update({ priority: Number(key) as TaskDto['priority'] }, false)}
        onClose={() => setPicking(null)}
      />
      <ChoiceDialog
        visible={picking === 'move'}
        title={t('process.move')}
        options={lists.map((l) => ({ key: l.id, label: l.name }))}
        onPick={(listId) => void update({ listId })}
        onClose={() => setPicking(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: 18, gap: 8 },
  title: { fontFamily: font.semibold, fontSize: 20 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  label: { fontFamily: font.medium, fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
