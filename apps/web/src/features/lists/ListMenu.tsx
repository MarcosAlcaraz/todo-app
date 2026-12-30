import { TAG_COLORS, type ListDto, type UpdateListRequest } from '@todo/shared';
import {
  Archive,
  Check,
  Pencil,
  Repeat,
  RotateCcw,
  Settings2,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

export interface ListMenuAt {
  list: ListDto;
  x: number;
  y: number;
}

interface ListMenuProps {
  at: ListMenuAt;
  onRename: () => void;
  onDelete: () => void;
  onReset: () => void;
  onSave: (changes: UpdateListRequest) => void;
  /** Opens the list with its «share» or «options» panel unfolded. */
  onPanel: (panel: 'share' | 'options') => void;
  onClose: () => void;
}

/**
 * Context menu of a list of the sidebar: right click (long press on a phone) or its «⋮» button.
 * On a list shared with me, only the actions that are mine.
 */
export function ListMenu({
  at: { list, x, y },
  onRename,
  onDelete,
  onReset,
  onSave,
  onPanel,
  onClose,
}: ListMenuProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const owner = list.role === 'owner';

  // Opens at the pointer, pushed back inside the window; focus returns to where it was.
  useLayoutEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const fit = (at: number, size: number, room: number) =>
      `${Math.max(8, Math.min(at, room - size - 8))}px`;
    el.style.left = fit(x, el.offsetWidth, window.innerWidth);
    el.style.top = fit(y, el.offsetHeight, window.innerHeight);
    el.querySelector<HTMLElement>('button')?.focus();
    return () => {
      // An action may have moved the focus on purpose (rename field, dialog).
      if (opener?.isConnected && document.activeElement === document.body) opener.focus();
    };
  }, [x, y]);

  useEffect(() => {
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('scroll', outside, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('scroll', outside, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      onClose();
      return;
    }
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button')];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? (index + 1) % items.length
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? (index - 1 + items.length) % items.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    items[next]?.focus();
  }

  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  const item = (Icon: LucideIcon, label: string, action: () => void, danger = false) => (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={danger ? 'danger' : undefined}
      onClick={run(action)}
    >
      <Icon size={16} aria-hidden="true" />
      {label}
    </button>
  );
  const swatch = (color: string | null, label: string) => (
    <button
      key={color ?? 'none'}
      type="button"
      role="menuitemradio"
      tabIndex={-1}
      aria-checked={list.color === color}
      aria-label={label}
      title={label}
      className="list-menu-color"
      style={color ? { background: color } : undefined}
      onClick={run(() => onSave({ color }))}
    />
  );

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={t('lists.menu', { name: list.name })}
      className="list-menu"
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {owner && item(Pencil, t('lists.rename'), onRename)}
      {!list.inbox &&
        item(
          Users,
          list.memberCount > 0 || !owner
            ? t('sharing.people', { count: list.memberCount + 1 })
            : t('sharing.share'),
          () => onPanel('share'),
        )}
      {owner && (
        <div role="group" aria-label={t('lists.color')} className="list-menu-colors">
          {swatch(null, t('lists.noColor'))}
          {TAG_COLORS.map((c, i) =>
            swatch(c, t('tasks.tagColorOption', { color: t(`tasks.tagColor${i}`) })),
          )}
        </div>
      )}
      {owner && (
        <button
          type="button"
          role="menuitemcheckbox"
          tabIndex={-1}
          aria-checked={list.reusable}
          onClick={run(() => onSave({ reusable: !list.reusable }))}
        >
          <Repeat size={16} aria-hidden="true" />
          {t('lists.reusable')}
          {list.reusable && <Check size={16} aria-hidden="true" className="list-menu-check" />}
        </button>
      )}
      {owner && list.reusable && item(RotateCcw, t('lists.reset'), onReset)}
      {item(Settings2, t('lists.options'), () => onPanel('options'))}
      {!list.inbox && item(Archive, t('lists.archive'), () => onSave({ archived: true }))}
      {owner && !list.inbox && item(Trash2, t('lists.delete'), onDelete, true)}
    </div>,
    document.body,
  );
}
