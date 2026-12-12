import { listTree, TASK_VIEW_KINDS, type ListDto, type TaskViewKind } from '@todo/shared';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Linking, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dataErrorKey } from '../src/i18n/errors';
import { byPosition, replaceById } from '../src/lib/tasks';
import { todo } from '../src/session-context';
import { checkForUpdate, dismissUpdate } from '../src/updates';
import { Body, Button, ErrorText } from '../src/ui/components';
import { useListMenu } from '../src/ui/list-menu';
import { font, radius, useTheme } from '../src/ui/theme';
import {
  HeaderButton,
  ListDot,
  ListRow,
  listStyles,
  PromptDialog,
  SectionTitle,
} from '../src/ui/todo';

type Dialog = { kind: 'create' } | { kind: 'rename'; list: ListDto } | null;

type Row =
  | { kind: 'view'; view: TaskViewKind }
  | { kind: 'focus' }
  | { kind: 'list'; list: ListDto; indent: boolean }
  | { kind: 'archivedHeader'; count: number };

export default function ListsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [lists, setLists] = useState<ListDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [update, setUpdate] = useState<{ version: string; url: string } | null>(null);

  useEffect(() => {
    let alive = true;
    void checkForUpdate().then((found) => {
      if (alive) setUpdate(found);
    });
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(() => {
    todo.lists
      .all()
      .then((all) => {
        setLists([...all].sort(byPosition));
        setError(null);
      })
      .catch((e: unknown) => setError(dataErrorKey(e)))
      .finally(() => setRefreshing(false));
  }, []);

  // Reload whenever the screen comes back (e.g. after deleting a list elsewhere).
  useFocusEffect(load);

  const [showArchived, setShowArchived] = useState(false);
  const menu = useListMenu({
    lists: lists ?? [],
    onChange: (saved, refetch) => {
      setLists((prev) => replaceById(prev ?? [], saved.id, saved));
      if (refetch) load();
    },
    onRename: (list) => setDialog({ kind: 'rename', list }),
    onDeleted: (list) => {
      setLists((prev) => replaceById(prev ?? [], list.id, null));
      load();
    },
    onError: setError,
  });

  const tree = listTree(lists ?? []);
  const rows: Row[] = [
    ...TASK_VIEW_KINDS.map((view) => ({ kind: 'view' as const, view })),
    { kind: 'focus' as const },
    ...tree.active.flatMap(({ list, children }) => [
      { kind: 'list' as const, list, indent: false },
      ...children.map((child) => ({ kind: 'list' as const, list: child, indent: true })),
    ]),
    ...(tree.archived.length > 0
      ? [{ kind: 'archivedHeader' as const, count: tree.archived.length }]
      : []),
    ...(showArchived
      ? tree.archived.map((list) => ({ kind: 'list' as const, list, indent: false }))
      : []),
  ];

  async function submit(name: string): Promise<string | null> {
    try {
      if (dialog?.kind === 'rename') {
        const saved = await todo.lists.rename(dialog.list.id, name);
        setLists((prev) => replaceById(prev ?? [], saved.id, saved));
      } else {
        const created = await todo.lists.create(name);
        setLists((prev) => [...(prev ?? []), created]);
      }
      return null;
    } catch (e) {
      return t(dataErrorKey(e));
    }
  }

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <HeaderButton
              title={t('account.title')}
              label={t('account.title')}
              onPress={() => router.push('/account')}
            />
          ),
        }}
      />
      <FlatList
        data={rows}
        keyExtractor={(row) =>
          row.kind === 'list' ? row.list.id : row.kind === 'view' ? `view-${row.view}` : row.kind
        }
        contentContainerStyle={listStyles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        ListHeaderComponent={
          error || update ? (
            <View style={{ gap: 8 }}>
              {update && (
                <View
                  style={[
                    styles.banner,
                    { backgroundColor: theme.surface, borderColor: theme.accent },
                  ]}
                >
                  <Body>{t('updates.available', { version: update.version })}</Body>
                  <Button
                    title={t('updates.download')}
                    onPress={() => void Linking.openURL(update.url)}
                  />
                  <Button
                    title={t('updates.dismiss')}
                    variant="plain"
                    onPress={() => {
                      void dismissUpdate(update.version);
                      setUpdate(null);
                    }}
                  />
                </View>
              )}
              {error && <ErrorText>{t(error)}</ErrorText>}
            </View>
          ) : undefined
        }
        ListEmptyComponent={lists ? <Body muted>{t('lists.empty')}</Body> : undefined}
        renderItem={({ item }) =>
          item.kind === 'view' ? (
            <ListRow
              title={t(`views.${item.view}`)}
              leading={<Text style={styles.icon}>{VIEW_ICONS[item.view]}</Text>}
              onPress={() => router.push({ pathname: '/view/[kind]', params: { kind: item.view } })}
            />
          ) : item.kind === 'focus' ? (
            <ListRow
              title={t('focus.title')}
              leading={<Text style={styles.icon}>⏱️</Text>}
              onPress={() => router.push('/focus')}
            />
          ) : item.kind === 'archivedHeader' ? (
            <SectionTitle onPress={() => setShowArchived((v) => !v)}>
              {`${showArchived ? '▾' : '▸'} ${t('lists.archived', { count: item.count })}`}
            </SectionTitle>
          ) : (
            <ListRow
              title={item.list.name}
              indent={item.indent}
              accessibilityHint={t('lists.options', { name: item.list.name })}
              accessibilityLabel={
                item.list.taskCount > 0
                  ? `${item.list.name}, ${t('lists.progress', {
                      done: item.list.doneCount,
                      total: item.list.taskCount,
                    })}`
                  : item.list.name
              }
              leading={
                item.list.inbox ? (
                  <Text style={styles.icon}>📥</Text>
                ) : (
                  <ListDot color={item.list.color} />
                )
              }
              trailing={
                item.list.taskCount > 0 ? (
                  <Text style={[styles.progress, { color: theme.text2 }]}>
                    {item.list.doneCount}/{item.list.taskCount}
                  </Text>
                ) : undefined
              }
              onPress={() => router.push({ pathname: '/list/[id]', params: { id: item.list.id } })}
              onLongPress={() => menu.open(item.list)}
            />
          )
        }
      />
      <View style={listStyles.footer}>
        <Button title={t('lists.new')} onPress={() => setDialog({ kind: 'create' })} />
      </View>
      <PromptDialog
        visible={dialog !== null}
        title={dialog?.kind === 'rename' ? t('lists.renameTitle') : t('lists.new')}
        label={t('lists.name')}
        initial={dialog?.kind === 'rename' ? dialog.list.name : ''}
        confirm={dialog?.kind === 'rename' ? t('common.save') : t('common.create')}
        onSubmit={submit}
        onClose={() => setDialog(null)}
      />
      {menu.dialogs}
    </SafeAreaView>
  );
}

const VIEW_ICONS: Record<TaskViewKind, string> = { today: '☀️', upcoming: '📅', completed: '✅' };

const styles = StyleSheet.create({
  icon: { fontSize: 15 },
  banner: { borderWidth: 1, borderRadius: radius.md, padding: 14, gap: 8 },
  progress: { fontFamily: font.regular, fontSize: 13 },
});
