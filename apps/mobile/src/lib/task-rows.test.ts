import type { SubtaskDto, TaskDto } from '@todo/shared';
import { describe, expect, it } from 'vitest';
import {
  dropRows,
  EDGE,
  EDGE_SPEED,
  edgeScroll,
  rowAt,
  stepTarget,
  withSubtasks,
} from './task-rows';

const task = (id: string) => ({ id }) as TaskDto;
const subtask = (id: string, taskId: string, position: string) =>
  ({ id, taskId, position }) as SubtaskDto;

const items = withSubtasks(
  [task('A'), task('B'), task('C')],
  [subtask('a2', 'A', 'W'), subtask('a1', 'A', 'V'), subtask('x', 'done', 'V')],
);
const rows = dropRows(items);

describe('rows of the list', () => {
  it('puts every subtask under its task, in order, and skips those of tasks not shown', () => {
    expect(rows).toEqual([
      { id: 'A', parentId: null },
      { id: 'a1', parentId: 'A' },
      { id: 'a2', parentId: 'A' },
      { id: 'B', parentId: null },
      { id: 'C', parentId: null },
    ]);
  });
});

describe('row under the finger', () => {
  const boxes = [
    { id: 'A', top: 0, bottom: 50 },
    { id: 'B', top: 58, bottom: 160 },
  ];
  it('finds the row, or the nearest in a gap or outside', () => {
    expect(rowAt(boxes, 20)).toBe('A');
    expect(rowAt(boxes, 100)).toBe('B');
    expect(rowAt(boxes, 52)).toBe('A');
    expect(rowAt(boxes, 57)).toBe('B');
    expect(rowAt(boxes, -30)).toBe('A');
    expect(rowAt(boxes, 900)).toBe('B');
    expect(rowAt([], 10)).toBeNull();
  });
});

describe('scroll at the edges', () => {
  it('stays still in the middle and speeds up towards each edge', () => {
    expect(edgeScroll(300, 0, 600, 50)).toBe(0);
    expect(edgeScroll(EDGE, 0, 600, -50)).toBe(0);
    expect(edgeScroll(0, 0, 600, -50)).toBe(-EDGE_SPEED);
    expect(edgeScroll(-200, 0, 600, -50)).toBe(-EDGE_SPEED);
    expect(edgeScroll(700, 0, 600, 50)).toBe(EDGE_SPEED);
    expect(edgeScroll(EDGE / 2, 0, 600, -50)).toBe(-EDGE_SPEED / 2);
  });

  it('a row lifted near an edge does not scroll until it is moved towards it', () => {
    expect(edgeScroll(590, 0, 600, 0)).toBe(0);
    expect(edgeScroll(590, 0, 600, -50)).toBe(0);
  });
});

describe('steps without dragging', () => {
  it('a task jumps over whole tasks', () => {
    expect(stepTarget(rows, 'A', 'down')).toMatchObject({ level: 'task', beforeId: 'C' });
    expect(stepTarget(rows, 'B', 'up')).toMatchObject({ level: 'task', beforeId: 'A' });
    expect(stepTarget(rows, 'A', 'up')).toBeNull();
    expect(stepTarget(rows, 'C', 'down')).toBeNull();
  });

  it('a subtask reorders and moves on to the next task', () => {
    expect(stepTarget(rows, 'a1', 'down')).toMatchObject({ parentId: 'A', beforeId: null });
    expect(stepTarget(rows, 'a2', 'up')).toMatchObject({ parentId: 'A', beforeId: 'a1' });
    expect(stepTarget(rows, 'a2', 'down')).toMatchObject({ parentId: 'B', beforeId: null });
    // Above the first task there is no task to belong to: «Subir» does not turn it into one.
    expect(stepTarget(rows, 'a1', 'up')).toBeNull();
  });

  it('changes level only where it makes sense', () => {
    expect(stepTarget(rows, 'B', 'nest')).toMatchObject({ level: 'subtask', parentId: 'A' });
    expect(stepTarget(rows, 'A', 'nest')).toBeNull();
    expect(stepTarget(rows, 'a1', 'nest')).toBeNull();
    expect(stepTarget(rows, 'a1', 'promote')).toMatchObject({ level: 'task', beforeId: 'B' });
    expect(stepTarget(rows, 'B', 'promote')).toBeNull();
  });
});
