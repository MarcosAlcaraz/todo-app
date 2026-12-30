import '../src/i18n';
import { router, Stack } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { displayServer } from '../src/lib/server';
import {
  requestSync,
  SNOOZE_ACTION,
  snoozeFromNotification,
  taskIdOf,
  useLastNotificationResponse,
} from '../src/notifications';
import { useAccentSync } from '../src/accent-sync';
import { SessionProvider, startReminderSync, todo, useSession } from '../src/session-context';
import { Body, Button, Loading, Screen } from '../src/ui/components';
import { AppearanceProvider, font, useTheme } from '../src/ui/theme';

function Routes() {
  const { state, retry, server, changeServer } = useSession();
  const { t } = useTranslation();
  const theme = useTheme();
  const ready = state.status === 'signedIn' && !state.user.mustChangePassword;
  const response = useLastNotificationResponse();
  const opened = useRef(new Set<string>());
  useAccentSync(ready);

  // Reminders: sync when the session is ready and each time the app comes back to the front.
  useEffect(() => {
    if (!ready) return;
    startReminderSync();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') requestSync(todo);
    });
    return () => subscription.remove();
  }, [ready]);

  // A tapped reminder opens its task; its «Snooze» button moves it (once per notification).
  useEffect(() => {
    const taskId = taskIdOf(response);
    if (!ready || !taskId || !response) return;
    const key = `${response.notification.request.identifier}@${response.notification.date}@${response.actionIdentifier}`;
    if (opened.current.has(key)) return;
    opened.current.add(key);
    if (response.actionIdentifier === SNOOZE_ACTION) {
      void snoozeFromNotification(todo, response);
      return;
    }
    router.push({ pathname: '/task/[id]', params: { id: taskId } });
  }, [ready, response]);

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
  const withHeader = {
    headerShown: true,
    headerStyle: { backgroundColor: theme.surface },
    headerTintColor: theme.accent,
    headerTitleStyle: { color: theme.text, fontFamily: font.semibold },
    headerShadowVisible: false,
  };
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.bg },
      }}
    >
      <Stack.Protected guard={signedIn && !mustChange}>
        <Stack.Screen name="index" options={{ ...withHeader, title: t('lists.title') }} />
        <Stack.Screen name="list/[id]" options={withHeader} />
        <Stack.Screen name="task/[id]" options={{ ...withHeader, title: '' }} />
        <Stack.Screen name="account" options={{ ...withHeader, title: t('account.title') }} />
        <Stack.Screen
          name="password"
          options={{ ...withHeader, title: t('auth.changePassword.title') }}
        />
        <Stack.Screen name="tags" options={{ ...withHeader, title: t('tagsPage.title') }} />
        <Stack.Screen name="view/[kind]" options={withHeader} />
        <Stack.Screen name="process" options={{ ...withHeader, title: t('process.title') }} />
        <Stack.Screen name="focus" options={{ ...withHeader, title: t('focus.title') }} />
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

function ThemedStatusBar() {
  return <StatusBar style={useTheme().dark ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppearanceProvider>
        <SessionProvider>
          <ThemedStatusBar />
          <Routes />
        </SessionProvider>
      </AppearanceProvider>
    </SafeAreaProvider>
  );
}
