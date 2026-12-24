import { getCalendars } from 'expo-localization';

/**
 * Whether the phone shows times in 24 h (system setting). Read on each call: changing the setting
 * applies the next time a screen renders.
 */
export function uses24h(): boolean {
  try {
    return getCalendars()[0]?.uses24hourClock ?? true;
  } catch {
    return true;
  }
}
