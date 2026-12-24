import {
  accentShades,
  DEFAULT_ACCENT,
  isAccentChoice,
  isThemePreference,
  RADIUS,
  SURFACES,
  type AccentChoice,
  type ThemePreference,
} from '@todo/shared';
import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

// Same tokens as the web (packages/shared/src/brand.ts): surfaces per mode plus the chosen accent.
const base = {
  light: {
    ...SURFACES.light,
    text: '#1d1d1f',
    text2: '#6e6e73',
    border: 'rgba(0, 0, 0, 0.14)',
    danger: '#d70015',
    star: '#c56a00',
  },
  dark: {
    ...SURFACES.dark,
    text: '#f5f5f7',
    text2: '#98989d',
    border: 'rgba(255, 255, 255, 0.16)',
    danger: '#ff453a',
    star: '#ff9f0a',
  },
};

export interface Theme {
  bg: string;
  surface: string;
  text: string;
  text2: string;
  border: string;
  danger: string;
  star: string;
  accent: string;
  onAccent: string;
  dark: boolean;
}

export const radius = { sm: RADIUS.sm, md: RADIUS.md, lg: RADIUS.lg, pill: RADIUS.pill };

/** Inter, embedded in the APK (expo-font plugin): one family per weight on Android. */
export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export function buildTheme(mode: 'light' | 'dark', accent: AccentChoice): Theme {
  return { ...base[mode], ...accentShades(accent)[mode], dark: mode === 'dark' };
}

const THEME_KEY = 'todo.theme';
const ACCENT_KEY = 'todo.accent';

interface AppearanceValue {
  theme: Theme;
  preference: ThemePreference;
  accent: AccentChoice;
  setPreference(value: ThemePreference): void;
  /** Applies and stores the colour on this phone (the account copy is saved by the caller). */
  setAccent(value: AccentChoice): void;
}

const AppearanceContext = createContext<AppearanceValue | null>(null);

/** Theme and accent chosen on this phone (stored), applied to every screen. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>('system');
  const [accent, setAccent] = useState<AccentChoice>(DEFAULT_ACCENT);

  useEffect(() => {
    let alive = true;
    void Promise.all([
      SecureStore.getItemAsync(THEME_KEY),
      SecureStore.getItemAsync(ACCENT_KEY),
    ]).then(([storedTheme, storedAccent]) => {
      if (!alive) return;
      if (isThemePreference(storedTheme)) setPreference(storedTheme);
      if (isAccentChoice(storedAccent)) setAccent(storedAccent);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Stable, so effects that sync the colour do not re-run on every change.
  const chooseAccent = useCallback((next: AccentChoice) => {
    setAccent(next);
    void SecureStore.setItemAsync(ACCENT_KEY, next);
  }, []);

  const value = useMemo<AppearanceValue>(() => {
    const mode = preference === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : preference;
    return {
      theme: buildTheme(mode, accent),
      preference,
      accent,
      setPreference(next) {
        setPreference(next);
        void SecureStore.setItemAsync(THEME_KEY, next);
      },
      setAccent: chooseAccent,
    };
  }, [preference, accent, scheme, chooseAccent]);

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error('useAppearance must be used inside AppearanceProvider');
  return value;
}

export const useTheme = (): Theme => useAppearance().theme;
