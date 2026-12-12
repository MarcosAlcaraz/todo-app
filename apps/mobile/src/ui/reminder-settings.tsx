import { REMINDER_OFFSETS, type Preferences } from '@todo/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { dataErrorKey } from '../i18n/errors';
import { deviceTimeZone } from '../lib/reminders';
import { badgeEnabled, requestSync, setBadgeEnabled } from '../notifications';
import { todo } from '../session-context';
import { ErrorText } from './components';
import { useOffsetLabel } from './reminder';
import { font, useTheme } from './theme';
import { ChoiceDialog, ListRow } from './todo';

/** Account settings of reminders-plus: default reminder and the icon badge. */
export function ReminderSettings() {
  const { t } = useTranslation();
  const theme = useTheme();
  const offset = useOffsetLabel();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [badge, setBadge] = useState(true);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    todo.preferences.get().then(
      (p) => alive && setPrefs(p),
      (e: unknown) => alive && setError(dataErrorKey(e)),
    );
    void badgeEnabled().then((on) => alive && setBadge(on));
    return () => {
      alive = false;
    };
  }, []);

  async function saveDefault(key: string) {
    try {
      setPrefs(
        await todo.preferences.update({
          defaultReminderMinutes: key === 'none' ? null : Number(key),
          timeZone: deviceTimeZone(),
        }),
      );
      setError(null);
    } catch (e) {
      setError(dataErrorKey(e));
    }
  }

  const current = prefs?.defaultReminderMinutes;
  return (
    <View style={styles.box}>
      <ListRow
        title={t('settings.defaultReminder')}
        accessibilityHint={t('settings.defaultReminderHint')}
        trailing={
          <Text style={[styles.value, { color: theme.text2 }]}>
            {current == null ? t('settings.noDefault') : offset(current)}
          </Text>
        }
        onPress={() => prefs && setPicking(true)}
      />
      <Text style={[styles.hint, { color: theme.text2 }]}>{t('settings.defaultReminderHint')}</Text>
      <View style={styles.setting}>
        <Text style={[styles.label, { color: theme.text }]}>{t('settings.badge')}</Text>
        <Switch
          accessibilityLabel={t('settings.badge')}
          value={badge}
          onValueChange={(on) => {
            setBadge(on);
            void setBadgeEnabled(on).then(() => requestSync(todo));
          }}
        />
      </View>
      {error && <ErrorText>{t(error)}</ErrorText>}
      <ChoiceDialog
        visible={picking}
        title={t('settings.defaultReminder')}
        options={[
          { key: 'none', label: t('settings.noDefault') },
          ...REMINDER_OFFSETS.map((m) => ({ key: String(m), label: offset(m) })),
        ]}
        onPick={(key) => void saveDefault(key)}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  value: { fontFamily: font.regular, fontSize: 14 },
  hint: { fontFamily: font.regular, fontSize: 13 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { flex: 1, fontFamily: font.regular, fontSize: 16 },
});
