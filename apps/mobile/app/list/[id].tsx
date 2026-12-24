import type { ListDto, TaskDto, TaskScheduleInput, UpdateTaskRequest } from '@todo/shared';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppState,
  RefreshControl,
  SectionList,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dataErrorKey } from '../../src/i18n/errors';
import { addDays, groupTasks, localIsoDate } from '@todo/shared';
import { isShared, SHARED_REFRESH_MS } from '../../src/lib/sharing';
import { replaceById, splitTasks } from '../../src/lib/tasks';
import { undoQueue } from '../../src/lib/undo';
import { requestSync } from '../../src/notifications';
import { todo } from '../../src/session-context';
import { KeyboardSpacer } from '../../src/ui/keyboard';
import { TextField } from '../../src/ui/field';
import { useListMenu } from '../../src/ui/list-menu';
import { QuickAdd } from '../../src/ui/quick-add';
import { useGroupLabels } from '../../src/ui/schedule';
import { UndoBar, useUndoOffer } from '../../src/ui/undo';
import { Button, ErrorText } from '../../src/ui/components';
import { font, radius, useTheme } from '../../src/ui/theme';
import {
  EmptyState,
  HeaderButton,
  listStyles,
  PromptDialog,
  SectionTitle,
  TaskRow,
} from '../../src/ui/todo';

const SEARCH_DELAY_MS = 300;

