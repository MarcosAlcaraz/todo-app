import {
  activeAssigneeFilter,
  addDays,
  groupTasks,
  localIsoDate,
  losesDataAsSubtask,
  matchesAssignee,
  otherAssignees,
  positionBefore,
  type AssigneeFilter,
  type DropTarget,
  type ListDto,
  type SubtaskDto,
  type TaskDto,
  type TaskScheduleInput,
  type UpdateTaskRequest,
  shortTitle,
} from '@todo/shared';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Alert,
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
import { isShared, SHARED_REFRESH_MS } from '../../src/lib/sharing';
import {
  dropRows,
  ROW_STEPS,
  stepTarget,
  taskItem,
  withSubtasks,
  type ListItem,
} from '../../src/lib/task-rows';
import { byPosition, replaceById, splitTasks } from '../../src/lib/tasks';
import { undoQueue } from '../../src/lib/undo';
import { requestSync } from '../../src/notifications';
import { todo, useSession } from '../../src/session-context';
import { readShowSubtasks, saveShowSubtasks } from '../../src/show-subtasks';
import { AssigneeFilterBar } from '../../src/ui/assignee-filter';
import { KeyboardSpacer } from '../../src/ui/keyboard';
import { TextField } from '../../src/ui/field';
import { useListMenu } from '../../src/ui/list-menu';
import { QuickAdd } from '../../src/ui/quick-add';
import { DragRow, RowDragFrame, useRowDrag } from '../../src/ui/row-drag';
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
  SubtaskRow,
  TaskRow,
  type RowMoves,
} from '../../src/ui/todo';

const SEARCH_DELAY_MS = 300;
const STEP_LABELS = {
  up: 'tasks.moveUp',
  down: 'tasks.moveDown',
  nest: 'tasks.nest',
  promote: 'tasks.promote',
} as const;

