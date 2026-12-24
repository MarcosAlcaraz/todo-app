/**
 * Dates and times written in a new task's title, in Spanish or English: «Pagar luz mañana 9am»,
 * «Llamar a Ana el viernes a las 6 de la tarde», «Report tomorrow at 21:00». What is recognised
 * leaves the title and becomes the due date/time; anything ambiguous («3 panes») stays text.
 */
export interface QuickAdd {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/** Lower case without accents (ñ is kept apart: «mañana» ≠ «manana» is not worth the fuss). */
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

const weekdayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const hhmm = (h: number, m: number) =>
  `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

// Matching runs on the accent-free text; for typed (precomposed) text it has the same length as
// the original, so its match indexes cut the original title.
const WORD = String.raw`(?<![\p{L}\d])`;
const END = String.raw`(?![\p{L}\d])`;
const DATE_RE = new RegExp(
  `${WORD}(?:(pasado manana)|(manana|tomorrow)|(hoy|today)|(?:(?:el|este|on|next)\\s+)?(${Object.keys(
    WEEKDAYS,
  ).join('|')}))${END}`,
  'u',
);
const MERIDIEM = String.raw`(a\.?\s?m\.?|p\.?\s?m\.?|de la manana|de la tarde|de la noche)`;
const TIME_RES = [
  // 9am, 9:30 pm, 9 p. m., 6 de la tarde (with or without «a las» / «at»)
  new RegExp(
    `${WORD}(?:(?:a las|a la|at)\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*${MERIDIEM}(?![\\p{L}])`,
    'u',
  ),
  // 21:00, a las 21:00, at 9:30
  new RegExp(`${WORD}(?:(?:a las|a la|at)\\s+)?(\\d{1,2}):(\\d{2})${END}`, 'u'),
  // a las 9, at 9 (a bare number needs the words)
  new RegExp(`${WORD}(?:a las|a la|at)\\s+(\\d{1,2})${END}`, 'u'),
];

function toTime(hour: number, minute: number, meridiem: string | undefined): string | null {
  if (minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    const pm = /^p|tarde|noche/.test(meridiem);
    const am = !pm;
    if (am) return hhmm(hour === 12 ? 0 : hour, minute);
    return hhmm(hour === 12 ? 12 : hour + 12, minute);
  }
  return hour > 23 ? null : hhmm(hour, minute);
}

/** Cuts [start, end) out of the title and tidies the spaces and leftover commas. */
function cut(text: string, start: number, end: number): string {
  return `${text.slice(0, start)} ${text.slice(end)}`
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/^[\s,.;-]+|[\s,;-]+$/g, '')
    .trim();
}

export function parseQuickAdd(text: string, today: string): QuickAdd {
  let title = text.trim();
  let dueTime: string | null = null;
  let dueDate: string | null = null;

  for (const re of TIME_RES) {
    const match = re.exec(plain(title));
    if (!match) continue;
    const time = toTime(Number(match[1]), Number(match[2] ?? 0), match[3]);
    if (!time) continue;
    dueTime = time;
    title = cut(title, match.index, match.index + match[0].length);
    break;
  }

  const date = DATE_RE.exec(plain(title));
  if (date) {
    if (date[1]) dueDate = addDays(today, 2);
    else if (date[2]) dueDate = addDays(today, 1);
    else if (date[3]) dueDate = today;
    else if (date[4]) {
      const ahead = (WEEKDAYS[date[4]]! - weekdayOf(today) + 7) % 7 || 7;
      dueDate = addDays(today, ahead);
    }
    title = cut(title, date.index, date.index + date[0].length);
  }

  // Nothing would be left of the title: keep the words as they were typed.
  if (!title) return { title: text.trim(), dueDate: null, dueTime: null };
  if (dueTime && !dueDate) dueDate = today;
  return { title, dueDate, dueTime };
}
