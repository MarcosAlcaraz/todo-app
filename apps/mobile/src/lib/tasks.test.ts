import type { TaskDto } from '@todo/shared';
import { describe, expect, it } from 'vitest';
import { replaceById, splitTasks } from './tasks';

function task(id: string, position: string, extra: Partial<TaskDto> = {}): TaskDto {
  return {
    id,
    listId: 'l1',
    title: id,
    notes: null,
    completed: false,
    completedAt: null,
    position,
    createdAt: 'x',
    updatedAt: 'x',
    subtaskTotal: 0,
    subtaskDone: 0,
    reminder: null,
    starred: false,
    tags: [],
    dueDate: null,
    dueTime: null,
    startDate: null,
    someday: false,
    priority: 0,
    recurrence: null,
    assignee: null,
    ...extra,
  };
}
const ids = (tasks: TaskDto[]) => tasks.map((t) => t.id);

describe('task presentation', () => {
  it('sorts by position and splits pending from completed', () => {
    const { pending, completed } = splitTasks([
      task('c', 'c'),
      task('a', 'a', { completed: true }),
      task('b', 'b'),
      task('d', 'B'),
    ]);
    expect(ids(pending)).toEqual(['d', 'b', 'c']);
    expect(ids(completed)).toEqual(['a']);
  });

  it('replaces or drops an item by id', () => {
    const items = [
      { id: '1', v: 1 },
      { id: '2', v: 2 },
    ];
    expect(replaceById(items, '2', { id: '2', v: 3 })).toEqual([
      { id: '1', v: 1 },
      { id: '2', v: 3 },
    ]);
    expect(replaceById(items, '1', null)).toEqual([{ id: '2', v: 2 }]);
  });
});
