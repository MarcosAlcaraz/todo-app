import type { TaskDto } from '@todo/shared';
import { describe, expect, it } from 'vitest';
import { viewSections } from './views';

const task = (id: string, dueDate: string | null): TaskDto => ({
  id,
  listId: 'l',
  title: id,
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
  dueDate,
  dueTime: null,
  startDate: null,
  someday: false,
  priority: 0,
  recurrence: null,
  assignee: null,
});
const words = { overdue: 'Vencidas', today: 'Hoy', tomorrow: 'Mañana' };
const shape = (s: ReturnType<typeof viewSections>) =>
  s.map((x) => [x.title, x.data.map((t) => t.id)]);

describe('view sections', () => {
  it('today splits overdue and today', () => {
    const s = viewSections(
      'today',
      [task('a', '2026-12-01'), task('b', '2026-12-12')],
      '2026-12-12',
      words,
      'es',
    );
    expect(shape(s)).toEqual([
      ['Vencidas', ['a']],
      ['Hoy', ['b']],
    ]);
  });

  it('upcoming has a section per day', () => {
    const s = viewSections(
      'upcoming',
      [task('a', '2026-12-13'), task('b', '2026-12-13'), task('c', '2026-12-15')],
      '2026-12-12',
      words,
      'es',
    );
    expect(shape(s)).toEqual([
      ['Mañana', ['a', 'b']],
      ['martes', ['c']],
    ]);
  });

  it('completed is one untitled section', () => {
    expect(shape(viewSections('completed', [task('a', null)], '2026-12-12', words, 'es'))).toEqual([
      [null, ['a']],
    ]);
  });

  it('groups «Asignadas a mí» by list (shared-lists)', () => {
    const tasks = [
      { ...task('a', null), listId: 'l1' },
      { ...task('b', null), listId: 'l2' },
      { ...task('c', null), listId: 'l1' },
    ];
    const names: Record<string, string> = { l1: 'Casa', l2: 'Viaje' };
    expect(
      shape(viewSections('assigned', tasks, '2026-12-01', words, 'es', (id) => names[id] ?? '')),
    ).toEqual([
      ['Casa', ['a', 'c']],
      ['Viaje', ['b']],
    ]);
  });
});
