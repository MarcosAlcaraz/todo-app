import { describe, expect, it } from 'vitest';
import { dropTarget, positionBefore, type DropRow } from './task-drop.js';

const rows: DropRow[] = [
  { id: 'A', parentId: null },
  { id: 'a1', parentId: 'A' },
  { id: 'a2', parentId: 'A' },
  { id: 'B', parentId: null },
  { id: 'C', parentId: null },
];

describe('dropTarget (two levels)', () => {
  it('straight up or down moves the task, never between the subtasks of another', () => {
    expect(dropTarget(rows, 'C', 'A', 0)).toEqual({
      level: 'task',
      beforeId: 'A',
      line: { rowId: 'A', edge: 'top' },
    });
    expect(dropTarget(rows, 'C', 'a2', 0)).toEqual({
      level: 'task',
      beforeId: 'B',
      line: { rowId: 'a2', edge: 'bottom' },
    });
    expect(dropTarget(rows, 'A', 'C', 0)).toEqual({
      level: 'task',
      beforeId: null,
      line: { rowId: 'C', edge: 'bottom' },
    });
  });

  it('to the right it becomes a subtask of the task above, even without moving up', () => {
    expect(dropTarget(rows, 'C', 'C', 40)).toEqual({
      level: 'subtask',
      parentId: 'B',
      beforeId: null,
      line: { rowId: 'B', edge: 'bottom' },
    });
    expect(dropTarget(rows, 'C', 'a2', 40)).toEqual({
      level: 'subtask',
      parentId: 'A',
      beforeId: 'a2',
      line: { rowId: 'a1', edge: 'bottom' },
    });
  });

  it('the first task has nothing above: it stays a task', () => {
    expect(dropTarget(rows, 'A', 'A', 40)).toBeNull();
    expect(dropTarget(rows, 'C', 'A', 40)).toMatchObject({ level: 'task', beforeId: 'A' });
  });

  it('a subtask reorders, changes task, or leaves to the left', () => {
    expect(dropTarget(rows, 'a1', 'a2', 0)).toMatchObject({ parentId: 'A', beforeId: null });
    expect(dropTarget(rows, 'a2', 'a1', 0)).toMatchObject({ parentId: 'A', beforeId: 'a1' });
    expect(dropTarget(rows, 'a1', 'B', 0)).toMatchObject({ parentId: 'B', beforeId: null });
    expect(dropTarget(rows, 'a1', 'a1', -40)).toMatchObject({ level: 'task', beforeId: 'B' });
  });

  it('nothing changes: no target, so no bar', () => {
    for (const id of ['A', 'a1', 'a2', 'B', 'C']) expect(dropTarget(rows, id, id, 0)).toBeNull();
    // Over its own subtasks the task stays where it is.
    expect(dropTarget(rows, 'A', 'a2', 0)).toBeNull();
    expect(dropTarget(rows, 'C', 'list:x', 0)).toBeNull();
  });
});

describe('positionBefore', () => {
  const items = ['V', 'W', 'k'].map((position) => ({ id: position, position }));

  it('lands strictly between the new neighbours', () => {
    const between = positionBefore(items, 'k', 'W');
    expect(between > 'V' && between < 'W').toBe(true);
    expect(positionBefore(items, 'k', 'V') < 'V').toBe(true);
    expect(positionBefore(items, 'V', null) > 'k').toBe(true);
  });
});
