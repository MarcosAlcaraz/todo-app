import {
  listTree,
  localIsoDate,
  TASK_VIEW_KINDS,
  UPCOMING_DAYS,
  type ListDto,
  type TaskViewKind,
} from '@todo/shared';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dataErrorKey } from '../src/i18n/errors';
import { isShared } from '../src/lib/sharing';
import { byPosition, replaceById } from '../src/lib/tasks';
import { todo, useSession } from '../src/session-context';
import { useAvailableUpdate } from '../src/updates';
import { BrandTitle } from '../src/ui/brand';
import { Button, ErrorText } from '../src/ui/components';
import { Icon, type IconName } from '../src/ui/icon';
import { useListMenu } from '../src/ui/list-menu';
import { Invitations } from '../src/ui/sharing';
import { font, radius, useTheme } from '../src/ui/theme';
import {
  Avatar,
  EmptyState,
  ListDot,
  ListRow,
  listStyles,
  PromptDialog,
  SectionTitle,
  UpdateButton,
} from '../src/ui/todo';
import { VIEW_ICONS } from '../src/ui/view-icons';
import { Welcome } from '../src/ui/welcome';

type Dialog = { kind: 'create' } | { kind: 'rename'; list: ListDto } | null;

type Row =
  | { kind: 'cards' }
  | { kind: 'section'; title: string }
  | { kind: 'list'; list: ListDto; indent: boolean }
  | { kind: 'archivedHeader'; count: number }
  | { kind: 'empty' };

type Counts = Partial<Record<TaskViewKind, number>>;

