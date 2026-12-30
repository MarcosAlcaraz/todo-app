import { shortTitle, type ListDto, type TaskDto } from '@todo/shared';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';
import { TaskModal } from './TaskModal';
import type { useUndo } from './UndoToast';

interface Options {
  tasks: TaskDto[] | null;
  setTasks: Dispatch<SetStateAction<TaskDto[] | null>>;
  lists: ListDto[];
  offer: ReturnType<typeof useUndo>['offer'];
  onError: () => void;
}

/**
 * Task detail modal for screens that show tasks from several lists (views, Pomodoro): the same
 * `TaskModal` as a list, with save, move, delete (with undo) and the rest applied to `tasks`.
 */
export function useTaskModal({ tasks, setTasks, lists, offer, onError }: Options) {
  const { t } = useTranslation();
  const [openId, setOpenId] = useState<string | null>(null);
  const task = openId ? tasks?.find((x) => x.id === openId) : undefined;

  const map = (fn: (x: TaskDto) => TaskDto | null) =>
    setTasks((prev) => prev && prev.flatMap((x) => fn(x) ?? []));
  const replace = (next: TaskDto) => map((x) => (x.id === next.id ? next : x));
  const close = () => setOpenId(null);

  const modal = task && (
    <TaskModal
      key={task.id}
      task={task}
      onReminder={replace}
      onTaskChange={replace}
      onSubtaskCounts={(subtaskTotal, subtaskDone) =>
        map((x) => (x.id === task.id ? { ...x, subtaskTotal, subtaskDone } : x))
      }
      onTagDeleted={(tagId) => map((x) => ({ ...x, tags: x.tags.filter((g) => g.id !== tagId) }))}
      otherLists={lists.filter((l) => l.id !== task.listId)}
      list={lists.find((l) => l.id === task.listId)}
      onMove={(listId) => {
        api.tasks
          .update(task.id, { listId })
          .then((saved) => {
            replace(saved);
            close();
          })
          .catch(onError);
      }}
      onSave={(title, notes) => {
        api.tasks
          .update(task.id, { title, notes: notes === '' ? null : notes })
          .then((saved) => {
            replace(saved);
            close();
          })
          .catch(onError);
      }}
      onDelete={() => {
        // Same as a list: hide at once, delete on the server when the undo notice closes.
        const at = tasks?.findIndex((x) => x.id === task.id) ?? -1;
        const restore = () =>
          setTasks((prev) => {
            const list = (prev ?? []).filter((x) => x.id !== task.id);
            list.splice(at < 0 ? list.length : at, 0, task);
            return list;
          });
        map((x) => (x.id === task.id ? null : x));
        close();
        offer(t('undo.deleted', { title: shortTitle(task.title) }), restore, () => {
          api.tasks.remove(task.id).catch(() => {
            restore();
            onError();
          });
        });
      }}
      onClose={close}
    />
  );

  return { open: setOpenId, modal };
}