export default function ListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const groupLabels = useGroupLabels();
  const [list, setList] = useState<ListDto | null>(null);
  const [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const { state: session } = useSession();
  const myId = session.status === 'signedIn' ? session.user.id : undefined;
  const [chosenFilter, setChosenFilter] = useState<AssigneeFilter>('all');
  const [subtasks, setSubtasks] = useState<SubtaskDto[]>([]);
  const [showSubtasks, setShowSubtasks] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [query, setQuery] = useState('');
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [results, setResults] = useState<TaskDto[] | null>(null);
  // The search bar folds away behind the magnifier in the header.
  const [showSearch, setShowSearch] = useState(false);

  const shared = list ? isShared(list) : false;
  const others = otherAssignees(tasks ?? [], myId);
  const filter = shared ? activeAssigneeFilter(chosenFilter, others, myId) : 'all';

  const load = useCallback(async () => {
    const show = await readShowSubtasks();
    setShowSubtasks(show);
    try {
      const [loadedList, loadedTasks, loadedSubtasks] = await Promise.all([
        todo.lists.get(id),
        todo.tasks.of(id),
        // A server older than the app does not know this route: the list still opens without them.
        show ? todo.subtasks.ofList(id).catch(() => null) : [],
      ]);
      setList(loadedList);
      setTasks(loadedTasks);
      if (loadedSubtasks) setSubtasks(loadedSubtasks);
      setError(null);
    } catch (e) {
      setError(dataErrorKey(e));
    } finally {
      setRefreshing(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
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
      if ('completed' in changes && task.recurrence) void load();
      if (changes.completed === true) {
        undoQueue.offer(
          t('undo.completed', { title: shortTitle(task.title) }),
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
      // A task just added is never hidden by the filter.
      if (!matchesAssignee(created, filter)) setChosenFilter('all');
      setError(null);
      if (schedule.dueDate) requestSync(todo);
      return true;
    } catch (e) {
      setError(dataErrorKey(e));
      return false;
    }
  }

  async function toggleSubtask(subtask: SubtaskDto) {
    const apply = (next: SubtaskDto) => {
      setSubtasks((prev) => replaceById(prev, next.id, next));
      // The counter of its task goes along.
      const step = next.completed ? 1 : -1;
      setTasks(
        (prev) =>
          prev?.map((x) =>
            x.id === next.taskId ? { ...x, subtaskDone: x.subtaskDone + step } : x,
          ) ?? prev,
      );
    };
    const changed = { ...subtask, completed: !subtask.completed };
    apply(changed);
    try {
      await todo.subtasks.update(subtask.id, { completed: changed.completed });
    } catch (e) {
      apply(subtask);
      setError(dataErrorKey(e));
    }
  }

  /** Swipe «Borrar»: hidden at once, deleted when «Deshacer» expires. */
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

  const menu = useListMenu({
    onChange: (saved, refetch) => {
      setList(saved);
      if (refetch && saved.archived) router.back();
    },
    onRename: () => setRenaming(true),
    onDeleted: () => router.back(),
    onLeft: () => router.back(),
    onReset: () => void load(),
    onError: setError,
    extra: {
      key: 'subtasks',
      label: t(showSubtasks ? 'tasks.hideSubtasks' : 'tasks.showSubtasks'),
      icon: 'git-branch-outline',
      onPick: () => {
        setShowSubtasks(!showSubtasks);
        void saveShowSubtasks(!showSubtasks).then(load, load);
      },
    },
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
  const visible = (all: TaskDto[]) =>
    all.filter((x) => x.id !== hidden && matchesAssignee(x, filter));

  const searching = query.trim().length > 0;
  const { pending, completed } = splitTasks(visible(tasks ?? []));
  const shownSubtasks = showSubtasks ? subtasks : [];
  const viewMode = list?.viewMode ?? 'free';
  const sections: { key: string; title: string | null; data: ListItem[] }[] = searching
    ? [{ key: 'results', title: null, data: visible(results ?? []).map(taskItem) }]
    : [
        ...groupTasks(pending, viewMode, groupLabels, localIsoDate()).map((g) => ({
          key: g.key,
          title: g.label,
          data: withSubtasks(g.tasks, shownSubtasks),
        })),
        ...(completed.length > 0
          ? [
              {
                key: 'completed',
                title: `${showCompleted ? '▾' : '▸'} ${t('tasks.completed', { count: completed.length })}`,
                data: showCompleted ? completed.map(taskItem) : [],
              },
            ]
          : []),
      ];

  // Only the list's own order can be changed by hand; the other views sort by themselves.
  const canMove = viewMode === 'free' && !searching;
  const rows = canMove ? dropRows(withSubtasks(pending, shownSubtasks)) : [];
  const titleOf = (rowId: string) =>
    tasks?.find((x) => x.id === rowId)?.title ?? subtasks.find((x) => x.id === rowId)?.title ?? '';

  const describe = (rowId: string, target: DropTarget) => {
    const title = titleOf(rowId);
    if (target.level === 'subtask') {
      return t('tasks.dropAsSubtask', { title, parent: titleOf(target.parentId) });
    }
    return target.beforeId
      ? t('tasks.dropBefore', { title, next: titleOf(target.beforeId) })
      : t('tasks.dropLast', { title });
  };

  /** Changes of level and of subtasks: the list is read again once the server has done them. */
  async function changeLevel(action: () => Promise<unknown>) {
    try {
      await action();
      await load();
      return true;
    } catch (e) {
      setError(dataErrorKey(e));
      return false;
    }
  }

  async function nest(task: TaskDto, parentId: string, beforeId: string | null) {
    const done = await changeLevel(() => todo.tasks.nest(task.id, { parentId, beforeId }));
    // Its reminder went away with the task.
    if (done) requestSync(todo);
    return done;
  }

  /** The new order shows at once and goes back if the server refuses. */
  async function reorder(task: TaskDto, beforeId: string | null) {
    const position = positionBefore([...(tasks ?? [])].sort(byPosition), task.id, beforeId);
    const place = (at: string) =>
      setTasks((prev) => prev?.map((x) => (x.id === task.id ? { ...x, position: at } : x)) ?? prev);
    place(position);
    try {
      place((await todo.tasks.move(task.id, beforeId)).position);
      return true;
    } catch (e) {
      place(task.position);
      setError(dataErrorKey(e));
      return false;
    }
  }

  /** Where a row was dropped, or sent with an accessibility action. */
  async function moveRow(rowId: string, target: DropTarget, announce = false) {
    const message = describe(rowId, target);
    const say = (done: boolean) => {
      if (done && announce) AccessibilityInfo.announceForAccessibility(message);
    };
    const { beforeId } = target;
    const task = pending.find((x) => x.id === rowId);
    if (!task) {
      say(
        await changeLevel(() =>
          target.level === 'subtask'
            ? todo.subtasks.move(rowId, { taskId: target.parentId, beforeId })
            : todo.subtasks.promote(rowId, { beforeId }),
        ),
      );
    } else if (target.level === 'task') {
      say(await reorder(task, beforeId));
    } else if (losesDataAsSubtask(task)) {
      const { parentId } = target;
      Alert.alert(
        t('tasks.nestTitle'),
        t('tasks.nestBody', { title: task.title, parent: titleOf(parentId) }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('tasks.nestConfirm'),
            style: 'destructive',
            onPress: () => void nest(task, parentId, beforeId).then(say),
          },
        ],
      );
    } else say(await nest(task, target.parentId, beforeId));
  }

  const drag = useRowDrag({
    rows,
    enabled: canMove,
    onDrop: (rowId, target) => void moveRow(rowId, target),
  });
  const {
    isActive: isDragging,
    lift,
    letGo,
    setList: setListNode,
    onScroll,
    onContentSizeChange,
  } = drag.controller;

  // A shared list shows the others' changes: it reloads every 30 s and on returning to the app.
  useFocusEffect(
    useCallback(() => {
      if (!shared) return;
      // Never under a row being dragged: the list would change under the finger.
      const refresh = () => {
        if (!isDragging()) void load();
      };
      const timer = setInterval(refresh, SHARED_REFRESH_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [shared, load, isDragging]),
  );

  const movesOf = (item: ListItem): RowMoves => ({
    onLift: () => lift(item.id),
    onLetGo: letGo,
    steps: ROW_STEPS.flatMap((step) => {
      const target = stepTarget(rows, item.id, step);
      return target
        ? [
            {
              name: step,
              label: t(STEP_LABELS[step]),
              onPress: () => void moveRow(item.id, target, true),
            },
          ]
        : [];
    }),
  });

  const openTask = (taskId: string) =>
    router.push({ pathname: '/task/[id]', params: { id: taskId } });

  const renderRow = (item: ListItem, moves?: RowMoves) =>
    item.kind === 'subtask' ? (
      <SubtaskRow
        subtask={item.subtask}
        taskTitle={item.task.title}
        onToggle={() => void toggleSubtask(item.subtask)}
        onOpen={() => openTask(item.task.id)}
        moves={moves}
      />
    ) : (
      <TaskRow
        task={item.task}
        onToggle={() => void change(item.task, { completed: !item.task.completed })}
        onTomorrow={() => void change(item.task, { dueDate: addDays(localIsoDate(), 1) })}
        onDelete={() => remove(item.task)}
        onOpen={() => openTask(item.id)}
        moves={moves}
      />
    );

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
      {shared && (
        <AssigneeFilterBar value={filter} myId={myId} others={others} onChange={setChosenFilter} />
      )}
      <RowDragFrame drag={drag} title={drag.state ? titleOf(drag.state.id) : ''}>
        <SectionList
          ref={setListNode}
          sections={sections}
          keyExtractor={(item) => item.id}
          // While dragging the list only scrolls by itself, near its edges.
          scrollEnabled={!drag.state}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onContentSizeChange={onContentSizeChange}
          contentContainerStyle={listStyles.content}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              enabled={!drag.state}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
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
            ) : filter !== 'all' ? (
              <EmptyState
                icon="person-outline"
                title={t('assign.filterEmpty')}
                body={t('assign.filterEmptyBody')}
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
                onPress={
                  section.key === 'completed' ? () => setShowCompleted((v) => !v) : undefined
                }
              >
                {section.title}
              </SectionTitle>
            ) : null
          }
          renderItem={({ item, section }) =>
            canMove && section.key !== 'completed' ? (
              <DragRow drag={drag} id={item.id}>
                {renderRow(item, movesOf(item))}
              </DragRow>
            ) : (
              renderRow(item)
            )
          }
        />
      </RowDragFrame>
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
