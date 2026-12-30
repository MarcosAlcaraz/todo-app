import { useDraggable, type DragEndEvent } from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  groupTasks,
  initialsOf,
  localIsoDate,
  TASK_TITLE_MAX,
  type ListDto,
  type ListViewMode,
  type TaskDto,
} from '@todo/shared';
import {
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { api } from '../../api/client';
import { GrowingField } from './GrowingField';
import { byPosition, mergeById } from './order';
import { ScheduleChips } from './ScheduleSection';
import { TagChip } from './TaskDetail';
import { useTaskDragHandlers } from './TaskDnd';
import { TaskModal } from './TaskModal';
import { useUndo } from './UndoToast';

const KEY_DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/**
 * A key strictly between `a` and `b` (`b = null` means no upper bound), never ending in `0`.
 * Only used for the optimistic order while a move is in flight: the API's answer replaces it.
 */
function keyBetween(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? KEY_DIGITS[0]) === b[n]) n++;
    if (n > 0) return b.slice(0, n) + keyBetween(a.slice(n), b.slice(n));
  }
  const lo = a ? KEY_DIGITS.indexOf(a[0]!) : 0;
  const hi = b !== null ? KEY_DIGITS.indexOf(b[0]!) : KEY_DIGITS.length;
  if (hi - lo > 1) return KEY_DIGITS[Math.round((lo + hi) / 2)]!;
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return KEY_DIGITS[lo]! + keyBetween(a.slice(1), null);
}

/** Drag bindings handed to a task row: the row listens for pointer/touch, the handle for keys. */
interface DragBindings {
  setNodeRef: (node: HTMLElement | null) => void;
  setActivatorNodeRef: (node: HTMLElement | null) => void;
  style: CSSProperties;
  rowProps: Record<string, unknown>;
  handleProps: Record<string, unknown>;
  /** Grouped views do not reorder: their handle only drags the task to another list. */
  toListOnly?: boolean;
}

/** A row of a grouped view: it can only be dragged to a list of the sidebar (drag-to-list). */
function DraggableRow({
  id,
  children,
}: {
  id: string;
  children: (drag: DragBindings) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } =
    useDraggable({ id });
  return children({
    setNodeRef,
    setActivatorNodeRef,
    style: {
      transform: CSS.Translate.toString(transform),
      ...(isDragging && { opacity: 0.6, position: 'relative', zIndex: 1 }),
    },
    rowProps: listeners ?? {},
    handleProps: attributes as unknown as Record<string, unknown>,
    toListOnly: true,
  });
}

