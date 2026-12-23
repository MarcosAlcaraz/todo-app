import type { ListDto, TaskDto } from '@todo/shared';
import { describe, expect, it } from 'vitest';
import {
  combineDayAndTime,
  desiredReminders,
  fetchEverything,
  MAX_SCHEDULED,
  planSync,
  reminderRequest,
  todayCount,
} from './reminders';

const NOW = Date.parse('2026-12-12T10:00:00Z');
const list = (id: string, name = id): ListDto => ({
  id,
  name,
  viewMode: 'free',
  position: id,
  createdAt: 'x',
  color: null,
  archived: false,
  parentId: null,
  reusable: false,
  inbox: false,
  taskCount: 0,
  doneCount: 0,
  role: 'owner',
  memberCount: 0,
  ownerName: null,
});
function task(id: string, extra: Partial<TaskDto> = {}): TaskDto {
  return {
    id,
    listId: 'l1',
    title: `T ${id}`,
    notes: null,
    completed: false,
    completedAt: null,
    position: id,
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
const at = (iso: string, status: 'pending' | 'sent' | 'missed' | 'cancelled' = 'pending') => ({
  reminder: { remindAt: iso, timeZone: 'UTC', status, beforeDue: null },
});

describe('reminders', () => {
  it('keeps only pending future reminders of open tasks, nearest first', () => {
    const desired = desiredReminders(
      [
        {
          list: list('l1', 'Casa'),
          tasks: [
            task('a', at('2026-12-13T09:00:00Z')),
            task('b', at('2026-12-12T11:00:00Z')),
            task('c', at('2026-12-12T09:00:00Z')),
            task('d', at('2026-12-14T09:00:00Z', 'sent')),
            task('e', { ...at('2026-12-14T09:00:00Z'), completed: true }),
            task('f'),
          ],
        },
      ],
      NOW,
    );
    expect(desired.map((d) => [d.id, d.listName])).toEqual([
      ['reminder:b', 'Casa'],
      ['reminder:a', 'Casa'],
    ]);
  });

  it('caps how many are scheduled', () => {
    const tasks = Array.from({ length: MAX_SCHEDULED + 5 }, (_, i) =>
      task(String(i), at(new Date(NOW + (i + 1) * 60_000).toISOString())),
    );
    expect(desiredReminders([{ list: list('l1'), tasks }], NOW)).toHaveLength(MAX_SCHEDULED);
  });

  it('plans cancellations and new schedules from the difference', () => {
    const d = (id: string, time: number, title = id) => ({
      id,
      taskId: id,
      title,
      listName: 'L',
      at: time,
    });
    const plan = planSync(
      [
        { id: 'keep', at: 1, title: 'keep' },
        { id: 'moved', at: 2, title: 'moved' },
        { id: 'gone', at: 3, title: 'gone' },
        { id: 'renamed', at: 4, title: 'old' },
      ],
      [d('keep', 1), d('moved', 20), d('new', 5), d('renamed', 4, 'new title')],
    );
    expect(plan.cancel.sort()).toEqual(['gone', 'moved', 'renamed']);
    expect(plan.schedule.map((s) => s.id).sort()).toEqual(['moved', 'new', 'renamed']);
  });

  it('fetches the tasks of every list', async () => {
    const calls: string[] = [];
    const lists = [list('a'), list('b'), list('c')];
    const todo = {
      lists: { all: async () => lists },
      tasks: {
        of: async (id: string) => {
          calls.push(id);
          return [task(`${id}1`)];
        },
      },
    } as unknown as Parameters<typeof fetchEverything>[0];
    const result = await fetchEverything(todo, 2);
    expect(calls).toEqual(['a', 'b', 'c']);
    expect(result.map((r) => [r.list.id, r.tasks[0]?.id])).toEqual([
      ['a', 'a1'],
      ['b', 'b1'],
      ['c', 'c1'],
    ]);
  });

  it('builds the request from a picked day and time', () => {
    const when = combineDayAndTime(new Date(2026, 11, 20, 0, 0), new Date(2000, 0, 1, 9, 30, 45));
    expect([
      when.getFullYear(),
      when.getMonth(),
      when.getDate(),
      when.getHours(),
      when.getMinutes(),
      when.getSeconds(),
    ]).toEqual([2026, 11, 20, 9, 30, 0]);
    expect(reminderRequest(when, 'America/Mexico_City')).toEqual({
      remindAt: when.toISOString(),
      timeZone: 'America/Mexico_City',
    });
  });

  it('counts the tasks for today like the Today view', () => {
    const everything = [
      {
        list: list('l1'),
        tasks: [
          task('a', { dueDate: '2026-12-12' }),
          task('b', { dueDate: '2026-12-01' }),
          task('c', { dueDate: '2026-12-13' }),
          task('d', { dueDate: '2026-12-12', someday: true }),
          task('e', { dueDate: '2026-12-12', startDate: '2026-12-20' }),
          task('f', { dueDate: '2026-12-12', completed: true }),
          task('g'),
        ],
      },
      { list: { ...list('l2'), archived: true }, tasks: [task('h', { dueDate: '2026-12-12' })] },
    ];
    expect(todayCount(everything, '2026-12-12')).toBe(2);
  });
});
