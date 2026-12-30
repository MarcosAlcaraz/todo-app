import { describe, expect, it } from 'vitest';
import { activeAssigneeFilter, matchesAssignee, otherAssignees } from './assignment.js';

const me = { id: 'u1', username: 'ana' };
const beto = { id: 'u2', username: 'beto' };
const carla = { id: 'u3', username: 'carla' };
const tasks = [carla, null, me, beto, carla].map((assignee) => ({ assignee }));

describe('filter by assignment', () => {
  it('shows all, those of nobody or those of one person', () => {
    const count = (filter: string) => tasks.filter((x) => matchesAssignee(x, filter)).length;
    expect([count('all'), count('none'), count('u1'), count('u3')]).toEqual([5, 1, 1, 2]);
  });

  it('offers the other people with tasks, once each and by name', () => {
    expect(otherAssignees(tasks, 'u1')).toEqual([beto, carla]);
  });

  it('goes back to all when the person has no tasks left', () => {
    expect(activeAssigneeFilter('u3', [beto], 'u1')).toBe('all');
    expect(activeAssigneeFilter('u2', [beto], 'u1')).toBe('u2');
    expect(activeAssigneeFilter('u1', [], 'u1')).toBe('u1');
    expect(activeAssigneeFilter('none', [], 'u1')).toBe('none');
  });
});
