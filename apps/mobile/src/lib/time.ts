/**
 * Clock times in the phone's format: 24 h («21:30») or 12 h («9:30 p. m.»), as the system setting
 * says (expo-localization `uses24hourClock`), whatever the language.
 */

/** 24 h is built by hand («07:05»): some engines print «24:05» or ignore `hourCycle`. */
const clock24 = (h: number, m: number) =>
  `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

const clock12 = (date: Date, locale: string) =>
  new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true }).format(
    date,
  );

/** A moment as a time of day in the chosen clock. */
export function formatTimeOf(date: Date, locale: string, h24: boolean): string {
  return h24 ? clock24(date.getHours(), date.getMinutes()) : clock12(date, locale);
}

/** «HH:MM» (as the API stores it) shown in the chosen clock. */
export function formatClock(hhmm: string, locale: string, h24: boolean): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!match) return hhmm;
  return formatTimeOf(new Date(2000, 0, 1, Number(match[1]), Number(match[2])), locale, h24);
}

/** Short local date and time, e.g. «12 dic, 9:00 a. m.» or «12 dic, 21:00». */
export function formatDateTime(date: Date, locale: string, h24: boolean): string {
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date);
  return `${day}, ${formatTimeOf(date, locale, h24)}`;
}

/** «HH:MM» of a Date (local time), the API's format. */
export const toHhmm = (date: Date) => clock24(date.getHours(), date.getMinutes());
