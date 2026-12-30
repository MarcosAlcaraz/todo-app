import {
  addDays,
  localIsoDate,
  TASK_VIEW_KINDS,
  UPCOMING_DAYS,
  type ListDto,
  type TaskDto,
  type TaskViewKind,
  shortTitle,
} from '@todo/shared';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, SectionList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dataErrorKey } from '../../src/i18n/errors';
import { replaceById } from '../../src/lib/tasks';
import { undoQueue } from '../../src/lib/undo';
import { viewSections } from '../../src/lib/views';
import { requestSync } from '../../src/notifications';
import { todo } from '../../src/session-context';
import { Button, ErrorText } from '../../src/ui/components';
import { VIEW_ICONS } from '../../src/ui/view-icons';
import { useTheme } from '../../src/ui/theme';
import { EmptyState, listStyles, SectionTitle, TaskRow } from '../../src/ui/todo';
import { UndoBar, useUndoOffer } from '../../src/ui/undo';

const PAGE = 50;

/** Today, Upcoming or Completed across every active list. */
export default function ViewScreen() {
  const { kind: raw } = useLocalSearchParams<{ kind: string }>();
  const kind: TaskViewKind = TASK_VIEW_KINDS.find((k) => k === raw) ?? 'today';
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const [lists, setLists] = useState<ListDto[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const today = localIsoDate();

  const page = useCallback(
    (before?: string) =>
      todo.views.get(
        kind,
        kind === 'completed'
          ? { limit: PAGE, before }
          : { today, ...(kind === 'upcoming' && { days: UPCOMING_DAYS }) },
      ),
    [kind, today],
  );

  const load = useCallback(() => {
    Promise.all([page(), todo.lists.all()])
      .then(([loaded, allLists]) => {
        setTasks(loaded);
        setLists(allLists);
        setMore(kind === 'completed' && loaded.length === PAGE);
        setError(null);
      })
      .catch((e: unknown) => setError(dataErrorKey(e)))
      .finally(() => setRefreshing(false));
  }, [page, kind]);
  useFocusEffect(load);

  // A delete waiting in the undo bar hides its task; once committed it leaves the view.
  const offer = useUndoOffer();
  const hidden = offer?.hiddenTaskId;
  useEffect(
    () =>
      undoQueue.subscribe((_, closed) => {
        if (closed?.how === 'commit' && closed.hiddenTaskId) {
          const gone = closed.hiddenTaskId;
          setTasks((prev) => (prev ? replaceById(prev, gone, null) : prev));
        }
      }),
    [],
  );

  function remove(task: TaskDto) {
    undoQueue.offer(t('undo.deleted', { title: shortTitle(task.title) }), () => undefined, {
      hiddenTaskId: task.id,
      commit: () => {
        todo.tasks
          .remove(task.id)
          .then(() => requestSync(todo))
          .catch(() => undefined);
      },
    });
  }

  async function change(
    task: TaskDto,
    changes: { completed?: boolean; starred?: boolean; dueDate?: string },
  ) {
    setTasks((prev) => (prev ? replaceById(prev, task.id, { ...task, ...changes }) : prev));
    try {
      const saved = await todo.tasks.update(task.id, changes);
      setTasks((prev) => (prev ? replaceById(prev, task.id, saved) : prev));
      if ('completed' in changes) requestSync(todo);
      if ('completed' in changes && task.recurrence) load();
      // «Mañana» from Today: the task leaves the view.
      if (changes.dueDate && kind === 'today') load();
      if (changes.completed === true) {
        undoQueue.offer(
          t('undo.completed', { title: shortTitle(task.title) }),
          () => void change({ ...task, completed: true }, { completed: false }),
        );
      }
    } catch (e) {
      setTasks((prev) => (prev ? replaceById(prev, task.id, task) : prev));
      setError(dataErrorKey(e));
    }
  }

  const sections = viewSections(
    kind,
    (tasks ?? []).filter((x) => x.id !== hidden),
    today,
    {
      overdue: t('schedule.groups.overdue'),
      today: t('schedule.today'),
      tomorrow: t('schedule.tomorrow'),
    },
    i18n.language,
    (id) => lists.find((l) => l.id === id)?.name ?? '',
  );
  const listName = (id: string) => lists.find((l) => l.id === id)?.name ?? '';

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
      <Stack.Screen options={{ title: t(`views.${kind}`) }} />
      <SectionList
        sections={sections}
        keyExtractor={(task) => task.id}
        contentContainerStyle={listStyles.content}
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        ListHeaderComponent={error ? <ErrorText>{t(error)}</ErrorText> : undefined}
        ListEmptyComponent={
          tasks ? (
            <EmptyState
              icon={VIEW_ICONS[kind]}
              title={t(`views.empty.${kind}`)}
              body={t(`views.emptyBody.${kind}`)}
              action={{ label: t('views.goToLists'), onPress: () => router.back() }}
            />
          ) : undefined
        }
        renderSectionHeader={({ section }) =>
          section.title ? <SectionTitle>{section.title}</SectionTitle> : null
        }
        renderItem={({ item }) => (
          <TaskRow
            task={item}
            listName={listName(item.listId)}
            onToggle={() => void change(item, { completed: !item.completed })}
            onTomorrow={
              kind === 'completed'
                ? undefined
                : () => void change(item, { dueDate: addDays(today, 1) })
            }
            onDelete={() => remove(item)}
            onOpen={() => router.push({ pathname: '/task/[id]', params: { id: item.id } })}
          />
        )}
        ListFooterComponent={
          more ? (
            <View style={{ paddingVertical: 8 }}>
              <Button
                title={t('views.more')}
                variant="plain"
                onPress={() => {
                  const last = tasks?.[tasks.length - 1]?.completedAt ?? undefined;
                  void page(last).then(
                    (next) => {
                      setTasks((prev) => [...(prev ?? []), ...next]);
                      setMore(next.length === PAGE);
                    },
                    (e: unknown) => setError(dataErrorKey(e)),
                  );
                }}
              />
            </View>
          ) : undefined
        }
      />
      <UndoBar />
    </SafeAreaView>
  );
}
