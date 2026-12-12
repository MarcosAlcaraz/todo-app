import { TAG_COLORS, type TagFullDto } from '@todo/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dataErrorKey } from '../src/i18n/errors';
import { replaceById } from '../src/lib/tasks';
import { todo } from '../src/session-context';
import { Body, ErrorText } from '../src/ui/components';
import { font, useTheme } from '../src/ui/theme';
import { ChoiceDialog, ListDot, ListRow, listStyles, PromptDialog } from '../src/ui/todo';

type Step = 'menu' | 'color' | 'merge' | 'rename' | null;

/** Manage tags: rename, recolor, reorder, merge and delete. */
export default function TagsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [tags, setTags] = useState<TagFullDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(null);
  const [target, setTarget] = useState<TagFullDto | null>(null);

  const load = useCallback(() => {
    todo.tags
      .all()
      .then((all) => {
        setTags(all);
        setError(null);
      })
      .catch((e: unknown) => setError(dataErrorKey(e)));
  }, []);
  useFocusEffect(load);

  async function run(action: () => Promise<void>) {
    try {
      await action();
      setError(null);
    } catch (e) {
      setError(dataErrorKey(e));
    }
  }

  function move(tag: TagFullDto, delta: number) {
    const list = [...(tags ?? [])];
    const from = list.findIndex((g) => g.id === tag.id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved!);
    setTags(list);
    void run(async () => setTags(await todo.tags.reorder(list.map((g) => g.id))));
  }

  function confirmDelete(tag: TagFullDto) {
    Alert.alert(t('tagsPage.deleteTitle'), t('tagsPage.deleteBody', { name: tag.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          void run(async () => {
            await todo.tags.remove(tag.id);
            setTags((prev) => replaceById(prev ?? [], tag.id, null));
          }),
      },
    ]);
  }

  function confirmMerge(from: TagFullDto, into: TagFullDto) {
    Alert.alert(
      t('tagsPage.mergeTitle'),
      t('tagsPage.mergeBody', { from: from.name, into: into.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('tagsPage.mergeConfirm'),
          onPress: () =>
            void run(async () => {
              const merged = await todo.tags.merge(from.id, into.id);
              setTags((prev) =>
                replaceById(replaceById(prev ?? [], from.id, null), merged.id, merged),
              );
            }),
        },
      ],
    );
  }

  const index = target ? (tags ?? []).findIndex((g) => g.id === target.id) : -1;
  const others = (tags ?? []).filter((g) => g.id !== target?.id);
  const menu = target
    ? [
        { key: 'rename', label: t('common.rename') },
        { key: 'color', label: t('lists.color') },
        ...(index > 0 ? [{ key: 'up', label: t('tagsPage.moveUp') }] : []),
        ...(index >= 0 && index < (tags?.length ?? 0) - 1
          ? [{ key: 'down', label: t('tagsPage.moveDown') }]
          : []),
        ...(others.length > 0 ? [{ key: 'merge', label: t('tagsPage.merge') }] : []),
        { key: 'delete', label: t('common.delete') },
      ]
    : [];
  const colorNames = t('colors', { returnObjects: true }) as string[];

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.bg }}>
      <FlatList
        data={tags ?? []}
        keyExtractor={(tag) => tag.id}
        contentContainerStyle={listStyles.content}
        ListHeaderComponent={error ? <ErrorText>{t(error)}</ErrorText> : undefined}
        ListEmptyComponent={tags ? <Body muted>{t('tagsPage.empty')}</Body> : undefined}
        renderItem={({ item }) => (
          <ListRow
            title={item.name}
            leading={<ListDot color={item.color} />}
            trailing={
              <Text style={[styles.count, { color: theme.text2 }]}>
                {t('tagsPage.count', { count: item.taskCount })}
              </Text>
            }
            accessibilityHint={t('tagsPage.options', { name: item.name })}
            onPress={() => {
              setTarget(item);
              setStep('menu');
            }}
          />
        )}
      />
      <ChoiceDialog
        visible={step === 'menu'}
        title={target ? t('tagsPage.options', { name: target.name }) : ''}
        options={menu}
        onPick={(key) => {
          if (!target) return;
          if (key === 'up') move(target, -1);
          else if (key === 'down') move(target, 1);
          else if (key === 'delete') confirmDelete(target);
          else setTimeout(() => setStep(key as Step), 0);
        }}
        onClose={() => setStep((s) => (s === 'menu' ? null : s))}
      />
      <ChoiceDialog
        visible={step === 'color'}
        title={t('lists.color')}
        options={TAG_COLORS.map((c, i) => ({ key: c, label: colorNames[i] ?? c }))}
        onPick={(color) =>
          target &&
          void run(async () => {
            const saved = await todo.tags.update(target.id, { color });
            setTags((prev) => replaceById(prev ?? [], saved.id, saved));
          })
        }
        onClose={() => setStep((s) => (s === 'color' ? null : s))}
      />
      <ChoiceDialog
        visible={step === 'merge'}
        title={target ? t('tagsPage.mergeInto', { name: target.name }) : ''}
        options={others.map((g) => ({ key: g.id, label: g.name }))}
        onPick={(key) => {
          const into = others.find((g) => g.id === key);
          if (target && into) confirmMerge(target, into);
        }}
        onClose={() => setStep((s) => (s === 'merge' ? null : s))}
      />
      <PromptDialog
        visible={step === 'rename'}
        title={t('common.rename')}
        label={t('tagsPage.nameLabel')}
        initial={target?.name ?? ''}
        confirm={t('common.save')}
        onSubmit={async (name) => {
          if (!target) return null;
          try {
            const saved = await todo.tags.update(target.id, { name });
            setTags((prev) => replaceById(prev ?? [], saved.id, saved));
            return null;
          } catch (e) {
            return t(dataErrorKey(e));
          }
        }}
        onClose={() => setStep(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  count: { fontFamily: font.regular, fontSize: 13 },
});