function SortableRow({
  id,
  children,
}: {
  id: string;
  children: (drag: DragBindings) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return children({
    setNodeRef,
    setActivatorNodeRef,
    style: {
      transform: CSS.Transform.toString(transform),
      transition,
      ...(isDragging && { opacity: 0.6, position: 'relative', zIndex: 1 }),
    },
    rowProps: listeners ?? {},
    handleProps: attributes as unknown as Record<string, unknown>,
  });
}

interface TasksPanelProps {
  listId: string;
  listName: string;
  viewMode?: ListViewMode;
  /** Receives the list returned by the API after the grouping mode was saved. */
  onViewModeChange?: (list: ListDto) => void;
  /** All the user's lists; feeds the «Mover a» selector of the task detail. */
  lists?: ListDto[];
  /** Progress of the open list (tasks, completed) whenever its loaded tasks change. */
  onProgress?: (taskCount: number, doneCount: number) => void;
}

const SEARCH_DELAY_MS = 250;
/** How often an open shared list reloads to show other people's changes. */
const SHARED_REFRESH_MS = 30_000;

/** Tasks of one open list: add field, pending items and the collapsible Completed group. */
export function TasksPanel({
  listId,
  listName,
  viewMode = 'free',
  onViewModeChange,
  lists = [],
  onProgress,
}: TasksPanelProps) {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState<TaskDto[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [expanded, setExpanded] = useState(true);
  const [query, setQuery] = useState('');
  const [includeCompleted, setIncludeCompleted] = useState(false);
  // Search results live apart from `tasks`, so clearing the search restores the list untouched.
  const [results, setResults] = useState<TaskDto[] | null>(null);
  const searchText = query.trim();
  const searching = searchText !== '';
  // `undefined` = the user has not chosen yet, so a `?task=<id>` link may open its task.
  const [chosenId, setEditingId] = useState<string | null | undefined>(undefined);
  const groupId = useId();
  // A tapped notification links to `?task=<id>`: open that task once it has loaded (D-017).
  const wantedTask = searchParams.get('task');
  const linkedId = tasks?.some((x) => x.id === wantedTask) ? wantedTask : null;
  const editingId = chosenId === undefined ? linkedId : chosenId;
  const { offer, toast } = useUndo();

  const taskCount = tasks?.length;
  const doneCount = tasks?.filter((x) => x.completed).length;
  useEffect(() => {
    if (taskCount !== undefined && doneCount !== undefined) onProgress?.(taskCount, doneCount);
  }, [taskCount, doneCount, onProgress]);

  useEffect(() => {
    let active = true;
    api.tasks
      .list(listId)
      // Merge instead of replace: a task added while the initial load was in flight may be in
      // both the response and the state already.
      .then((r) => active && setTasks((prev) => mergeById(prev, r)))
      .catch(() => active && setMessage(t('tasks.loadError')));
    return () => {
      active = false;
    };
  }, [listId, t]);

  // shared-lists: other people change a shared list; pick their changes up on focus and every 30 s.
  const thisList = lists.find((l) => l.id === listId);
  const shared = thisList !== undefined && (thisList.role === 'member' || thisList.memberCount > 0);
  useEffect(() => {
    if (!shared) return;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      api.tasks
        .list(listId)
        .then((fresh) => setTasks(fresh))
        .catch(() => {});
    };
    const timer = setInterval(refresh, SHARED_REFRESH_MS);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [shared, listId]);

  // Debounced server search; a response that arrives after the text changed is discarded.
  useEffect(() => {
    if (!searchText) return;
    let active = true;
    const timer = setTimeout(() => {
      api.tasks
        .list(listId, { q: searchText, includeCompleted })
        .then((r) => active && setResults(r))
        .catch(() => active && setMessage(t('tasks.loadError')));
    }, SEARCH_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [listId, searchText, includeCompleted, t]);

  const onQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim() === '') setResults(null);
  };

  /** Applies `fn` to the full list and to the search results, so both stay in sync. */
  const mapBoth = (fn: (x: TaskDto) => TaskDto | null) => {
    const apply = (prev: TaskDto[] | null) => prev && prev.flatMap((x) => fn(x) ?? []);
    setTasks((prev) => apply(prev) ?? []);
    setResults(apply);
  };

  const replace = (task: TaskDto) => mapBoth((x) => (x.id === task.id ? task : x));

  /** Keeps the row counter in step with local subtask changes, without refetching the list. */
  const setCounts = (id: string, subtaskTotal: number, subtaskDone: number) =>
    mapBoth((x) => (x.id === id ? { ...x, subtaskTotal, subtaskDone } : x));

  async function add(e: FormEvent) {
    e.preventDefault();
    const value = title.trim();
    if (!value) return;
    setMessage(null);
    try {
      const task = await api.tasks.create(listId, value);
      setTasks((prev) => mergeById(prev, [task]));
      setTitle('');
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  async function setCompleted(task: TaskDto, completed: boolean) {
    setMessage(null);
    try {
      replace(await api.tasks.update(task.id, { completed }));
      // A recurring task creates (or, when reopened, takes back) its next occurrence.
      if (task.recurrence) setTasks(await api.tasks.list(listId));
      return true;
    } catch {
      setMessage(t('tasks.actionError'));
      return false;
    }
  }

  async function toggle(task: TaskDto) {
    const completed = !task.completed;
    if (!(await setCompleted(task, completed))) return;
    if (completed) {
      offer(t('undo.completed', { title: task.title }), () => void setCompleted(task, false));
    }
  }

  async function toggleStar(task: TaskDto) {
    setMessage(null);
    try {
      replace(await api.tasks.update(task.id, { starred: !task.starred }));
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  /** A deleted tag disappears from every task on screen; the tasks stay. */
  const dropTag = (tagId: string) =>
    mapBoth((x) => ({ ...x, tags: x.tags.filter((g) => g.id !== tagId) }));

  async function save(task: TaskDto, title: string, notes: string) {
    setMessage(null);
    try {
      replace(await api.tasks.update(task.id, { title, notes: notes === '' ? null : notes }));
      setEditingId(null);
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  /**
   * Hides the task at once and deletes it on the server only when the undo notice closes; undo puts
   * it back untouched. A failed delete brings it back with the error notice.
   */
  function remove(task: TaskDto) {
    setMessage(null);
    mapBoth((x) => (x.id === task.id ? null : x));
    setEditingId(null);
    offer(
      t('undo.deleted', { title: task.title }),
      () => setTasks((prev) => mergeById(prev, [task])),
      () => {
        api.tasks.remove(task.id).catch(() => {
          setTasks((prev) => mergeById(prev, [task]));
          setMessage(t('tasks.actionError'));
        });
      },
    );
  }

  async function moveToList(task: TaskDto, destId: string): Promise<boolean> {
    setMessage(null);
    try {
      await api.tasks.update(task.id, { listId: destId });
      mapBoth((x) => (x.id === task.id ? null : x));
      setEditingId(null);
      return true;
    } catch {
      setMessage(t('tasks.actionError'));
      return false;
    }
  }

  const sorted = [...(tasks ?? [])].sort(byPosition);
  const pending = sorted.filter((x) => !x.completed);
  const completed = sorted.filter((x) => x.completed);
  // One modal per panel, outside the list (change task-detail-modal); search results may hold it too.
  const editingTask =
    editingId == null
      ? undefined
      : (tasks?.find((x) => x.id === editingId) ?? results?.find((x) => x.id === editingId));

  async function changeViewMode(mode: ListViewMode) {
    if (mode === viewMode) return;
    setMessage(null);
    try {
      onViewModeChange?.(await api.lists.setViewMode(listId, mode));
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  /** Optimistic move; the API only rewrites the moved task's position and answers with it. */
  async function onReorder({ active, over }: DragEndEvent) {
    if (viewMode !== 'free' || !over || active.id === over.id) return;
    const from = pending.findIndex((x) => x.id === active.id);
    const to = pending.findIndex((x) => x.id === over.id);
    if (from < 0 || to < 0) return;
    const moved = pending[from]!;
    const beforeId = arrayMove(pending, from, to)[to + 1]?.id ?? null;
    // Same neighbours the server uses: the predecessor of `beforeId` in the whole list.
    const rest = sorted.filter((x) => x.id !== moved.id);
    const at = beforeId === null ? rest.length : rest.findIndex((x) => x.id === beforeId);
    const guess = keyBetween(rest[at - 1]?.position ?? '', rest[at]?.position ?? null);
    const original = moved.position;
    setMessage(null);
    setTasks((prev) =>
      (prev ?? []).map((x) => (x.id === moved.id ? { ...x, position: guess } : x)),
    );
    try {
      replace(await api.tasks.move(moved.id, beforeId));
    } catch {
      setTasks((prev) =>
        (prev ?? []).map((x) => (x.id === moved.id ? { ...x, position: original } : x)),
      );
      setMessage(t('tasks.actionError'));
    }
  }

  const titleOf = (id: unknown) => tasks?.find((x) => x.id === id)?.title ?? '';
  // The drag context lives around the sidebar too (TaskDndProvider): dropping a task on another
  // list of the sidebar moves it there (change drag-to-list).
  useTaskDragHandlers({
    onReorder,
    titleOf,
    onMoveToList: async (taskId, destId) => {
      const task = tasks?.find((x) => x.id === taskId);
      if (!task || destId === listId) return false;
      return moveToList(task, destId);
    },
  });

  const formatReminder = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'short' }).format(
      new Date(iso),
    );

  const renderTask = (task: TaskDto, drag?: DragBindings) => (
    <li
      key={task.id}
      ref={drag?.setNodeRef}
      style={drag?.style}
      {...drag?.rowProps}
      className={task.completed ? 'task task-completed' : 'task'}
    >
      {drag && (
        <button
          type="button"
          ref={drag.setActivatorNodeRef}
          className="task-handle"
          {...drag.handleProps}
          aria-label={t(drag.toListOnly ? 'tasks.dragToList' : 'tasks.reorder', {
            title: task.title,
          })}
        >
          ⠿
        </button>
      )}
      <input
        type="checkbox"
        checked={task.completed}
        aria-label={t('tasks.complete', { title: task.title })}
        onChange={() => void toggle(task)}
      />
      <button
        type="button"
        className="task-title"
        style={task.completed ? { textDecoration: 'line-through' } : undefined}
        aria-label={t('tasks.edit', { title: task.title })}
        aria-haspopup="dialog"
        onClick={() => setEditingId(task.id)}
      >
        {task.title}
      </button>
      <button
        type="button"
        className="task-star"
        aria-pressed={task.starred}
        aria-label={t(task.starred ? 'tasks.unstar' : 'tasks.star', { title: task.title })}
        onClick={() => void toggleStar(task)}
      >
        {task.starred ? '★' : '☆'}
      </button>
      <ScheduleChips task={task} />
      {task.assignee && (
        <span
          className="avatar task-assignee"
          title={task.assignee.username}
          aria-label={t('assign.rowLabel', { name: task.assignee.username })}
        >
          {initialsOf(task.assignee.username)}
        </span>
      )}
      {task.tags.length > 0 && (
        <ul className="task-tags" aria-label={t('tasks.tagsAssigned')}>
          {task.tags.map((g) => (
            <li key={g.id}>
              <TagChip tag={g} />
            </li>
          ))}
        </ul>
      )}
      {task.subtaskTotal > 0 && (
        <span
          className="task-subtask-count"
          aria-label={t('tasks.subtaskCount', { done: task.subtaskDone, total: task.subtaskTotal })}
        >
          {task.subtaskDone}/{task.subtaskTotal}
        </span>
      )}
      {task.reminder?.status === 'pending' && (
        <span
          className="task-reminder"
          aria-label={t('reminders.rowLabel', { date: formatReminder(task.reminder.remindAt) })}
        >
          🔔 {formatReminder(task.reminder.remindAt)}
        </span>
      )}
    </li>
  );

  const groupedView =
    viewMode === 'free'
      ? null
      : groupTasks(
          pending,
          viewMode,
          {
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
          },
          localIsoDate(),
        ).map((group) => (
          <section key={group.key} aria-labelledby={`${groupId}-${group.key}`}>
            <h3 id={`${groupId}-${group.key}`}>{group.label}</h3>
            <ul aria-labelledby={`${groupId}-${group.key}`} className="task-list">
              {group.tasks.map((task) => (
                <DraggableRow key={task.id} id={task.id}>
                  {(drag) => renderTask(task, drag)}
                </DraggableRow>
              ))}
            </ul>
          </section>
        ));

  return (
    <div className="tasks-panel">
      <h2>{listName}</h2>
      <form className="add-task" onSubmit={(e) => void add(e)}>
        <GrowingField
          aria-label={t('tasks.addLabel')}
          placeholder={t('tasks.addLabel')}
          value={title}
          maxLength={TASK_TITLE_MAX}
          onChange={setTitle}
        />
      </form>
      <div className="tasks-toolbar">
        <input
          type="search"
          aria-label={t('tasks.searchLabel')}
          placeholder={t('tasks.searchLabel')}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            className="switch"
            checked={includeCompleted}
            onChange={(e) => setIncludeCompleted(e.target.checked)}
          />
          {t('tasks.searchIncludeCompleted')}
        </label>
        {/* The grouping belongs to the list: only its owner changes it (shared-lists). */}
        {thisList?.role !== 'member' && (
          <label>
            {t('tasks.groupBy')}
            <select
              value={viewMode}
              onChange={(e) => void changeViewMode(e.target.value as ListViewMode)}
            >
              <option value="free">{t('tasks.groupFree')}</option>
              <option value="tag">{t('tasks.groupTag')}</option>
              <option value="star">{t('tasks.groupStar')}</option>
              <option value="priority">{t('tasks.groupPriority')}</option>
              <option value="due">{t('tasks.groupDue')}</option>
            </select>
          </label>
        )}
      </div>
      {message && <p role="alert">{message}</p>}
      {searching ? (
        results && (
          <section aria-label={t('tasks.searchResults')}>
            <h3>{t('tasks.searchResults')}</h3>
            {results.length === 0 ? (
              <p>{t('tasks.searchEmpty')}</p>
            ) : (
              <ul aria-label={t('tasks.searchResults')} className="task-list">
                {[...results].sort(byPosition).map((task) => renderTask(task))}
              </ul>
            )}
          </section>
        )
      ) : viewMode === 'free' ? (
        <SortableContext items={pending.map((x) => x.id)} strategy={verticalListSortingStrategy}>
          <ul aria-label={t('tasks.pending')} className="task-list">
            {pending.map((task) => (
              <SortableRow key={task.id} id={task.id}>
                {(drag) => renderTask(task, drag)}
              </SortableRow>
            ))}
          </ul>
        </SortableContext>
      ) : (
        groupedView
      )}
      {!searching && tasks && pending.length === 0 && completed.length === 0 && (
        <p>{t('tasks.empty')}</p>
      )}
      {!searching && completed.length > 0 && (
        <div>
          <button
            type="button"
            className="completed-toggle"
            aria-expanded={expanded}
            aria-controls={groupId}
            onClick={() => setExpanded((v) => !v)}
          >
            {t('tasks.completed', { count: completed.length })}
          </button>
          {expanded && (
            <ul id={groupId} aria-label={t('tasks.completedGroup')} className="task-list">
              {completed.map((task) => renderTask(task))}
            </ul>
          )}
        </div>
      )}
      {editingTask && (
        <TaskModal
          key={editingTask.id}
          task={editingTask}
          onReminder={replace}
          onSubtaskCounts={(total, done) => setCounts(editingTask.id, total, done)}
          onTaskChange={replace}
          onTagDeleted={dropTag}
          otherLists={lists.filter((l) => l.id !== listId)}
          list={lists.find((l) => l.id === listId)}
          onMove={(destId) => void moveToList(editingTask, destId)}
          onSave={(ti, no) => void save(editingTask, ti, no)}
          onDelete={() => remove(editingTask)}
          onClose={() => setEditingId(null)}
        />
      )}
      {toast}
    </div>
  );
}
