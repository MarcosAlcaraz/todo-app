import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorKey } from '../src/i18n/errors';
import { displayServer, isInsecure } from '../src/lib/server';
import { useSession } from '../src/session-context';
import { Body, Button, ErrorText, Field, Screen, Title } from '../src/ui/components';

export default function LoginScreen() {
  const { t } = useTranslation();
  const { login, server, changeServer } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (e) {
      setError(authErrorKey(e, 'login'));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>{t('auth.login.title')}</Title>
      {server && <Body muted>{t('auth.server', { host: displayServer(server) })}</Body>}
      {server && isInsecure(server) && <ErrorText>{t('server.insecure')}</ErrorText>}
      <Field
        label={t('auth.username')}
        icon="person-outline"
        placeholder={t('auth.usernamePlaceholder')}
        hint={t('auth.usernameHint')}
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        returnKeyType="next"
      />
      <Field
        label={t('auth.password')}
        icon="lock-closed-outline"
        placeholder="••••••••••"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {error && <ErrorText>{t(error)}</ErrorText>}
      <Button title={t('auth.login.submit')} onPress={submit} busy={busy} />
      <Body muted>{t('auth.login.noAccount')}</Body>
      <Button title={t('auth.changeServer')} onPress={changeServer} variant="plain" />
    </Screen>
  );
}
