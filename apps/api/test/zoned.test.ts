import { describe, expect, it } from 'vitest';
import { shiftDaysInZone } from '../src/lib/zoned.js';

describe('shiftDaysInZone', () => {
  it('keeps the wall-clock time across a DST change', () => {
    // 09:00 in Madrid on 28 March 2026 (UTC+1) → 09:00 on 29 March (UTC+2).
    const before = new Date('2026-03-28T08:00:00Z');
    expect(shiftDaysInZone(before, 1, 'Europe/Madrid').toISOString()).toBe(
      '2026-03-29T07:00:00.000Z',
    );
  });

  it('plain zones and unknown zones', () => {
    const at = new Date('2026-12-12T15:30:00Z');
    expect(shiftDaysInZone(at, 7, 'America/Mexico_City').toISOString()).toBe(
      '2026-12-19T15:30:00.000Z',
    );
    expect(shiftDaysInZone(at, 2, 'Nowhere/City').toISOString()).toBe('2026-12-14T15:30:00.000Z');
  });
});

describe('wallTimeToInstant', () => {
  it('reads a local wall time in its zone', async () => {
    const { wallTimeToInstant } = await import('../src/lib/zoned.js');
    expect(wallTimeToInstant('2026-12-14', '09:00', 'America/Mexico_City').toISOString()).toBe(
      '2026-12-14T15:00:00.000Z',
    );
    expect(wallTimeToInstant('2026-07-01', '09:00', 'Europe/Madrid').toISOString()).toBe(
      '2026-07-01T07:00:00.000Z',
    );
  });
});
