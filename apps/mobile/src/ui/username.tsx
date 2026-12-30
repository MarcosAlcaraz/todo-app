import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { authErrorKey } from '../i18n/errors';
import { useSession } from '../session-context';
import { Body, Button, ErrorText, Field } from './components';

/** Changes the own username; the server asks for the password. */
export function UsernameSetting({ username }: { username: string }) {
  const { t } = useTranslation();
  const { changeUsername } = useSession();
  const [name, setName] = useState(username);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; key: string } | null>(null);
  const wanted = name.trim().toLowerCase();
  const changed = wanted !== '' && wanted !== username;

  async function save() {
    if (busy || !changed || !password) return;
    setBusy(true);
    setMessage(null);
    try {
      await changeUsername(wanted, password);
      setName(wanted);
      setPassword('');
      setMessage({ error: false, key: 'settings.usernameSaved' });
    } catch (e) {
      setMessage({ error: true, key: authErrorKey(e, 'changeUsername') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.setting}>
      <Field
        label={t('auth.username')}
        icon="person-outline"
        hint={t('settings.usernameHint')}
        value={name}
        onChangeText={setName}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        maxLength={32}
      />
      {changed && (
        <Field
          label={t('auth.changePassword.current')}
          icon="lock-closed-outline"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          onSubmitEditing={() => void save()}
        />
      )}
      {message &&
        (message.error ? (
          <ErrorText>{t(message.key)}</ErrorText>
        ) : (
          <Body muted>{t(message.key)}</Body>
        ))}
      {changed && (
        <Button
          title={t('settings.usernameSave')}
          variant="plain"
          busy={busy}
          onPress={() => void save()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ setting: { gap: 8 } });
