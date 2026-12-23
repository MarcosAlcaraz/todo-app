import { describe, expect, it } from 'vitest';
import { listTree, parentCandidates, progressOf, type ListDto } from '../src/index.js';

const list = (id: string, extra: Partial<ListDto> = {}): ListDto => ({
  id,
  name: id,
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
  ...extra,
});

describe('list tree', () => {
  it('nests sub-lists under their parent and separates archived ones', () => {
    const tree = listTree([
      list('c', { parentId: 'a' }),
      list('a'),
      list('b'),
      list('d', { archived: true }),
      list('e', { parentId: 'd' }),
      list('f', { parentId: 'a', archived: true }),
    ]);
    expect(tree.active.map((n) => [n.list.id, n.children.map((c) => c.id)])).toEqual([
      ['a', ['c']],
      ['b', []],
      ['e', []],
    ]);
    expect(tree.archived.map((l) => l.id)).toEqual(['d', 'f']);
  });

  it('offers only active top-level lists as parents, none to a parent', () => {
    const lists = [
      list('a'),
      list('b'),
      list('c', { parentId: 'a' }),
      list('d', { archived: true }),
    ];
    expect(parentCandidates(lists[1]!, lists).map((l) => l.id)).toEqual(['a']);
    expect(parentCandidates(lists[0]!, lists)).toEqual([]);
    expect(parentCandidates(lists[2]!, lists).map((l) => l.id)).toEqual(['a', 'b']);
  });

  it('puts the inbox first and never nests it or into it', () => {
    const lists = [list('a'), list('b', { inbox: true })];
    expect(listTree(lists).active.map((n) => n.list.id)).toEqual(['b', 'a']);
    expect(parentCandidates(lists[0]!, lists)).toEqual([]);
    expect(parentCandidates(lists[1]!, lists)).toEqual([]);
  });

  it('computes progress', () => {
    expect(progressOf({ taskCount: 0, doneCount: 0 })).toBe(0);
    expect(progressOf({ taskCount: 4, doneCount: 1 })).toBe(0.25);
  });
});
