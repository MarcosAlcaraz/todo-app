import { describe, expect, it } from 'vitest';
import { NOTICE_TITLE_MAX, shortTitle } from './task-title.js';

describe('shortTitle', () => {
  it('leaves short titles alone', () => {
    expect(shortTitle('Comprar pan')).toBe('Comprar pan');
    expect(shortTitle('a'.repeat(NOTICE_TITLE_MAX))).toHaveLength(NOTICE_TITLE_MAX);
  });

  it('cuts long ones at a word, or anywhere when it is a single long word', () => {
    expect(shortTitle('Comprar pan y leche', 14)).toBe('Comprar pan y…');
    expect(shortTitle('a'.repeat(200))).toBe(`${'a'.repeat(NOTICE_TITLE_MAX - 1)}…`);
    // An emoji is never split in half.
    expect(shortTitle('🎉'.repeat(50), 5)).toBe('🎉🎉🎉🎉…');
  });
});
