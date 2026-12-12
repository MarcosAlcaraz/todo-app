import { localIsoDate } from '@todo/shared';
import { api } from '../../api/client';

const KEY = 'todo.badge';

/** Whether the installed app shows the Today count on its icon (on by default). */
export const badgeEnabled = () => localStorage.getItem(KEY) !== 'off';

export const badgeSupported = () => typeof navigator !== 'undefined' && 'setAppBadge' in navigator;

type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/** Sets the icon badge to the number of tasks for today (overdue included), or clears it. */
export async function refreshBadge(): Promise<void> {
  const nav = navigator as BadgeNavigator;
  if (!nav.setAppBadge || !nav.clearAppBadge) return;
  try {
    if (!badgeEnabled()) {
      await nav.clearAppBadge();
      return;
    }
    const today = await api.views.get('today', { today: localIsoDate() });
    if (today.length > 0) await nav.setAppBadge(today.length);
    else await nav.clearAppBadge();
  } catch {
    // Offline or not allowed: the badge is a nicety.
  }
}

export function setBadgeEnabled(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  void refreshBadge();
}
