import { Platform } from 'react-native';

/** «Pixel 8 · Android 15» for the server's list of signed-in devices. */
export function deviceLabel(): string | undefined {
  if (Platform.OS !== 'android') return undefined;
  const { Model, Release } = Platform.constants as { Model?: string; Release?: string };
  const parts = [Model?.trim(), Release ? `Android ${Release}` : 'Android'].filter(Boolean);
  return parts.join(' · ').slice(0, 100) || undefined;
}
