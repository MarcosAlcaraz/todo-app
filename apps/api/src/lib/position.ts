/**
 * Fractional ordering keys. Alphabet is base-62 in ASCII order (`0-9A-Za-z`), so keys sort
 * correctly under `COLLATE "C"` (queries order by `position COLLATE "C"`).
 */
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const FIRST = 'a0';

/** A key that sorts strictly after `last` (or the first key when there is none). */
export function positionAfter(last?: string | null): string {
  if (!last) return FIRST;
  const tail = last.slice(-1);
  const index = ALPHABET.indexOf(tail);
  if (index === -1 || index === ALPHABET.length - 1) return `${last}${ALPHABET[1]}`;
  return `${last.slice(0, -1)}${ALPHABET[index + 1]}`;
}

const LOW = 0;
const HIGH = ALPHABET.length;

/** Midpoint of two keys, `a` (may be empty = lowest) and `b` (null = no upper bound). */
function midpoint(a: string, b: string | null): string {
  if (b !== null) {
    // Skip the shared prefix; `a` is read as if padded with the lowest digit.
    let n = 0;
    while (n < b.length && (a[n] ?? ALPHABET[LOW]) === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n) || null);
  }
  const digitA = a ? ALPHABET.indexOf(a[0]!) : LOW;
  const digitB = b !== null ? ALPHABET.indexOf(b[0]!) : HIGH;
  if (digitB - digitA > 1) return ALPHABET[Math.round((digitA + digitB) / 2)]!;
  // Adjacent digits: a proper prefix of `b` fits between, unless the rest of `b` is only zeros
  // (a legacy key like `a0` has no room before its own prefix).
  if (b !== null && b.length > 1 && /[^0]/.test(b.slice(1))) return b.slice(0, 1);
  return ALPHABET[digitA]! + midpoint(a.slice(1), null);
}

/**
 * A key `k` with `prev < k < next` in code-unit (`COLLATE "C"`) order. `null` bounds are open:
 * no `prev` goes before `next`, no `next` goes after `prev`. Generated keys never end in the
 * first digit, so there is always room before them. Throws when `prev >= next`.
 */
export function positionBetween(prev: string | null, next: string | null): string {
  if (prev !== null && next !== null && prev >= next) {
    throw new Error('positionBetween: prev must sort before next');
  }
  if (next === null) return positionAfter(prev);
  return midpoint(prev ?? '', next);
}
