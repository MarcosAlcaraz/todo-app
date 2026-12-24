import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './components';
import { Icon, type IconName } from './icon';
import { font, radius, useTheme } from './theme';

const SEEN_KEY = 'todo.welcomed.v1';
const PAGES: { icon: IconName; key: string }[] = [
  { icon: 'checkbox-outline', key: 'lists' },
  { icon: 'sunny-outline', key: 'views' },
  { icon: 'flash-outline', key: 'quick' },
  { icon: 'ellipsis-vertical', key: 'options' },
];

/** First run on this phone: four short pages on how the app works; shown once. */
export function Welcome() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [visible, setVisible] = useState(false);
  const [page, setPage] = useState(0);

  useEffect(() => {
    let alive = true;
    SecureStore.getItemAsync(SEEN_KEY).then(
      (seen) => alive && setVisible(seen !== '1'),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);

  const close = () => {
    setVisible(false);
    void SecureStore.setItemAsync(SEEN_KEY, '1').catch(() => undefined);
  };
  const current = PAGES[page]!;
  const last = page === PAGES.length - 1;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={[styles.fill, { backgroundColor: theme.bg }]}>
        <View style={styles.body}>
          <View style={[styles.icon, { backgroundColor: theme.accent }]}>
            <Icon name={current.icon} size={44} color={theme.onAccent} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
            {t(`welcome.${current.key}.title`)}
          </Text>
          <Text style={[styles.text, { color: theme.text2 }]}>
            {t(`welcome.${current.key}.body`)}
          </Text>
        </View>
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={t('welcome.progress', { n: page + 1, total: PAGES.length })}
        >
          {PAGES.map((p, i) => (
            <View
              key={p.key}
              style={[styles.dot, { backgroundColor: i === page ? theme.accent : theme.border }]}
            />
          ))}
        </View>
        <View style={styles.actions}>
          <Button
            title={last ? t('welcome.start') : t('welcome.next')}
            onPress={() => (last ? close() : setPage((n) => n + 1))}
          />
          {!last && <Button title={t('welcome.skip')} variant="plain" onPress={close} />}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 32 },
  icon: {
    width: 96,
    height: 96,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: font.bold, fontSize: 26, textAlign: 'center' },
  text: { fontFamily: font.regular, fontSize: 17, lineHeight: 25, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingBottom: 16 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  actions: { paddingHorizontal: 24, paddingBottom: 24, gap: 4 },
});
