import type { SessionDto } from '@todo/shared';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dataErrorKey } from '../i18n/errors';
import { uses24h } from '../clock';
import { formatTimeOf } from '../lib/time';
import { todo } from '../session-context';
import { Body, Button, ErrorText } from './components';
import { font, radius, useTheme } from './theme';

/** Signed-in devices of the account: end one or all the others. */
export function SessionsSettings() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [sessions, setSessions] = useState<SessionDto[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    todo.sessions.list().then(setSessions, (e: unknown) => setError(dataErrorKey(e)));
  }, []);
  useEffect(load, [load]);

  const when = (iso: string) => {
    const date = new Date(iso);
    const day = date.toLocaleDateString(i18n.language, { dateStyle: 'medium' });
    return `${day}, ${formatTimeOf(date, i18n.language, uses24h())}`;
  };
  const name = (s: SessionDto) => s.device ?? t(`sessions.kind.${s.kind}`);

  async function end(session: SessionDto) {
    try {
      await todo.sessions.end(session.id);
      setSessions((prev) => prev?.filter((s) => s.id !== session.id) ?? null);
      setError(null);
    } catch (e) {
      setError(dataErrorKey(e));
    }
  }

  async function endOthers() {
    try {
      const count = await todo.sessions.endOthers();
      setMessage(t('sessions.endedOthers', { count }));
      setError(null);
      load();
    } catch (e) {
      setError(dataErrorKey(e));
    }
  }

  const others = sessions?.filter((s) => !s.current) ?? [];
  return (
    <View style={styles.box}>
      {sessions?.map((s) => (
        <View key={s.id} style={[styles.row, { backgroundColor: theme.surface }]}>
          <View style={styles.text}>
            <Text style={[styles.name, { color: theme.text }]}>
              {`${s.kind === 'mobile' ? '📱' : '💻'} ${name(s)}`}
              {s.current ? ` · ${t('sessions.current')}` : ''}
            </Text>
            <Text style={[styles.meta, { color: theme.text2 }]}>
              {t('sessions.lastUsed', { when: when(s.lastUsedAt) })}
            </Text>
          </View>
          {!s.current && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('sessions.endLabel', { device: name(s) })}
              onPress={() => void end(s)}
              hitSlop={8}
            >
              <Text style={[styles.action, { color: theme.danger }]}>{t('sessions.end')}</Text>
            </Pressable>
          )}
        </View>
      ))}
      {others.length > 0 && (
        <Button title={t('sessions.endOthers')} variant="plain" onPress={() => void endOthers()} />
      )}
      {message && <Body muted>{message}</Body>}
      {error && <ErrorText>{t(error)}</ErrorText>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.md,
  },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: font.medium, fontSize: 15 },
  meta: { fontFamily: font.regular, fontSize: 13 },
  action: { fontFamily: font.semibold, fontSize: 14 },
});
