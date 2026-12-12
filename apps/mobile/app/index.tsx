import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { displayServer } from '../src/lib/server';
import { useSession } from '../src/session-context';
import { Body, Button, Screen, Title } from '../src/ui/components';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { state, server, logout } = useSession();
  const [busy, setBusy] = useState(false);
  if (state.status !== 'signedIn') return null;

  return (
    <Screen>
      <Title>{t('app.name')}</Title>
      <Body>{t('home.greeting', { username: state.user.username })}</Body>
      <Body muted>{t('home.comingSoon')}</Body>
      {server && <Body muted>{t('auth.server', { host: displayServer(server) })}</Body>}
      <Button
        title={t('auth.logout')}
        variant="plain"
        busy={busy}
        onPress={() => {
          setBusy(true);
          void logout();
        }}
      />
    </Screen>
  );
}
