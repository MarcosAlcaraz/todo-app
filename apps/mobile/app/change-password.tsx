import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorKey } from '../src/i18n/errors';
import { useSession } from '../src/session-context';
import { Body, Button, ErrorText, Field, Screen, Title } from '../src/ui/components';

export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const { changePassword, logout } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await changePassword(current, next);
    } catch (e) {
      setError(authErrorKey(e, 'changePassword'));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>{t('auth.changePassword.title')}</Title>
      <Body>{t('auth.changePassword.required')}</Body>
      <Field
        label={t('auth.changePassword.current')}
        icon="lock-closed-outline"
        hint={t('auth.changePassword.currentHint')}
        value={current}
        onChangeText={setCurrent}
        secureTextEntry
        autoComplete="current-password"
      />
      <Field
        label={t('auth.changePassword.new')}
        icon="key-outline"
        hint={t('auth.changePassword.hint')}
        value={next}
        onChangeText={setNext}
        secureTextEntry
        autoComplete="new-password"
        onSubmitEditing={submit}
      />
      {error && <ErrorText>{t(error)}</ErrorText>}
      <Button title={t('auth.changePassword.submit')} onPress={submit} busy={busy} />
      <Button title={t('auth.logout')} onPress={logout} variant="plain" />
    </Screen>
  );
}
