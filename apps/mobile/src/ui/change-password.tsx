import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorKey } from '../i18n/errors';
import { useSession } from '../session-context';
import { Body, Button, ErrorText, Field, Screen, Title } from './components';

/**
 * Password change: forced after an admin reset (the only screen, with «sign out»), or chosen from
 * the account (`onDone` goes back to it).
 */
export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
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
      onDone?.();
    } catch (e) {
      setError(authErrorKey(e, 'changePassword'));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>{t('auth.changePassword.title')}</Title>
      <Body>{t(onDone ? 'auth.changePassword.others' : 'auth.changePassword.required')}</Body>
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
      {!onDone && <Button title={t('auth.logout')} onPress={logout} variant="plain" />}
    </Screen>
  );
}