export default function ListsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { state } = useSession();
  const [lists, setLists] = useState<ListDto[] | null>(null);
  const [counts, setCounts] = useState<Counts>({});
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const update = useAvailableUpdate();

  const load = useCallback(() => {
    todo.lists
      .all()
      .then((all) => {
        setLists([...all].sort(byPosition));
        setError(null);
      })
      .catch((e: unknown) => setError(dataErrorKey(e)))
      .finally(() => setRefreshing(false));
    // How many tasks each view holds (the cards show it); a failure only hides the number.
    const today = localIsoDate();
    const kinds: TaskViewKind[] = ['today', 'upcoming', 'assigned'];
    void Promise.all(
      kinds.map((kind) =>
        todo.views.get(kind, { today, ...(kind === 'upcoming' && { days: UPCOMING_DAYS }) }).then(
          (tasks) => [kind, tasks.length] as const,
          () => [kind, undefined] as const,
        ),
      ),
    ).then((pairs) => setCounts(Object.fromEntries(pairs)));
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
  const mine = tree.active.filter(({ list }) => list.role !== 'member');
  const sharedWithMe = tree.active.filter(({ list }) => list.role === 'member');
  const anyShared = (lists ?? []).some(isShared);
  const flatten = (nodes: typeof tree.active) =>
    nodes.flatMap(({ list, children }) => [
      { kind: 'list' as const, list, indent: false },
      ...children.map((child) => ({ kind: 'list' as const, list: child, indent: true })),
    ]);
  const rows: Row[] = [
    { kind: 'cards' },
    { kind: 'section', title: t('lists.mine') },
    ...flatten(mine),
    ...(lists && mine.length === 0 ? [{ kind: 'empty' as const }] : []),
    ...(sharedWithMe.length > 0
      ? [{ kind: 'section' as const, title: t('lists.sharedWithMe') }, ...flatten(sharedWithMe)]
      : []),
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

  // The views as cards with their counts; «Asignadas a mí» only when some list is shared.
  const views = TASK_VIEW_KINDS.filter((view) => view !== 'assigned' || anyShared);
  const card = (
    key: string,
    icon: IconName,
    title: string,
    count: number | undefined,
    go: () => void,
  ) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={count !== undefined ? t('views.cardLabel', { title, count }) : title}
      onPress={go}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={styles.cardTop}>
        <Icon name={icon} size={22} color={theme.accent} />
        {count !== undefined && (
          <Text style={[styles.cardCount, { color: theme.text }]}>{count}</Text>
        )}
      </View>
      <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );

  const listLabel = (list: ListDto) =>
    [
      list.name,
      list.role === 'member' && list.ownerName
        ? t('sharing.sharedBy', { owner: list.ownerName })
        : isShared(list)
          ? t('sharing.sharedMark')
          : null,
      list.taskCount > 0
        ? t('lists.progress', { done: list.doneCount, total: list.taskCount })
        : null,
    ]
      .filter(Boolean)
      .join(', ');

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
      <Stack.Screen
        options={{
          // It's Done: the app icon and its name on the left of the lists screen.
          headerTitle: () => <BrandTitle />,
          headerRight: () => (
            <View style={styles.headerRight}>
              {update && (
                <UpdateButton
                  label={t('updates.available', { version: update.version })}
                  onPress={() => void Linking.openURL(update.url)}
                />
              )}
              {state.status === 'signedIn' && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('account.open', { username: state.user.username })}
                  hitSlop={10}
                  onPress={() => router.push('/account')}
                >
                  <Avatar name={state.user.username} size={32} />
                </Pressable>
              )}
            </View>
          ),
        }}
      />
      <FlatList
        data={rows}
        keyExtractor={(row, index) => (row.kind === 'list' ? row.list.id : `${row.kind}-${index}`)}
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
          <>
            <Invitations onAnswered={load} />
            {error ? <ErrorText>{t(error)}</ErrorText> : null}
          </>
        }
        renderItem={({ item }) => {
          switch (item.kind) {
            case 'cards':
              return (
                <View style={styles.cards}>
                  {views.map((view) =>
                    card(view, VIEW_ICONS[view], t(`views.${view}`), counts[view], () =>
                      router.push({ pathname: '/view/[kind]', params: { kind: view } }),
                    ),
                  )}
                  {card('focus', 'timer-outline', t('focus.title'), undefined, () =>
                    router.push('/focus'),
                  )}
                </View>
              );
            case 'section':
              return <SectionTitle>{item.title}</SectionTitle>;
            case 'empty':
              return (
                <EmptyState
                  icon="list-outline"
                  title={t('lists.emptyTitle')}
                  body={t('lists.emptyBody')}
                  action={{ label: t('lists.new'), onPress: () => setDialog({ kind: 'create' }) }}
                />
              );
            case 'archivedHeader':
              return (
                <SectionTitle onPress={() => setShowArchived((v) => !v)}>
                  {`${showArchived ? '▾' : '▸'} ${t('lists.archived', { count: item.count })}`}
                </SectionTitle>
              );
            case 'list':
              return (
                <ListRow
                  title={item.list.name}
                  indent={item.indent}
                  accessibilityLabel={listLabel(item.list)}
                  accessibilityHint={t('lists.openHint')}
                  leading={
                    item.list.inbox ? (
                      <Icon name="file-tray-outline" size={18} color={theme.accent} />
                    ) : (
                      <ListDot color={item.list.color} />
                    )
                  }
                  trailing={
                    isShared(item.list) || item.list.taskCount > 0 ? (
                      <View style={styles.trailing}>
                        {isShared(item.list) && (
                          <Icon name="people-outline" size={16} color={theme.text2} />
                        )}
                        {item.list.taskCount > 0 && (
                          <Text style={[styles.progress, { color: theme.text2 }]}>
                            {item.list.doneCount}/{item.list.taskCount}
                          </Text>
                        )}
                      </View>
                    ) : undefined
                  }
                  onPress={() =>
                    router.push({ pathname: '/list/[id]', params: { id: item.list.id } })
                  }
                  onLongPress={() => menu.open(item.list)}
                  onMore={() => menu.open(item.list)}
                  moreLabel={t('lists.options', { name: item.list.name })}
                />
              );
          }
        }}
      />
      <View style={listStyles.footer}>
        <Button title={`+ ${t('lists.new')}`} onPress={() => setDialog({ kind: 'create' })} />
      </View>
      <PromptDialog
        visible={dialog !== null}
        title={dialog?.kind === 'rename' ? t('lists.renameTitle') : t('lists.new')}
        label={t('lists.name')}
        placeholder={t('lists.namePlaceholder')}
        hint={dialog?.kind === 'rename' ? undefined : t('lists.nameHint')}
        initial={dialog?.kind === 'rename' ? dialog.list.name : ''}
        confirm={dialog?.kind === 'rename' ? t('common.save') : t('common.create')}
        onSubmit={submit}
        onClose={() => setDialog(null)}
      />
      {menu.dialogs}
      <Welcome />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 4 },
  card: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardCount: { fontFamily: font.bold, fontSize: 22 },
  cardTitle: { fontFamily: font.semibold, fontSize: 15 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progress: { fontFamily: font.regular, fontSize: 13 },
});
