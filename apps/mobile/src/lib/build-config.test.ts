import { describe, expect, it } from 'vitest';
import config, { ROOM_KEEP_RULES } from '../../app.config';

// Regression: R8 stripped WorkDatabase_Impl.<init>() and the release APK crashed on launch.
describe('Android release build config', () => {
  it('keeps the Room database constructors through R8', () => {
    const plugins = config().plugins ?? [];
    const buildProperties = plugins.find(
      (p): p is [string, { android: { extraProguardRules?: string } }] =>
        Array.isArray(p) && p[0] === 'expo-build-properties',
    );
    expect(buildProperties?.[1].android.extraProguardRules).toBe(ROOM_KEEP_RULES);
    expect(ROOM_KEEP_RULES).toContain('androidx.room.RoomDatabase { <init>(); }');
  });
});
