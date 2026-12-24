import {
  DEFAULT_FOCUS_MINUTES,
  endsAt,
  FOCUS_PRESETS,
  focusedMinutes,
  formatClock,
  isOver,
  isRunning,
  localIsoDate,
  newTimer,
  next,
  parseTimer,
  pause,
  remainingMs,
  reset,
  start,
  type FocusStats,
  type FocusTimer,
  type TaskDto,
} from '@todo/shared';
import { useLocalSearchParams } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { uses24h } from '../src/clock';
import { formatTimeOf } from '../src/lib/time';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dataErrorKey } from '../src/i18n/errors';
import { askNotificationPermission, cancelFocusEnd, scheduleFocusEnd } from '../src/notifications';
import { todo } from '../src/session-context';
import { Body, Button, ErrorText } from '../src/ui/components';
import { font, radius, useTheme } from '../src/ui/theme';
import { ChoiceDialog, ListRow, SectionTitle } from '../src/ui/todo';

const STORAGE_KEY = 'todo.focus';
const LENGTH_KEY = 'todo.focus.minutes';

/** Focus timer: rounds of focus and breaks, optionally on a task; finished rounds are logged. */
export default function FocusScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const params = useLocalSearchParams<{ task?: string }>();
  const [timer, setTimer] = useState<FocusTimer | null>(null);
  const [length, setLength] = useState(DEFAULT_FOCUS_MINUTES);
  const [now, setNow] = useState(() => Date.now());
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [stats, setStats] = useState<FocusStats | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handled = useRef<string | null>(null);

  const loadStats = useCallback(() => {
    todo.focus.stats(localIsoDate()).then(setStats, (e: unknown) => setError(dataErrorKey(e)));
  }, []);

  // Restore the stored timer (a task in the link takes over an idle one) and the candidates.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const storedLength = Number(await SecureStore.getItemAsync(LENGTH_KEY));
      const minutes = FOCUS_PRESETS.includes(storedLength) ? storedLength : DEFAULT_FOCUS_MINUTES;
      const raw = await SecureStore.getItemAsync(STORAGE_KEY).catch(() => null);
      let stored: FocusTimer | null;
      try {
        stored = parseTimer(JSON.parse(raw ?? 'null'));
      } catch {
        stored = null;
      }
      let initial = stored ?? newTimer(minutes);
      const wanted = typeof params.task === 'string' ? params.task : null;
      if (wanted && !isRunning(initial) && initial.elapsedMs === 0) {
        initial = { ...initial, taskId: wanted };
      }
      if (!alive) return;
      setLength(minutes);
      setTimer(initial);
      setNow(Date.now());
      let today = await todo.views.get('today', { today: localIsoDate() }).catch(() => []);
      if (wanted && !today.some((x) => x.id === wanted)) {
        const task = await todo.tasks.get(wanted).catch(() => null);
        if (task) today = [task, ...today];
      }
      if (alive) setTasks(today);
    })();
    loadStats();
    return () => {
      alive = false;
    };
  }, [params.task, loadStats]);

  const save = useCallback((value: FocusTimer) => {
    setTimer(value);
    void SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(value));
  }, []);

  const logFocus = useCallback(
    async (minutes: number, taskId: string | null) => {
      if (minutes < 1) return;
      try {
        await todo.focus.log({ minutes, day: localIsoDate(), taskId });
        loadStats();
      } catch (e) {
        setError(dataErrorKey(e));
      }
    },
    [loadStats],
  );

  // Ticks while running; at the end of a phase: log a focus round and wait at the next phase.
  useEffect(() => {
    if (!timer || !isRunning(timer)) return;
    const tick = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (!isOver(timer, at)) return;
      const key = `${timer.phase}:${timer.runningSince}:${timer.rounds}`;
      if (handled.current === key) return;
      handled.current = key;
      if (timer.phase === 'focus') void logFocus(focusedMinutes(timer, at), timer.taskId);
      save(next(timer, at, length));
    }, 250);
    return () => clearInterval(tick);
  }, [timer, length, logFocus, save]);

  if (!timer) return null;

  const running = isRunning(timer);
  const started = running || timer.elapsedMs > 0;
  const current = tasks.find((x) => x.id === timer.taskId);
  const maxDay = Math.max(1, ...(stats?.days.map((d) => d.minutes) ?? [0]));
  const ends = endsAt(timer, now);

  function toggle() {
    if (!timer) return;
    const at = Date.now();
    setNow(at);
    if (running) {
      save(pause(timer, at));
      void cancelFocusEnd();
      return;
    }
    const resumed = start(timer, at);
    save(resumed);
    // The phone tells when the phase ends, even with the app closed.
    void askNotificationPermission().then(() =>
      scheduleFocusEnd(
        endsAt(resumed, at)!,
        timer.phase === 'focus' ? t('focus.focusOver') : t('focus.breakOver'),
      ),
    );
  }

  function finish() {
    if (!timer) return;
    const at = Date.now();
    if (timer.phase === 'focus') void logFocus(focusedMinutes(timer, at), timer.taskId);
    save(next(timer, at, length));
    setNow(at);
    void cancelFocusEnd();
  }

  function chooseLength(minutes: number) {
    if (!timer) return;
    setLength(minutes);
    void SecureStore.setItemAsync(LENGTH_KEY, String(minutes));
    if (timer.phase === 'focus' && !started) save({ ...timer, minutes });
  }

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.clock, { backgroundColor: theme.surface }]}>
          <Text
            style={[styles.phase, { color: timer.phase === 'focus' ? theme.accent : theme.text2 }]}
          >
            {t(`focus.phase.${timer.phase}`)}
          </Text>
          <Text
            accessibilityRole="timer"
            style={[styles.time, { color: theme.text }]}
            accessibilityLabel={formatClock(remainingMs(timer, now))}
          >
            {formatClock(remainingMs(timer, now))}
          </Text>
          {ends !== null && (
            <Body muted>
              {t('focus.endsAt', {
                time: formatTimeOf(new Date(ends), i18n.language, uses24h()),
              })}
            </Body>
          )}
          <Body muted>{t('focus.rounds', { count: timer.rounds })}</Body>
        </View>

        <Button
          title={running ? t('focus.pause') : started ? t('focus.resume') : t('focus.start')}
          onPress={toggle}
        />
        {started && (
          <Button
            title={timer.phase === 'focus' ? t('focus.finish') : t('focus.skipBreak')}
            variant="plain"
            onPress={finish}
          />
        )}
        {started && (
          <Button
            title={t('focus.reset')}
            variant="plain"
            onPress={() => {
              save(reset(timer));
              void cancelFocusEnd();
            }}
          />
        )}

        <View style={styles.chips} accessibilityLabel={t('focus.length')}>
          {FOCUS_PRESETS.map((m) => {
            const selected = length === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => chooseLength(m)}
                style={[
                  styles.chip,
                  { borderColor: selected ? theme.accent : theme.border },
                  selected && { backgroundColor: theme.accent },
                ]}
              >
                <Text style={[styles.chipText, { color: selected ? theme.onAccent : theme.text }]}>
                  {t('focus.minutes', { count: m })}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <ListRow
          title={t('focus.task')}
          trailing={
            <Text style={[styles.value, { color: theme.text2 }]} numberOfLines={1}>
              {current?.title ?? t('focus.noTask')}
            </Text>
          }
          onPress={() => setPicking(true)}
        />

        {stats && (
          <>
            <SectionTitle>{t('focus.statsTitle')}</SectionTitle>
            <Body>
              {t('focus.today', { minutes: stats.today.minutes, count: stats.today.sessions })}
            </Body>
            <View style={styles.days} accessibilityLabel={t('focus.week')}>
              {stats.days.map((d) => (
                <View
                  key={d.day}
                  style={styles.dayCol}
                  accessible
                  accessibilityLabel={`${d.day}: ${d.minutes} min`}
                >
                  <View
                    style={[
                      styles.bar,
                      { backgroundColor: theme.accent, height: `${(d.minutes / maxDay) * 100}%` },
                    ]}
                  />
                  <Text style={[styles.dayLabel, { color: theme.text2 }]}>{d.day.slice(8)}</Text>
                </View>
              ))}
            </View>
            {stats.tasks.length > 0 && (
              <>
                <SectionTitle>{t('focus.topTasks')}</SectionTitle>
                {stats.tasks.map((x) => (
                  <Body key={x.taskId}>{`${x.title} — ${x.minutes} min`}</Body>
                ))}
              </>
            )}
          </>
        )}
        {error && <ErrorText>{t(error)}</ErrorText>}
      </ScrollView>
      <ChoiceDialog
        visible={picking}
        title={t('focus.task')}
        options={[
          { key: '', label: t('focus.noTask') },
          ...tasks.map((x) => ({ key: x.id, label: x.title })),
        ]}
        onPick={(key) => save({ ...timer, taskId: key || null })}
        onClose={() => setPicking(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  clock: { alignItems: 'center', padding: 24, borderRadius: radius.lg, gap: 4 },
  phase: { fontFamily: font.semibold, fontSize: 16 },
  time: { fontFamily: font.semibold, fontSize: 64, fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6 },
  chipText: { fontFamily: font.medium, fontSize: 14 },
  value: { fontFamily: font.regular, fontSize: 14, maxWidth: 180 },
  days: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 96 },
  dayCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'stretch' },
  bar: { minHeight: 2, borderRadius: 6 },
  dayLabel: { fontFamily: font.regular, fontSize: 12, textAlign: 'center' },
});
