import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  isInsecure,
  normalizeServerUrl,
  resolveServer,
  type ServerProblem,
} from '../src/lib/server';
import { useSession } from '../src/session-context';
import { Body, Button, ErrorText, Field, Screen, Title } from '../src/ui/components';

const problemKey: Record<ServerProblem, string> = {
  empty: 'server.errors.empty',
  invalidUrl: 'server.errors.invalidUrl',
  unreachable: 'server.errors.unreachable',
  notTodo: 'server.errors.notTodo',
};

export default function ServerScreen() {
  const { t } = useTranslation();
  const { selectServer } = useSession();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const typed = normalizeServerUrl(input);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await resolveServer(input);
    if (result.ok) {
      await selectServer(result.url);
    } else {
      setError(problemKey[result.problem]);
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>{t('app.name')}</Title>
      <Body>{t('server.description')}</Body>
      <Field
        label={t('server.url')}
        icon="globe-outline"
        placeholder={t('server.placeholder')}
        hint={t('server.hint')}
        value={input}
        onChangeText={setInput}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        textContentType="URL"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {typed && isInsecure(typed) && <ErrorText>{t('server.insecure')}</ErrorText>}
      {error && <ErrorText>{t(error)}</ErrorText>}
      <Button title={t('server.submit')} onPress={submit} busy={busy} />
    </Screen>
  );
}
