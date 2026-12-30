import {
  LIST_VIEW_MODES,
  parentCandidates,
  TAG_COLORS,
  type ListDto,
  type UpdateListRequest,
} from '@todo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { dataErrorKey } from '../i18n/errors';
import { todo } from '../session-context';
import { usePeopleSheet } from './sharing';
import { ChoiceDialog, type Choice } from './todo';

type Step = 'menu' | 'color' | 'parent' | 'group' | null;

/**
 * Options of a list, shared by the lists screen (long press) and the list screen (⋯): rename,
 * color, parent, reusable, reset, archive or restore, delete, and «Compartir»/«Personas». In a list
 * shared with me (member) only «Personas» and my own archive are offered.
 */
export function useListMenu({
  lists,
  onChange,
  onRename,
  onDeleted,
  onReset,
  onLeft,
  onError,
  extra,
}: {
  /** All lists, for the parent choice (loaded on demand when not given). */
  lists?: ListDto[];
  /** The saved list; `refetch` when other lists changed too (archive moves children). */
  onChange: (list: ListDto, refetch: boolean) => void;
  onRename: (list: ListDto) => void;
  onDeleted: (list: ListDto) => void;
  onReset?: (list: ListDto) => void;
  /** I left a list shared with me (defaults to `onDeleted`). */
  onLeft?: (list: ListDto) => void;
  onError: (key: string) => void;
  /** An option of the screen itself, not of the list (e.g. «Mostrar subtareas»). */
  extra?: Choice & { onPick: () => void };
}) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>(null);
  const [target, setTarget] = useState<ListDto | null>(null);
  const [all, setAll] = useState<ListDto[]>(lists ?? []);
  const people = usePeopleSheet({
    onChanged: (list) => onChange(list, false),
    onLeft: onLeft ?? onDeleted,
    onError,
  });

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
  const peopleItem = target
    ? {
        key: 'people',
        label:
          target.memberCount > 0
            ? t('sharing.people', { count: target.memberCount + 1 })
            : t('sharing.share'),
      }
    : null;
  const menu = !target
    ? []
    : target.role === 'member'
      ? [
          ...(extra ? [extra] : []),
          peopleItem!,
          target.archived
            ? { key: 'restore', label: t('lists.restore') }
            : { key: 'archive', label: t('lists.archive') },
        ]
      : [
          { key: 'rename', label: t('common.rename'), icon: 'pencil-outline' as const },
          {
            key: 'group',
            label: t('lists.groupBy'),
            hint: t(`lists.viewModes.${target.viewMode}`),
            icon: 'layers-outline' as const,
          },
          ...(extra ? [extra] : []),
          { key: 'color', label: t('lists.color'), icon: 'color-palette-outline' as const },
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
                peopleItem!,
                {
                  key: 'delete',
                  label: t('common.delete'),
                  icon: 'trash-outline' as const,
                  destructive: true,
                },
              ]),
        ];

  function pick(key: string) {
    const list = target;
    if (!list) return;
    if (extra && key === extra.key) return extra.onPick();
    switch (key) {
      case 'rename':
        return onRename(list);
      case 'color':
      case 'parent':
      case 'group':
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
      case 'people':
        return people.open(list);
    }
  }

  const colorNames = t('colors', { returnObjects: true }) as string[];
  const dialogs = (
    <>
      <ChoiceDialog
        visible={step === 'menu'}
        title={
          target
            ? target.role === 'member' && target.ownerName
              ? `${t('lists.options', { name: target.name })} · ${t('sharing.sharedBy', { owner: target.ownerName })}`
              : t('lists.options', { name: target.name })
            : ''
        }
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
      <ChoiceDialog
        visible={step === 'group'}
        title={t('lists.groupBy')}
        options={LIST_VIEW_MODES.map((mode) => ({
          key: mode,
          label: t(`lists.viewModes.${mode}`),
          hint: t(`lists.viewModeHints.${mode}`),
          selected: target?.viewMode === mode,
        }))}
        onPick={(key) => {
          const mode = LIST_VIEW_MODES.find((m) => m === key);
          if (target && mode) void save(target, { viewMode: mode });
        }}
        onClose={() => setStep((s) => (s === 'group' ? null : s))}
      />
      {people.sheets}
    </>
  );
  return { open, dialogs };
}
