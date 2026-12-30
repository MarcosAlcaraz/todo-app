import {
  useDndMonitor,
  useDraggable,
  type Active,
  type DragEndEvent,
  type Over,
} from '@dnd-kit/core';
import { SortableContext, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cx } from '@ds/ui';
import {
  activeAssigneeFilter,
  dropTarget,
  groupTasks,
  initialsOf,
  localIsoDate,
  losesDataAsSubtask,
  matchesAssignee,
  otherAssignees,
  positionBefore,
  TASK_TITLE_MAX,
  type AssigneeFilter,
  type DropRow,
  type DropTarget,
  type ListDto,
  type ListViewMode,
  type SubtaskDto,
  type TaskDto,
  shortTitle,
} from '@todo/shared';
import {
  Fragment,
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
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../lists/ConfirmDialog';
import { GrowingField } from './GrowingField';
import { byPosition, mergeById } from './order';
import { ScheduleChips } from './ScheduleSection';
import { TagChip } from './TaskDetail';
import { offsetX, useTaskDragHandlers } from './TaskDnd';
import { TaskModal } from './TaskModal';
import { useUndo } from './UndoToast';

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

/** Rows stay put while dragging: a bar shows where the task will land, and at which level. */
const noShift = () => null;

const SUBTASKS_KEY = 'todo.showSubtasks';
const readShowSubtasks = () =>
  typeof localStorage === 'undefined' || localStorage.getItem(SUBTASKS_KEY) !== '0';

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
  const { user } = useAuth();
  const [chosenFilter, setChosenFilter] = useState<AssigneeFilter>('all');

  const [subtasks, setSubtasks] = useState<SubtaskDto[]>([]);
  const [showSubtasks, setShowSubtasks] = useState(readShowSubtasks);
  /** Bumped to read the subtasks of the list again. */
  const [subtaskVersion, setSubtaskVersion] = useState(0);
  const reloadSubtasks = () => setSubtaskVersion((n) => n + 1);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const [nesting, setNesting] = useState<{
    task: TaskDto;
    parentId: string;
    beforeId: string | null;
  } | null>(null);

  useEffect(() => {
    if (!showSubtasks) return;
    let active = true;
    api.subtasks
      .ofList(listId)
      .then((r) => active && setSubtasks(r))
      .catch(() => active && setMessage(t('tasks.subtaskLoadError')));
    return () => {
      active = false;
    };
  }, [listId, showSubtasks, subtaskVersion, t]);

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
  const others = otherAssignees(tasks ?? [], user?.id);
  const filter = shared ? activeAssigneeFilter(chosenFilter, others, user?.id) : 'all';
  useEffect(() => {
    if (!shared) return;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      api.tasks
        .list(listId)
        .then((fresh) => {
          setTasks(fresh);
          setSubtaskVersion((n) => n + 1);
        })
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
      // A task just added is never hidden by the filter.
      if (!matchesAssignee(task, filter)) setChosenFilter('all');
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
      if (task.recurrence) {
        setTasks(await api.tasks.list(listId));
        reloadSubtasks();
      }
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
      offer(
        t('undo.completed', { title: shortTitle(task.title) }),
        () => void setCompleted(task, false),
      );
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
      t('undo.deleted', { title: shortTitle(task.title) }),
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
  const shown = sorted.filter((x) => matchesAssignee(x, filter));
  const pending = shown.filter((x) => !x.completed);
  const completed = shown.filter((x) => x.completed);
  const found = results?.filter((x) => matchesAssignee(x, filter));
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

  /** Reads the list again after a change of level or of parent. */
  async function reload() {
    const fresh = await api.tasks.list(listId);
    setTasks(fresh);
    reloadSubtasks();
  }

  async function attempt(action: () => Promise<unknown>) {
    setMessage(null);
    try {
      await action();
      await reload();
      return true;
    } catch {
      setMessage(t('tasks.actionError'));
      return false;
    }
  }

  const subtasksOf = (taskId: string) =>
    showSubtasks ? subtasks.filter((s) => s.taskId === taskId).sort(byPosition) : [];
  /** The pending list as it is seen: every task followed by its subtasks. */
  const rows: DropRow[] = pending.flatMap((task) => [
    { id: task.id, parentId: null },
    ...subtasksOf(task.id).map((s) => ({ id: s.id, parentId: task.id })),
  ]);
  const targetOf = (active: Active, over: Over | null) =>
    viewMode === 'free' && !searching && over
      ? dropTarget(rows, String(active.id), String(over.id), offsetX(active))
      : null;

  const showTarget = ({ active, over }: { active: Active; over: Over | null }) => {
    const next = targetOf(active, over);
    setTarget((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  };
  useDndMonitor({
    onDragMove: showTarget,
    onDragOver: showTarget,
    onDragEnd: () => setTarget(null),
    onDragCancel: () => setTarget(null),
  });

  async function onReorder({ active, over }: DragEndEvent) {
    const drop = targetOf(active, over);
    if (!drop) return;
    const id = String(active.id);
    const { beforeId } = drop;
    const moved = pending.find((x) => x.id === id);
    if (!moved) {
      // A subtask: to a place among subtasks, or out as a task of its own.
      await attempt(() =>
        drop.level === 'subtask'
          ? api.subtasks.move(id, { taskId: drop.parentId, beforeId })
          : api.subtasks.promote(id, { beforeId }),
      );
      return;
    }
    if (drop.level === 'subtask') {
      const { parentId } = drop;
      if (losesDataAsSubtask(moved)) setNesting({ task: moved, parentId, beforeId });
      else await attempt(() => api.subtasks.nest(id, { parentId, beforeId }));
      return;
    }
    // Optimistic move; the API only rewrites the moved task's position and answers with it.
    const guess = positionBefore(sorted, moved.id, beforeId);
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

  const titleOf = (id: unknown) =>
    tasks?.find((x) => x.id === id)?.title ?? subtasks.find((x) => x.id === id)?.title ?? '';
  // The drag context lives around the sidebar too (TaskDndProvider): dropping a task on another
  // list of the sidebar moves it there (change drag-to-list).
  useTaskDragHandlers({
    onReorder,
    titleOf,
    describeDrop: (active, over) => {
      const drop = targetOf(active, over);
      const title = titleOf(active.id);
      if (drop?.level === 'subtask') {
        return t('tasks.dropAsSubtask', { title, parent: titleOf(drop.parentId) });
      }
      if (drop?.beforeId) return t('tasks.dropBefore', { title, next: titleOf(drop.beforeId) });
      return t(drop ? 'tasks.dropLast' : 'tasks.dropSame', { title });
    },
    onMoveToList: async (taskId, destId) => {
      if (destId === listId) return false;
      const task = tasks?.find((x) => x.id === taskId);
      if (task) return moveToList(task, destId);
      if (!subtasks.some((s) => s.id === taskId)) return false;
      return attempt(() => api.subtasks.promote(taskId, { listId: destId }));
    },
  });

  async function toggleSubtask(subtask: SubtaskDto) {
    setMessage(null);
    try {
      const saved = await api.subtasks.update(subtask.id, { completed: !subtask.completed });
      const next = subtasks.map((s) => (s.id === saved.id ? saved : s));
      setSubtasks(next);
      const siblings = next.filter((s) => s.taskId === saved.taskId);
      setCounts(saved.taskId, siblings.length, siblings.filter((s) => s.completed).length);
    } catch {
      setMessage(t('tasks.actionError'));
    }
  }

  const rowClass = (id: string, name: string) => {
    const line = target?.line.rowId === id ? target : null;
    return cx(name, line && `drop-line drop-line-${line.line.edge} drop-line-${line.level}`);
  };

  const dragHandle = (drag: DragBindings, title: string) => (
    <button
      type="button"
      ref={drag.setActivatorNodeRef}
      className="task-handle"
      {...drag.handleProps}
      aria-label={t(drag.toListOnly ? 'tasks.dragToList' : 'tasks.reorder', { title })}
    >
      ⠿
    </button>
  );

  const renderSubtask = (subtask: SubtaskDto, drag?: DragBindings) => (
    <li
      key={subtask.id}
      ref={drag?.setNodeRef}
      style={drag?.style}
      {...drag?.rowProps}
      className={rowClass(
        subtask.id,
        subtask.completed ? 'task subtask task-completed' : 'task subtask',
      )}
    >
      {drag && dragHandle(drag, subtask.title)}
      <input
        type="checkbox"
        checked={subtask.completed}
        aria-label={t('tasks.subtaskComplete', { title: subtask.title })}
        onChange={() => void toggleSubtask(subtask)}
      />
      <button
        type="button"
        className="task-title"
        style={subtask.completed ? { textDecoration: 'line-through' } : undefined}
        aria-label={t('tasks.subtaskOpen', {
          title: subtask.title,
          task: titleOf(subtask.taskId),
        })}
        aria-haspopup="dialog"
        onClick={() => setEditingId(subtask.taskId)}
      >
        {subtask.title}
      </button>
    </li>
  );

  /** A task that is not reordered here, with its subtasks under it. */
  const withSubtasks = (task: TaskDto) => [
    renderTask(task),
    ...subtasksOf(task.id).map((s) => renderSubtask(s)),
  ];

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
      className={rowClass(task.id, task.completed ? 'task task-completed' : 'task')}
    >
      {drag && dragHandle(drag, task.title)}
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
                <Fragment key={task.id}>
                  <DraggableRow id={task.id}>{(drag) => renderTask(task, drag)}</DraggableRow>
                  {subtasksOf(task.id).map((s) => renderSubtask(s))}
                </Fragment>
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
        <label>
          <input
            type="checkbox"
            className="switch"
            checked={showSubtasks}
            onChange={(e) => {
              setShowSubtasks(e.target.checked);
              localStorage.setItem(SUBTASKS_KEY, e.target.checked ? '1' : '0');
            }}
          />
          {t('tasks.showSubtasks')}
        </label>
        {shared && (
          <label>
            {t('assign.filter')}
            <select value={filter} onChange={(e) => setChosenFilter(e.target.value)}>
              <option value="all">{t('assign.filterAll')}</option>
              {user && <option value={user.id}>{t('assign.filterMine')}</option>}
              <option value="none">{t('assign.filterNone')}</option>
              {others.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.username}
                </option>
              ))}
            </select>
          </label>
        )}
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
        found && (
          <section aria-label={t('tasks.searchResults')}>
            <h3>{t('tasks.searchResults')}</h3>
            {found.length === 0 ? (
              <p>{t('tasks.searchEmpty')}</p>
            ) : (
              <ul aria-label={t('tasks.searchResults')} className="task-list">
                {[...found].sort(byPosition).map((task) => renderTask(task))}
              </ul>
            )}
          </section>
        )
      ) : viewMode === 'free' ? (
        <SortableContext items={rows.map((x) => x.id)} strategy={noShift}>
          <ul aria-label={t('tasks.pending')} className="task-list">
            {pending.map((task) => (
              <Fragment key={task.id}>
                <SortableRow id={task.id}>{(drag) => renderTask(task, drag)}</SortableRow>
                {subtasksOf(task.id).map((s) => (
                  <SortableRow key={s.id} id={s.id}>
                    {(drag) => renderSubtask(s, drag)}
                  </SortableRow>
                ))}
              </Fragment>
            ))}
          </ul>
        </SortableContext>
      ) : (
        groupedView
      )}
      {!searching && tasks && pending.length === 0 && completed.length === 0 && (
        <p>{t(filter === 'all' ? 'tasks.empty' : 'assign.filterEmpty')}</p>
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
              {completed.flatMap(withSubtasks)}
            </ul>
          )}
        </div>
      )}
      {editingTask && (
        <TaskModal
          key={editingTask.id}
          task={editingTask}
          onReminder={replace}
          onSubtaskCounts={(total, done) => {
            setCounts(editingTask.id, total, done);
            reloadSubtasks();
          }}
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
      {nesting && (
        <ConfirmDialog
          title={t('tasks.nestTitle')}
          body={t('tasks.nestBody', {
            title: nesting.task.title,
            parent: titleOf(nesting.parentId),
          })}
          confirmLabel={t('tasks.nestConfirm')}
          cancelLabel={t('tasks.cancel')}
          onConfirm={() => {
            const { task, parentId, beforeId } = nesting;
            setNesting(null);
            void attempt(() => api.subtasks.nest(task.id, { parentId, beforeId }));
          }}
          onCancel={() => setNesting(null)}
        />
      )}
      {toast}
    </div>
  );
}
