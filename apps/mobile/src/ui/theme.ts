import { useColorScheme } from 'react-native';

// Same palette as the web (packages/shared/styles/base.css): light and dark.
const light = {
  bg: '#f5f5f7',
  surface: '#ffffff',
  text: '#1d1d1f',
  text2: '#6e6e73',
  border: 'rgba(0, 0, 0, 0.14)',
  accent: '#0071e3',
  onAccent: '#ffffff',
  danger: '#e30000',
};

const dark: typeof light = {
  bg: '#000000',
  surface: '#1c1c1e',
  text: '#f5f5f7',
  text2: '#98989d',
  border: 'rgba(255, 255, 255, 0.16)',
  accent: '#0a84ff',
  onAccent: '#ffffff',
  danger: '#ff453a',
};

export type Theme = typeof light;

export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

export const radius = { sm: 8, md: 12, lg: 18 };
