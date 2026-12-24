import { describe, expect, it } from 'vitest';
import { formatClock, formatDateTime, toHhmm } from './time';

// Intl may use narrow no-break spaces; compare with plain spaces.
const plain = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

describe('clock in the system format (12 h / 24 h)', () => {
  it('shows 24 h when the phone uses 24 h, in any language', () => {
    expect(formatClock('21:05', 'es', true)).toBe('21:05');
    expect(formatClock('09:00', 'en', true)).toBe('09:00');
  });

  it('shows 12 h with a.m./p.m. when the phone uses 12 h, in any language', () => {
    expect(plain(formatClock('21:05', 'en', false))).toBe('9:05 PM');
    expect(plain(formatClock('09:00', 'en', false))).toBe('9:00 AM');
    expect(plain(formatClock('21:05', 'es', false))).toMatch(/^9:05 p\.? ?m\.?$/);
    expect(plain(formatClock('00:30', 'en', false))).toBe('12:30 AM');
  });

  it('date and time together follow the same clock', () => {
    const at = new Date(2026, 11, 12, 21, 0);
    expect(plain(formatDateTime(at, 'en', false))).toBe('Dec 12, 9:00 PM');
    expect(plain(formatDateTime(at, 'en', true))).toBe('Dec 12, 21:00');
  });

  it('keeps the API format HH:MM', () => {
    expect(toHhmm(new Date(2026, 0, 1, 7, 5))).toBe('07:05');
    expect(formatClock('bad', 'es', true)).toBe('bad');
  });
});
