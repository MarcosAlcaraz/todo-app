import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, Switch, Text, View } from 'react-native';
import { displayServer, isInsecure } from '../src/lib/server';
import { useSession } from '../src/session-context';
import { AppearanceSettings } from '../src/ui/appearance';
import { BackupSettings } from '../src/ui/backup';
import { SessionsSettings } from '../src/ui/sessions';
import { EmailSetting } from '../src/ui/sharing';
import { ReminderSettings } from '../src/ui/reminder-settings';
import { UsernameSetting } from '../src/ui/username';
import { Body, Button, ErrorText, Screen, Title } from '../src/ui/components';
import { font, useTheme } from '../src/ui/theme';
import { installedVersion, setUpdatesEnabled, updatesEnabled, updatesRepo } from '../src/updates';

export default function AccountScreen() {
  const { t } = useTranslation();
  const { state, server, logout, changeServer } = useSession();
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [checkUpdates, setCheckUpdates] = useState(false);

  useEffect(() => {
    let alive = true;
    void updatesEnabled().then((enabled) => {
      if (alive) setCheckUpdates(enabled);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (state.status !== 'signedIn') return null;

  return (
    <Screen>
      <Title>{t('app.name')}</Title>
      <Body>{t('account.signedInAs', { username: state.user.username })}</Body>
      {server && <Body muted>{t('auth.server', { host: displayServer(server) })}</Body>}
      {server && isInsecure(server) && <ErrorText>{t('server.insecure')}</ErrorText>}
      <UsernameSetting username={state.user.username} />
      <EmailSetting />
      <Button
        title={t('auth.changePassword.title')}
        variant="plain"
        onPress={() => router.push('/password')}
      />
      <AppearanceSettings />
      <ReminderSettings />
      <Text style={{ color: theme.text, fontFamily: font.semibold, fontSize: 16 }}>
        {t('backup.title')}
      </Text>
      <BackupSettings />
      <Text style={{ color: theme.text, fontFamily: font.semibold, fontSize: 16 }}>
        {t('sessions.title')}
      </Text>
      <SessionsSettings />
      {updatesRepo && (
        <View style={styles.setting}>
          <View style={styles.settingText}>
            <Text style={{ color: theme.text, fontFamily: font.regular, fontSize: 16 }}>
              {t('updates.setting')}
            </Text>
            <Text style={{ color: theme.text2, fontFamily: font.regular, fontSize: 13 }}>
              {t('updates.settingHint')}
            </Text>
          </View>
          <Switch
            accessibilityLabel={t('updates.setting')}
            value={checkUpdates}
            onValueChange={(value) => {
              setCheckUpdates(value);
              void setUpdatesEnabled(value);
            }}
          />
        </View>
      )}
      <Button title={t('tagsPage.title')} variant="plain" onPress={() => router.push('/tags')} />
      <Body muted>{t('updates.version', { version: installedVersion })}</Body>
      {updatesRepo && (
        <Button
          title={t('about.github')}
          variant="plain"
          accessibilityHint={t('about.githubHint')}
          onPress={() => void Linking.openURL(`https://github.com/${updatesRepo}`)}
        />
      )}
      <Button
        title={t('auth.logout')}
        busy={busy}
        onPress={() => {
          setBusy(true);
          void logout();
        }}
      />
      <Button
        title={t('auth.changeServer')}
        variant="plain"
        onPress={() => {
          setBusy(true);
          void changeServer();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingText: { flex: 1, gap: 2 },
});
