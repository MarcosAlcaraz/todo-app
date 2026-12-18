import type { ExpoConfig } from 'expo/config';
import { version } from './package.json';

// Single source of the app version: package.json. Android needs a growing integer too:
// MAJOR.MINOR.PATCH → MAJOR*10000 + MINOR*100 + PATCH (0.1.0 → 100), so minor/patch stay < 100.
const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
if (minor > 99 || patch > 99) throw new Error('minor and patch must stay below 100');
const versionCode = major * 10000 + minor * 100 + patch;

// Releases that announce new versions (phase 4). Forks set MOBILE_UPDATES_REPO=owner/repo, or leave
// it empty to turn the check off in their build.
const updatesRepo = process.env.MOBILE_UPDATES_REPO ?? 'MarcosAlcaraz/todo-app';

// Exported for the regression test (src/lib/build-config.test.ts).
export const ROOM_KEEP_RULES = [
  '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
  '-keep class androidx.work.impl.WorkDatabase_Impl { *; }',
].join('\n');

const config = (): ExpoConfig => ({
  // BRAND_SHORT_NAME of @todo/shared (the full name is "It's Done - ToDo").
  name: "It's Done",
  slug: 'todo',
  version,
  scheme: 'todo',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  icon: './assets/icon.png',
  android: {
    package: 'io.github.marcosalcaraz.todo',
    // Adaptive icon with a monochrome layer: Android 13+ themed icons tint it with the wallpaper colours.
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-foreground.png',
      monochromeImage: './assets/adaptive-monochrome.png',
      backgroundColor: '#2557d6',
    },
    versionCode,
    // Least privilege. Kept: INTERNET; POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED and VIBRATE for
    // reminders (they survive a reboot); WorkManager's for the background sync. No exact alarms:
    // reminders use the default delivery, which some phones may delay by a few minutes.
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.USE_EXACT_ALARM',
      // expo-notifications brings Firebase Cloud Messaging; reminders are local, so no push.
      'com.google.android.c2dm.permission.RECEIVE',
      'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ],
  },
  extra: { updatesRepo },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    ['expo-notifications', { icon: './assets/notification-icon.png', color: '#2557d6' }],
    '@react-native-community/datetimepicker',
    'expo-background-task',
    'expo-sharing',
    // Inter (OFL) embedded in the APK: no font is downloaded at run time.
    [
      'expo-font',
      {
        fonts: ['400Regular', '500Medium', '600SemiBold', '700Bold'].map(
          (w) => `./node_modules/@expo-google-fonts/inter/${w}/Inter_${w}.ttf`,
        ),
      },
    ],
    // Like other self-hosted apps, allow http:// for servers on a home network; the app warns
    // that it is unencrypted. https:// is unaffected.
    //
    // R8 (release builds) removed the no-arg constructor of WorkManager's Room database
    // (androidx.work.impl.WorkDatabase_Impl), which Room creates by reflection: the app crashed on
    // launch with NoSuchMethodException before loading any JS. WorkManager comes with
    // expo-background-task. Keep the constructor of every generated Room database.
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: true,
          extraProguardRules: ROOM_KEEP_RULES,
        },
      },
    ],
  ],
});

export default config;
