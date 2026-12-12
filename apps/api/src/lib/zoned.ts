/** Offset (ms) of `timeZone` from UTC at `instant`. */
function offsetAt(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

/**
 * The same wall-clock time `days` calendar days later in `timeZone` (09:00 stays 09:00 across a DST
 * change). Falls back to plain 24-hour days when the zone is unknown.
 */
export function shiftDaysInZone(at: Date, days: number, timeZone: string): Date {
  const instant = at.getTime();
  try {
    const wallLater = instant + offsetAt(instant, timeZone) + days * 86_400_000;
    const guess = wallLater - offsetAt(wallLater, timeZone);
    return new Date(wallLater - offsetAt(guess, timeZone));
  } catch {
    return new Date(instant + days * 86_400_000);
  }
}

/** The instant of wall-clock `date` + `time` (HH:MM) in `timeZone`. */
export function wallTimeToInstant(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  try {
    const guess = wall - offsetAt(wall, timeZone);
    return new Date(wall - offsetAt(guess, timeZone));
  } catch {
    return new Date(wall);
  }
}
