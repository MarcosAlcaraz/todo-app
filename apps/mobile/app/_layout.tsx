import '../src/i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { displayServer } from '../src/lib/server';
import { SessionProvider, useSession } from '../src/session-context';
import { Body, Button, Loading, Screen } from '../src/ui/components';
import { useTheme } from '../src/ui/theme';

function Routes() {
  const { state, retry, server, changeServer } = useSession();
  const { t } = useTranslation();
  const theme = useTheme();

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'offline') {
    return (
      <Screen>
        <Body>{t('app.offline')}</Body>
        {server && <Body muted>{t('auth.server', { host: displayServer(server) })}</Body>}
        <Button title={t('app.retry')} onPress={retry} />
        <Button title={t('auth.changeServer')} onPress={changeServer} variant="plain" />
      </Screen>
    );
  }

  const signedIn = state.status === 'signedIn';
  const mustChange = signedIn && state.user.mustChangePassword;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.bg },
      }}
    >
      <Stack.Protected guard={signedIn && !mustChange}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={mustChange}>
        <Stack.Screen name="change-password" />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'signedOut'}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'noServer'}>
        <Stack.Screen name="server" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="auto" />
        <Routes />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
