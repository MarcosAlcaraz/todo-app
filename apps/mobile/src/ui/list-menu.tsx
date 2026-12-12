import { parentCandidates, TAG_COLORS, type ListDto, type UpdateListRequest } from '@todo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { dataErrorKey } from '../i18n/errors';
import { todo } from '../session-context';
import { ChoiceDialog } from './todo';

type Step = 'menu' | 'color' | 'parent' | null;

/**
 * Options of a list, shared by the lists screen (long press) and the list screen (⋯): rename,
 * color, parent, reusable, reset, archive or restore, delete.
 */
export function useListMenu({
  lists,
  onChange,
  onRename,
  onDeleted,
  onReset,
  onError,
}: {
  /** All lists, for the parent choice (loaded on demand when not given). */
  lists?: ListDto[];
  /** The saved list; `refetch` when other lists changed too (archive moves children). */
  onChange: (list: ListDto, refetch: boolean) => void;
  onRename: (list: ListDto) => void;
  onDeleted: (list: ListDto) => void;
  onReset?: (list: ListDto) => void;
  onError: (key: string) => void;
}) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>(null);
  const [target, setTarget] = useState<ListDto | null>(null);
  const [all, setAll] = useState<ListDto[]>(lists ?? []);

  async function save(list: ListDto, changes: UpdateListRequest, refetch = false) {
    try {
      onChange(await todo.lists.update(list.id, changes), refetch);
    } catch (e) {
      onError(dataErrorKey(e));
    }
  }

  function confirmDelete(list: ListDto) {
    Alert.alert(t('lists.deleteTitle'), t('lists.deleteBody', { name: list.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          todo.lists
            .remove(list.id)
            .then(() => onDeleted(list))
            .catch((e: unknown) => onError(dataErrorKey(e)));
        },
      },
    ]);
  }

  function open(list: ListDto) {
    setTarget(list);
    setStep('menu');
    if (!lists) void todo.lists.all().then(setAll, () => undefined);
  }

  const known = lists ?? all;
  const candidates = target ? parentCandidates(target, known) : [];
  const menu = target
    ? [
        { key: 'rename', label: t('common.rename') },
        { key: 'color', label: t('lists.color') },
        ...(!target.inbox && (candidates.length > 0 || target.parentId)
          ? [{ key: 'parent', label: t('lists.parent') }]
          : []),
        {
          key: 'reusable',
          label: target.reusable ? t('lists.reusableOff') : t('lists.reusableOn'),
        },
        ...(target.reusable ? [{ key: 'reset', label: t('lists.reset') }] : []),
        ...(target.inbox
          ? []
          : [
              target.archived
                ? { key: 'restore', label: t('lists.restore') }
                : { key: 'archive', label: t('lists.archive') },
              { key: 'delete', label: t('common.delete') },
            ]),
      ]
    : [];

  function pick(key: string) {
    const list = target;
    if (!list) return;
    switch (key) {
      case 'rename':
        return onRename(list);
      case 'color':
      case 'parent':
        // The sheet closes first; open the next one after it.
        return setTimeout(() => setStep(key), 0);
      case 'reusable':
        return void save(list, { reusable: !list.reusable });
      case 'reset':
        return void todo.lists
          .reset(list.id)
          .then((saved) => {
            onChange(saved, false);
            onReset?.(saved);
          })
          .catch((e: unknown) => onError(dataErrorKey(e)));
      case 'archive':
        return void save(list, { archived: true }, true);
      case 'restore':
        return void save(list, { archived: false }, true);
      case 'delete':
        return confirmDelete(list);
    }
  }

  const colorNames = t('colors', { returnObjects: true }) as string[];
  const dialogs = (
    <>
      <ChoiceDialog
        visible={step === 'menu'}
        title={target ? t('lists.options', { name: target.name }) : ''}
        options={menu}
        onPick={pick}
        onClose={() => setStep((s) => (s === 'menu' ? null : s))}
      />
      <ChoiceDialog
        visible={step === 'color'}
        title={t('lists.color')}
        options={[
          { key: 'none', label: t('lists.noColor') },
          ...TAG_COLORS.map((c, i) => ({ key: c, label: colorNames[i] ?? c })),
        ]}
        onPick={(key) => target && void save(target, { color: key === 'none' ? null : key })}
        onClose={() => setStep((s) => (s === 'color' ? null : s))}
      />
      <ChoiceDialog
        visible={step === 'parent'}
        title={t('lists.parent')}
        options={[
          { key: 'none', label: t('lists.noParent') },
          ...candidates.map((l) => ({ key: l.id, label: l.name })),
        ]}
        onPick={(key) =>
          target && void save(target, { parentId: key === 'none' ? null : key }, true)
        }
        onClose={() => setStep((s) => (s === 'parent' ? null : s))}
      />
    </>
  );
  return { open, dialogs };
}
