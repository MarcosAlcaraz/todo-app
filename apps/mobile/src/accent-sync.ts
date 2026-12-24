import { isAccentChoice } from '@todo/shared';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { todo } from './session-context';
import { useAppearance } from './ui/theme';

/**
 * custom-accent: the account's colour (chosen on the web or another phone) wins over this phone's.
 * Read when the session is ready and each time the app comes back to the front.
 */
export function useAccentSync(ready: boolean) {
  const { setAccent } = useAppearance();
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const pull = () =>
      void todo.preferences
        .get()
        .then((prefs) => {
          if (alive && isAccentChoice(prefs.accent)) setAccent(prefs.accent);
        })
        .catch(() => undefined);
    pull();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') pull();
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, [ready, setAccent]);
}

/** Saves the colour in the account so the web and other phones use it (best effort). */
export function saveAccent(accent: Parameters<ReturnType<typeof useAppearance>['setAccent']>[0]) {
  void todo.preferences.update({ accent }).catch(() => undefined);
}
