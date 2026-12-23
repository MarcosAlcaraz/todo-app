import { describe, expect, it } from 'vitest';
import { groupTasks, type GroupLabels, type TaskDto } from '../src/index.js';

function task(id: string, extra: Partial<TaskDto> = {}): TaskDto {
  return {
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
const labels: GroupLabels = {
  noTag: 'Sin etiqueta',
  important: 'Importantes',
  others: 'Otras',
  priority: { 0: 'Sin prioridad', 1: 'P1', 2: 'P2', 3: 'P3', 4: 'P4' },
  due: {
    overdue: 'Vencidas',
    today: 'Hoy',
    tomorrow: 'Mañana',
    week: 'Próximos 7 días',
    later: 'Más adelante',
    none: 'Sin fecha',
  },
};
const shape = (groups: ReturnType<typeof groupTasks>) =>
  groups.map((g) => [g.label, g.tasks.map((t) => t.id)]);
const TODAY = '2026-12-12';

describe('task grouping', () => {
  it('free mode: one unlabeled group, none when empty', () => {
    expect(shape(groupTasks([task('a')], 'free', labels, TODAY))).toEqual([[null, ['a']]]);
    expect(groupTasks([], 'free', labels, TODAY)).toEqual([]);
  });

  it('star and tag modes keep the web rules', () => {
    expect(
      shape(groupTasks([task('a'), task('b', { starred: true })], 'star', labels, TODAY)),
    ).toEqual([
      ['Importantes', ['b']],
      ['Otras', ['a']],
    ]);
    const casa = { id: 'g1', name: 'casa', color: '#000000' };
    const auto = { id: 'g2', name: 'auto', color: '#000000' };
    expect(
      shape(
        groupTasks(
          [task('a', { tags: [casa, auto] }), task('b'), task('c', { tags: [casa] })],
          'tag',
          labels,
          TODAY,
        ),
      ),
    ).toEqual([
      ['auto', ['a']],
      ['casa', ['a', 'c']],
      ['Sin etiqueta', ['b']],
    ]);
  });

  it('priority mode: p1 to p4, then none, without empty groups', () => {
    const groups = groupTasks(
      [
        task('a', { priority: 3 }),
        task('b'),
        task('c', { priority: 1 }),
        task('d', { priority: 3 }),
      ],
      'priority',
      labels,
      TODAY,
    );
    expect(shape(groups)).toEqual([
      ['P1', ['c']],
      ['P3', ['a', 'd']],
      ['Sin prioridad', ['b']],
    ]);
  });

  it('due mode: buckets relative to today, sorted by date and time', () => {
    const groups = groupTasks(
      [
        task('later', { dueDate: '2027-01-30' }),
        task('none'),
        task('late', { dueDate: '2026-12-01' }),
        task('today-pm', { dueDate: TODAY, dueTime: '18:00' }),
        task('today-am', { dueDate: TODAY, dueTime: '08:00' }),
        task('today-any', { dueDate: TODAY }),
        task('tomorrow', { dueDate: '2026-12-13' }),
        task('week', { dueDate: '2026-12-16' }),
      ],
      'due',
      labels,
      TODAY,
    );
    expect(shape(groups)).toEqual([
      ['Vencidas', ['late']],
      ['Hoy', ['today-am', 'today-pm', 'today-any']],
      ['Mañana', ['tomorrow']],
      ['Próximos 7 días', ['week']],
      ['Más adelante', ['later']],
      ['Sin fecha', ['none']],
    ]);
  });
});
