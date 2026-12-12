import type { ExpoConfig } from 'expo/config';
import { version } from './package.json';

// Single source of the app version: package.json. Android needs a growing integer too:
// MAJOR.MINOR.PATCH → MAJOR*10000 + MINOR*100 + PATCH (0.1.0 → 100), so minor/patch stay < 100.
const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
if (minor > 99 || patch > 99) throw new Error('minor and patch must stay below 100');
const versionCode = major * 10000 + minor * 100 + patch;

const config = (): ExpoConfig => ({
  name: 'Tareas',
  slug: 'todo',
  version,
  scheme: 'todo',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  android: {
    package: 'io.github.marcosalcaraz.todo',
    versionCode,
    // Least privilege: only INTERNET. The Expo template and expo-secure-store add these by default;
    // notifications (phase 3) will add what they need.
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.VIBRATE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    // Like other self-hosted apps, allow http:// for servers on a home network; the app warns
    // that it is unencrypted. https:// is unaffected.
    ['expo-build-properties', { android: { usesCleartextTraffic: true } }],
  ],
});

export default config;