export default function ListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const groupLabels = useGroupLabels();
  const [list, setList] = useState<ListDto | null>(null);
  const [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [query, setQuery] = useState('');
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [results, setResults] = useState<TaskDto[] | null>(null);
  // The search bar folds away behind the magnifier in the header.
  const [showSearch, setShowSearch] = useState(false);

  const load = useCallback(() => {
    Promise.all([todo.lists.get(id), todo.tasks.of(id)])
      .then(([loadedList, loadedTasks]) => {
        setList(loadedList);
        setTasks(loadedTasks);
        setError(null);
      })
      .catch((e: unknown) => setError(dataErrorKey(e)))
      .finally(() => setRefreshing(false));
  }, [id]);

  useFocusEffect(load);

  // A shared list shows the others' changes: it reloads every 30 s and on returning to the app.
  const shared = list ? isShared(list) : false;
  useFocusEffect(
    useCallback(() => {
      if (!shared) return;
      const timer = setInterval(load, SHARED_REFRESH_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') load();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [shared, load]),
  );

  // Search runs a moment after the last keystroke; a blank query shows the normal view.
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const timer = setTimeout(() => {
      todo.tasks
        .of(id, { q, includeCompleted })
        .then(setResults)
        .catch((e: unknown) => setError(dataErrorKey(e)));
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [id, query, includeCompleted]);

  const apply = (taskId: string, next: TaskDto | null) => {
    setTasks((prev) => (prev ? replaceById(prev, taskId, next) : prev));
    setResults((prev) => (prev ? replaceById(prev, taskId, next) : prev));
  };

  /** Shows the change at once and reverts it if the server refuses. */
  async function change(
    task: TaskDto,
    changes: Pick<UpdateTaskRequest, 'completed' | 'starred' | 'dueDate'>,
  ) {
    apply(task.id, { ...task, ...changes });
    try {
      apply(task.id, await todo.tasks.update(task.id, changes));
      if ('completed' in changes) requestSync(todo);
      // A recurring task creates (or, when reopened, takes back) its next occurrence.
      if ('completed' in changes && task.recurrence) load();
      if (changes.completed === true) {
        undoQueue.offer(
          t('undo.completed', { title: task.title }),
          () => void change({ ...task, completed: true }, { completed: false }),
        );
      }
    } catch (e) {
      apply(task.id, task);
      setError(dataErrorKey(e));
    }
  }

  async function add(title: string, schedule: TaskScheduleInput, starred: boolean) {
    try {
      let created = await todo.tasks.create(id, title, schedule);
      if (starred) created = await todo.tasks.update(created.id, { starred: true });
      setTasks((prev) => [...(prev ?? []), created]);
      setError(null);
      if (schedule.dueDate) requestSync(todo);
      return true;
    } catch (e) {
      setError(dataErrorKey(e));
      return false;
    }
  }

  /** Swipe «Borrar»: hidden at once, deleted when «Deshacer» expires. */
  function remove(task: TaskDto) {
    undoQueue.offer(t('undo.deleted', { title: task.title }), () => undefined, {
      hiddenTaskId: task.id,
      commit: () => {
        todo.tasks
          .remove(task.id)
          .then(() => requestSync(todo))
          .catch(() => undefined);
      },
    });
  }

  const menu = useListMenu({
    onChange: (saved, refetch) => {
      setList(saved);
      if (refetch && saved.archived) router.back();
    },
    onRename: () => setRenaming(true),
    onDeleted: () => router.back(),
    onLeft: () => router.back(),
    onReset: () => load(),
    onError: setError,
  });

  // A delete waiting in the undo bar hides its task; once committed the task leaves the list.
  const offer = useUndoOffer();
  const hidden = offer?.hiddenTaskId;
  useEffect(
    () =>
      undoQueue.subscribe((_, closed) => {
        if (closed?.how === 'commit' && closed.hiddenTaskId) {
          const gone = closed.hiddenTaskId;
          setTasks((prev) => (prev ? replaceById(prev, gone, null) : prev));
          setResults((prev) => (prev ? replaceById(prev, gone, null) : prev));
        }
      }),
    [],
  );
  const visible = (all: TaskDto[]) => (hidden ? all.filter((x) => x.id !== hidden) : all);

  const searching = query.trim().length > 0;
  const { pending, completed } = splitTasks(visible(tasks ?? []));
  const sections = searching
    ? [{ key: 'results', title: null as string | null, data: visible(results ?? []) }]
    : [
        ...groupTasks(pending, list?.viewMode ?? 'free', groupLabels, localIsoDate()).map((g) => ({
          key: g.key,
          title: g.label,
          data: g.tasks,
        })),
        ...(completed.length > 0
          ? [
              {
                key: 'completed',
                title: `${showCompleted ? '▾' : '▸'} ${t('tasks.completed', { count: completed.length })}`,
                data: showCompleted ? completed : [],
              },
            ]
          : []),
      ];

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
      <Stack.Screen
        options={{
          title: list?.name ?? '',
          headerRight: () =>
            list ? (
              <View style={styles.headerRight}>
                <HeaderButton
                  icon={showSearch ? 'close' : 'search'}
                  label={t(showSearch ? 'tasks.searchClose' : 'tasks.search')}
                  onPress={() => {
                    if (showSearch) {
                      setQuery('');
                      setResults(null);
                    }
                    setShowSearch((v) => !v);
                  }}
                />
                <HeaderButton
                  icon="ellipsis-vertical"
                  label={t('tasks.listOptions')}
                  onPress={() => menu.open(list)}
                />
              </View>
            ) : null,
        }}
      />
      {list?.inbox && !query.trim() && pending.length > 0 && (
        <View style={styles.process}>
          <Button
            title={t('process.start')}
            variant="plain"
            onPress={() => router.push('/process')}
          />
        </View>
      )}
      {(showSearch || searching) && (
        <View style={styles.search}>
          <TextField
            accessibleName={t('tasks.search')}
            icon="search"
            placeholder={t('tasks.searchIn', { name: list?.name ?? '' })}
            hint={t('tasks.searchHint')}
            autoFocus
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              if (!text.trim()) setResults(null);
            }}
            returnKeyType="search"
          />
          {searching && (
            <View style={styles.switchRow}>
              <Text style={{ color: theme.text2 }}>{t('tasks.includeCompleted')}</Text>
              <Switch
                accessibilityLabel={t('tasks.includeCompleted')}
                value={includeCompleted}
                onValueChange={setIncludeCompleted}
              />
            </View>
          )}
        </View>
      )}
      <SectionList
        sections={sections}
        keyExtractor={(task) => task.id}
        contentContainerStyle={listStyles.content}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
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
          !tasks ? undefined : searching ? (
            <EmptyState
              icon="search"
              title={t('tasks.searchEmptyTitle', { query: query.trim() })}
              body={t(
                includeCompleted ? 'tasks.searchEmptyBody' : 'tasks.searchEmptyBodyCompleted',
              )}
            />
          ) : (
            <EmptyState
              icon="checkbox-outline"
              title={t(completed.length > 0 ? 'tasks.allDoneTitle' : 'tasks.emptyTitle')}
              body={t(completed.length > 0 ? 'tasks.allDoneBody' : 'tasks.emptyBody')}
            />
          )
        }
        renderSectionHeader={({ section }) =>
          section.title ? (
            <SectionTitle
              onPress={section.key === 'completed' ? () => setShowCompleted((v) => !v) : undefined}
            >
              {section.title}
            </SectionTitle>
          ) : null
        }
        renderItem={({ item }) => (
          <TaskRow
            task={item}
            onToggle={() => void change(item, { completed: !item.completed })}
            onTomorrow={() => void change(item, { dueDate: addDays(localIsoDate(), 1) })}
            onDelete={() => remove(item)}
            onOpen={() => router.push({ pathname: '/task/[id]', params: { id: item.id } })}
          />
        )}
      />
      {!searching && list && (
        <View style={listStyles.footer}>
          <QuickAdd onAdd={add} />
        </View>
      )}
      {/* The add field (and the search) stay above the keyboard while writing. */}
      <KeyboardSpacer />
      <PromptDialog
        visible={renaming}
        title={t('lists.renameTitle')}
        label={t('lists.name')}
        initial={list?.name ?? ''}
        confirm={t('common.save')}
        onSubmit={async (name) => {
          if (!list) return null;
          try {
            setList(await todo.lists.rename(list.id, name));
            return null;
          } catch (e) {
            return t(dataErrorKey(e));
          }
        }}
        onClose={() => setRenaming(false)}
      />
      {menu.dialogs}
      <UndoBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  process: { paddingHorizontal: 16, paddingTop: 8, alignItems: 'flex-start' },
  searchInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: font.regular,
    fontSize: 16,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
